import type { ExprNode, Slot } from '../ast/types';
import { CalcError } from '../errors';

export type Radix = 'DEC' | 'HEX' | 'BIN' | 'OCT';

export const INT32_MIN = -2147483648;
export const INT32_MAX = 2147483647;

function radixBase(r: Radix): number {
  switch (r) {
    case 'DEC': return 10;
    case 'HEX': return 16;
    case 'BIN': return 2;
    case 'OCT': return 8;
  }
}

export function radixLabel(r: Radix): 'Dec' | 'Hex' | 'Bin' | 'Oct' {
  switch (r) {
    case 'DEC': return 'Dec';
    case 'HEX': return 'Hex';
    case 'BIN': return 'Bin';
    case 'OCT': return 'Oct';
  }
}

/** Check signed 32-bit range and wrap/return integer or throw Math ERROR on overflow. */
function checkInt32(n: number): number {
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < INT32_MIN || n > INT32_MAX) {
    throw new CalcError('Math ERROR', '32-bit integer overflow');
  }
  return n | 0;
}

/** Format a 32-bit signed integer in the specified radix using two's complement for HEX/BIN/OCT. */
export function formatBaseN(val: number, radix: Radix): string {
  const i32 = val | 0;
  if (radix === 'DEC') {
    return i32 < 0 ? `−${Math.abs(i32)}` : `${i32}`;
  }
  const u32 = i32 >>> 0;
  if (radix === 'HEX') return u32.toString(16).toUpperCase();
  if (radix === 'OCT') return u32.toString(8);
  // BIN: 4-bit grouping for crisp readability
  const raw = u32.toString(2);
  const padLen = Math.ceil(raw.length / 4) * 4;
  const padded = raw.padStart(padLen, '0');
  return padded.replace(/(.{4})(?=.)/g, '$1 ');
}

export function parseBaseNLiteral(text: string, radix: Radix): number {
  const clean = text.trim().toUpperCase();
  if (!clean) throw new CalcError('Syntax ERROR', 'Empty literal');
  const base = radixBase(radix);
  const validPattern =
    radix === 'BIN' ? /^[01]+$/ : radix === 'OCT' ? /^[0-7]+$/ : radix === 'DEC' ? /^[0-9]+$/ : /^[0-9A-F]+$/;
  if (!validPattern.test(clean)) {
    throw new CalcError('Syntax ERROR', `Invalid ${radix} digit in "${clean}"`);
  }
  const parsed = Number.parseInt(clean, base);
  if (!Number.isFinite(parsed)) throw new CalcError('Math ERROR', 'Overflow');
  if (radix === 'DEC') {
    if (parsed > INT32_MAX) throw new CalcError('Math ERROR', 'DEC overflow');
    return parsed | 0;
  }
  // HEX/BIN/OCT allow full 32-bit unsigned bit patterns interpreted as signed two's complement
  if (parsed > 0xffffffff) throw new CalcError('Math ERROR', `${radix} overflow`);
  return parsed | 0;
}

/** Evaluate an AST Slot in Mode 4: BASE-N (32-bit signed two's complement). */
export function evaluateBaseNSlot(
  slot: Slot,
  activeRadix: Radix,
  ans = 0,
  vars: Record<string, number> = {}
): number {
  if (slot.nodes.length === 0) throw new CalcError('Syntax ERROR', 'Empty expression');
  const parser = new BaseNParser(slot.nodes, activeRadix, ans | 0, vars);
  const val = parser.parseXnorOr();
  if (!parser.isAtEnd()) throw new CalcError('Syntax ERROR', 'Unexpected token', parser.peek()?.id);
  return val | 0;
}

class BaseNParser {
  private pos = 0;

  constructor(
    private readonly nodes: ExprNode[],
    private readonly radix: Radix,
    private readonly ans: number,
    private readonly vars: Record<string, number>
  ) {}

  peek(): ExprNode | undefined {
    return this.nodes[this.pos];
  }

  consume(): ExprNode {
    return this.nodes[this.pos++];
  }

  isAtEnd(): boolean {
    return this.pos >= this.nodes.length;
  }

  private peekVal(): string | null {
    const n = this.peek();
    return n && n.type === 'token' ? n.value : null;
  }

  /** Lowest precedence: xor, xnor, or */
  parseXnorOr(): number {
    let left = this.parseAnd();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === 'or' || v === 'xor' || v === 'xnor') {
        this.consume();
        const right = this.parseAnd();
        if (v === 'or') left = (left | right) | 0;
        else if (v === 'xor') left = (left ^ right) | 0;
        else left = (~(left ^ right)) | 0;
      } else {
        break;
      }
    }
    return left;
  }

  private parseAnd(): number {
    let left = this.parseAddSub();
    while (!this.isAtEnd() && this.peekVal() === 'and') {
      this.consume();
      const right = this.parseAddSub();
      left = (left & right) | 0;
    }
    return left;
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '+' || v === '−' || v === '-') {
        this.consume();
        const right = this.parseMulDiv();
        left = checkInt32(v === '+' ? left + right : left - right);
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): number {
    let left = this.parseUnary();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '×' || v === '*' || v === '÷' || v === '/') {
        this.consume();
        const right = this.parseUnary();
        if (v === '×' || v === '*') {
          left = checkInt32(left * right);
        } else {
          if (right === 0) throw new CalcError('Math ERROR', 'Division by zero');
          left = checkInt32(Math.trunc(left / right));
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number {
    const v = this.peekVal();
    if (v === '−' || v === '-') {
      this.consume();
      // Special-case DEC literal -2147483648 and -d2147483648 (INT32_MIN, T3-13)
      const next = this.peek();
      if (next?.type === 'token' && next.kind === 'digit' && this.radix === 'DEC') {
        const savedPos = this.pos;
        const lit = this.consumeLiteral();
        if (lit === '2147483648') {
          return INT32_MIN;
        }
        this.pos = savedPos;
      } else if (next?.type === 'token' && next.kind === 'basePrefix' && next.value === 'd') {
        const savedPos = this.pos;
        this.consume();
        const lit = this.consumeLiteral();
        if (lit === '2147483648') {
          return INT32_MIN;
        }
        this.pos = savedPos;
      }
      const x = this.parseUnary();
      if (x === INT32_MIN) throw new CalcError('Math ERROR', 'Negation overflow');
      return (-x) | 0;
    }
    if (v === '+') {
      this.consume();
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    if (this.isAtEnd()) throw new CalcError('Syntax ERROR', 'Unexpected end');
    const n = this.peek()!;

    // Explicit mixed-base prefix token: 'd', 'h', 'b', 'o'
    if (n.type === 'token' && n.kind === 'basePrefix') {
      this.consume();
      const r: Radix =
        n.value === 'd' ? 'DEC' : n.value === 'h' ? 'HEX' : n.value === 'b' ? 'BIN' : 'OCT';
      const lit = this.consumeLiteral();
      return parseBaseNLiteral(lit, r);
    }

    if (n.type === 'token' && n.value === '(') {
      this.consume();
      const inner = this.parseXnorOr();
      if (this.peekVal() === ')') this.consume();
      return inner;
    }

    if (n.type === 'token' && n.kind === 'func') {
      this.consume();
      const inner = this.parseXnorOr();
      if (this.peekVal() === ')') this.consume();
      if (n.value === 'Not(') return (~inner) | 0;
      if (n.value === 'Neg(') {
        if (inner === INT32_MIN) throw new CalcError('Math ERROR', 'Negation overflow');
        return (-inner) | 0;
      }
      throw new CalcError('Syntax ERROR', `Unsupported BASE-N function ${n.value}`, n.id);
    }

    if (n.type === 'token' && n.value === 'Ans') {
      this.consume();
      return this.ans;
    }

    // Shared memory variables (X, Y, M always; A–F when not in HEX or explicitly var kind in non-HEX)
    if (
      n.type === 'token' &&
      n.kind === 'var' &&
      (n.value in this.vars) &&
      (this.radix !== 'HEX' || !/^[A-F]$/.test(n.value))
    ) {
      this.consume();
      return (this.vars[n.value] ?? 0) | 0;
    }

    // Literal digits / A–F in active radix
    if (n.type === 'token' && (n.kind === 'digit' || (this.radix === 'HEX' && /^[A-Fa-f]$/.test(n.value)))) {
      const lit = this.consumeLiteral();
      return parseBaseNLiteral(lit, this.radix);
    }

    throw new CalcError('Syntax ERROR', 'Unsupported token in BASE-N', n.id);
  }

  private consumeLiteral(): string {
    let raw = '';
    while (!this.isAtEnd()) {
      const t = this.peek()!;
      if (
        t.type === 'token' &&
        t.kind !== 'basePrefix' &&
        (t.kind === 'digit' || /^[A-Fa-f]$/.test(t.value))
      ) {
        raw += t.value;
        this.consume();
      } else {
        break;
      }
    }
    return raw;
  }
}
