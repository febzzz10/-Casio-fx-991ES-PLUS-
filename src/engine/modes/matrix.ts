import { createSlot, type ExprNode, type Slot } from '../ast/types';
import { evaluateSlot, type EvalContext } from '../core/evaluator';
import { CalcError } from '../errors';

export type MatrixName = 'MatA' | 'MatB' | 'MatC' | 'MatAns';

export interface Matrix {
  rows: number;
  cols: number;
  data: number[][];
}

export function createMatrix(rows: number, cols: number, fill = 0): Matrix {
  if (rows < 1 || rows > 3 || cols < 1 || cols > 3) {
    throw new CalcError('Dimension ERROR', 'Matrix dimensions must be 1–3');
  }
  return {
    rows,
    cols,
    data: Array.from({ length: rows }, () => Array.from({ length: cols }, () => fill)),
  };
}

function clean(x: number): number {
  if (!Number.isFinite(x) || Math.abs(x) >= 1e100) {
    throw new CalcError('Math ERROR', 'Matrix overflow (> 1e100)');
  }
  if (Math.abs(x) < 1e-12) return 0;
  const r = Math.round(x);
  if (Math.abs(x - r) < 1e-12) return r;
  return x;
}

export function matAdd(a: Matrix, b: Matrix): Matrix {
  if (a.rows !== b.rows || a.cols !== b.cols) {
    throw new CalcError('Dimension ERROR', 'Matrix dimensions do not match');
  }
  return {
    rows: a.rows,
    cols: a.cols,
    data: a.data.map((row, r) => row.map((v, c) => clean(v + b.data[r][c]))),
  };
}

export function matSub(a: Matrix, b: Matrix): Matrix {
  if (a.rows !== b.rows || a.cols !== b.cols) {
    throw new CalcError('Dimension ERROR', 'Matrix dimensions do not match');
  }
  return {
    rows: a.rows,
    cols: a.cols,
    data: a.data.map((row, r) => row.map((v, c) => clean(v - b.data[r][c]))),
  };
}

export function matScalarMul(s: number, a: Matrix): Matrix {
  return {
    rows: a.rows,
    cols: a.cols,
    data: a.data.map((row) => row.map((v) => clean(s * v))),
  };
}

export function matMul(a: Matrix, b: Matrix): Matrix {
  if (a.cols !== b.rows) {
    throw new CalcError('Dimension ERROR', 'Incompatible matrix dimensions for multiply');
  }
  const out = createMatrix(a.rows, b.cols);
  for (let r = 0; r < a.rows; r++) {
    for (let c = 0; c < b.cols; c++) {
      let sum = 0;
      for (let k = 0; k < a.cols; k++) {
        sum += a.data[r][k] * b.data[k][c];
      }
      out.data[r][c] = clean(sum);
    }
  }
  return out;
}

export function matTrn(a: Matrix): Matrix {
  const out = createMatrix(a.cols, a.rows);
  for (let r = 0; r < a.rows; r++) {
    for (let c = 0; c < a.cols; c++) {
      out.data[c][r] = a.data[r][c];
    }
  }
  return out;
}

function rawDet(a: Matrix): number {
  if (a.rows !== a.cols) {
    throw new CalcError('Dimension ERROR', 'Determinant requires square matrix');
  }
  const d = a.data;
  if (a.rows === 1) return d[0][0];
  if (a.rows === 2) return d[0][0] * d[1][1] - d[0][1] * d[1][0];
  return (
    d[0][0] * (d[1][1] * d[2][2] - d[1][2] * d[2][1]) -
    d[0][1] * (d[1][0] * d[2][2] - d[1][2] * d[2][0]) +
    d[0][2] * (d[1][0] * d[2][1] - d[1][1] * d[2][0])
  );
}

export function matDet(a: Matrix): number {
  return clean(rawDet(a));
}

export function matInv(a: Matrix): Matrix {
  const det = rawDet(a);
  if (!Number.isFinite(det) || Math.abs(det) >= 1e100) {
    throw new CalcError('Math ERROR', 'Matrix overflow (> 1e100)');
  }
  // Scaled singularity threshold so valid small matrices like 1e-7*I invert cleanly (T4-10)
  const maxEntry = a.data.reduce((m, row) => Math.max(m, ...row.map(Math.abs)), 0);
  const detScale = Math.pow(Math.max(maxEntry, 1e-30), a.rows);
  if (Math.abs(det) <= 1e-12 * detScale) {
    throw new CalcError('Math ERROR', 'Singular matrix');
  }
  const d = a.data;
  if (a.rows === 1) {
    return { rows: 1, cols: 1, data: [[clean(1 / d[0][0])]] };
  }
  if (a.rows === 2) {
    return {
      rows: 2,
      cols: 2,
      data: [
        [clean(d[1][1] / det), clean(-d[0][1] / det)],
        [clean(-d[1][0] / det), clean(d[0][0] / det)],
      ],
    };
  }
  // 3x3 cofactor transpose / det
  const inv = createMatrix(3, 3);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const sub: number[] = [];
      for (let rr = 0; rr < 3; rr++) {
        if (rr === r) continue;
        for (let cc = 0; cc < 3; cc++) {
          if (cc === c) continue;
          sub.push(d[rr][cc]);
        }
      }
      const minor = sub[0] * sub[3] - sub[1] * sub[2];
      const sign = (r + c) % 2 === 0 ? 1 : -1;
      inv.data[c][r] = clean((sign * minor) / det);
    }
  }
  return inv;
}

export function matPow(a: Matrix, p: number): Matrix {
  if (a.rows !== a.cols) throw new CalcError('Dimension ERROR', 'Matrix must be square');
  if (p === -1) return matInv(a);
  if (p === 2) return matMul(a, a);
  if (p === 3) return matMul(matMul(a, a), a);
  throw new CalcError('Math ERROR', 'Unsupported matrix power');
}

export type MatrixEvalValue =
  | { kind: 'matrix'; value: Matrix }
  | { kind: 'scalar'; value: number };

/** Evaluate an AST Slot in Mode 6: MATRIX (supports full scalar subexpressions via evalCtx). */
export function evaluateMatrixSlot(
  slot: Slot,
  mats: Record<MatrixName, Matrix>,
  evalCtx?: EvalContext
): MatrixEvalValue {
  if (slot.nodes.length === 0) throw new CalcError('Syntax ERROR', 'Empty expression');
  const parser = new MatrixParser(slot.nodes, mats, evalCtx);
  const res = parser.parseAddSub();
  if (!parser.isAtEnd()) throw new CalcError('Syntax ERROR', 'Unexpected token', parser.peek()?.id);
  return res;
}

class MatrixParser {
  private pos = 0;

  constructor(
    private readonly nodes: ExprNode[],
    private readonly mats: Record<MatrixName, Matrix>,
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

  parseAddSub(): MatrixEvalValue {
    let left = this.parseMulDiv();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '+' || v === '−' || v === '-') {
        this.consume();
        const right = this.parseMulDiv();
        if (left.kind === 'matrix' && right.kind === 'matrix') {
          left = { kind: 'matrix', value: v === '+' ? matAdd(left.value, right.value) : matSub(left.value, right.value) };
        } else if (left.kind === 'scalar' && right.kind === 'scalar') {
          left = { kind: 'scalar', value: clean(v === '+' ? left.value + right.value : left.value - right.value) };
        } else {
          throw new CalcError('Dimension ERROR', 'Cannot add scalar and matrix');
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): MatrixEvalValue {
    let left = this.parseUnary();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '×' || v === '*' || v === '÷' || v === '/') {
        this.consume();
        const right = this.parseUnary();
        if (v === '×' || v === '*') {
          left = this.multiply(left, right);
        } else {
          if (right.kind !== 'scalar' || right.value === 0) throw new CalcError('Math ERROR', 'Invalid matrix division');
          left =
            left.kind === 'matrix'
              ? { kind: 'matrix', value: matScalarMul(1 / right.value, left.value) }
              : { kind: 'scalar', value: clean(left.value / right.value) };
        }
      } else {
        break;
      }
    }
    return left;
  }

  private multiply(a: MatrixEvalValue, b: MatrixEvalValue): MatrixEvalValue {
    if (a.kind === 'scalar' && b.kind === 'scalar') return { kind: 'scalar', value: clean(a.value * b.value) };
    if (a.kind === 'scalar' && b.kind === 'matrix') return { kind: 'matrix', value: matScalarMul(a.value, b.value) };
    if (a.kind === 'matrix' && b.kind === 'scalar') return { kind: 'matrix', value: matScalarMul(b.value, a.value) };
    if (a.kind === 'matrix' && b.kind === 'matrix') return { kind: 'matrix', value: matMul(a.value, b.value) };
    throw new CalcError('Syntax ERROR', 'Invalid multiplication');
  }

  private parseUnary(): MatrixEvalValue {
    const v = this.peekVal();
    if (v === '−' || v === '-') {
      this.consume();
      const x = this.parseUnary();
      return x.kind === 'matrix'
        ? { kind: 'matrix', value: matScalarMul(-1, x.value) }
        : { kind: 'scalar', value: -x.value };
    }
    return this.parseImplicit();
  }

  private parseImplicit(): MatrixEvalValue {
    let left = this.parsePower();
    while (!this.isAtEnd()) {
      const n = this.peek()!;
      const canStart =
        (n.type === 'token' &&
          (n.kind === 'mat' || n.kind === 'func' || n.kind === 'const' || n.kind === 'var' || n.value === '(')) ||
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

  private parsePower(): MatrixEvalValue {
    let base = this.parsePrimary();
    while (!this.isAtEnd()) {
      const n = this.peek()!;
      if (n.type === 'power') {
        this.consume();
        const exp = evaluateMatrixSlot(n.exp, this.mats, this.evalCtx);
        if (exp.kind !== 'scalar') throw new CalcError('Syntax ERROR', 'Exponent must be scalar');
        base =
          base.kind === 'matrix'
            ? { kind: 'matrix', value: matPow(base.value, exp.value) }
            : { kind: 'scalar', value: clean(Math.pow(base.value, exp.value)) };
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

  private parsePrimary(): MatrixEvalValue {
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

    if (n.type === 'token' && n.kind === 'mat') {
      this.consume();
      const m = this.mats[n.value as MatrixName];
      if (!m) throw new CalcError('Dimension ERROR', `${n.value} undefined`, n.id);
      return { kind: 'matrix', value: m };
    }

    if (n.type === 'token' && n.value === '(') {
      this.consume();
      const inner = this.parseAddSub();
      if (this.peekVal() === ')') this.consume();
      return inner;
    }

    if (n.type === 'token' && n.kind === 'func') {
      if (n.value === 'det(' || n.value === 'Det(' || n.value === 'Abs(' || n.value === 'Trn(') {
        this.consume();
        const inner = this.parseAddSub();
        if (this.peekVal() === ')') this.consume();
        if (n.value === 'Trn(') {
          if (inner.kind !== 'matrix') throw new CalcError('Dimension ERROR', 'Trn requires matrix', n.id);
          return { kind: 'matrix', value: matTrn(inner.value) };
        }
        if (inner.kind === 'matrix') return { kind: 'scalar', value: matDet(inner.value) };
        return { kind: 'scalar', value: Math.abs(inner.value) };
      }
      // Scalar math function (sin, cos, tan, log, ln, etc.) using full evaluator (T4-02)
      if (this.evalCtx) {
        const fnNodes: ExprNode[] = [this.consume()];
        let depth = 1;
        while (!this.isAtEnd() && depth > 0) {
          const t = this.peek()!;
          if (t.type === 'token' && t.kind === 'mat') {
            throw new CalcError('Syntax ERROR', 'Matrix inside scalar function', t.id);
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
      const inner = evaluateMatrixSlot(n.inner, this.mats, this.evalCtx);
      return inner.kind === 'matrix'
        ? { kind: 'scalar', value: matDet(inner.value) }
        : { kind: 'scalar', value: Math.abs(inner.value) };
    }

    throw new CalcError('Syntax ERROR', 'Unsupported token in MATRIX', n.id);
  }
}
