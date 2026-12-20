import type { AngleUnit, CmplxFormat, DecimalSeparator, DisplayFormat, FractionStyle } from '../../state/persistence';
import type { ExprNode, Slot } from '../ast/types';
import { CalcError } from '../errors';
import { decimalToRational, exactToString } from '../core/exact';
import { CalcDecimal, casioTan, formatDecimal } from '../core/precision';
import { CONST_BY_CODE } from '../../data/constants';

export interface Complex {
  re: number;
  im: number;
}

export interface ComplexEvalResult {
  value: Complex;
  displayFormat: CmplxFormat;
}

export function cClean(z: Complex): Complex {
  // Only snap tiny floating-point noise relative to Casio 1e-99 underflow (T3-18)
  return {
    re: Math.abs(z.re) < 1e-99 ? 0 : z.re,
    im: Math.abs(z.im) < 1e-99 ? 0 : z.im,
  };
}

export function cAdd(a: Complex, b: Complex): Complex {
  return cClean({ re: a.re + b.re, im: a.im + b.im });
}

export function cSub(a: Complex, b: Complex): Complex {
  return cClean({ re: a.re - b.re, im: a.im - b.im });
}

export function cMul(a: Complex, b: Complex): Complex {
  return cClean({
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  });
}

export function cDiv(a: Complex, b: Complex): Complex {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) throw new CalcError('Math ERROR', 'Division by zero');
  return cClean({
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  });
}

export function cAbs(z: Complex): number {
  return Math.hypot(z.re, z.im);
}

export function cArgRad(z: Complex): number {
  if (z.re === 0 && z.im === 0) {
    throw new CalcError('Math ERROR', 'arg(0) is undefined');
  }
  // Treat negative-zero imaginary on negative real axis as +π (T3-19)
  const im = z.im === 0 ? 0 : z.im;
  return Math.atan2(im, z.re);
}

export function angleToRad(val: number, unit: AngleUnit): number {
  if (unit === 'RAD') return val;
  if (unit === 'DEG') return (val * Math.PI) / 180;
  return (val * Math.PI) / 200;
}

export function radToAngle(rad: number, unit: AngleUnit): number {
  if (unit === 'RAD') return rad;
  if (unit === 'DEG') return (rad * 180) / Math.PI;
  return (rad * 200) / Math.PI;
}

export function cArg(z: Complex, unit: AngleUnit): number {
  const a = radToAngle(cArgRad(z), unit);
  return Math.abs(a) < 1e-12 ? 0 : a;
}

export function cConj(z: Complex): Complex {
  return cClean({ re: z.re, im: -z.im });
}

export function cFromPolar(r: number, theta: number, unit: AngleUnit): Complex {
  const rad = angleToRad(theta, unit);
  return cClean({ re: r * Math.cos(rad), im: r * Math.sin(rad) });
}

export function cSqrt(z: Complex): Complex {
  if (z.re === 0 && z.im === 0) return { re: 0, im: 0 };
  const r = cAbs(z);
  const theta = cArgRad(z);
  const sr = Math.sqrt(r);
  return cClean({ re: sr * Math.cos(theta / 2), im: sr * Math.sin(theta / 2) });
}

export function cPow(z: Complex, n: number): Complex {
  if (z.re === 0 && z.im === 0) {
    if (n <= 0) throw new CalcError('Math ERROR', '0 to non-positive power');
    return { re: 0, im: 0 };
  }
  if (Number.isInteger(n) && Math.abs(n) <= 32) {
    let base: Complex = { re: z.re, im: z.im };
    let exp = Math.abs(n);
    let acc: Complex = { re: 1, im: 0 };
    while (exp > 0) {
      if (exp & 1) acc = cMul(acc, base);
      base = cMul(base, base);
      exp >>= 1;
    }
    return n < 0 ? cDiv({ re: 1, im: 0 }, acc) : cClean(acc);
  }
  const r = cAbs(z);
  const theta = cArgRad(z);
  const mag = Math.pow(r, n);
  return cClean({ re: mag * Math.cos(n * theta), im: mag * Math.sin(n * theta) });
}

export function formatComplex(
  z: Complex,
  format: CmplxFormat,
  angleUnit: AngleUnit,
  decimalSep: DecimalSeparator = 'DOT',
  displayFormat: DisplayFormat = 'NORM1',
  fixDigits = 2,
  sciDigits = 5
): string {
  // Snap tiny imaginary/real trig residue (e.g. 1e-16) only when formatting for display
  const raw = cClean(z);
  const mag = Math.max(Math.abs(raw.re), Math.abs(raw.im), 1);
  const clean: Complex = {
    re: Math.abs(raw.re) < 1e-13 * mag ? 0 : raw.re,
    im: Math.abs(raw.im) < 1e-13 * mag ? 0 : raw.im,
  };
  const fmt = (n: number) =>
    formatDecimal(new CalcDecimal(n), {
      format: displayFormat,
      fixDigits,
      sciDigits,
      decimalSep,
    });

  if (format === 'r∠θ') {
    const r = cAbs(clean);
    const th = cArg(clean, angleUnit);
    return `${fmt(r)}∠${fmt(th)}`;
  }

  if (clean.im === 0) return fmt(clean.re);
  const imAbs = Math.abs(clean.im);
  const imUnit = Math.abs(imAbs - 1) < 1e-12 ? 'i' : `${fmt(imAbs)}i`;
  if (clean.re === 0) return clean.im < 0 ? `−${imUnit}` : imUnit;
  const sign = clean.im < 0 ? '−' : '+';
  return `${fmt(clean.re)}${sign}${imUnit}`;
}

/** Exact rational-friendly formatter for S⇔D toggling in CMPLX mode. */
export function formatComplexExact(
  z: Complex,
  format: CmplxFormat,
  angleUnit: AngleUnit,
  fractionStyle: FractionStyle = 'd/c',
  decimalSep: DecimalSeparator = 'DOT'
): string | null {
  const clean = cClean(z);
  const fmtPart = (n: number): string | null => {
    const r = decimalToRational(new CalcDecimal(n), 9999, 1e-11);
    if (r && r.kind === 'rational') return exactToString(r, fractionStyle);
    return null;
  };
  if (format === 'r∠θ') {
    const r = cAbs(clean);
    const th = cArg(clean, angleUnit);
    const rs = fmtPart(r);
    const ts = fmtPart(th);
    if (rs && ts && (rs.includes('/') || ts.includes('/'))) return `${rs}∠${ts}`;
    return null;
  }
  const reS = Math.abs(clean.re) < 1e-12 ? '0' : fmtPart(clean.re);
  const imS = Math.abs(clean.im) < 1e-12 ? '0' : fmtPart(Math.abs(clean.im));
  if (!reS || !imS) return null;
  if (!reS.includes('/') && !imS.includes('/')) return null;
  if (imS === '0') return reS;
  const imUnit = imS === '1' ? 'i' : `${imS}i`;
  if (reS === '0') return clean.im < 0 ? `−${imUnit}` : imUnit;
  return `${reS}${clean.im < 0 ? '−' : '+'}${imUnit}`.replace(/\./g, decimalSep === 'COMMA' ? ',' : '.');
}

export interface ComplexContext {
  angleUnit: AngleUnit;
  defaultFormat: CmplxFormat;
  vars: Record<string, Complex>;
}

/** Evaluate an AST Slot in Mode 2: CMPLX. */
export function evaluateComplexSlot(slot: Slot, ctx: ComplexContext): ComplexEvalResult {
  if (slot.nodes.length === 0) throw new CalcError('Syntax ERROR', 'Empty expression');
  let displayFormat = ctx.defaultFormat;
  let nodes = slot.nodes;

  // Trailing conversion tags: ▶r∠θ or ▶a+bi
  const last = nodes[nodes.length - 1];
  if (last.type === 'token' && (last.value === '▶r∠θ' || last.value === '▶a+bi')) {
    displayFormat = last.value === '▶r∠θ' ? 'r∠θ' : 'a+bi';
    nodes = nodes.slice(0, -1);
    if (nodes.length === 0) throw new CalcError('Syntax ERROR', 'Missing expression before conversion');
  }

  const parser = new ComplexParser(nodes, ctx);
  const value = parser.parseAddSub();
  if (!parser.isAtEnd()) {
    throw new CalcError('Syntax ERROR', 'Unexpected token', parser.peek()?.id);
  }
  if (!Number.isFinite(value.re) || !Number.isFinite(value.im) || Math.abs(value.re) >= 1e100 || Math.abs(value.im) >= 1e100) {
    throw new CalcError('Math ERROR', 'Non-finite or overflow complex result');
  }
  return { value: cClean(value), displayFormat };
}

class ComplexParser {
  private pos = 0;

  constructor(private readonly nodes: ExprNode[], private readonly ctx: ComplexContext) {}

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

  parseAddSub(): Complex {
    let left = this.parseMulDiv();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '+' || v === '−' || v === '-') {
        this.consume();
        const right = this.parseMulDiv();
        left = v === '+' ? cAdd(left, right) : cSub(left, right);
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): Complex {
    let left = this.parseUnary();
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '×' || v === '*' || v === '÷' || v === '/') {
        this.consume();
        const right = this.parseUnary();
        left = v === '×' || v === '*' ? cMul(left, right) : cDiv(left, right);
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): Complex {
    const v = this.peekVal();
    if (v === '−' || v === '-') {
      this.consume();
      const z = this.parseUnary();
      return cClean({ re: -z.re, im: -z.im });
    }
    if (v === '+') {
      this.consume();
      return this.parseUnary();
    }
    return this.parseImplicit();
  }

  private parseImplicit(): Complex {
    let left = this.parsePolar();
    while (!this.isAtEnd()) {
      const n = this.peek()!;
      const canStart =
        (n.type === 'token' &&
          (n.kind === 'const' || n.kind === 'var' || n.kind === 'func' || n.kind === 'digit' || n.kind === 'dot' || n.value === '(')) ||
        n.type === 'sqrt' ||
        n.type === 'fraction' ||
        n.type === 'abs';
      if (!canStart) break;
      const right = this.parsePolar();
      left = cMul(left, right);
    }
    return left;
  }

  private parsePolar(): Complex {
    let left = this.parsePower();
    if (this.peekVal() === '∠') {
      this.consume();
      // Use parseUnary so 2∠−90 and 2∠+90 work cleanly (T3-02)
      const angle = this.parseUnary();
      if (Math.abs(left.im) > 1e-12 || Math.abs(angle.im) > 1e-12) {
        throw new CalcError('Math ERROR', 'Polar operands must be real');
      }
      left = cFromPolar(left.re, angle.re, this.ctx.angleUnit);
    }
    return left;
  }

  private parseExp10Exponent(): number {
    let neg = false;
    while (!this.isAtEnd()) {
      const v = this.peekVal();
      if (v === '−' || v === '-') {
        neg = !neg;
        this.consume();
      } else if (v === '+') {
        this.consume();
      } else break;
    }
    const n = this.peek();
    if (!n) throw new CalcError('Syntax ERROR', 'Missing exponent after ×10^');
    let expVal: Complex;
    if (n.type === 'token' && (n.kind === 'digit' || n.kind === 'dot')) {
      expVal = this.parsePrimary();
    } else if (n.type === 'token' && n.value === '(') {
      this.consume();
      expVal = this.parseAddSub();
      if (this.peekVal() === ')') this.consume();
    } else {
      throw new CalcError('Syntax ERROR', 'Invalid exponent after ×10^', n.id);
    }
    if (Math.abs(expVal.im) > 1e-12) throw new CalcError('Math ERROR', 'Complex exponent not supported');
    return neg ? -expVal.re : expVal.re;
  }

  private parsePower(): Complex {
    let base = this.parsePrimary();
    while (!this.isAtEnd()) {
      const n = this.peek()!;
      if (n.type === 'power') {
        this.consume();
        const exp = evaluateComplexSlot(n.exp, this.ctx).value;
        if (Math.abs(exp.im) > 1e-12) {
          throw new CalcError('Math ERROR', 'Complex exponent not supported');
        }
        base = cPow(base, exp.re);
      } else if (n.type === 'token' && n.value === '^') {
        this.consume();
        const exp = this.parseUnary();
        if (Math.abs(exp.im) > 1e-12) {
          throw new CalcError('Math ERROR', 'Complex exponent not supported');
        }
        base = cPow(base, exp.re);
      } else if (n.type === 'token' && n.kind === 'exp10') {
        // Parse only simple numeric/parenthesized exponent so 2×10^3i = 2000i (T3-03)
        this.consume();
        const exp = this.parseExp10Exponent();
        const scale = Math.pow(10, exp);
        base = cClean({ re: base.re * scale, im: base.im * scale });
      } else {
        break;
      }
    }
    return base;
  }

  private parsePrimary(): Complex {
    if (this.isAtEnd()) throw new CalcError('Syntax ERROR', 'Unexpected end');
    const n = this.peek()!;

    if (n.type === 'token' && (n.kind === 'digit' || n.kind === 'dot')) {
      let raw = '';
      while (!this.isAtEnd()) {
        const t = this.peek()!;
        if (t.type === 'token' && (t.kind === 'digit' || t.kind === 'dot')) {
          raw += t.value;
          this.consume();
        } else {
          break;
        }
      }
      const num = Number(raw);
      if (!Number.isFinite(num)) throw new CalcError('Syntax ERROR', 'Invalid number');
      return { re: num, im: 0 };
    }

    if (n.type === 'token' && n.value === '(') {
      this.consume();
      const inner = this.parseAddSub();
      if (this.peekVal() === ')') this.consume();
      return inner;
    }

    if (n.type === 'token' && n.kind === 'const') {
      this.consume();
      if (n.value === 'i') return { re: 0, im: 1 };
      if (n.value === 'π') return { re: Math.PI, im: 0 };
      if (n.value === 'e') return { re: Math.E, im: 0 };
      if (n.value.startsWith('CONST_')) {
        const c = CONST_BY_CODE[n.value.replace('CONST_', '')];
        if (!c) throw new CalcError('Syntax ERROR', 'Unknown constant', n.id);
        return { re: Number(c.value), im: 0 };
      }
      throw new CalcError('Syntax ERROR', `Unknown constant ${n.value}`, n.id);
    }

    if (n.type === 'token' && n.kind === 'var') {
      this.consume();
      return this.ctx.vars[n.value] ?? { re: 0, im: 0 };
    }

    if (n.type === 'token' && n.kind === 'func') {
      this.consume();
      const arg = this.parseAddSub();
      if (this.peekVal() === ')') this.consume();
      switch (n.value) {
        case 'arg(':
          return { re: cArg(arg, this.ctx.angleUnit), im: 0 };
        case 'Conjg(':
          return cConj(arg);
        case 'Abs(':
          return { re: cAbs(arg), im: 0 };
        default:
          // Real-only trig/log functions allowed for real inputs inside CMPLX
          if (Math.abs(arg.im) > 1e-12) {
            throw new CalcError('Math ERROR', 'Argument must be real in CMPLX', n.id);
          }
          const x = arg.re;
          if (n.value === 'sin(') return { re: Math.sin(angleToRad(x, this.ctx.angleUnit)), im: 0 };
          if (n.value === 'cos(') return { re: Math.cos(angleToRad(x, this.ctx.angleUnit)), im: 0 };
          if (n.value === 'tan(') return { re: casioTan(new CalcDecimal(x), this.ctx.angleUnit).toNumber(), im: 0 };
          if (n.value === 'ln(') return { re: Math.log(x), im: 0 };
          if (n.value === 'log(') return { re: Math.log10(x), im: 0 };
          throw new CalcError('Syntax ERROR', `Unsupported function ${n.value}`, n.id);
      }
    }

    if (n.type === 'fraction') {
      this.consume();
      const num = evaluateComplexSlot(n.num, this.ctx).value;
      const den = evaluateComplexSlot(n.den, this.ctx).value;
      return cDiv(num, den);
    }

    if (n.type === 'sqrt') {
      this.consume();
      const rad = evaluateComplexSlot(n.radicand, this.ctx).value;
      return cSqrt(rad);
    }

    if (n.type === 'abs') {
      this.consume();
      const inner = evaluateComplexSlot(n.inner, this.ctx).value;
      return { re: cAbs(inner), im: 0 };
    }

    throw new CalcError('Syntax ERROR', 'Unsupported syntax in CMPLX', n.id);
  }
}
