import { createSlot, type ExprNode, type Slot } from '../ast/types';
import { evaluateSlot, type EvalContext } from '../core/evaluator';
import { CalcError } from '../errors';

export type VectorName = 'VctA' | 'VctB' | 'VctC' | 'VctAns';

export type Vector = number[]; // length 2 or 3

function clean(x: number): number {
  if (!Number.isFinite(x) || Math.abs(x) >= 1e100) {
    throw new CalcError('Math ERROR', 'Vector overflow (> 1e100)');
  }
  return Math.abs(x) < 1e-12 ? 0 : x;
}

export function createVector(dim: 2 | 3, fill = 0): Vector {
  return Array.from({ length: dim }, () => fill);
}

export function vctAdd(a: Vector, b: Vector): Vector {
  if (a.length !== b.length) throw new CalcError('Dimension ERROR', 'Vector dimension mismatch');
  return a.map((v, i) => clean(v + b[i]));
}

export function vctSub(a: Vector, b: Vector): Vector {
  if (a.length !== b.length) throw new CalcError('Dimension ERROR', 'Vector dimension mismatch');
  return a.map((v, i) => clean(v - b[i]));
}

export function vctScalarMul(s: number, a: Vector): Vector {
  return a.map((v) => clean(s * v));
}

export function vctDot(a: Vector, b: Vector): number {
  if (a.length !== b.length) throw new CalcError('Dimension ERROR', 'Vector dimension mismatch');
  return clean(a.reduce((acc, v, i) => acc + v * b[i], 0));
}

/** Casio VECTOR cross product (supports 3D->3D and 2D->3D with z=0). */
export function vctCross(a: Vector, b: Vector): Vector {
  if (a.length !== b.length) throw new CalcError('Dimension ERROR', 'Vector dimension mismatch');
  const ax = a[0] ?? 0, ay = a[1] ?? 0, az = a[2] ?? 0;
  const bx = b[0] ?? 0, by = b[1] ?? 0, bz = b[2] ?? 0;
  return [
    clean(ay * bz - az * by),
    clean(az * bx - ax * bz),
    clean(ax * by - ay * bx),
  ];
}

export function vctAbs(a: Vector): number {
  return clean(Math.sqrt(a.reduce((acc, v) => acc + v * v, 0)));
}

export type VectorEvalValue =
  | { kind: 'vector'; value: Vector }
  | { kind: 'scalar'; value: number };

/** Evaluate an AST Slot in Mode 8: VECTOR (supports full scalar subexpressions via evalCtx). */
export function evaluateVectorSlot(
  slot: Slot,
  vcts: Record<VectorName, Vector>,
  evalCtx?: EvalContext
): VectorEvalValue {
  if (slot.nodes.length === 0) throw new CalcError('Syntax ERROR', 'Empty expression');
  const parser = new VectorParser(slot.nodes, vcts, evalCtx);
  const res = parser.parseAddSub();
  if (!parser.isAtEnd()) throw new CalcError('Syntax ERROR', 'Unexpected token', parser.peek()?.id);
  return res;
}

class VectorParser {
  private pos = 0;

  constructor(
    private readonly nodes: ExprNode[],
    private readonly vcts: Record<VectorName, Vector>,
    private readonly evalCtx?: EvalContext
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

  parseAddSub(): VectorEvalValue {
    let left = this.parseMulDiv();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '+' || v === '−' || v === '-') {
        this.consume();
        const right = this.parseMulDiv();
        if (left.kind === 'vector' && right.kind === 'vector') {
          left = { kind: 'vector', value: v === '+' ? vctAdd(left.value, right.value) : vctSub(left.value, right.value) };
        } else if (left.kind === 'scalar' && right.kind === 'scalar') {
          left = { kind: 'scalar', value: v === '+' ? left.value + right.value : left.value - right.value };
        } else {
          throw new CalcError('Dimension ERROR', 'Cannot add scalar and vector');
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): VectorEvalValue {
    let left = this.parseUnary();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '×' || v === '*' || v === 'Dot' || v === '÷' || v === '/') {
        this.consume();
        const right = this.parseUnary();
        if (v === 'Dot') {
          if (left.kind !== 'vector' || right.kind !== 'vector') {
            throw new CalcError('Syntax ERROR', 'Dot requires two vectors');
          }
          left = { kind: 'scalar', value: vctDot(left.value, right.value) };
        } else if (v === '×' || v === '*') {
          left = this.multiply(left, right);
        } else {
          if (right.kind !== 'scalar' || right.value === 0) throw new CalcError('Math ERROR', 'Invalid vector division');
          left =
            left.kind === 'vector'
              ? { kind: 'vector', value: vctScalarMul(1 / right.value, left.value) }
              : { kind: 'scalar', value: left.value / right.value };
        }
      } else {
        break;
      }
    }
    return left;
  }

  private multiply(a: VectorEvalValue, b: VectorEvalValue): VectorEvalValue {
    if (a.kind === 'scalar' && b.kind === 'scalar') return { kind: 'scalar', value: a.value * b.value };
    if (a.kind === 'scalar' && b.kind === 'vector') return { kind: 'vector', value: vctScalarMul(a.value, b.value) };
    if (a.kind === 'vector' && b.kind === 'scalar') return { kind: 'vector', value: vctScalarMul(b.value, a.value) };
    if (a.kind === 'vector' && b.kind === 'vector') return { kind: 'vector', value: vctCross(a.value, b.value) };
    throw new CalcError('Syntax ERROR', 'Invalid multiplication');
  }

  private parseUnary(): VectorEvalValue {
    const v = this.peekVal();
    if (v === '−' || v === '-') {
      this.consume();
      const x = this.parseUnary();
      return x.kind === 'vector'
        ? { kind: 'vector', value: vctScalarMul(-1, x.value) }
        : { kind: 'scalar', value: -x.value };
    }
    return this.parseImplicit();
  }

  private parseImplicit(): VectorEvalValue {
    let left = this.parsePower();
    while (!this.isAtEnd()) {
      const n = this.peek()!;
      const canStart =
        (n.type === 'token' &&
          (n.kind === 'vct' || n.kind === 'func' || n.kind === 'const' || n.kind === 'var' || n.value === '(')) ||
        n.type === 'sqrt' ||
        n.type === 'nthRoot' ||
        n.type === 'fraction' ||
        n.type === 'logBase' ||
        n.type === 'abs';
      if (!canStart) break;
      left = this.multiply(left, this.parsePower());
    }
    return left;
  }

  private parsePower(): VectorEvalValue {
    let base = this.parsePrimary();
    while (!this.isAtEnd()) {
      const n = this.peek()!;
      if (n.type === 'power') {
        this.consume();
        const exp = evaluateVectorSlot(n.exp, this.vcts, this.evalCtx);
        if (base.kind !== 'scalar' || exp.kind !== 'scalar') {
          throw new CalcError('Syntax ERROR', 'Vector power unsupported');
        }
        base = { kind: 'scalar', value: clean(Math.pow(base.value, exp.value)) };
      } else if (n.type === 'token' && n.value === '^') {
        this.consume();
        const exp = this.parseUnary();
        if (base.kind !== 'scalar' || exp.kind !== 'scalar') {
          throw new CalcError('Syntax ERROR', 'Vector power unsupported');
        }
        base = { kind: 'scalar', value: clean(Math.pow(base.value, exp.value)) };
      } else if (n.type === 'token' && n.kind === 'exp10') {
        this.consume();
        if (base.kind !== 'scalar') throw new CalcError('Syntax ERROR', '×10^ requires scalar base');
        const neg = this.peekVal() === '−' || this.peekVal() === '-';
        if (neg) this.consume();
        const exp = this.parsePrimary();
        if (exp.kind !== 'scalar') throw new CalcError('Syntax ERROR', '×10^ exponent must be scalar');
        base = { kind: 'scalar', value: clean(base.value * Math.pow(10, neg ? -exp.value : exp.value)) };
      } else {
        break;
      }
    }
    return base;
  }

  private parsePrimary(): VectorEvalValue {
    if (this.isAtEnd()) throw new CalcError('Syntax ERROR', 'Unexpected end');
    const n = this.peek()!;

    if (n.type === 'token' && (n.kind === 'digit' || n.kind === 'dot')) {
      let raw = '';
      while (!this.isAtEnd()) {
        const t = this.peek()!;
        if (t.type === 'token' && (t.kind === 'digit' || t.kind === 'dot')) {
          raw += t.value;
          this.consume();
        } else break;
      }
      const num = Number(raw);
      if (!raw || raw === '.' || !Number.isFinite(num)) {
        throw new CalcError('Syntax ERROR', 'Invalid number literal');
      }
      return { kind: 'scalar', value: num };
    }

    if (n.type === 'token' && n.kind === 'vct') {
      this.consume();
      const vec = this.vcts[n.value as VectorName];
      if (!vec) throw new CalcError('Dimension ERROR', `${n.value} undefined`, n.id);
      return { kind: 'vector', value: vec };
    }

    if (n.type === 'token' && n.value === '(') {
      this.consume();
      const inner = this.parseAddSub();
      if (this.peekVal() === ')') this.consume();
      return inner;
    }

    if (n.type === 'token' && n.kind === 'func') {
      if (n.value === 'Abs(') {
        this.consume();
        const inner = this.parseAddSub();
        if (this.peekVal() === ')') this.consume();
        return inner.kind === 'vector'
          ? { kind: 'scalar', value: vctAbs(inner.value) }
          : { kind: 'scalar', value: Math.abs(inner.value) };
      }
      if (this.evalCtx) {
        const fnNodes: ExprNode[] = [this.consume()];
        let depth = 1;
        while (!this.isAtEnd() && depth > 0) {
          const t = this.peek()!;
          if (t.type === 'token' && (t.kind === 'vct' || t.value === 'Dot')) {
            throw new CalcError('Syntax ERROR', 'Vector inside scalar function', t.id);
          }
          this.consume();
          fnNodes.push(t);
          if (t.type === 'token') {
            if (t.value === '(' || t.kind === 'func') depth++;
            else if (t.value === ')') depth--;
          }
        }
        return { kind: 'scalar', value: clean(evaluateSlot(createSlot(fnNodes), this.evalCtx).decimal.toNumber()) };
      }
      throw new CalcError('Syntax ERROR', `Unsupported function ${n.value}`, n.id);
    }

    if (this.evalCtx && n.type === 'token' && (n.kind === 'const' || n.kind === 'var')) {
      this.consume();
      return { kind: 'scalar', value: evaluateSlot(createSlot([n]), this.evalCtx).decimal.toNumber() };
    }

    if (this.evalCtx && (n.type === 'fraction' || n.type === 'sqrt' || n.type === 'nthRoot' || n.type === 'logBase')) {
      this.consume();
      return { kind: 'scalar', value: evaluateSlot(createSlot([n]), this.evalCtx).decimal.toNumber() };
    }

    if (n.type === 'abs') {
      this.consume();
      const inner = evaluateVectorSlot(n.inner, this.vcts, this.evalCtx);
      return inner.kind === 'vector'
        ? { kind: 'scalar', value: vctAbs(inner.value) }
        : { kind: 'scalar', value: Math.abs(inner.value) };
    }

    throw new CalcError('Syntax ERROR', 'Unsupported token in VECTOR', n.id);
  }
}
