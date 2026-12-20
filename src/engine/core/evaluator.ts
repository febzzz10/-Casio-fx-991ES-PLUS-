import Decimal from 'decimal.js';
import { CONST_BY_CODE } from '../../data/constants';
import { CONV_BY_CODE } from '../../data/conversions';
import type { AngleUnit } from '../../state/persistence';
import { createSlot, createSqrt, createToken, type ExprNode, type Slot } from '../ast/types';
import { CalcError } from '../errors';
import {
  decimalToRational,
  exactAdd,
  exactDiv,
  exactFromDecimal,
  exactInverseTrig,
  exactMul,
  exactNeg,
  exactSqrt,
  exactToDecimal,
  exactTrig,
  type ExactValue,
} from './exact';
import {
  CalcDecimal,
  E_DEC,
  PI_DEC,
  casioCos,
  casioSin,
  casioTan,
  fromRadians,
  round15,
  snapZero,
  toCalcDecimal,
  toRadians,
} from './precision';

export type VarName = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'X' | 'Y' | 'M' | 'Ans' | 'PreAns';

export interface EvalResult {
  decimal: Decimal;
  exact: ExactValue | null;
  sideEffects?: Partial<Record<VarName, Decimal>>;
  isPolar?: boolean;
  polR?: Decimal;
  polTheta?: Decimal;
  recX?: Decimal;
  recY?: Decimal;
}

export interface EvalContext {
  angleUnit: AngleUnit;
  vars: Record<VarName, Decimal>;
  depth?: number;
  calculusHooks?: {
    integrate: (exprSlot: Slot, lower: Decimal, upper: Decimal, ctx: EvalContext) => Decimal;
    differentiate: (exprSlot: Slot, at: Decimal, ctx: EvalContext) => Decimal;
    summation: (exprSlot: Slot, start: Decimal, end: Decimal, ctx: EvalContext) => Decimal;
  };
  statLookup?: (token: string, arg?: Decimal) => Decimal;
}

const MAX_STACK_DEPTH = 32;

function createExact(dec: Decimal, exact: ExactValue | null): EvalResult {
  return { decimal: dec, exact };
}

function combineExact(
  dec: Decimal,
  a: ExactValue | null,
  b: ExactValue | null,
  op: (x: ExactValue, y: ExactValue) => ExactValue | null
): ExactValue | null {
  if (!a || !b) return null;
  const ex = op(a, b);
  if (!ex || ex.kind === 'decimal') return null;
  const check = exactToDecimal(ex);
  if (check.minus(dec).abs().gt('1e-11')) return null;
  return ex;
}

function factorial(n: Decimal): Decimal {
  if (!n.isInteger() || n.isNegative() || n.gt(69)) {
    throw new CalcError('Math ERROR', 'Factorial domain error');
  }
  const k = n.toNumber();
  let acc = new CalcDecimal(1);
  for (let i = 2; i <= k; i++) {
    acc = acc.times(i);
  }
  return acc;
}

function perm(n: Decimal, r: Decimal): Decimal {
  if (!n.isInteger() || !r.isInteger() || n.isNegative() || r.isNegative() || r.gt(n)) {
    throw new CalcError('Math ERROR', 'nPr domain error');
  }
  if (n.gt(69)) throw new CalcError('Math ERROR', 'Overflow');
  return factorial(n).div(factorial(n.minus(r)));
}

function comb(n: Decimal, r: Decimal): Decimal {
  if (!n.isInteger() || !r.isInteger() || n.isNegative() || r.isNegative() || r.gt(n)) {
    throw new CalcError('Math ERROR', 'nCr domain error');
  }
  const kk = Decimal.min(r, n.minus(r)).toNumber();
  const nn = n.toNumber();
  let res = new CalcDecimal(1);
  for (let i = 1; i <= kk; i++) {
    res = res.times(nn - kk + i).div(i);
  }
  return res.round();
}

export function splitMultiStatements(slot: Slot): ExprNode[][] {
  const statements: ExprNode[][] = [];
  let current: ExprNode[] = [];
  for (const node of slot.nodes) {
    if (node.type === 'token' && node.value === ':') {
      statements.push(current);
      current = [];
    } else {
      current.push(node);
    }
  }
  statements.push(current);
  return statements;
}

export function evaluateSlot(slot: Slot, ctx: EvalContext): EvalResult {
  const depth = (ctx.depth ?? 0) + 1;
  if (depth > MAX_STACK_DEPTH) {
    throw new CalcError('Stack ERROR', 'Recursion depth exceeded');
  }
  if (slot.nodes.length === 0) {
    throw new CalcError('Syntax ERROR', 'Empty expression', slot.id);
  }
  const parser = new AstParser(slot.nodes, { ...ctx, depth });
  const result = parser.parseExpression();
  if (!parser.isAtEnd()) {
    const cur = parser.peek();
    throw new CalcError('Syntax ERROR', 'Unexpected token', cur?.id);
  }
  const rounded = round15(result.decimal);
  let exact = result.exact;
  if (!exact) {
    const rat = decimalToRational(rounded, 9999, 1e-12);
    if (rat && rat.kind === 'rational' && rat.den !== 1n) {
      // Only auto-promote simple exact fractions for pure division/rational results?
      // Leave null for arbitrary irrational decimals (like sin(1)).
      exact = null;
    }
  }
  return {
    ...result,
    decimal: rounded,
    exact,
  };
}

/** Evaluate multi-statement expression separated by `:`. Returns array of results for Disp stepping. */
export function evaluateMultiStatement(slot: Slot, ctx: EvalContext): EvalResult[] {
  const parts = splitMultiStatements(slot);
  const results: EvalResult[] = [];
  const localVars = { ...ctx.vars };
  for (const nodes of parts) {
    if (nodes.length === 0) {
      throw new CalcError('Syntax ERROR', 'Empty statement');
    }
    const subSlot: Slot = { id: slot.id, nodes };
    const res = evaluateSlot(subSlot, { ...ctx, vars: localVars });
    if (res.sideEffects) {
      Object.assign(localVars, res.sideEffects);
    }
    localVars.PreAns = localVars.Ans;
    localVars.Ans = res.decimal;
    results.push(res);
  }
  return results;
}

class AstParser {
  private pos = 0;
  private sideEffects: Partial<Record<VarName, Decimal>> = {};

  constructor(private readonly nodes: ExprNode[], private readonly ctx: EvalContext) {}

  peek(offset = 0): ExprNode | undefined {
    return this.nodes[this.pos + offset];
  }

  consume(): ExprNode {
    return this.nodes[this.pos++];
  }

  isAtEnd(): boolean {
    return this.pos >= this.nodes.length;
  }

  private peekTokenValue(): string | null {
    const n = this.peek();
    return n && n.type === 'token' ? n.value : null;
  }

  /** Level 9: + , − */
  parseExpression(): EvalResult {
    let left = this.parseAddSubTerm();
    while (!this.isAtEnd()) {
      const tv = this.peekTokenValue();
      if (tv === '+' || tv === '−' || tv === '-') {
        this.consume();
        const right = this.parseAddSubTerm();
        const isAdd = tv === '+';
        const dec = isAdd ? left.decimal.plus(right.decimal) : left.decimal.minus(right.decimal);
        const exact = combineExact(dec, left.exact, right.exact, (a, b) =>
          exactAdd(a, isAdd ? b : exactNeg(b))
        );
        left = createExact(dec, exact);
      } else {
        break;
      }
    }
    return { ...left, sideEffects: Object.keys(this.sideEffects).length ? this.sideEffects : undefined };
  }

  /** Level 8: × , ÷ */
  private parseAddSubTerm(): EvalResult {
    let left = this.parseCombinatorics();
    while (!this.isAtEnd()) {
      const tv = this.peekTokenValue();
      if (tv === '×' || tv === '*' || tv === '÷' || tv === '/') {
        const opNode = this.consume();
        const right = this.parseCombinatorics();
        if (tv === '×' || tv === '*') {
          const dec = left.decimal.times(right.decimal);
          const exact = combineExact(dec, left.exact, right.exact, exactMul);
          left = createExact(dec, exact);
        } else {
          if (right.decimal.isZero()) {
            throw new CalcError('Math ERROR', 'Division by zero', opNode.id);
          }
          const dec = left.decimal.div(right.decimal);
          const exact = combineExact(dec, left.exact, right.exact, exactDiv);
          left = createExact(dec, exact);
        }
      } else {
        break;
      }
    }
    return left;
  }

  /** Level 7: nPr , nCr */
  private parseCombinatorics(): EvalResult {
    let left = this.parseUnary();
    while (!this.isAtEnd()) {
      const tv = this.peekTokenValue();
      if (tv === 'P' || tv === 'C') {
        const opNode = this.consume();
        const right = this.parseUnary();
        try {
          const dec = tv === 'P' ? perm(left.decimal, right.decimal) : comb(left.decimal, right.decimal);
          left = createExact(dec, exactFromDecimal(dec));
        } catch (err) {
          if (err instanceof CalcError) throw new CalcError(err.code, err.message, opNode.id);
          throw err;
        }
      } else {
        break;
      }
    }
    return left;
  }

  /** Level 5: unary negation / plus (binds looser than ^ so -2^2 = -4) */
  private parseUnary(): EvalResult {
    const tv = this.peekTokenValue();
    if (tv === '−' || tv === '-') {
      this.consume();
      const val = this.parseUnary();
      return createExact(val.decimal.neg(), val.exact ? exactNeg(val.exact) : null);
    }
    if (tv === '+') {
      this.consume();
      return this.parseUnary();
    }
    return this.parseImplicitMul();
  }

  /** Level 6: Implicit multiplication (higher precedence than ×/÷, e.g. 1÷2X = 1/(2X), 6÷2(1+2) = 1). */
  private parseImplicitMul(): EvalResult {
    let left = this.parsePower();
    while (!this.isAtEnd() && this.canStartImplicitFactor(this.peek()!)) {
      const right = this.parsePower();
      const dec = left.decimal.times(right.decimal);
      const exact = combineExact(dec, left.exact, right.exact, exactMul);
      left = createExact(dec, exact);
    }
    return left;
  }

  private canStartImplicitFactor(node: ExprNode): boolean {
    if (node.type === 'token') {
      if (
        node.kind === 'var' ||
        node.kind === 'const' ||
        node.kind === 'func' ||
        node.kind === 'stat' ||
        node.kind === 'digit' ||
        node.kind === 'dot'
      ) {
        return true;
      }
      if (node.value === '(') return true;
      return false;
    }
    return (
      node.type === 'sqrt' ||
      node.type === 'nthRoot' ||
      node.type === 'fraction' ||
      node.type === 'mixedFraction' ||
      node.type === 'logBase' ||
      node.type === 'abs' ||
      node.type === 'integral' ||
      node.type === 'derivative' ||
      node.type === 'summation'
    );
  }

  /** Parse signed numeric/simple exponent for `×10^` so trailing `^2`, `(4)`, `%`, `π`, `×10^2` are NOT swallowed (T1-01, T1-02). */
  private parseExp10Exponent(): EvalResult {
    let neg = false;
    while (!this.isAtEnd()) {
      const tv = this.peekTokenValue();
      if (tv === '−' || tv === '-') {
        neg = !neg;
        this.consume();
      } else if (tv === '+') {
        this.consume();
      } else {
        break;
      }
    }
    const n = this.peek();
    if (!n) throw new CalcError('Syntax ERROR', 'Missing exponent after ×10^');
    let exp: EvalResult;
    if (n.type === 'token' && (n.kind === 'digit' || n.kind === 'dot')) {
      exp = this.parseNumberLiteral();
    } else if (n.type === 'token' && n.value === '(') {
      this.consume();
      exp = this.parseExpression();
      if (this.peekTokenValue() === ')') this.consume();
    } else if (n.type === 'fraction') {
      exp = this.parsePrimary();
    } else {
      throw new CalcError('Syntax ERROR', 'Invalid exponent after ×10^', n.id);
    }
    return neg ? createExact(exp.decimal.neg(), exp.exact ? exactNeg(exp.exact) : null) : exp;
  }

  /** Parse signed power operand for `^` stopping before trailing `×10^` (T1-02). */
  private parsePowerExponent(): EvalResult {
    const tv = this.peekTokenValue();
    if (tv === '−' || tv === '-') {
      this.consume();
      const val = this.parsePowerExponent();
      return createExact(val.decimal.neg(), val.exact ? exactNeg(val.exact) : null);
    }
    if (tv === '+') {
      this.consume();
      return this.parsePowerExponent();
    }
    const base = this.parsePostfix();
    if (!this.isAtEnd()) {
      const next = this.peek()!;
      if (next.type === 'token' && next.value === '^') {
        this.consume();
        return this.applyPower(base, this.parsePowerExponent(), next.id);
      }
      if (next.type === 'power') {
        return this.parseStackedPowers(base);
      }
    }
    return base;
  }

  private parseStackedPowers(base: EvalResult): EvalResult {
    const powers: Array<{ id: string; exp: EvalResult }> = [];
    while (!this.isAtEnd() && this.peek()!.type === 'power') {
      const pw = this.consume();
      if (pw.type === 'power') {
        powers.push({ id: pw.id, exp: evaluateSlot(pw.exp, this.ctx) });
      }
    }
    let expAcc = powers[powers.length - 1].exp;
    for (let i = powers.length - 2; i >= 0; i--) {
      expAcc = this.applyPower(powers[i].exp, expAcc, powers[i + 1].id);
    }
    // Mixed PowerNode followed by `^` token is also right-associative (T1-07)
    if (!this.isAtEnd() && this.peek()!.type === 'token' && this.peekTokenValue() === '^') {
      const tok = this.consume();
      expAcc = this.applyPower(expAcc, this.parsePowerExponent(), tok.id);
    }
    return this.applyPower(base, expAcc, powers[0].id);
  }

  /** Level 3: right-associative powers (stacked PowerNode or '^' token) & ×10^x */
  private parsePower(): EvalResult {
    let base = this.parsePostfix();
    while (!this.isAtEnd()) {
      const next = this.peek()!;
      if (next.type === 'token' && next.kind === 'exp10') {
        this.consume();
        const expVal = this.parseExp10Exponent();
        const pow10 = new CalcDecimal(10).pow(expVal.decimal);
        const dec = base.decimal.times(pow10);
        base = createExact(dec, exactFromDecimal(dec));
        // Continue parsing trailing postfix '%' (e.g. 1e2%) or subsequent '^'/'×10^'
        if (!this.isAtEnd() && this.peek()!.type === 'token' && this.peekTokenValue() === '%') {
          this.consume();
          const pDec = base.decimal.div(100);
          base = createExact(pDec, exactFromDecimal(pDec));
        }
        continue;
      }
      if (next.type === 'power') {
        base = this.parseStackedPowers(base);
        continue;
      }
      if (next.type === 'token' && next.value === '^') {
        this.consume();
        base = this.applyPower(base, this.parsePowerExponent(), next.id);
        continue;
      }
      break;
    }
    return base;
  }

  private applyPower(base: EvalResult, exp: EvalResult, nodeId: string): EvalResult {
    if (base.decimal.isZero() && exp.decimal.lte(0)) {
      throw new CalcError('Math ERROR', '0 to non-positive power', nodeId);
    }
    // Negative base: handle integer exponents AND odd-denominator rational exponents (e.g. (-8)^(1/3) = -2)
    if (base.decimal.isNegative()) {
      if (!exp.decimal.isInteger()) {
        const rat = exp.exact?.kind === 'rational' ? exp.exact : decimalToRational(exp.decimal, 999, 1e-11);
        if (rat && rat.kind === 'rational' && (rat.den % 2n === 1n)) {
          const p = Number(rat.num);
          const q = Number(rat.den);
          const absRoot = base.decimal.abs().pow(new CalcDecimal(1).div(q));
          const dec = absRoot.pow(p).times(Math.abs(p) % 2 === 1 ? -1 : 1);
          const snap = dec.round();
          const finalDec = dec.minus(snap).abs().lt('1e-12') ? snap : dec;
          return createExact(finalDec, finalDec.isInteger() ? exactFromDecimal(finalDec) : null);
        }
        throw new CalcError('Math ERROR', 'Negative base with fractional exponent', nodeId);
      }
      const n = exp.decimal.toNumber();
      const dec = base.decimal.abs().pow(n).times(Math.abs(n) % 2 === 1 ? -1 : 1);
      const ex =
        base.exact?.kind === 'rational' && Math.abs(n) <= 6
          ? this.exactIntPow(base.exact, n)
          : exactFromDecimal(dec);
      return createExact(dec, ex);
    }
    try {
      const dec = base.decimal.pow(exp.decimal);
      let ex: ExactValue | null = null;
      if (base.exact?.kind === 'rational' && exp.decimal.isInteger() && exp.decimal.abs().lte(6)) {
        ex = this.exactIntPow(base.exact, exp.decimal.toNumber());
      } else if (
        base.exact?.kind === 'surd' &&
        base.exact.c === 0n &&
        exp.decimal.eq(2)
      ) {
        ex = exactMul(base.exact, base.exact);
      } else if (
        base.exact?.kind === 'surd' &&
        exp.decimal.eq(2)
      ) {
        // Handle (√6 ± √2)/4 squared = (2 ± √3)/4 safely without non-null assertion crash (T1-03)
        const s = base.exact;
        if (s.a === 0n && s.c !== 0n && !s.extra) {
          const denSq = s.den * s.den;
          const numConst = s.b * s.b * s.r1 + s.c * s.c * s.r2;
          const numRad = 2n * s.b * s.c;
          const rad = s.r1 * s.r2;
          const p1 = exactDiv({ kind: 'rational', num: numConst, den: 1n }, { kind: 'rational', num: denSq, den: 1n });
          const p2 = exactDiv(
            { kind: 'surd', a: 0n, b: numRad, r1: rad, c: 0n, r2: 0n, den: 1n },
            { kind: 'rational', num: denSq, den: 1n }
          );
          const sq = p1 && p2 ? exactAdd(p1, p2) : null;
          ex = sq && sq.kind !== 'decimal' ? sq : null;
        }
      } else if (dec.isInteger()) {
        ex = exactFromDecimal(dec);
      }
      return createExact(dec, ex);
    } catch {
      throw new CalcError('Math ERROR', 'Power overflow', nodeId);
    }
  }

  private exactIntPow(base: Extract<ExactValue, { kind: 'rational' }>, exp: number): ExactValue | null {
    if (exp === 0) return { kind: 'rational', num: 1n, den: 1n };
    let num = base.num;
    let den = base.den;
    let e = exp;
    if (e < 0) {
      if (num === 0n) return null;
      [num, den] = [den, num];
      e = -e;
    }
    const rNum = num ** BigInt(e);
    const rDen = den ** BigInt(e);
    if (rDen > 9999n || rDen < -9999n) return null;
    if (rDen < 0n) return { kind: 'rational', num: -rNum, den: -rDen };
    return { kind: 'rational', num: rNum, den: rDen };
  }

  /** Level 2: postfix operators (!, %, °, r, g, CONV) */
  private parsePostfix(): EvalResult {
    let val = this.parsePrimary();
    while (!this.isAtEnd()) {
      const n = this.peek()!;
      if (n.type !== 'token') break;
      if (n.value === '!') {
        this.consume();
        const dec = factorial(val.decimal);
        val = createExact(dec, exactFromDecimal(dec));
      } else if (n.value === '%') {
        this.consume();
        const dec = val.decimal.div(100);
        const ex = val.exact ? exactDiv(val.exact, { kind: 'rational', num: 100n, den: 1n }) : exactFromDecimal(dec);
        val = createExact(dec, ex);
      } else if (n.kind === 'unit') {
        this.consume();
        let rad: Decimal;
        if (n.value === '°') rad = val.decimal.times(PI_DEC).div(180);
        else if (n.value === 'r') rad = val.decimal;
        else rad = val.decimal.times(PI_DEC).div(200);
        val = createExact(fromRadians(rad, this.ctx.angleUnit), null);
      } else if (n.kind === 'conv') {
        this.consume();
        const code = n.value.replace('CONV_', '');
        const conv = CONV_BY_CODE[code];
        if (!conv) throw new CalcError('Syntax ERROR', 'Unknown conversion', n.id);
        const dec = conv.apply(val.decimal);
        val = createExact(dec, null);
      } else if (n.value === 'DMS_SEP') {
        this.consume();
        let minDec = new CalcDecimal(0);
        let secDec = new CalcDecimal(0);
        let minEx: ExactValue | null = { kind: 'rational', num: 0n, den: 1n };
        let secEx: ExactValue | null = { kind: 'rational', num: 0n, den: 1n };
        const canStartNum = () => {
          const pk = this.peek();
          if (!pk) return false;
          if (pk.type === 'token') {
            return pk.kind === 'digit' || pk.kind === 'dot' || pk.value === '(' || pk.kind === 'const' || pk.kind === 'var';
          }
          return pk.type === 'fraction' || pk.type === 'sqrt';
        };
        if (canStartNum()) {
          const m = this.parsePrimary();
          // Reject implicit factors like 1°2X° (T1-18)
          if (this.peekTokenValue() !== 'DMS_SEP' && canStartNum()) {
            throw new CalcError('Syntax ERROR', 'Invalid DMS literal');
          }
          minDec = m.decimal;
          minEx = m.exact;
          if (this.peekTokenValue() === 'DMS_SEP') {
            this.consume();
            if (canStartNum()) {
              const s = this.parsePrimary();
              if (this.peekTokenValue() !== 'DMS_SEP' && canStartNum()) {
                throw new CalcError('Syntax ERROR', 'Invalid DMS literal');
              }
              secDec = s.decimal;
              secEx = s.exact;
              if (this.peekTokenValue() === 'DMS_SEP') this.consume();
            }
          }
        }
        const total = val.decimal.plus(minDec.div(60)).plus(secDec.div(3600));
        let ex: ExactValue | null = null;
        if (val.exact && minEx && secEx) {
          const mPart = exactDiv(minEx, { kind: 'rational', num: 60n, den: 1n });
          const sPart = exactDiv(secEx, { kind: 'rational', num: 3600n, den: 1n });
          const p1 = mPart ? exactAdd(val.exact, mPart) : null;
          ex = p1 && sPart ? exactAdd(p1, sPart) : null;
        }
        val = createExact(total, ex);
      } else if (n.kind === 'stat' && (n.value === 'x̂' || n.value === 'ŷ' || n.value === 't')) {
        this.consume();
        if (!this.ctx.statLookup) {
          throw new CalcError('Syntax ERROR', 'STAT token outside STAT mode', n.id);
        }
        const dec = this.ctx.statLookup(n.value, val.decimal);
        val = createExact(dec, null);
      } else {
        break;
      }
    }
    return val;
  }

  /** Level 1: Primary atoms, numbers, 2D templates, functions */
  private parsePrimary(): EvalResult {
    if (this.isAtEnd()) {
      throw new CalcError('Syntax ERROR', 'Unexpected end of expression');
    }
    const node = this.peek()!;

    // Numeric literal (digits + optional decimal point + optional ×10^?)
    if (node.type === 'token' && (node.kind === 'digit' || node.kind === 'dot')) {
      return this.parseNumberLiteral();
    }

    // Standalone ×10^x means 1 × 10^x
    if (node.type === 'token' && node.kind === 'exp10') {
      this.consume();
      const exp = this.parseExp10Exponent();
      const dec = new CalcDecimal(10).pow(exp.decimal);
      return createExact(dec, exactFromDecimal(dec));
    }

    // Parenthesized expression (Casio allows omitting trailing ')')
    if (node.type === 'token' && node.value === '(') {
      this.consume();
      const inner = this.parseExpression();
      if (this.peekTokenValue() === ')') this.consume();
      return inner;
    }

    // Function call token (e.g. 'sin(', 'cos(', 'ln(', 'Pol(', 'Rec(', 'Rnd(', 'RanInt#(')
    if (node.type === 'token' && node.kind === 'func') {
      return this.parseFunctionCall();
    }

    // Constants (π, e, CONST_01..40, Ran#)
    if (node.type === 'token' && node.kind === 'const') {
      this.consume();
      if (node.value === 'π') return createExact(PI_DEC, { kind: 'pi', num: 1n, den: 1n });
      if (node.value === 'e') return createExact(E_DEC, null);
      if (node.value === 'Ran#') {
        // Floor to 3 decimals so Ran# is strictly in [0.000, 0.999] (T1-21)
        const r = new CalcDecimal(Math.floor(Math.random() * 1000)).div(1000);
        return createExact(r, exactFromDecimal(r));
      }
      if (node.value.startsWith('CONST_')) {
        const c = CONST_BY_CODE[node.value.replace('CONST_', '')];
        if (!c) throw new CalcError('Syntax ERROR', 'Unknown constant', node.id);
        return createExact(new CalcDecimal(c.value), null);
      }
      throw new CalcError('Syntax ERROR', `Unknown constant ${node.value}`, node.id);
    }

    // Variables (A–F, X, Y, M, Ans, PreAns)
    if (node.type === 'token' && node.kind === 'var') {
      this.consume();
      const v = this.ctx.vars[node.value as VarName];
      if (!v) throw new CalcError('Syntax ERROR', `Unknown variable ${node.value}`, node.id);
      return createExact(toCalcDecimal(v), null);
    }

    // Stat result token (e.g. x̄, σx, ŷ, P(t))
    if (node.type === 'token' && node.kind === 'stat') {
      this.consume();
      if (!this.ctx.statLookup) throw new CalcError('Syntax ERROR', 'STAT token outside STAT mode', node.id);
      return createExact(this.ctx.statLookup(node.value), null);
    }

    // 2D AST nodes
    if (node.type === 'fraction') {
      this.consume();
      const num = evaluateSlot(node.num, this.ctx);
      const den = evaluateSlot(node.den, this.ctx);
      if (den.decimal.isZero()) {
        throw new CalcError('Math ERROR', 'Division by zero', node.den.id);
      }
      const dec = num.decimal.div(den.decimal);
      const exact = combineExact(dec, num.exact, den.exact, exactDiv);
      return createExact(dec, exact);
    }

    if (node.type === 'mixedFraction') {
      this.consume();
      const whole = evaluateSlot(node.whole, this.ctx);
      const num = evaluateSlot(node.num, this.ctx);
      const den = evaluateSlot(node.den, this.ctx);
      if (den.decimal.isZero()) {
        throw new CalcError('Math ERROR', 'Division by zero', node.den.id);
      }
      const sign = whole.decimal.isNegative() ? -1 : 1;
      const fracDec = num.decimal.div(den.decimal).times(sign);
      const dec = whole.decimal.plus(fracDec);
      const rawFracEx = combineExact(num.decimal.div(den.decimal), num.exact, den.exact, exactDiv);
      const signedFracEx = rawFracEx ? (sign < 0 ? exactNeg(rawFracEx) : rawFracEx) : null;
      const exact = combineExact(dec, whole.exact, signedFracEx, exactAdd);
      return createExact(dec, exact);
    }

    if (node.type === 'sqrt') {
      this.consume();
      const rad = evaluateSlot(node.radicand, this.ctx);
      if (rad.decimal.isNegative()) {
        throw new CalcError('Math ERROR', 'Square root of negative number', node.radicand.id);
      }
      const dec = rad.decimal.sqrt();
      const exact = rad.exact ? exactSqrt(rad.exact) : null;
      return createExact(dec, exact);
    }

    if (node.type === 'nthRoot') {
      this.consume();
      const idx = evaluateSlot(node.index, this.ctx);
      const rad = evaluateSlot(node.radicand, this.ctx);
      if (idx.decimal.isZero()) throw new CalcError('Math ERROR', '0th root undefined', node.index.id);
      if (rad.decimal.isNegative()) {
        if (idx.decimal.isInteger() && idx.decimal.abs().mod(2).eq(1)) {
          const dec = rad.decimal.abs().pow(new CalcDecimal(1).div(idx.decimal)).neg();
          return createExact(dec, dec.isInteger() ? exactFromDecimal(dec) : null);
        }
        throw new CalcError('Math ERROR', 'Even root of negative number', node.radicand.id);
      }
      const dec = rad.decimal.pow(new CalcDecimal(1).div(idx.decimal));
      const snap = dec.round();
      const finalDec = dec.minus(snap).abs().lt('1e-13') ? snap : dec;
      return createExact(finalDec, finalDec.isInteger() ? exactFromDecimal(finalDec) : null);
    }

    if (node.type === 'logBase') {
      this.consume();
      const base = evaluateSlot(node.base, this.ctx);
      const arg = evaluateSlot(node.arg, this.ctx);
      if (base.decimal.lte(0) || base.decimal.eq(1) || arg.decimal.lte(0)) {
        throw new CalcError('Math ERROR', 'Logarithm domain error', node.id);
      }
      const dec = arg.decimal.ln().div(base.decimal.ln());
      const snap = dec.round();
      const finalDec = dec.minus(snap).abs().lt('1e-13') ? snap : dec;
      return createExact(finalDec, finalDec.isInteger() ? exactFromDecimal(finalDec) : null);
    }

    if (node.type === 'abs') {
      this.consume();
      const inner = evaluateSlot(node.inner, this.ctx);
      const dec = inner.decimal.abs();
      const ex =
        inner.exact && inner.decimal.isNegative() ? exactNeg(inner.exact) : inner.exact;
      return createExact(dec, ex);
    }

    if (node.type === 'integral') {
      this.consume();
      if (!this.ctx.calculusHooks) {
        throw new CalcError('Syntax ERROR', 'Calculus engine unavailable', node.id);
      }
      const lower = evaluateSlot(node.lower, this.ctx);
      const upper = evaluateSlot(node.upper, this.ctx);
      const dec = this.ctx.calculusHooks.integrate(node.expr, lower.decimal, upper.decimal, this.ctx);
      return createExact(dec, dec.isInteger() ? exactFromDecimal(dec) : null);
    }

    if (node.type === 'derivative') {
      this.consume();
      if (!this.ctx.calculusHooks) {
        throw new CalcError('Syntax ERROR', 'Calculus engine unavailable', node.id);
      }
      const at = evaluateSlot(node.at, this.ctx);
      const dec = this.ctx.calculusHooks.differentiate(node.expr, at.decimal, this.ctx);
      return createExact(dec, dec.isInteger() ? exactFromDecimal(dec) : null);
    }

    if (node.type === 'summation') {
      this.consume();
      if (!this.ctx.calculusHooks) {
        throw new CalcError('Syntax ERROR', 'Calculus engine unavailable', node.id);
      }
      const start = evaluateSlot(node.start, this.ctx);
      const end = evaluateSlot(node.end, this.ctx);
      const dec = this.ctx.calculusHooks.summation(node.expr, start.decimal, end.decimal, this.ctx);
      return createExact(dec, dec.isInteger() ? exactFromDecimal(dec) : null);
    }

    throw new CalcError('Syntax ERROR', 'Unexpected node', node.id);
  }

  private parseNumberLiteral(): EvalResult {
    const startNode = this.peek()!;
    let raw = '';
    let seenDot = false;
    while (!this.isAtEnd()) {
      const n = this.peek()!;
      if (n.type !== 'token') break;
      if (n.kind === 'digit') {
        raw += n.value;
        this.consume();
      } else if (n.kind === 'dot' && !seenDot) {
        seenDot = true;
        raw += '.';
        this.consume();
      } else if (n.kind === 'dot' && seenDot) {
        throw new CalcError('Syntax ERROR', 'Multiple decimal points', n.id);
      } else {
        break;
      }
    }
    if (raw === '.' || raw === '') {
      throw new CalcError('Syntax ERROR', 'Invalid number literal', startNode.id);
    }
    const dec = new CalcDecimal(raw);
    return createExact(dec, exactFromDecimal(dec));
  }

  private parseFuncArgs(minArgs = 1): EvalResult[] {
    const args: EvalResult[] = [];
    if (this.isAtEnd() || this.peekTokenValue() === ')') {
      if (minArgs > 0) throw new CalcError('Syntax ERROR', 'Missing function argument');
      if (this.peekTokenValue() === ')') this.consume();
      return args;
    }
    args.push(this.parseExpression());
    while (this.peekTokenValue() === ',') {
      this.consume();
      args.push(this.parseExpression());
    }
    if (this.peekTokenValue() === ')') this.consume();
    if (args.length < minArgs) throw new CalcError('Syntax ERROR', 'Too few arguments');
    return args;
  }

  private parseFunctionCall(): EvalResult {
    const fnNode = this.consume();
    const fn = fnNode.type === 'token' ? fnNode.value : '';

    // Functions requiring comma-separated args
    if (fn === 'Pol(' || fn === 'Rec(' || fn === 'RanInt#(') {
      const args = this.parseFuncArgs(2);
      if (fn === 'Pol(') {
        const x = args[0].decimal;
        const y = args[1].decimal;
        const r = CalcDecimal.hypot(x, y);
        const theta = snapZero(fromRadians(CalcDecimal.atan2(y, x), this.ctx.angleUnit), '1e-13');
        this.sideEffects.X = r;
        this.sideEffects.Y = theta;
        return { decimal: r, exact: null, isPolar: true, polR: r, polTheta: theta };
      }
      if (fn === 'Rec(') {
        const r = args[0].decimal;
        const theta = args[1].decimal;
        const x = r.times(casioCos(theta, this.ctx.angleUnit));
        const y = r.times(casioSin(theta, this.ctx.angleUnit));
        this.sideEffects.X = x;
        this.sideEffects.Y = y;
        return { decimal: x, exact: null, recX: x, recY: y };
      }
      // RanInt#(a, b)
      const a = args[0].decimal;
      const b = args[1].decimal;
      if (!a.isInteger() || !b.isInteger() || a.gt(b)) {
        throw new CalcError('Math ERROR', 'RanInt# domain error', fnNode.id);
      }
      const lo = a.toNumber();
      const hi = b.toNumber();
      const v = new CalcDecimal(Math.floor(Math.random() * (hi - lo + 1)) + lo);
      return createExact(v, exactFromDecimal(v));
    }

    // Casio allows implicit argument after trig/log functions like `sin 30` or `sin 2X`
    const arg = this.parseFuncArgs(1)[0];
    const x = arg.decimal;

    // STAT Normal distribution helpers
    if (fn === 'P(' || fn === 'Q(' || fn === 'R(') {
      if (!this.ctx.statLookup) throw new CalcError('Syntax ERROR', 'STAT distr outside STAT mode', fnNode.id);
      return createExact(this.ctx.statLookup(fn, x), null);
    }

    switch (fn) {
      case 'sin(': {
        const deg = fromRadians(toRadians(x, this.ctx.angleUnit), 'DEG').toNumber();
        const ex = exactTrig('sin', deg);
        return createExact(casioSin(x, this.ctx.angleUnit), ex);
      }
      case 'cos(': {
        const deg = fromRadians(toRadians(x, this.ctx.angleUnit), 'DEG').toNumber();
        const ex = exactTrig('cos', deg);
        return createExact(casioCos(x, this.ctx.angleUnit), ex);
      }
      case 'tan(': {
        const deg = fromRadians(toRadians(x, this.ctx.angleUnit), 'DEG').toNumber();
        const ex = exactTrig('tan', deg);
        return createExact(casioTan(x, this.ctx.angleUnit), ex);
      }
      case 'sin⁻¹(':
      case 'asin(': {
        if (x.abs().gt(1)) throw new CalcError('Math ERROR', 'asin domain [-1, 1]', fnNode.id);
        const dec = fromRadians(CalcDecimal.asin(x), this.ctx.angleUnit);
        return createExact(dec, exactInverseTrig('asin', x, this.ctx.angleUnit));
      }
      case 'cos⁻¹(':
      case 'acos(': {
        if (x.abs().gt(1)) throw new CalcError('Math ERROR', 'acos domain [-1, 1]', fnNode.id);
        const dec = fromRadians(CalcDecimal.acos(x), this.ctx.angleUnit);
        return createExact(dec, exactInverseTrig('acos', x, this.ctx.angleUnit));
      }
      case 'tan⁻¹(':
      case 'atan(': {
        const dec = fromRadians(CalcDecimal.atan(x), this.ctx.angleUnit);
        return createExact(dec, exactInverseTrig('atan', x, this.ctx.angleUnit));
      }
      case 'sinh(':
        return createExact(CalcDecimal.sinh(x), null);
      case 'cosh(':
        return createExact(CalcDecimal.cosh(x), null);
      case 'tanh(':
        return createExact(CalcDecimal.tanh(x), null);
      case 'sinh⁻¹(':
        return createExact(CalcDecimal.asinh(x), null);
      case 'cosh⁻¹(':
        if (x.lt(1)) throw new CalcError('Math ERROR', 'acosh domain [1, ∞)', fnNode.id);
        return createExact(CalcDecimal.acosh(x), null);
      case 'tanh⁻¹(':
        if (x.abs().gte(1)) throw new CalcError('Math ERROR', 'atanh domain (-1, 1)', fnNode.id);
        return createExact(CalcDecimal.atanh(x), null);
      case 'log(': {
        if (x.lte(0)) throw new CalcError('Math ERROR', 'log domain (0, ∞)', fnNode.id);
        const dec = CalcDecimal.log10(x);
        const snap = dec.round();
        const out = dec.minus(snap).abs().lt('1e-13') ? snap : dec;
        return createExact(out, out.isInteger() ? exactFromDecimal(out) : null);
      }
      case 'ln(': {
        if (x.lte(0)) throw new CalcError('Math ERROR', 'ln domain (0, ∞)', fnNode.id);
        const dec = CalcDecimal.ln(x);
        return createExact(dec, dec.isZero() ? { kind: 'rational', num: 0n, den: 1n } : null);
      }
      case 'Abs(':
        return createExact(x.abs(), arg.exact && x.isNegative() ? exactNeg(arg.exact) : arg.exact);
      case 'Rnd(': {
        const r = x.toSignificantDigits(10, Decimal.ROUND_HALF_UP);
        return createExact(r, exactFromDecimal(r));
      }
      default:
        throw new CalcError('Syntax ERROR', `Unknown function ${fn}`, fnNode.id);
    }
  }
}

/** Convert a plain expression string (from prompt/grid editors) into an evaluable AST Slot. */
export function parsePlainExpressionToSlot(text: string): Slot {
  const s = text.trim();
  if (!s) throw new CalcError('Syntax ERROR', 'Empty expression');

  const parseSegment = (idx: number, stopAtParen: boolean): { nodes: ExprNode[]; nextIdx: number } => {
    const nodes: ExprNode[] = [];
    let i = idx;
    while (i < s.length) {
      const ch = s[i];
      if (ch === ' ' || ch === '\t') {
        i++;
        continue;
      }
      if (stopAtParen && ch === ')') {
        return { nodes, nextIdx: i + 1 };
      }
      if (ch >= '0' && ch <= '9') {
        nodes.push(createToken('digit', ch));
        i++;
        continue;
      }
      if (ch === '.') {
        nodes.push(createToken('dot', '.'));
        i++;
        continue;
      }
      if (ch === 'π') {
        nodes.push(createToken('const', 'π'));
        i++;
        continue;
      }
      if (ch === 'e') {
        // Scientific notation like 1e-3 or 1e−3 vs Euler's constant e (T1-16)
        const prev = i > 0 ? s[i - 1] : '';
        const next = i + 1 < s.length ? s[i + 1] : '';
        if (prev >= '0' && prev <= '9' && (next === '-' || next === '−' || next === '+' || (next >= '0' && next <= '9'))) {
          nodes.push(createToken('exp10', '×10^', '×10'));
        } else {
          nodes.push(createToken('const', 'e'));
        }
        i++;
        continue;
      }
      if (ch === '√') {
        i++;
        if (s[i] === '(') {
          const inner = parseSegment(i + 1, true);
          nodes.push(createSqrt(inner.nodes));
          i = inner.nextIdx;
        } else {
          // Single number/constant/variable (with optional leading sign) immediately after √ (T1-16)
          const radNodes: ExprNode[] = [];
          if (s[i] === '-' || s[i] === '−' || s[i] === '+') {
            radNodes.push(createToken('op', s[i] === '-' ? '−' : s[i]));
            i++;
          }
          if (i < s.length && ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'].includes(s[i])) {
            radNodes.push(createToken('var', s[i]));
            i++;
          } else if (i < s.length && s[i] === 'e') {
            radNodes.push(createToken('const', 'e'));
            i++;
          } else {
            while (i < s.length && ((s[i] >= '0' && s[i] <= '9') || s[i] === '.' || s[i] === 'π')) {
              if (s[i] === 'π') radNodes.push(createToken('const', 'π'));
              else if (s[i] === '.') radNodes.push(createToken('dot', '.'));
              else radNodes.push(createToken('digit', s[i]));
              i++;
            }
          }
          nodes.push(createSqrt(radNodes));
        }
        continue;
      }
      if (s.startsWith('×10^', i)) {
        nodes.push(createToken('exp10', '×10^', '×10'));
        i += 4;
        continue;
      }
      if (s.startsWith('Ran#', i)) {
        nodes.push(createToken('const', 'Ran#'));
        i += 4;
        continue;
      }
      if (s.startsWith('PreAns', i)) {
        nodes.push(createToken('var', 'PreAns'));
        i += 6;
        continue;
      }
      if (s.startsWith('Ans', i)) {
        nodes.push(createToken('var', 'Ans'));
        i += 3;
        continue;
      }
      const funcs = [
        'sinh⁻¹(', 'cosh⁻¹(', 'tanh⁻¹(',
        'sin⁻¹(', 'cos⁻¹(', 'tan⁻¹(',
        'asin(', 'acos(', 'atan(',
        'sinh(', 'cosh(', 'tanh(',
        'sin(', 'cos(', 'tan(',
        'Pol(', 'Rec(',
        'RanInt#(', 'Rnd(',
        'log(', 'ln(', 'Abs(',
      ];
      const matchedFn = funcs.find((fn) => s.startsWith(fn, i));
      if (matchedFn) {
        nodes.push(createToken('func', matchedFn));
        i += matchedFn.length;
        continue;
      }
      if (ch === '+' || ch === '-' || ch === '−' || ch === '*' || ch === '×' || ch === '/' || ch === '÷' || ch === '^') {
        const mapped = ch === '-' ? '−' : ch === '*' ? '×' : ch === '/' ? '÷' : ch;
        nodes.push(createToken('op', mapped));
        i++;
        continue;
      }
      if (ch === '(' || ch === ')' || ch === ',') {
        nodes.push(createToken('punct', ch));
        i++;
        continue;
      }
      if (ch === '!' || ch === '%') {
        nodes.push(createToken('postfix', ch));
        i++;
        continue;
      }
      if (ch === '°') {
        nodes.push(createToken('postfix', 'DMS_SEP', '°'));
        i++;
        continue;
      }
      if (['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'].includes(ch)) {
        nodes.push(createToken('var', ch));
        i++;
        continue;
      }
      throw new CalcError('Syntax ERROR', `Unexpected character '${ch}'`);
    }
    return { nodes, nextIdx: i };
  };

  return createSlot(parseSegment(0, false).nodes);
}
