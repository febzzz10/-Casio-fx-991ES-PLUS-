import { CalcError } from '../errors';

export type StatModel =
  | '1-VAR'
  | 'A+BX'
  | '_+CX2'
  | 'LN_X'
  | 'E_X'
  | 'AB_X'
  | 'AX_B'
  | 'INV_X';

export interface StatRow {
  x: number;
  y: number;
  freq: number;
}

export interface StatSummary {
  model: StatModel;
  n: number;
  sumX: number;
  sumX2: number;
  sumY: number;
  sumY2: number;
  sumXY: number;
  sumX3: number;
  sumX2Y: number;
  sumX4: number;
  meanX: number;
  sigmaX: number;
  sX: number;
  meanY: number;
  sigmaY: number;
  sY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  regA?: number;
  regB?: number;
  regC?: number;
  regR?: number;
}

function clean(x: number): number {
  if (!Number.isFinite(x) || Math.abs(x) >= 1e100) {
    throw new CalcError('Math ERROR', 'STAT overflow (> 1e100)');
  }
  return Math.abs(x) < 1e-13 ? 0 : x;
}

/** High-precision error function erf(x) (Abramowitz & Stegun 7.1.26 / series; accuracy < 1e-12). */
export function erf(x: number): number {
  if (x === 0) return 0;
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);

  if (ax < 2.2) {
    // Convergent Taylor series: erf(x) = 2/√π Σ (-1)^k x^(2k+1) / (k! (2k+1))
    let term = ax;
    let sum = term;
    for (let k = 1; k < 60; k++) {
      term *= (-ax * ax) / k;
      const delta = term / (2 * k + 1);
      sum += delta;
      if (Math.abs(delta) < 1e-15) break;
    }
    return sign * (2 / Math.sqrt(Math.PI)) * sum;
  }

  // Continued fraction for erfc(x) = 1 - erf(x)
  // Lentz's algorithm for erfc(z) = e^(-z^2) / √π * (1/(z + (1/2)/(z + 1/(z + (3/2)/...))))
  const tiny = 1e-30;
  let b = ax;
  let c = 1 / tiny;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 100; i++) {
    const a = i / 2;
    d = a * d + b;
    if (Math.abs(d) < tiny) d = tiny;
    c = b + a / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = c * d;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  const erfc = (Math.exp(-ax * ax) / Math.sqrt(Math.PI)) * h;
  return sign * (1 - erfc);
}

/** Standard Normal cumulative P(t) = Φ(t) = P(Z ≤ t). */
export function normalP(t: number): number {
  return clean(0.5 * (1 + erf(t / Math.SQRT2)));
}

/** Q(t) = P(0 ≤ Z ≤ t) = Φ(t) - 0.5. */
export function normalQ(t: number): number {
  return clean(normalP(t) - 0.5);
}

/** R(t) = P(Z ≥ t) = 1 - Φ(t). */
export function normalR(t: number): number {
  return clean(1 - normalP(t));
}

export function normalT(x: number, meanX: number, sigmaX: number): number {
  if (sigmaX === 0) throw new CalcError('Math ERROR', 'Standard deviation is zero');
  return clean((x - meanX) / sigmaX);
}

/** Compute comprehensive 1-VAR / 2-VAR sums, descriptive stats, and regression parameters. */
export function computeStatSummary(model: StatModel, rows: StatRow[], useFreq = false): StatSummary {
  if (rows.length === 0) throw new CalcError('Math ERROR', 'No STAT data');

  let n = 0;
  let sumX = 0;
  let sumX2 = 0;
  let sumY = 0;
  let sumY2 = 0;
  let sumXY = 0;
  let sumX3 = 0;
  let sumX2Y = 0;
  let sumX4 = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const row of rows) {
    const f = useFreq ? row.freq : 1;
    if (f < 0 || !Number.isFinite(f)) throw new CalcError('Math ERROR', 'Invalid frequency');
    if (f === 0) continue;
    const x = row.x;
    const y = row.y;
    n += f;
    sumX += f * x;
    sumX2 += f * x * x;
    sumY += f * y;
    sumY2 += f * y * y;
    sumXY += f * x * y;
    sumX3 += f * x * x * x;
    sumX2Y += f * x * x * y;
    sumX4 += f * x * x * x * x;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (n <= 0) throw new CalcError('Math ERROR', 'No positive frequency rows');

  const meanX = sumX / n;
  const meanY = sumY / n;

  // Two-pass shifted variance to eliminate catastrophic cancellation (BUG-05)
  let m2x = 0;
  let m2y = 0;
  for (const row of rows) {
    const f = useFreq ? row.freq : 1;
    if (f === 0) continue;
    const dx = row.x - meanX;
    const dy = row.y - meanY;
    m2x += f * dx * dx;
    m2y += f * dy * dy;
  }
  const sigmaX = Math.sqrt(Math.max(0, m2x / n));
  const sigmaY = Math.sqrt(Math.max(0, m2y / n));
  const sX = n > 1 ? Math.sqrt(Math.max(0, m2x / (n - 1))) : NaN;
  const sY = n > 1 ? Math.sqrt(Math.max(0, m2y / (n - 1))) : NaN;

  const summary: StatSummary = {
    model,
    n: clean(n),
    sumX: clean(sumX),
    sumX2: clean(sumX2),
    sumY: clean(sumY),
    sumY2: clean(sumY2),
    sumXY: clean(sumXY),
    sumX3: clean(sumX3),
    sumX2Y: clean(sumX2Y),
    sumX4: clean(sumX4),
    meanX: clean(meanX),
    sigmaX: clean(sigmaX),
    sX: Number.isNaN(sX) ? NaN : clean(sX),
    meanY: clean(meanY),
    sigmaY: clean(sigmaY),
    sY: Number.isNaN(sY) ? NaN : clean(sY),
    minX: clean(minX),
    maxX: clean(maxX),
    minY: clean(minY),
    maxY: clean(maxY),
  };

  if (model === '1-VAR') return summary;

  // Quadratic regression: y = A + B*x + C*x^2
  if (model === '_+CX2') {
    const m = [
      [n, sumX, sumX2, sumY],
      [sumX, sumX2, sumX3, sumXY],
      [sumX2, sumX3, sumX4, sumX2Y],
    ];
    for (let col = 0; col < 3; col++) {
      let piv = col;
      for (let r = col + 1; r < 3; r++) {
        if (Math.abs(m[r][col]) > Math.abs(m[piv][col])) piv = r;
      }
      if (Math.abs(m[piv][col]) < 1e-14) throw new CalcError('Math ERROR', 'Singular quadratic regression');
      if (piv !== col) [m[col], m[piv]] = [m[piv], m[col]];
      for (let r = col + 1; r < 3; r++) {
        const fac = m[r][col] / m[col][col];
        for (let c = col; c <= 3; c++) m[r][c] -= fac * m[col][c];
      }
    }
    const sol = [0, 0, 0];
    for (let i = 2; i >= 0; i--) {
      let rhs = m[i][3];
      for (let j = i + 1; j < 3; j++) rhs -= m[i][j] * sol[j];
      sol[i] = rhs / m[i][i];
    }
    summary.regA = clean(sol[0]);
    summary.regB = clean(sol[1]);
    summary.regC = clean(sol[2]);
    return summary;
  }

  // Linearized regressions: Y' = A' + B' * X'
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;

  for (const row of rows) {
    const f = useFreq ? row.freq : 1;
    if (f === 0) continue;
    let xp = row.x;
    let yp = row.y;

    if (model === 'LN_X') {
      if (row.x <= 0) throw new CalcError('Math ERROR', 'ln(X) requires X > 0');
      xp = Math.log(row.x);
    } else if (model === 'E_X') {
      if (row.y <= 0) throw new CalcError('Math ERROR', 'e^X requires Y > 0');
      yp = Math.log(row.y);
    } else if (model === 'AB_X') {
      if (row.y <= 0) throw new CalcError('Math ERROR', 'A·B^X requires Y > 0');
      yp = Math.log(row.y);
    } else if (model === 'AX_B') {
      if (row.x <= 0 || row.y <= 0) throw new CalcError('Math ERROR', 'A·X^B requires X,Y > 0');
      xp = Math.log(row.x);
      yp = Math.log(row.y);
    } else if (model === 'INV_X') {
      if (row.x === 0) throw new CalcError('Math ERROR', '1/X requires X ≠ 0');
      xp = 1 / row.x;
    }

    sx += f * xp;
    sy += f * yp;
    sxx += f * xp * xp;
    syy += f * yp * yp;
    sxy += f * xp * yp;
  }

  const denom = n * sxx - sx * sx;
  if (Math.abs(denom) < 1e-14) throw new CalcError('Math ERROR', 'Zero variance in X');
  const bLin = (n * sxy - sx * sy) / denom;
  const aLin = (sy - bLin * sx) / n;
  const rDenom = Math.sqrt(Math.max(0, (n * sxx - sx * sx) * (n * syy - sy * sy)));
  const r = rDenom < 1e-14 ? 0 : (n * sxy - sx * sy) / rDenom;

  summary.regR = clean(r);
  if (model === 'E_X') {
    summary.regA = clean(Math.exp(aLin));
    summary.regB = clean(bLin);
  } else if (model === 'AB_X') {
    summary.regA = clean(Math.exp(aLin));
    summary.regB = clean(Math.exp(bLin));
  } else if (model === 'AX_B') {
    summary.regA = clean(Math.exp(aLin));
    summary.regB = clean(bLin);
  } else {
    summary.regA = clean(aLin);
    summary.regB = clean(bLin);
  }
  return summary;
}

export function estimateY(summary: StatSummary, x: number): number {
  const { model, regA = 0, regB = 0, regC = 0 } = summary;
  switch (model) {
    case 'A+BX': return clean(regA + regB * x);
    case '_+CX2': return clean(regA + regB * x + regC * x * x);
    case 'LN_X':
      if (x <= 0) throw new CalcError('Math ERROR', 'X must be > 0');
      return clean(regA + regB * Math.log(x));
    case 'E_X': return clean(regA * Math.exp(regB * x));
    case 'AB_X': return clean(regA * Math.pow(regB, x));
    case 'AX_B':
      if (x <= 0) throw new CalcError('Math ERROR', 'X must be > 0');
      return clean(regA * Math.pow(x, regB));
    case 'INV_X':
      if (x === 0) throw new CalcError('Math ERROR', 'X cannot be 0');
      return clean(regA + regB / x);
    default:
      throw new CalcError('Syntax ERROR', 'Regression unavailable for 1-VAR');
  }
}

export function estimateX(summary: StatSummary, y: number): number {
  const { model, regA = 0, regB = 0 } = summary;
  switch (model) {
    case 'A+BX':
      if (regB === 0) throw new CalcError('Math ERROR', 'Slope is zero');
      return clean((y - regA) / regB);
    case 'LN_X':
      if (regB === 0) throw new CalcError('Math ERROR', 'Slope is zero');
      return clean(Math.exp((y - regA) / regB));
    case 'E_X':
      if (regA === 0 || regB === 0 || y / regA <= 0) throw new CalcError('Math ERROR', 'Domain error');
      return clean(Math.log(y / regA) / regB);
    case 'AB_X':
      if (regA === 0 || regB <= 0 || regB === 1 || y / regA <= 0) throw new CalcError('Math ERROR', 'Domain error');
      return clean(Math.log(y / regA) / Math.log(regB));
    case 'AX_B':
      if (regA === 0 || regB === 0 || y / regA <= 0) throw new CalcError('Math ERROR', 'Domain error');
      return clean(Math.pow(y / regA, 1 / regB));
    case 'INV_X':
      if (y - regA === 0) throw new CalcError('Math ERROR', 'Division by zero');
      return clean(regB / (y - regA));
    case '_+CX2': {
      const cVal = summary.regC ?? 0;
      if (Math.abs(cVal) < 1e-15) {
        if (regB === 0) throw new CalcError('Math ERROR', 'Slope is zero');
        return clean((y - regA) / regB);
      }
      const disc = regB * regB - 4 * cVal * (regA - y);
      if (disc < 0) throw new CalcError('Math ERROR', 'No real x̂ for given Y');
      return clean((-regB + Math.sqrt(disc)) / (2 * cVal));
    }
    default:
      throw new CalcError('Math ERROR', 'x̂ unavailable for this model');
  }
}

export function lookupStatValue(
  summary: StatSummary,
  token: string,
  arg?: number
): number {
  switch (token) {
    case 'n': return summary.n;
    case 'x̄': return summary.meanX;
    case 'σx': return summary.sigmaX;
    case 'sx':
      if (!Number.isFinite(summary.sX)) throw new CalcError('Math ERROR', 'sx requires n > 1');
      return summary.sX;
    case 'ȳ': return summary.meanY;
    case 'σy': return summary.sigmaY;
    case 'sy':
      if (!Number.isFinite(summary.sY)) throw new CalcError('Math ERROR', 'sy requires n > 1');
      return summary.sY;
    case 'Σx': return summary.sumX;
    case 'Σx²': return summary.sumX2;
    case 'Σy': return summary.sumY;
    case 'Σy²': return summary.sumY2;
    case 'Σxy': return summary.sumXY;
    case 'Σx³': return summary.sumX3;
    case 'Σx²y': return summary.sumX2Y;
    case 'Σx⁴': return summary.sumX4;
    case 'minX': return summary.minX;
    case 'maxX': return summary.maxX;
    case 'minY': return summary.minY;
    case 'maxY': return summary.maxY;
    case 'A': return summary.regA ?? 0;
    case 'B': return summary.regB ?? 0;
    case 'C': return summary.regC ?? 0;
    case 'r': return summary.regR ?? 0;
    case 'x̂': return estimateX(summary, arg ?? 0);
    case 'ŷ': return estimateY(summary, arg ?? 0);
    case 'P(': return normalP(arg ?? 0);
    case 'Q(': return normalQ(arg ?? 0);
    case 'R(': return normalR(arg ?? 0);
    case 't': return normalT(arg ?? 0, summary.meanX, summary.sigmaX);
    default:
      throw new CalcError('Syntax ERROR', `Unknown STAT token ${token}`);
  }
}
