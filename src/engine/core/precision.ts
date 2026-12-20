import Decimal from 'decimal.js';
import type { AngleUnit, DecimalSeparator, DisplayFormat } from '../../state/persistence';
import { CalcError } from '../errors';

/** 24-digit internal guard precision (rounded to 15 sig digits like Casio hardware). */
export const CalcDecimal = Decimal.clone({
  precision: 24,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -9,
  toExpPos: 10,
});

export const PI_DEC = CalcDecimal.acos(-1);
export const E_DEC = CalcDecimal.exp(1);
export const MAX_CASIO_MAG = new CalcDecimal('1e100');

export function toCalcDecimal(v: string | number | Decimal): Decimal {
  if (v instanceof CalcDecimal) return v;
  return new CalcDecimal(v);
}

/** Round internal 24-digit value to Casio 15-digit precision and snap near-zero noise. */
export function round15(value: Decimal): Decimal {
  if (!value.isFinite()) {
    throw new CalcError('Math ERROR', 'Non-finite result');
  }
  if (value.abs().lt('1e-99') && !value.isZero()) {
    return new CalcDecimal(0);
  }
  const r = value.toSignificantDigits(15, Decimal.ROUND_HALF_UP);
  // Check overflow AFTER rounding so 9.9999999999999995e99 -> 1e100 throws (T1-08)
  if (r.abs().gte(MAX_CASIO_MAG)) {
    throw new CalcError('Math ERROR', 'Overflow (> 1e100)');
  }
  if (r.isZero()) return new CalcDecimal(0);
  return r;
}

export function snapZero(value: Decimal, eps = '1e-13'): Decimal {
  if (value.abs().lt(eps)) return new CalcDecimal(0);
  return value;
}

export function toRadians(angle: Decimal, unit: AngleUnit): Decimal {
  if (unit === 'RAD') return angle;
  if (unit === 'DEG') return angle.times(PI_DEC).div(180);
  return angle.times(PI_DEC).div(200); // GRA
}

export function fromRadians(radians: Decimal, unit: AngleUnit): Decimal {
  if (unit === 'RAD') return radians;
  if (unit === 'DEG') return radians.times(180).div(PI_DEC);
  return radians.times(200).div(PI_DEC);
}

/** Exact-friendly trig helpers that avoid cos(90°)=6e-17 drift. */
export function casioSin(angle: Decimal, unit: AngleUnit): Decimal {
  if (unit === 'DEG') {
    const mod = angle.mod(360).plus(360).mod(360);
    if (mod.eq(0) || mod.eq(180)) return new CalcDecimal(0);
    if (mod.eq(90)) return new CalcDecimal(1);
    if (mod.eq(270)) return new CalcDecimal(-1);
    if (mod.eq(30) || mod.eq(150)) return new CalcDecimal('0.5');
    if (mod.eq(210) || mod.eq(330)) return new CalcDecimal('-0.5');
  } else if (unit === 'GRA') {
    const mod = angle.mod(400).plus(400).mod(400);
    if (mod.eq(0) || mod.eq(200)) return new CalcDecimal(0);
    if (mod.eq(100)) return new CalcDecimal(1);
    if (mod.eq(300)) return new CalcDecimal(-1);
  }
  return snapZero(CalcDecimal.sin(toRadians(angle, unit)), '1e-15');
}

export function casioCos(angle: Decimal, unit: AngleUnit): Decimal {
  if (unit === 'DEG') {
    const mod = angle.mod(360).plus(360).mod(360);
    if (mod.eq(90) || mod.eq(270)) return new CalcDecimal(0);
    if (mod.eq(0)) return new CalcDecimal(1);
    if (mod.eq(180)) return new CalcDecimal(-1);
    if (mod.eq(60) || mod.eq(300)) return new CalcDecimal('0.5');
    if (mod.eq(120) || mod.eq(240)) return new CalcDecimal('-0.5');
  } else if (unit === 'GRA') {
    const mod = angle.mod(400).plus(400).mod(400);
    if (mod.eq(100) || mod.eq(300)) return new CalcDecimal(0);
    if (mod.eq(0)) return new CalcDecimal(1);
    if (mod.eq(200)) return new CalcDecimal(-1);
  }
  return snapZero(CalcDecimal.cos(toRadians(angle, unit)), '1e-15');
}

export function casioTan(angle: Decimal, unit: AngleUnit): Decimal {
  const c = casioCos(angle, unit);
  if (c.isZero()) {
    throw new CalcError('Math ERROR', 'Tangent undefined');
  }
  const s = casioSin(angle, unit);
  return snapZero(s.div(c), '1e-15');
}

export interface FormatOptions {
  format: DisplayFormat;
  fixDigits: number;
  sciDigits: number;
  decimalSep: DecimalSeparator;
  engShift?: number | null; // if set, display in engineering notation with this exponent multiple of 3
}

function applySeparator(s: string, sep: DecimalSeparator): string {
  return sep === 'COMMA' ? s.replace(/\./g, ',') : s;
}

function stripTrailingZeros(numStr: string): string {
  if (!numStr.includes('.')) return numStr;
  return numStr.replace(/\.?0+$/, '');
}

/** Format a Decimal to authentic Casio 10-digit display output. */
export function formatDecimal(raw: Decimal, opts: FormatOptions): string {
  const val = round15(raw);
  if (val.isZero()) {
    if (opts.format === 'FIX') {
      const s = opts.fixDigits > 0 ? `0.${'0'.repeat(opts.fixDigits)}` : '0';
      return applySeparator(s, opts.decimalSep);
    }
    if (opts.format === 'SCI') {
      const digs = Math.max(0, opts.sciDigits - 1);
      const mant = digs > 0 ? `0.${'0'.repeat(digs)}` : '0';
      return applySeparator(`${mant}×10^0`, opts.decimalSep);
    }
    if (opts.engShift !== undefined && opts.engShift !== null) {
      const expStr = opts.engShift < 0 ? `−${Math.abs(opts.engShift)}` : `${opts.engShift}`;
      return applySeparator(`0×10^${expStr}`, opts.decimalSep);
    }
    return '0';
  }

  // Normalize negative zero
  const sign = val.isNegative() ? '−' : '';
  const abs = val.abs();

  // Engineering notation (ENG / SHIFT+ENG)
  if (opts.engShift !== undefined && opts.engShift !== null) {
    const exp = opts.engShift;
    const scaled = abs.div(new CalcDecimal(10).pow(exp));
    const mant = scaled.toSignificantDigits(10, Decimal.ROUND_HALF_UP);
    // Clamp extreme shifts to <= 10-digit scientific display so we never print 31 digits
    if (mant.e >= 10 || mant.e < -9) {
      return formatSciString(sign, abs, 0, opts.decimalSep, true);
    }
    const mantStr = stripTrailingZeros(mant.toFixed(Math.max(0, 10 - Math.max(0, mant.e + 1))));
    const expStr = exp < 0 ? `−${Math.abs(exp)}` : `${exp}`;
    return applySeparator(`${sign}${mantStr}×10^${expStr}`, opts.decimalSep);
  }

  if (opts.format === 'FIX') {
    const d = Math.max(0, Math.min(9, opts.fixDigits));
    const rounded = abs.toDecimalPlaces(d, Decimal.ROUND_HALF_UP);
    // Avoid −0 / −0.00 when rounding collapses negative value to zero (T1-19)
    const effectiveSign = rounded.isZero() ? '' : sign;
    const fixed = rounded.toFixed(d);
    // Enforce 10-digit display limit even if abs < 1e10 or rounds up to 1e10 (T1-09)
    if (fixed.replace('.', '').length > 10 || rounded.gte('1e10')) {
      return formatSciString(effectiveSign, rounded, 0, opts.decimalSep, true);
    }
    return applySeparator(`${effectiveSign}${fixed}`, opts.decimalSep);
  }

  if (opts.format === 'SCI') {
    const d = Math.max(0, Math.min(9, opts.sciDigits));
    if (d === 0) return formatSciString(sign, abs, 0, opts.decimalSep, true);
    return formatSciString(sign, abs, d, opts.decimalSep);
  }

  // NORM1: sci when |x| < 1e-2 or |x| >= 1e10; NORM2: sci when |x| < 1e-9 or |x| >= 1e10
  const lowBound = opts.format === 'NORM2' ? '1e-9' : '1e-2';
  const rounded10 = abs.toSignificantDigits(10, Decimal.ROUND_HALF_UP);
  if (rounded10.lt(lowBound) || rounded10.gte('1e10')) {
    return formatSciString(sign, rounded10, 0, opts.decimalSep, true);
  }

  const fixedStr = stripTrailingZeros(rounded10.toFixed(Math.max(0, 10 - Math.max(0, rounded10.e + 1))));
  return applySeparator(`${sign}${fixedStr}`, opts.decimalSep);
}

function formatSciString(
  sign: string,
  abs: Decimal,
  digits: number,
  sep: DecimalSeparator,
  trim = false
): string {
  const exp = abs.e;
  const mant = abs.div(new CalcDecimal(10).pow(exp));
  let mantStr: string;
  if (trim) {
    const mRounded = mant.toSignificantDigits(10, Decimal.ROUND_HALF_UP);
    if (mRounded.gte(10)) {
      const nextExp = exp + 1;
      const expStr = nextExp < 0 ? `−${Math.abs(nextExp)}` : `${nextExp}`;
      return applySeparator(`${sign}1×10^${expStr}`, sep);
    }
    mantStr = stripTrailingZeros(mRounded.toFixed(9));
  } else {
    const decPlaces = Math.max(0, digits - 1);
    mantStr = mant.toDecimalPlaces(decPlaces, Decimal.ROUND_HALF_UP).toFixed(decPlaces);
    if (mantStr.startsWith('10')) {
      const m2 = mant.div(10).toDecimalPlaces(decPlaces, Decimal.ROUND_HALF_UP).toFixed(decPlaces);
      const nextExp = exp + 1;
      const expStr = nextExp < 0 ? `−${Math.abs(nextExp)}` : `${nextExp}`;
      return applySeparator(`${sign}${m2}×10^${expStr}`, sep);
    }
  }
  const expStr = exp < 0 ? `−${Math.abs(exp)}` : `${exp}`;
  return applySeparator(`${sign}${mantStr}×10^${expStr}`, sep);
}

/** Nearest multiple of 3 exponent <= floor(log10(|val|)). */
export function defaultEngExponent(val: Decimal): number {
  if (val.isZero()) return 0;
  return Math.floor(val.abs().e / 3) * 3;
}

/** Format a decimal degree value as DD°MM'SS.SS". */
export function formatDMS(raw: Decimal): string {
  const val = round15(raw);
  const sign = val.isNegative() ? '−' : '';
  const abs = val.abs();
  const deg = abs.floor();
  const remMin = abs.minus(deg).times(60);
  let min = remMin.floor();
  let sec = remMin.minus(min).times(60).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (sec.gte(60)) {
    sec = sec.minus(60);
    min = min.plus(1);
  }
  let dOut = deg;
  if (min.gte(60)) {
    min = min.minus(60);
    dOut = dOut.plus(1);
  }
  const effectiveSign = dOut.isZero() && min.isZero() && sec.isZero() ? '' : sign;
  const secStr = stripTrailingZeros(sec.toFixed(2));
  return `${effectiveSign}${dOut.toString()}°${min.toString()}′${secStr}″`;
}

/** Check if Decimal is safely an integer within a bound. */
export function isIntegerDecimal(val: Decimal): boolean {
  return val.isFinite() && val.isInteger();
}
