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
  const coefScale = Math.max(Math.abs(a1), Math.abs(b1), Math.abs(a2), Math.abs(b2), 0);
  const detScale = Math.max(Math.abs(a1 * b2), Math.abs(a2 * b1), coefScale * coefScale, 0);
  const rhsScale = Math.max(Math.abs(c1), Math.abs(c2), 0);

  if (detScale === 0 || Math.abs(det) <= 1e-13 * detScale) {
    // Check consistency with properly scaled determinants & zero-row detection (T3-07)
    if (coefScale === 0) {
      return rhsScale === 0
        ? [{ label: '', value: 'Infinite Sol' }]
        : [{ label: '', value: 'No Solution' }];
    }
    const detX = c1 * b2 - c2 * b1;
    const detY = a1 * c2 - a2 * c1;
    const rhsTol = 1e-12 * coefScale * Math.max(rhsScale, 1e-30);
    // Also check if either row is all-zero coef with nonzero RHS
    const r1Zero = Math.abs(a1) <= 1e-13 * coefScale && Math.abs(b1) <= 1e-13 * coefScale;
    const r2Zero = Math.abs(a2) <= 1e-13 * coefScale && Math.abs(b2) <= 1e-13 * coefScale;
    if ((r1Zero && Math.abs(c1) > 1e-12 * Math.max(rhsScale, 1e-30)) ||
        (r2Zero && Math.abs(c2) > 1e-12 * Math.max(rhsScale, 1e-30))) {
      return [{ label: '', value: 'No Solution' }];
    }
    if (Math.abs(detX) <= rhsTol && Math.abs(detY) <= rhsTol) {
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

/** Mode 5, Type 2: 3×3 linear system using scaled Gaussian elimination with partial pivoting (T3-08). */
export function solveLinear3x3(rows: [number[], number[], number[]]): EqnResultRow[] {
  const m = rows.map((r) => [r[0], r[1], r[2], r[3]]);
  const n = 3;
  const coefScale = Math.max(
    ...m.flatMap((r) => [Math.abs(r[0]), Math.abs(r[1]), Math.abs(r[2])]),
    0
  );
  const rhsScale = Math.max(...m.map((r) => Math.abs(r[3])), 0);
  const coefTol = 1e-12 * Math.max(coefScale, 1e-30);
  const rhsTol = 1e-11 * Math.max(rhsScale, coefScale, 1e-30);

  let pivotRowIdx = 0;
  for (let col = 0; col < n && pivotRowIdx < n; col++) {
    let bestRow = pivotRowIdx;
    let maxAbs = Math.abs(m[pivotRowIdx][col]);
    for (let r = pivotRowIdx + 1; r < n; r++) {
      if (Math.abs(m[r][col]) > maxAbs) {
        maxAbs = Math.abs(m[r][col]);
        bestRow = r;
      }
    }
    if (maxAbs <= coefTol) continue;
    if (bestRow !== pivotRowIdx) {
      [m[pivotRowIdx], m[bestRow]] = [m[bestRow], m[pivotRowIdx]];
    }
    for (let r = pivotRowIdx + 1; r < n; r++) {
      const factor = m[r][col] / m[pivotRowIdx][col];
      for (let c = col; c <= n; c++) {
        m[r][c] -= factor * m[pivotRowIdx][c];
      }
    }
    pivotRowIdx++;
  }

  let singular = pivotRowIdx < n;
  let inconsistent = false;
  for (let r = 0; r < n; r++) {
    const allZero = Math.abs(m[r][0]) <= coefTol && Math.abs(m[r][1]) <= coefTol && Math.abs(m[r][2]) <= coefTol;
    if (allZero) {
      singular = true;
      if (Math.abs(m[r][3]) > rhsTol) inconsistent = true;
    }
  }
  if (inconsistent) return [{ label: '', value: 'No Solution' }];
  if (singular) return [{ label: '', value: 'Infinite Sol' }];

  const x = [0, 0, 0];
  for (let i = n - 1; i >= 0; i--) {
    let sum = m[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= m[i][j] * x[j];
    }
    if (Math.abs(m[i][i]) <= coefTol) return [{ label: '', value: 'Infinite Sol' }];
    x[i] = cleanNum(sum / m[i][i]);
  }

  return [
    { label: 'X=', value: { re: x[0], im: 0 }, exact: maybeRational(x[0]) },
    { label: 'Y=', value: { re: x[1], im: 0 }, exact: maybeRational(x[1]) },
    { label: 'Z=', value: { re: x[2], im: 0 }, exact: maybeRational(x[2]) },
  ];
}

/** Mode 5, Type 3: aX² + bX + c = 0 (scaled tolerances, Citardauq cancellation-free roots, exact S⇔D). */
export function solveQuadratic(a: number, b: number, c: number): EqnResultRow[] {
  if (Math.abs(a) < 1e-15) {
    if (Math.abs(b) < 1e-15) throw new CalcError('Math ERROR', 'Degenerate equation');
    const lin = cleanNum(-c / b);
    return [{ label: 'X=', value: { re: lin, im: 0 }, exact: maybeRational(lin) }];
  }
  const disc = b * b - 4 * a * c;
  const discScale = Math.max(b * b, Math.abs(4 * a * c), 1e-30);
  const xVert = cleanNum(-b / (2 * a));
  const yVert = cleanNum(a * xVert * xVert + b * xVert + c);
  const extLabel = a > 0 ? 'Minimum' : 'Maximum';

  const ex = exactQuadraticRoots(a, b, c);
  if (disc > 1e-13 * discScale) {
    const s = Math.sqrt(disc);
    // Citardauq / numerically stable quadratic roots avoiding catastrophic cancellation (T3-15)
    const q = -0.5 * (b + (b >= 0 ? s : -s));
    const r1 = q !== 0 ? cleanNum(q / a) : cleanNum((-b + s) / (2 * a));
    const r2 = q !== 0 ? cleanNum(c / q) : cleanNum((-b - s) / (2 * a));
    const [x1, x2] = r1 >= r2 ? [r1, r2] : [r2, r1];
    return [
      { label: 'X1=', value: { re: x1, im: 0 }, exact: ex?.x1Re },
      { label: 'X2=', value: { re: x2, im: 0 }, exact: ex?.x2Re },
      { label: `X-${extLabel}=`, value: { re: xVert, im: 0 }, exact: ex?.xVert },
      { label: `Y-${extLabel}=`, value: { re: yVert, im: 0 }, exact: ex?.yVert },
    ];
  }
  if (Math.abs(disc) <= 1e-13 * discScale) {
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

  // Check scaled triple-root & double-root guards BEFORE unscaled disc > 1e-12 (T3-06)
  const pScale = Math.max(1, Math.abs(B), A * A);
  const qScale = Math.max(1, Math.abs(C), Math.abs(A * B), Math.abs(A * A * A));
  if (Math.abs(p) <= 1e-12 * pScale && Math.abs(q) <= 1e-12 * qScale) {
    const r = polishReal(shift);
    return [{ label: 'X=', value: { re: r, im: 0 }, exact: maybeRational(r) }];
  }

  const discScale = Math.max(1, (q * q) / 4, Math.abs((p * p * p) / 27));
  if (Math.abs(disc) <= 1e-11 * discScale && Math.abs(p) > 1e-13 * pScale) {
    const rDouble = cleanNum((-3 * q) / (2 * p) + shift);
    const rSingle = cleanNum((3 * q) / p + shift);
    const sorted = [rSingle, rDouble, rDouble].sort((x, y) => y - x);
    return [
      { label: 'X1=', value: { re: sorted[0], im: 0 }, exact: maybeRational(sorted[0]) },
      { label: 'X2=', value: { re: sorted[1], im: 0 }, exact: maybeRational(sorted[1]) },
      { label: 'X3=', value: { re: sorted[2], im: 0 }, exact: maybeRational(sorted[2]) },
    ];
  }

  if (disc > 0) {
    // 1 real root + 2 complex conjugate roots (include exact rational real root, T3-21)
    const sd = Math.sqrt(disc);
    const u = Math.cbrt(-q / 2 + sd);
    const v = Math.cbrt(-q / 2 - sd);
    const r1 = polishReal(u + v + shift);
    const rePart = cleanNum(-(u + v) / 2 + shift);
    const imPart = cleanNum((Math.sqrt(3) / 2) * (u - v));
    return [
      { label: 'X1=', value: { re: r1, im: 0 }, exact: maybeRational(r1) },
      { label: 'X2=', value: cClean({ re: rePart, im: Math.abs(imPart) }), exact: maybeRational(rePart), exactIm: maybeRational(Math.abs(imPart)) },
      { label: 'X3=', value: cClean({ re: rePart, im: -Math.abs(imPart) }), exact: maybeRational(rePart), exactIm: maybeRational(-Math.abs(imPart)) },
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
