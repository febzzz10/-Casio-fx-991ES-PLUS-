import Decimal from 'decimal.js';
import type { Slot } from '../ast/types';
import { CalcError } from '../errors';
import { evaluateSlot, type EvalContext } from './evaluator';
import { CalcDecimal } from './precision';

// Standard 15-point Gauss-Kronrod nodes (xi) on [0, 1] (symmetric around 0)
const XGK = [
  0.991455371120812639206854697526329,
  0.949107912342758524526189684047851,
  0.864864423359769072789712788640926,
  0.741531185599394439863864773280788,
  0.586087235437691330367346787348829,
  0.405845151377397166906606412076961,
  0.207784955007898467600689403773245,
  0.0,
];

// Kronrod 15-point weights
const WGK = [
  0.022935322010529224963732008058970,
  0.063092092629978553290700663189204,
  0.104790010322250183839876322541518,
  0.140653259715525918745189590510238,
  0.169004726639267902826583426598550,
  0.190350578064785409913256402421014,
  0.204432940075298892414161999234649,
  0.209482141084727828012999174891714,
];

// Embedded Gauss 7-point weights (corresponding to odd indices of XGK: 1, 3, 5, 7)
const WG = [
  0.129484966168869693270611432679082,
  0.279705391489276667901467771423780,
  0.381830050505118944950369775488975,
  0.417959183673469387755102040816327,
];

const MAX_DEPTH = 14;
const MAX_EVALS = 15000;
const MAX_SUM_ITERS = 100000;

/** Adaptive 15-point Gauss-Kronrod quadrature (G7/K15). */
export function integrate(
  fn: (x: number) => number,
  a: number,
  b: number,
  tol = 1e-9
): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    throw new CalcError('Math ERROR', 'Non-finite integration bound');
  }
  if (a === b) return 0;

  let evalCount = 0;
  const safeEval = (x: number): number => {
    evalCount++;
    if (evalCount > MAX_EVALS) {
      throw new CalcError('Time Out', 'Integration evaluation limit exceeded');
    }
    const y = fn(x);
    if (!Number.isFinite(y)) {
      throw new CalcError('Math ERROR', 'Integrand undefined on interval');
    }
    return y;
  };

  const sign = a < b ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  const gk15 = (x1: number, x2: number): { kronrod: number; err: number } => {
    const center = 0.5 * (x1 + x2);
    const halfLen = 0.5 * (x2 - x1);
    const fCenter = safeEval(center);
    let resG = WG[3] * fCenter;
    let resK = WGK[7] * fCenter;

    for (let j = 0; j < 7; j++) {
      const absc = halfLen * XGK[j];
      const f1 = safeEval(center - absc);
      const f2 = safeEval(center + absc);
      const fSum = f1 + f2;
      resK += WGK[j] * fSum;
      if (j % 2 === 1) {
        resG += WG[(j - 1) / 2] * fSum;
      }
    }

    const kVal = resK * halfLen;
    const gVal = resG * halfLen;
    return { kronrod: kVal, err: Math.abs(kVal - gVal) };
  };

  const recurse = (x1: number, x2: number, localTol: number, depth: number): number => {
    const { kronrod, err } = gk15(x1, x2);
    if (err <= localTol) {
      return kronrod;
    }
    if (depth >= MAX_DEPTH || Math.abs(x2 - x1) < 1e-13 * (1 + Math.abs(x1))) {
      // Detect divergent / non-integrable singularity (e.g. ∫_0^1 1/X dX)
      if (err > 1e-3 * Math.max(1, Math.abs(kronrod))) {
        throw new CalcError('Math ERROR', 'Integral did not converge (possible singularity)');
      }
      return kronrod;
    }
    const mid = 0.5 * (x1 + x2);
    return (
      recurse(x1, mid, localTol * 0.5, depth + 1) +
      recurse(mid, x2, localTol * 0.5, depth + 1)
    );
  };

  const result = sign * recurse(lo, hi, tol, 0);
  if (Math.abs(result) < 1e-12) return 0;
  const rounded = Math.round(result);
  if (Math.abs(result - rounded) < 1e-11) return rounded;
  return result;
}

/** Central-difference numerical derivative with 3-level Richardson extrapolation. */
export function differentiate(fn: (x: number) => number, x0: number): number {
  if (!Number.isFinite(x0)) {
    throw new CalcError('Math ERROR', 'Non-finite derivative point');
  }
  const scale = Math.max(1, Math.abs(x0));
  const h0 = 1e-3 * scale;
  const d: number[][] = [];

  for (let i = 0; i < 4; i++) {
    const h = h0 / Math.pow(2, i);
    const fPlus = fn(x0 + h);
    const fMinus = fn(x0 - h);
    if (!Number.isFinite(fPlus) || !Number.isFinite(fMinus)) {
      throw new CalcError('Math ERROR', 'Derivative undefined at point');
    }
    const row: number[] = [(fPlus - fMinus) / (2 * h)];
    for (let j = 1; j <= i; j++) {
      const factor = Math.pow(4, j);
      row.push((factor * row[j - 1] - d[i - 1][j - 1]) / (factor - 1));
    }
    d.push(row);
  }

  const best = d[3][3];
  if (!Number.isFinite(best)) {
    throw new CalcError('Math ERROR', 'Derivative diverged');
  }
  if (Math.abs(best) < 1e-12) return 0;
  const rounded = Math.round(best);
  if (Math.abs(best - rounded) < 1e-9 * Math.max(1, Math.abs(rounded))) return rounded;
  return best;
}

/** Finite summation Σ_{X=start}^{end} f(X). */
export function summation(fn: (x: number) => number, start: number, end: number): number {
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    throw new CalcError('Math ERROR', 'Non-finite summation bound');
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) {
    throw new CalcError('Math ERROR', 'Invalid summation bounds');
  }
  const count = end - start + 1;
  if (count > MAX_SUM_ITERS) {
    throw new CalcError('Time Out', 'Summation iteration limit exceeded');
  }
  let total = 0;
  let comp = 0; // Kahan summation compensation
  for (let k = start; k <= end; k++) {
    const v = fn(k);
    if (!Number.isFinite(v)) {
      throw new CalcError('Math ERROR', 'Summand undefined');
    }
    const y = v - comp;
    const t = total + y;
    comp = t - total - y;
    total = t;
  }
  if (Math.abs(total) < 1e-13) return 0;
  return total;
}

/** Build default calculus hooks to plug into EvalContext. */
export function createCalculusHooks(): NonNullable<EvalContext['calculusHooks']> {
  return {
    integrate(exprSlot: Slot, lower: Decimal, upper: Decimal, ctx: EvalContext): Decimal {
      const fn = (x: number) => {
        const res = evaluateSlot(exprSlot, {
          ...ctx,
          vars: { ...ctx.vars, X: new CalcDecimal(x) },
        });
        return res.decimal.toNumber();
      };
      return new CalcDecimal(integrate(fn, lower.toNumber(), upper.toNumber()));
    },
    differentiate(exprSlot: Slot, at: Decimal, ctx: EvalContext): Decimal {
      const fn = (x: number) => {
        const res = evaluateSlot(exprSlot, {
          ...ctx,
          vars: { ...ctx.vars, X: new CalcDecimal(x) },
        });
        return res.decimal.toNumber();
      };
      return new CalcDecimal(differentiate(fn, at.toNumber()));
    },
    summation(exprSlot: Slot, start: Decimal, end: Decimal, ctx: EvalContext): Decimal {
      const fn = (x: number) => {
        const res = evaluateSlot(exprSlot, {
          ...ctx,
          vars: { ...ctx.vars, X: new CalcDecimal(x) },
        });
        return res.decimal.toNumber();
      };
      return new CalcDecimal(summation(fn, start.toNumber(), end.toNumber()));
    },
  };
}
