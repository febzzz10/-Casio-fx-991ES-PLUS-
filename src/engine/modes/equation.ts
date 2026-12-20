import { CalcError } from '../errors';
import { decimalToRational, exactQuadraticRoots, type ExactValue } from '../core/exact';
import { CalcDecimal } from '../core/precision';
import { cClean, type Complex } from './complex';

export type EqnType = 'LIN2' | 'LIN3' | 'QUAD' | 'CUBIC';

export interface EqnResultRow {
  label: string;
  value: Complex | string; // string for special notices like 'Infinite Sol' / 'No Solution'
  exact?: ExactValue;
  exactIm?: ExactValue;
}

function cleanNum(x: number): number {
  if (!Number.isFinite(x) || Math.abs(x) >= 1e100) {
    throw new CalcError('Math ERROR', 'Overflow (> 1e100)');
  }
  return Math.abs(x) < 1e-12 ? 0 : x;
}

function maybeRational(x: number): ExactValue | undefined {
  const r = decimalToRational(new CalcDecimal(x), 9999, 1e-11);
  return r && r.kind === 'rational' ? r : undefined;
}

/** Mode 5, Type 1: a1*X + b1*Y = c1 ; a2*X + b2*Y = c2 */
export function solveLinear2x2(
  a1: number,
  b1: number,
  c1: number,
  a2: number,
  b2: number,
  c2: number
): EqnResultRow[] {
  const det = a1 * b2 - a2 * b1;
  const scale = Math.max(
    Math.abs(a1 * b2),
    Math.abs(a2 * b1),
    Math.abs(a1),
    Math.abs(b1),
    Math.abs(a2),
    Math.abs(b2),
    0
  );
  if (Math.abs(det) <= 1e-13 * Math.max(1e-30, scale)) {
    const detX = c1 * b2 - c2 * b1;
    const detY = a1 * c2 - a2 * c1;
    if (Math.abs(detX) < 1e-12 && Math.abs(detY) < 1e-12) {
      return [{ label: '', value: 'Infinite Sol' }];
    }
    return [{ label: '', value: 'No Solution' }];
  }
  const x = cleanNum((c1 * b2 - c2 * b1) / det);
  const y = cleanNum((a1 * c2 - a2 * c1) / det);
  return [
    { label: 'X=', value: { re: x, im: 0 }, exact: maybeRational(x) },
    { label: 'Y=', value: { re: y, im: 0 }, exact: maybeRational(y) },
  ];
}

/** Mode 5, Type 2: 3×3 linear system using Gaussian elimination with partial pivoting. */
export function solveLinear3x3(rows: [number[], number[], number[]]): EqnResultRow[] {
  // Augmented matrix 3x4
  const m = rows.map((r) => [r[0], r[1], r[2], r[3]]);
  const n = 3;

  for (let col = 0; col < n; col++) {
    // Partial pivot
    let pivotRow = col;
    let maxAbs = Math.abs(m[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(m[r][col]) > maxAbs) {
        maxAbs = Math.abs(m[r][col]);
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-13) {
      // Check rank / consistency after eliminating
      continue;
    }
    if (pivotRow !== col) {
      [m[col], m[pivotRow]] = [m[pivotRow], m[col]];
    }
    for (let r = col + 1; r < n; r++) {
      const factor = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) {
        m[r][c] -= factor * m[col][c];
      }
    }
  }

  // Detect singular system
  let singular = false;
  let inconsistent = false;
  for (let r = 0; r < n; r++) {
    const allZero = Math.abs(m[r][0]) < 1e-11 && Math.abs(m[r][1]) < 1e-11 && Math.abs(m[r][2]) < 1e-11;
    if (allZero) {
      singular = true;
      if (Math.abs(m[r][3]) > 1e-10) inconsistent = true;
    }
  }
  if (inconsistent) return [{ label: '', value: 'No Solution' }];
  if (singular) return [{ label: '', value: 'Infinite Sol' }];

  // Back substitution
  const x = [0, 0, 0];
  for (let i = n - 1; i >= 0; i--) {
    let sum = m[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= m[i][j] * x[j];
    }
    if (Math.abs(m[i][i]) < 1e-13) return [{ label: '', value: 'No Solution' }];
    x[i] = cleanNum(sum / m[i][i]);
  }

  return [
    { label: 'X=', value: { re: x[0], im: 0 }, exact: maybeRational(x[0]) },
    { label: 'Y=', value: { re: x[1], im: 0 }, exact: maybeRational(x[1]) },
    { label: 'Z=', value: { re: x[2], im: 0 }, exact: maybeRational(x[2]) },
  ];
}

/** Mode 5, Type 3: aX² + bX + c = 0 (supports complex roots + vertex min/max). */
export function solveQuadratic(a: number, b: number, c: number): EqnResultRow[] {
  if (Math.abs(a) < 1e-15) {
    if (Math.abs(b) < 1e-15) throw new CalcError('Math ERROR', 'Degenerate equation');
    return [{ label: 'X=', value: { re: cleanNum(-c / b), im: 0 } }];
  }
  const disc = b * b - 4 * a * c;
  const xVert = cleanNum(-b / (2 * a));
  const yVert = cleanNum(a * xVert * xVert + b * xVert + c);
  const extLabel = a > 0 ? 'Minimum' : 'Maximum';

  const ex = exactQuadraticRoots(a, b, c);
  if (disc > 1e-13) {
    const s = Math.sqrt(disc);
    const x1 = cleanNum((-b + s) / (2 * a));
    const x2 = cleanNum((-b - s) / (2 * a));
    return [
      { label: 'X1=', value: { re: x1, im: 0 }, exact: ex?.x1Re },
      { label: 'X2=', value: { re: x2, im: 0 }, exact: ex?.x2Re },
      { label: `X-${extLabel}=`, value: { re: xVert, im: 0 }, exact: ex?.xVert },
      { label: `Y-${extLabel}=`, value: { re: yVert, im: 0 }, exact: ex?.yVert },
    ];
  }
  if (Math.abs(disc) <= 1e-13) {
    return [
      { label: 'X=', value: { re: xVert, im: 0 }, exact: ex?.x1Re },
      { label: `X-${extLabel}=`, value: { re: xVert, im: 0 }, exact: ex?.xVert },
      { label: `Y-${extLabel}=`, value: { re: yVert, im: 0 }, exact: ex?.yVert },
    ];
  }
  const imag = cleanNum(Math.sqrt(-disc) / (2 * a));
  return [
    { label: 'X1=', value: cClean({ re: xVert, im: Math.abs(imag) }), exact: ex?.x1Re, exactIm: ex?.x1Im },
    { label: 'X2=', value: cClean({ re: xVert, im: -Math.abs(imag) }), exact: ex?.x2Re, exactIm: ex?.x2Im },
    { label: `X-${extLabel}=`, value: { re: xVert, im: 0 }, exact: ex?.xVert },
    { label: `Y-${extLabel}=`, value: { re: yVert, im: 0 }, exact: ex?.yVert },
  ];
}

/** Mode 5, Type 4: aX³ + bX² + cX + d = 0 (Cardano / trigonometric depressed cubic). */
export function solveCubic(a: number, b: number, c: number, d: number): EqnResultRow[] {
  if (Math.abs(a) < 1e-15) {
    return solveQuadratic(b, c, d);
  }
  const A = b / a;
  const B = c / a;
  const C = d / a;

  const p = B - (A * A) / 3;
  const q = (2 * A * A * A) / 27 - (A * B) / 3 + C;
  const disc = (q * q) / 4 + (p * p * p) / 27;
  const shift = -A / 3;

  const polishReal = (x0: number): number => {
    let x = x0;
    for (let i = 0; i < 16; i++) {
      const f = ((x + A) * x + B) * x + C;
      const df = (3 * x + 2 * A) * x + B;
      const ddf = 6 * x + 2 * A;
      if (Math.abs(f) < 1e-15) break;
      if (Math.abs(df) < 1e-10) {
        // Double/multiple root: Halley/second-order step f'/f'' finds multiplicity roots to machine precision
        if (Math.abs(ddf) > 1e-14) {
          const step = df / ddf;
          x -= step;
          if (Math.abs(step) < 1e-14) break;
          continue;
        }
        break;
      }
      const step = f / df;
      x -= step;
      if (Math.abs(step) < 1e-14) break;
    }
    return cleanNum(x);
  };

  if (disc > 1e-12) {
    // 1 real root + 2 complex conjugate roots
    const sd = Math.sqrt(disc);
    const u = Math.cbrt(-q / 2 + sd);
    const v = Math.cbrt(-q / 2 - sd);
    const r1 = polishReal(u + v + shift);
    const rePart = cleanNum(-(u + v) / 2 + shift);
    const imPart = cleanNum((Math.sqrt(3) / 2) * (u - v));
    return [
      { label: 'X1=', value: { re: r1, im: 0 } },
      { label: 'X2=', value: cClean({ re: rePart, im: Math.abs(imPart) }) },
      { label: 'X3=', value: cClean({ re: rePart, im: -Math.abs(imPart) }) },
    ];
  }

  if (Math.abs(p) < 1e-13 && Math.abs(q) < 1e-13) {
    const r = polishReal(shift);
    return [{ label: 'X=', value: { re: r, im: 0 }, exact: maybeRational(r) }];
  }

  // Double root exact depressed-cubic formula: x_double = -3q/(2p) + shift, x_single = 3q/p + shift
  const discScale = Math.max(1, (q * q) / 4, Math.abs((p * p * p) / 27));
  if (Math.abs(disc) <= 1e-12 * discScale && Math.abs(p) > 1e-13) {
    const rDouble = cleanNum((-3 * q) / (2 * p) + shift);
    const rSingle = cleanNum((3 * q) / p + shift);
    const sorted = [rSingle, rDouble, rDouble].sort((x, y) => y - x);
    return [
      { label: 'X1=', value: { re: sorted[0], im: 0 }, exact: maybeRational(sorted[0]) },
      { label: 'X2=', value: { re: sorted[1], im: 0 }, exact: maybeRational(sorted[1]) },
      { label: 'X3=', value: { re: sorted[2], im: 0 }, exact: maybeRational(sorted[2]) },
    ];
  }

  // 3 real roots (trigonometric solution)
  const r = 2 * Math.sqrt(-p / 3);
  const cosArg = Math.max(-1, Math.min(1, (-q / 2) / Math.sqrt((-p * p * p) / 27)));
  const phi = Math.acos(cosArg);
  const roots = [0, 1, 2]
    .map((k) => polishReal(r * Math.cos((phi + 2 * Math.PI * k) / 3) + shift))
    .sort((x, y) => y - x);

  return [
    { label: 'X1=', value: { re: roots[0], im: 0 }, exact: maybeRational(roots[0]) },
    { label: 'X2=', value: { re: roots[1], im: 0 }, exact: maybeRational(roots[1]) },
    { label: 'X3=', value: { re: roots[2], im: 0 }, exact: maybeRational(roots[2]) },
  ];
}
