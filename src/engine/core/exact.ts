import Decimal from 'decimal.js';
import type { AngleUnit, FractionStyle } from '../../state/persistence';
import {
  createFraction,
  createMixedFraction,
  createSlot,
  createSqrt,
  createToken,
  type ExprNode,
  type Slot,
} from '../ast/types';
import { CalcDecimal, PI_DEC } from './precision';

const MAX_DEN = 9999n;
const MAX_BIG = 1_000_000_000_000n;

export type ExactValue =
  | { kind: 'rational'; num: bigint; den: bigint }
  | {
      kind: 'surd';
      a: bigint;
      b: bigint;
      r1: bigint;
      c: bigint;
      r2: bigint;
      den: bigint;
      extra?: Array<{ coeff: bigint; rad: bigint }>;
    } // (a + b√r1 + c√r2 + Σ coeff√rad) / den
  | { kind: 'pi'; num: bigint; den: bigint; offsetNum?: bigint; offsetDen?: bigint } // (num / den) * π + (offsetNum / offsetDen)
  | { kind: 'decimal'; value: Decimal };

function makePi(num: bigint, den: bigint, offsetNum = 0n, offsetDen = 1n): ExactValue | null {
  const rp = reduceRational(num, den);
  const ro = reduceRational(offsetNum, offsetDen);
  if (rp.kind !== 'rational' || ro.kind !== 'rational') return null;
  if (rp.num === 0n) return ro;
  if (ro.num === 0n) return { kind: 'pi', num: rp.num, den: rp.den };
  return { kind: 'pi', num: rp.num, den: rp.den, offsetNum: ro.num, offsetDen: ro.den };
}

export function gcdBig(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export function absBig(a: bigint): bigint {
  return a < 0n ? -a : a;
}

export function reduceRational(num: bigint, den: bigint): ExactValue {
  if (den === 0n) return { kind: 'decimal', value: new CalcDecimal(NaN) };
  if (num === 0n) return { kind: 'rational', num: 0n, den: 1n };
  let n = num;
  let d = den;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcdBig(n, d);
  n /= g;
  d /= g;
  if (absBig(n) > MAX_BIG || d > MAX_DEN) {
    return { kind: 'decimal', value: new CalcDecimal(n.toString()).div(d.toString()) };
  }
  return { kind: 'rational', num: n, den: d };
}

/** Split n into k² * s where s is square-free (for reasonable n). */
/** Exact integer square root for BigInt n >= 0. */
function isqrtBig(n: bigint): bigint {
  if (n < 2n) return n;
  let x0 = n;
  let x1 = (x0 + 1n) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + n / x0) >> 1n;
  }
  return x0;
}

/** Split n into k² * s where s is square-free (always simplifies exact perfect squares even > 1e7, T1-23). */
export function simplifySqrtInt(n: bigint): { k: bigint; s: bigint } | null {
  if (n < 0n) return null;
  if (n === 0n) return { k: 0n, s: 1n };
  const root = isqrtBig(n);
  if (root * root === n) return { k: root, s: 1n };
  if (n > 10_000_000n) return null;
  let k = 1n;
  let s = n;
  let p = 2n;
  while (p * p <= s) {
    while (s % (p * p) === 0n) {
      s /= p * p;
      k *= p;
    }
    p = p === 2n ? 3n : p + 2n;
    if (p > 3165n) break;
  }
  return { k, s };
}

export function makeSurd(a: bigint, b: bigint, r1: bigint, c: bigint, r2: bigint, den: bigint): ExactValue {
  if (den === 0n) return { kind: 'decimal', value: new CalcDecimal(NaN) };
  let aa = a;
  let bb = b;
  let rr1 = r1;
  let cc = c;
  let rr2 = r2;
  let dd = den;

  if (dd < 0n) {
    aa = -aa;
    bb = -bb;
    cc = -cc;
    dd = -dd;
  }

  // Simplify radicals
  if (bb !== 0n && rr1 > 0n) {
    const sp = simplifySqrtInt(rr1);
    if (sp) {
      bb *= sp.k;
      rr1 = sp.s;
      if (rr1 === 1n) {
        aa += bb;
        bb = 0n;
        rr1 = 0n;
      }
    }
  } else {
    bb = 0n;
    rr1 = 0n;
  }

  if (cc !== 0n && rr2 > 0n) {
    const sp = simplifySqrtInt(rr2);
    if (sp) {
      cc *= sp.k;
      rr2 = sp.s;
      if (rr2 === 1n) {
        aa += cc;
        cc = 0n;
        rr2 = 0n;
      }
    }
  } else {
    cc = 0n;
    rr2 = 0n;
  }

  // Merge like radicals
  if (bb !== 0n && cc !== 0n && rr1 === rr2) {
    bb += cc;
    cc = 0n;
    rr2 = 0n;
  }

  if (bb === 0n && cc !== 0n) {
    bb = cc;
    rr1 = rr2;
    cc = 0n;
    rr2 = 0n;
  }

  if (bb === 0n && cc === 0n) {
    return reduceRational(aa, dd);
  }

  const g = gcdBig(gcdBig(absBig(aa), absBig(bb)), gcdBig(absBig(cc), dd));
  aa /= g;
  bb /= g;
  cc /= g;
  dd /= g;

  if (dd > MAX_DEN || absBig(aa) > MAX_BIG || absBig(bb) > MAX_BIG || absBig(cc) > MAX_BIG) {
    return { kind: 'decimal', value: exactToDecimal({ kind: 'surd', a: aa, b: bb, r1: rr1, c: cc, r2: rr2, den: dd }) };
  }
  return { kind: 'surd', a: aa, b: bb, r1: rr1, c: cc, r2: rr2, den: dd };
}

export function exactFromDecimal(dec: Decimal): ExactValue {
  if (!dec.isFinite()) return { kind: 'decimal', value: dec };
  if (dec.isZero()) return { kind: 'rational', num: 0n, den: 1n };
  if (dec.isInteger() && dec.abs().lte(MAX_BIG.toString())) {
    return { kind: 'rational', num: BigInt(dec.toFixed(0)), den: 1n };
  }
  // Exact terminating decimal with small denominator? Try decimal string expansion up to 6 places
  const str = dec.toFixed();
  if (!str.includes('e') && !str.includes('E') && str.includes('.')) {
    const [, frac] = str.split('.');
    if (frac && frac.length <= 6) {
      const den = 10n ** BigInt(frac.length);
      const num = BigInt(str.replace('.', ''));
      const reduced = reduceRational(num, den);
      if (reduced.kind === 'rational') return reduced;
    }
  }
  return { kind: 'decimal', value: dec };
}

/** Recognize a Decimal as a simple rational p/q (max den 9999) via continued fractions. */
export function decimalToRational(dec: Decimal, maxDen = 9999, tol = 1e-12): ExactValue | null {
  if (!dec.isFinite() || dec.abs().gt('1e9')) return null;
  const x0 = dec.toNumber();
  const sign = x0 < 0 ? -1 : 1;
  let x = Math.abs(x0);
  let h1 = 1;
  let h2 = 0;
  let k1 = 0;
  let k2 = 1;
  let b = x;
  for (let i = 0; i < 24; i++) {
    const a = Math.floor(b);
    const h = a * h1 + h2;
    const k = a * k1 + k2;
    if (k > maxDen) break;
    h2 = h1;
    h1 = h;
    k2 = k1;
    k1 = k;
    if (Math.abs(x - h1 / k1) <= tol * Math.max(1, x)) {
      const res = reduceRational(BigInt(sign * h1), BigInt(k1));
      return res.kind === 'rational' ? res : null;
    }
    const rem = b - a;
    if (rem < 1e-14) break;
    b = 1 / rem;
  }
  return null;
}

export function exactToDecimal(ex: ExactValue): Decimal {
  switch (ex.kind) {
    case 'rational':
      return new CalcDecimal(ex.num.toString()).div(ex.den.toString());
    case 'pi': {
      const piPart = new CalcDecimal(ex.num.toString()).div(ex.den.toString()).times(PI_DEC);
      if (ex.offsetNum && ex.offsetNum !== 0n && ex.offsetDen) {
        return piPart.plus(new CalcDecimal(ex.offsetNum.toString()).div(ex.offsetDen.toString()));
      }
      return piPart;
    }
    case 'surd': {
      let sum = new CalcDecimal(ex.a.toString());
      if (ex.b !== 0n && ex.r1 > 0n) {
        sum = sum.plus(new CalcDecimal(ex.b.toString()).times(new CalcDecimal(ex.r1.toString()).sqrt()));
      }
      if (ex.c !== 0n && ex.r2 > 0n) {
        sum = sum.plus(new CalcDecimal(ex.c.toString()).times(new CalcDecimal(ex.r2.toString()).sqrt()));
      }
      if (ex.extra) {
        for (const t of ex.extra) {
          if (t.coeff !== 0n && t.rad > 0n) {
            sum = sum.plus(new CalcDecimal(t.coeff.toString()).times(new CalcDecimal(t.rad.toString()).sqrt()));
          }
        }
      }
      return sum.div(ex.den.toString());
    }
    case 'decimal':
      return ex.value;
  }
}

export function exactNeg(x: ExactValue): ExactValue {
  switch (x.kind) {
    case 'rational':
      return { kind: 'rational', num: -x.num, den: x.den };
    case 'pi':
      return {
        kind: 'pi',
        num: -x.num,
        den: x.den,
        ...(x.offsetNum && x.offsetNum !== 0n && x.offsetDen
          ? { offsetNum: -x.offsetNum, offsetDen: x.offsetDen }
          : {}),
      };
    case 'surd':
      return {
        ...x,
        a: -x.a,
        b: -x.b,
        c: -x.c,
        ...(x.extra ? { extra: x.extra.map((t) => ({ coeff: -t.coeff, rad: t.rad })) } : {}),
      };
    case 'decimal':
      return { kind: 'decimal', value: x.value.neg() };
  }
}

export function exactAdd(x: ExactValue, y: ExactValue): ExactValue | null {
  if (x.kind === 'rational' && y.kind === 'rational') {
    const r = reduceRational(x.num * y.den + y.num * x.den, x.den * y.den);
    return r.kind === 'rational' ? r : null;
  }
  if (x.kind === 'pi' && y.kind === 'pi') {
    const pNum = x.num * y.den + y.num * x.den;
    const pDen = x.den * y.den;
    const xoN = x.offsetNum ?? 0n;
    const xoD = x.offsetDen ?? 1n;
    const yoN = y.offsetNum ?? 0n;
    const yoD = y.offsetDen ?? 1n;
    return makePi(pNum, pDen, xoN * yoD + yoN * xoD, xoD * yoD);
  }
  if (x.kind === 'pi' && y.kind === 'rational') {
    const xoN = x.offsetNum ?? 0n;
    const xoD = x.offsetDen ?? 1n;
    return makePi(x.num, x.den, xoN * y.den + y.num * xoD, xoD * y.den);
  }
  if (x.kind === 'rational' && y.kind === 'pi') return exactAdd(y, x);
  if (x.kind === 'rational' && x.num === 0n) return y;
  if (y.kind === 'rational' && y.num === 0n) return x;
  if (x.kind === 'surd' && y.kind === 'rational') {
    if (x.extra && x.extra.length > 0) return null; // Never silently drop extra terms (T1-05)
    const r = makeSurd(x.a * y.den + y.num * x.den, x.b * y.den, x.r1, x.c * y.den, x.r2, x.den * y.den);
    return r.kind === 'decimal' ? null : r;
  }
  if (x.kind === 'rational' && y.kind === 'surd') return exactAdd(y, x);
  if (x.kind === 'surd' && y.kind === 'surd' && x.c === 0n && y.c === 0n && !x.extra && !y.extra) {
    const r = makeSurd(
      x.a * y.den + y.a * x.den,
      x.b * y.den,
      x.r1,
      y.b * x.den,
      y.r1,
      x.den * y.den
    );
    return r.kind === 'decimal' ? null : r;
  }
  return null;
}

export function exactMul(x: ExactValue, y: ExactValue): ExactValue | null {
  if (x.kind === 'rational' && x.num === 0n) return { kind: 'rational', num: 0n, den: 1n };
  if (y.kind === 'rational' && y.num === 0n) return { kind: 'rational', num: 0n, den: 1n };
  if (x.kind === 'rational' && y.kind === 'rational') {
    const r = reduceRational(x.num * y.num, x.den * y.den);
    return r.kind === 'rational' ? r : null;
  }
  if (x.kind === 'rational' && y.kind === 'pi') {
    const yoN = y.offsetNum ?? 0n;
    const yoD = y.offsetDen ?? 1n;
    return makePi(x.num * y.num, x.den * y.den, x.num * yoN, x.den * yoD);
  }
  if (x.kind === 'pi' && y.kind === 'rational') return exactMul(y, x);
  if (x.kind === 'rational' && y.kind === 'surd') {
    if (y.extra && y.extra.length > 0) {
      // Normalize denominator sign & enforce MAX_BIG / MAX_DEN caps (T1-04)
      let den = x.den * y.den;
      let a = x.num * y.a;
      let b = x.num * y.b;
      let c = x.num * y.c;
      let extra = y.extra.map((t) => ({ rad: t.rad, coeff: x.num * t.coeff }));
      if (den < 0n) {
        den = -den;
        a = -a;
        b = -b;
        c = -c;
        extra = extra.map((t) => ({ rad: t.rad, coeff: -t.coeff }));
      }
      const g = extra.reduce(
        (acc, t) => gcdBig(acc, absBig(t.coeff)),
        gcdBig(gcdBig(absBig(a), absBig(b)), gcdBig(absBig(c), den))
      );
      const finalDen = den / g;
      const fa = a / g;
      const fb = b / g;
      const fc = c / g;
      const fExtra = extra.map((t) => ({ rad: t.rad, coeff: t.coeff / g }));
      if (
        finalDen > MAX_DEN ||
        absBig(fa) > MAX_BIG ||
        absBig(fb) > MAX_BIG ||
        absBig(fc) > MAX_BIG ||
        fExtra.some((t) => absBig(t.coeff) > MAX_BIG)
      ) {
        return null;
      }
      return {
        kind: 'surd',
        a: fa,
        b: fb,
        r1: y.r1,
        c: fc,
        r2: y.r2,
        den: finalDen,
        extra: fExtra,
      };
    }
    const r = makeSurd(x.num * y.a, x.num * y.b, y.r1, x.num * y.c, y.r2, x.den * y.den);
    return r.kind === 'decimal' ? null : r;
  }
  if (x.kind === 'surd' && y.kind === 'rational') return exactMul(y, x);
  // Handle (b1√r1 + c1√r2) * (b2√r1 + c2√r2) like (√3+√2)(√3−√2) = 1 (T1-24)
  if (
    x.kind === 'surd' && y.kind === 'surd' &&
    !x.extra && !y.extra &&
    x.a === 0n && y.a === 0n && x.c !== 0n && y.c !== 0n &&
    ((x.r1 === y.r1 && x.r2 === y.r2) || (x.r1 === y.r2 && x.r2 === y.r1))
  ) {
    const yb = x.r1 === y.r1 ? y.b : y.c;
    const yc = x.r1 === y.r1 ? y.c : y.b;
    const rat = x.b * yb * x.r1 + x.c * yc * x.r2;
    const cross = x.b * yc + x.c * yb;
    const r = makeSurd(rat, cross, x.r1 * x.r2, 0n, 0n, x.den * y.den);
    return r.kind === 'decimal' ? null : r;
  }
  if (x.kind === 'surd' && y.kind === 'surd' && x.c === 0n && y.c === 0n && !x.extra && !y.extra) {
    // Binomial surd multiplication:
    // (a1 + b1√r1)/d1 * (a2 + b2√r2)/d2
    const den = x.den * y.den;
    if (x.r1 === y.r1) {
      const a = x.a * y.a + x.b * y.b * x.r1;
      const b = x.a * y.b + x.b * y.a;
      const r = makeSurd(a, b, x.r1, 0n, 0n, den);
      return r.kind === 'decimal' ? null : r;
    }
    if (x.a === 0n) {
      const r = makeSurd(0n, x.b * y.a, x.r1, x.b * y.b, x.r1 * y.r1, den);
      return r.kind === 'decimal' ? null : r;
    }
    if (y.a === 0n) {
      const r = makeSurd(0n, x.a * y.b, y.r1, x.b * y.b, x.r1 * y.r1, den);
      return r.kind === 'decimal' ? null : r;
    }
    // General 4-term expansion: a1*a2 + a1*b2√r2 + b1*a2√r1 + b1*b2√(r1*r2)
    const aTerm = x.a * y.a;
    const tList: Array<{ coeff: bigint; rad: bigint }> = [
      { coeff: x.b * y.a, rad: x.r1 },
      { coeff: x.a * y.b, rad: y.r1 },
      { coeff: x.b * y.b, rad: x.r1 * y.r1 },
    ];
    let ratSum = aTerm;
    const merged = new Map<bigint, bigint>();
    for (const t of tList) {
      if (t.coeff === 0n) continue;
      const sp = simplifySqrtInt(t.rad);
      if (!sp) return null;
      const c2 = t.coeff * sp.k;
      if (sp.s === 1n) ratSum += c2;
      else merged.set(sp.s, (merged.get(sp.s) ?? 0n) + c2);
    }
    const entries = [...merged.entries()].filter(([, coeff]) => coeff !== 0n).sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0));
    if (entries.length === 0) {
      const r = reduceRational(ratSum, den);
      return r.kind === 'rational' ? r : null;
    }
    const g = entries.reduce((acc, [, coeff]) => gcdBig(acc, absBig(coeff)), gcdBig(absBig(ratSum), den));
    const finalDen = den / g;
    if (finalDen > MAX_DEN) return null;
    const b1 = entries[0];
    const c1 = entries[1];
    const extra = entries.slice(2).map(([rad, coeff]) => ({ rad, coeff: coeff / g }));
    return {
      kind: 'surd',
      a: ratSum / g,
      b: b1[1] / g,
      r1: b1[0],
      c: c1 ? c1[1] / g : 0n,
      r2: c1 ? c1[0] : 0n,
      den: finalDen,
      ...(extra.length > 0 ? { extra } : {}),
    };
  }
  return null;
}

export function exactDiv(x: ExactValue, y: ExactValue): ExactValue | null {
  if (y.kind === 'rational' && y.num === 0n) return null;
  if (y.kind === 'rational') {
    return exactMul(x, { kind: 'rational', num: y.den, den: y.num });
  }
  if (x.kind === 'pi' && y.kind === 'pi') {
    const xo = x.offsetNum ?? 0n;
    const yo = y.offsetNum ?? 0n;
    if (xo === 0n && yo === 0n) {
      const r = reduceRational(x.num * y.den, x.den * y.num);
      return r.kind === 'rational' ? r : null;
    }
  }
  if (
    y.kind === 'surd' && y.a === 0n && y.c !== 0n && !y.extra &&
    (x.kind === 'rational' || (x.kind === 'surd' && !x.extra))
  ) {
    // Rational or 2-radical surd divided by (b√r1 + c√r2)/d via conjugate (b√r1 - c√r2) (T1-24)
    const norm = y.b * y.b * y.r1 - y.c * y.c * y.r2;
    if (norm === 0n) return null;
    const conj = makeSurd(0n, y.b * y.den, y.r1, -y.c * y.den, y.r2, norm);
    if (conj.kind === 'decimal') return null;
    return exactMul(x, conj);
  }
  if (y.kind === 'surd' && y.c === 0n && !y.extra) {
    if (y.a === 0n) {
      // Single radical denominator: (p/q) or surd divided by (b√r / d)
      if (x.kind === 'rational') {
        const r = makeSurd(0n, x.num * y.den, y.r1, 0n, 0n, x.den * y.b * y.r1);
        return r.kind === 'decimal' ? null : r;
      }
      if (x.kind === 'surd' && x.c === 0n && !x.extra) {
        const r = makeSurd(x.b * y.den * y.r1, x.a * y.den, y.r1, 0n, 0n, x.den * y.b * y.r1);
        if (x.a === 0n) {
          const r2 = makeSurd(0n, x.b * y.den, x.r1 * y.r1, 0n, 0n, x.den * y.b * y.r1);
          return r2.kind === 'decimal' ? null : r2;
        }
        if (x.r1 === y.r1) {
          return r.kind === 'decimal' ? null : r;
        }
        const r3 = makeSurd(0n, x.a * y.den, y.r1, x.b * y.den, x.r1 * y.r1, x.den * y.b * y.r1);
        return r3.kind === 'decimal' ? null : r3;
      }
    } else {
      // Binomial surd denominator rationalization: multiply by conjugate (a - b√r)
      // denom = (a² - b² * r)
      const norm = y.a * y.a - y.b * y.b * y.r1;
      if (norm === 0n) return null;
      const conj = makeSurd(y.a * y.den, -y.b * y.den, y.r1, 0n, 0n, norm);
      if (conj.kind === 'decimal') return null;
      return exactMul(x, conj);
    }
  }
  return null;
}

export function exactSqrt(x: ExactValue): ExactValue | null {
  if (x.kind === 'rational' && x.num >= 0n) {
    if (x.num === 0n) return { kind: 'rational', num: 0n, den: 1n };
    // √(n/d) = √(n*d) / d
    const r = makeSurd(0n, 1n, x.num * x.den, 0n, 0n, x.den);
    return r.kind === 'decimal' ? null : r;
  }
  return null;
}

/** Exact trig table for all multiples of 15° (π/12 rad). */
export function exactTrig(
  fn: 'sin' | 'cos' | 'tan',
  angleDeg: number
): ExactValue | null {
  const norm = ((angleDeg % 360) + 360) % 360;
  // Snap only exact multiples of 15 degrees
  const nearest = Math.round(norm / 15) * 15;
  if (Math.abs(norm - nearest) > 1e-10) return null;
  const k = ((nearest / 15) % 24 + 24) % 24;

  if (fn === 'sin') {
    const q = Math.floor(k / 6); // 0..3
    const rem = k % 6;
    const idx = q === 0 ? rem : q === 1 ? 6 - rem : q === 2 ? rem : 6 - rem;
    const sign = q >= 2 ? -1n : 1n;
    return sinFirstQuad(idx, sign);
  }
  if (fn === 'cos') {
    return exactTrig('sin', nearest + 90);
  }
  // tan
  const s = exactTrig('sin', nearest);
  const c = exactTrig('cos', nearest);
  if (!s || !c) return null;
  if (c.kind === 'rational' && c.num === 0n) return null;
  if (s.kind === 'rational' && s.num === 0n) return { kind: 'rational', num: 0n, den: 1n };
  const idx = k % 12;
  switch (idx) {
    case 0: return { kind: 'rational', num: 0n, den: 1n };
    case 1: return makeSurd(2n, -1n, 3n, 0n, 0n, 1n); // 15° = 2-√3
    case 2: return makeSurd(0n, 1n, 3n, 0n, 0n, 3n); // 30° = √3/3
    case 3: return { kind: 'rational', num: 1n, den: 1n }; // 45°
    case 4: return makeSurd(0n, 1n, 3n, 0n, 0n, 1n); // 60° = √3
    case 5: return makeSurd(2n, 1n, 3n, 0n, 0n, 1n); // 75° = 2+√3
    case 7: return makeSurd(-2n, -1n, 3n, 0n, 0n, 1n); // 105° = -2-√3
    case 8: return makeSurd(0n, -1n, 3n, 0n, 0n, 1n); // 120° = -√3
    case 9: return { kind: 'rational', num: -1n, den: 1n }; // 135°
    case 10: return makeSurd(0n, -1n, 3n, 0n, 0n, 3n); // 150° = -√3/3
    case 11: return makeSurd(-2n, 1n, 3n, 0n, 0n, 1n); // 165° = -2+√3
    default: return null;
  }
}

function sinFirstQuad(idx: number, sign: bigint): ExactValue {
  switch (idx) {
    case 0: return { kind: 'rational', num: 0n, den: 1n };
    case 1: return makeSurd(0n, sign, 6n, -sign, 2n, 4n); // (√6 - √2)/4
    case 2: return { kind: 'rational', num: sign, den: 2n }; // 1/2
    case 3: return makeSurd(0n, sign, 2n, 0n, 0n, 2n); // √2/2
    case 4: return makeSurd(0n, sign, 3n, 0n, 0n, 2n); // √3/2
    case 5: return makeSurd(0n, sign, 6n, sign, 2n, 4n); // (√6 + √2)/4
    case 6: return { kind: 'rational', num: sign, den: 1n }; // 1
    default: return { kind: 'rational', num: 0n, den: 1n };
  }
}

/** Exact inverse trig in Rad/Deg/Gra for standard exact inputs. */
export function exactInverseTrig(
  fn: 'asin' | 'acos' | 'atan',
  dec: Decimal,
  unit: AngleUnit
): ExactValue | null {
  const x = dec.toNumber();
  const s3_2 = Math.sqrt(3) / 2;
  const s2_2 = Math.SQRT1_2;
  const s3_3 = Math.sqrt(3) / 3;
  const s3 = Math.sqrt(3);

  let deg: number | null = null;
  if (fn === 'asin') {
    if (Math.abs(x) < 1e-13) deg = 0;
    else if (Math.abs(x - 0.5) < 1e-12) deg = 30;
    else if (Math.abs(x + 0.5) < 1e-12) deg = -30;
    else if (Math.abs(x - s2_2) < 1e-12) deg = 45;
    else if (Math.abs(x + s2_2) < 1e-12) deg = -45;
    else if (Math.abs(x - s3_2) < 1e-12) deg = 60;
    else if (Math.abs(x + s3_2) < 1e-12) deg = -60;
    else if (Math.abs(x - 1) < 1e-12) deg = 90;
    else if (Math.abs(x + 1) < 1e-12) deg = -90;
  } else if (fn === 'acos') {
    if (Math.abs(x - 1) < 1e-12) deg = 0;
    else if (Math.abs(x - s3_2) < 1e-12) deg = 30;
    else if (Math.abs(x - s2_2) < 1e-12) deg = 45;
    else if (Math.abs(x - 0.5) < 1e-12) deg = 60;
    else if (Math.abs(x) < 1e-13) deg = 90;
    else if (Math.abs(x + 0.5) < 1e-12) deg = 120;
    else if (Math.abs(x + s2_2) < 1e-12) deg = 135;
    else if (Math.abs(x + s3_2) < 1e-12) deg = 150;
    else if (Math.abs(x + 1) < 1e-12) deg = 180;
  } else {
    if (Math.abs(x) < 1e-13) deg = 0;
    else if (Math.abs(x - s3_3) < 1e-12) deg = 30;
    else if (Math.abs(x + s3_3) < 1e-12) deg = -30;
    else if (Math.abs(x - 1) < 1e-12) deg = 45;
    else if (Math.abs(x + 1) < 1e-12) deg = -45;
    else if (Math.abs(x - s3) < 1e-12) deg = 60;
    else if (Math.abs(x + s3) < 1e-12) deg = -60;
  }

  if (deg === null) return null;
  if (unit === 'DEG') return { kind: 'rational', num: BigInt(deg), den: 1n };
  if (unit === 'GRA') return reduceRational(BigInt(deg) * 10n, 9n);
  // RAD: deg * π / 180
  if (deg === 0) return { kind: 'rational', num: 0n, den: 1n };
  const r = reduceRational(BigInt(deg), 180n);
  return r.kind === 'rational' ? { kind: 'pi', num: r.num, den: r.den } : null;
}

/** Check if an ExactValue is distinct from a plain integer / decimal (meaning S⇔D can toggle). */
export function hasExactForm(ex: ExactValue | null): boolean {
  if (!ex) return false;
  if (ex.kind === 'decimal') return false;
  if (ex.kind === 'rational' && ex.den === 1n) return false;
  if (ex.kind === 'pi' && ex.num === 0n) {
    const oN = ex.offsetNum ?? 0n;
    const oD = ex.offsetDen ?? 1n;
    return oN !== 0n && oD !== 1n;
  }
  return true;
}

function tokensForText(s: string): ExprNode[] {
  const out: ExprNode[] = [];
  for (const ch of s) {
    if (ch === '-') out.push(createToken('op', '−'));
    else out.push(createToken('digit', ch));
  }
  return out;
}

function surdNumeratorNodes(a: bigint, b: bigint, r1: bigint, c: bigint, r2: bigint): ExprNode[] {
  const nodes: ExprNode[] = [];
  let hasTerm = false;

  if (a !== 0n) {
    nodes.push(...tokensForText(a.toString()));
    hasTerm = true;
  }

  const pushRad = (coeff: bigint, rad: bigint) => {
    if (coeff === 0n) return;
    if (hasTerm) {
      nodes.push(createToken('op', coeff < 0n ? '−' : '+'));
    } else if (coeff < 0n) {
      nodes.push(createToken('op', '−'));
    }
    const mag = absBig(coeff);
    if (mag !== 1n) {
      nodes.push(...tokensForText(mag.toString()));
    }
    nodes.push(createSqrt(tokensForText(rad.toString())));
    hasTerm = true;
  };

  pushRad(b, r1);
  pushRad(c, r2);
  if (!hasTerm) nodes.push(createToken('digit', '0'));
  return nodes;
}

/** Convert an ExactValue into a 2D Natural-V.P.A.M. AST Slot for MathO result rendering. */
export function exactToAst(ex: ExactValue, fractionStyle: FractionStyle = 'd/c'): Slot | null {
  switch (ex.kind) {
    case 'decimal':
      return null;
    case 'rational': {
      if (ex.den === 1n) return null; // integer displays as plain decimal text
      const neg = ex.num < 0n;
      const absN = absBig(ex.num);
      const prefix: ExprNode[] = neg ? [createToken('op', '−')] : [];
      if (fractionStyle === 'ab/c' && absN > ex.den) {
        const whole = absN / ex.den;
        const rem = absN % ex.den;
        return createSlot([
          ...prefix,
          createMixedFraction(
            tokensForText(whole.toString()),
            tokensForText(rem.toString()),
            tokensForText(ex.den.toString())
          ),
        ]);
      }
      return createSlot([
        ...prefix,
        createFraction(tokensForText(absN.toString()), tokensForText(ex.den.toString())),
      ]);
    }
    case 'pi': {
      const hasOffset = Boolean(ex.offsetNum && ex.offsetNum !== 0n && ex.offsetDen);
      if (ex.num === 0n) {
        if (!hasOffset) return createSlot([createToken('digit', '0')]);
        const oN = ex.offsetNum!;
        const oD = ex.offsetDen!;
        const negO = oN < 0n;
        const absON = absBig(oN);
        if (oD === 1n) return createSlot([...(negO ? [createToken('op', '−')] : []), ...tokensForText(absON.toString())]);
        return createSlot([...(negO ? [createToken('op', '−')] : []), createFraction(tokensForText(absON.toString()), tokensForText(oD.toString()))]);
      }
      const neg = ex.num < 0n;
      const absN = absBig(ex.num);
      const piNumNodes: ExprNode[] =
        absN === 1n
          ? [createToken('const', 'π')]
          : [...tokensForText(absN.toString()), createToken('const', 'π')];
      if (!hasOffset) {
        if (ex.den === 1n) {
          return createSlot([...(neg ? [createToken('op', '−')] : []), ...piNumNodes]);
        }
        return createSlot([
          ...(neg ? [createToken('op', '−')] : []),
          createFraction(piNumNodes, tokensForText(ex.den.toString())),
        ]);
      }
      // Mixed (num/den)π + (offsetNum/offsetDen)
      const oN = ex.offsetNum!;
      const oD = ex.offsetDen!;
      const nodes: ExprNode[] = [];
      if (neg) nodes.push(createToken('op', '−'));
      if (ex.den === 1n) nodes.push(...piNumNodes);
      else nodes.push(createFraction(piNumNodes, tokensForText(ex.den.toString())));
      nodes.push(createToken('op', oN < 0n ? '−' : '+'));
      const absON = absBig(oN);
      if (oD === 1n) nodes.push(...tokensForText(absON.toString()));
      else nodes.push(createFraction(tokensForText(absON.toString()), tokensForText(oD.toString())));
      return createSlot(nodes);
    }
    case 'surd': {
      const numNodes = surdNumeratorNodes(ex.a, ex.b, ex.r1, ex.c, ex.r2);
      if (ex.extra) {
        for (const t of ex.extra) {
          if (t.coeff === 0n) continue;
          numNodes.push(createToken('op', t.coeff < 0n ? '−' : '+'));
          const mag = absBig(t.coeff);
          if (mag !== 1n) numNodes.push(...tokensForText(mag.toString()));
          numNodes.push(createSqrt(tokensForText(t.rad.toString())));
        }
      }
      if (ex.den === 1n) return createSlot(numNodes);
      // Pull leading minus outside fraction when only one term or all negative
      return createSlot([createFraction(numNodes, tokensForText(ex.den.toString()))]);
    }
  }
}

/** Human-readable plain-text representation of an ExactValue (for Copy / tests). */
export function exactToString(ex: ExactValue, fractionStyle: FractionStyle = 'd/c'): string {
  switch (ex.kind) {
    case 'decimal':
      return ex.value.toString();
    case 'rational': {
      if (ex.den === 1n) return ex.num.toString().replace('-', '−');
      const neg = ex.num < 0n ? '−' : '';
      const absN = absBig(ex.num);
      if (fractionStyle === 'ab/c' && absN > ex.den) {
        const w = absN / ex.den;
        const r = absN % ex.den;
        return `${neg}${w} ${r}/${ex.den}`;
      }
      return `${neg}${absN}/${ex.den}`;
    }
    case 'pi': {
      const hasOffset = ex.offsetNum && ex.offsetNum !== 0n && ex.offsetDen;
      if (ex.num === 0n && !hasOffset) return '0';
      const neg = ex.num < 0n ? '−' : '';
      const absN = absBig(ex.num);
      const numStr = absN === 1n ? 'π' : `${absN}π`;
      const piStr = ex.den === 1n ? `${neg}${numStr}` : `${neg}${numStr}/${ex.den}`;
      if (!hasOffset) return piStr;
      const oN = ex.offsetNum!;
      const oD = ex.offsetDen!;
      const op = oN < 0n ? '−' : '+';
      const absON = absBig(oN);
      const offStr = oD === 1n ? `${absON}` : `${absON}/${oD}`;
      return `${piStr}${op}${offStr}`;
    }
    case 'surd': {
      let s = '';
      if (ex.a !== 0n) s += ex.a.toString().replace('-', '−');
      const appendRad = (coeff: bigint, rad: bigint) => {
        if (coeff === 0n) return;
        const sign = coeff < 0n ? '−' : s ? '+' : '';
        const mag = absBig(coeff);
        s += `${sign}${mag === 1n ? '' : mag.toString()}√${rad}`;
      };
      appendRad(ex.b, ex.r1);
      appendRad(ex.c, ex.r2);
      if (ex.extra) {
        for (const t of ex.extra) appendRad(t.coeff, t.rad);
      }
      if (!s) s = '0';
      if (ex.den === 1n) return s;
      const needsParen = s.slice(1).includes('+') || s.slice(1).includes('−');
      return `${needsParen ? `(${s})` : s}/${ex.den}`;
    }
  }
}

export interface ExactQuadraticResult {
  x1Re: ExactValue;
  x1Im?: ExactValue;
  x2Re?: ExactValue;
  x2Im?: ExactValue;
  xVert: ExactValue;
  yVert: ExactValue;
}

/** Compute exact symbolic quadratic roots & vertex when coefficients are clean rationals. */
export function exactQuadraticRoots(a: number, b: number, c: number): ExactQuadraticResult | null {
  const ra = decimalToRational(new CalcDecimal(a), 1000, 1e-12);
  const rb = decimalToRational(new CalcDecimal(b), 1000, 1e-12);
  const rc = decimalToRational(new CalcDecimal(c), 1000, 1e-12);
  if (ra?.kind !== 'rational' || rb?.kind !== 'rational' || rc?.kind !== 'rational') return null;
  if (ra.num === 0n) return null;

  // Clear common denominator: A*x^2 + B*x + C = 0 (integer coefficients)
  const D = ra.den * rb.den * rc.den;
  const A = ra.num * (D / ra.den);
  const B = rb.num * (D / rb.den);
  const C = rc.num * (D / rc.den);
  const disc = B * B - 4n * A * C;
  const denom2A = 2n * A;

  const xVert = reduceRational(-B, denom2A);
  const yVert = reduceRational(4n * A * C - B * B, 4n * A);
  if (xVert.kind === 'decimal' || yVert.kind === 'decimal') return null;

  if (disc === 0n) {
    return { x1Re: xVert, xVert, yVert };
  }
  if (disc > 0n) {
    const r1 = makeSurd(-B, 1n, disc, 0n, 0n, denom2A);
    const r2 = makeSurd(-B, -1n, disc, 0n, 0n, denom2A);
    if (r1.kind === 'decimal' || r2.kind === 'decimal') return null;
    return { x1Re: r1, x2Re: r2, xVert, yVert };
  }
  const absDisc = -disc;
  const im = makeSurd(0n, 1n, absDisc, 0n, 0n, absBig(denom2A));
  if (im.kind === 'decimal') return null;
  return {
    x1Re: xVert,
    x1Im: im,
    x2Re: xVert,
    x2Im: exactNeg(im),
    xVert,
    yVert,
  };
}
