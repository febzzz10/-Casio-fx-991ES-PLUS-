import { getChildSlots } from '../ast/cursor';
import type { ExprNode, Slot } from '../ast/types';
import { CalcError } from '../errors';
import type { VarName } from './evaluator';

export type UserVar = Exclude<VarName, 'Ans' | 'PreAns'>;
const USER_VARS = new Set<string>(['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M']);

/**
 * Extract unique free user variables (A–F, X, Y, M) in reading order.
 * Properly ignores `X` when bound inside `∫`, `d/dx`, or `Σ` expression slots!
 */
export function extractFreeVariables(slot: Slot, boundVars: Set<string> = new Set()): UserVar[] {
  const found: UserVar[] = [];
  const seen = new Set<string>();

  const add = (v: string, bound: Set<string>) => {
    if (USER_VARS.has(v) && !bound.has(v) && !seen.has(v)) {
      seen.add(v);
      found.push(v as UserVar);
    }
  };

  const walkSlot = (s: Slot, bound: Set<string>) => {
    for (const node of s.nodes) {
      walkNode(node, bound);
    }
  };

  const walkNode = (node: ExprNode, bound: Set<string>) => {
    if (node.type === 'token') {
      if (node.kind === 'var') add(node.value, bound);
      return;
    }
    if (node.type === 'integral') {
      const nextBound = new Set(bound);
      nextBound.add('X');
      walkSlot(node.expr, nextBound);
      walkSlot(node.lower, bound);
      walkSlot(node.upper, bound);
      return;
    }
    if (node.type === 'derivative') {
      const nextBound = new Set(bound);
      nextBound.add('X');
      walkSlot(node.expr, nextBound);
      walkSlot(node.at, bound);
      return;
    }
    if (node.type === 'summation') {
      const nextBound = new Set(bound);
      nextBound.add('X');
      walkSlot(node.expr, nextBound);
      walkSlot(node.start, bound);
      walkSlot(node.end, bound);
      return;
    }
    for (const child of getChildSlots(node)) {
      walkSlot(child.slot, bound);
    }
  };

  walkSlot(slot, boundVars);
  return found;
}

/** Split an AST slot at top-level `=` into LHS and RHS slots for SOLVE. */
export function splitEquationSlot(slot: Slot): { lhs: Slot; rhs: Slot | null } {
  const eqIdx = slot.nodes.findIndex((n) => n.type === 'token' && n.value === '=');
  if (eqIdx < 0) return { lhs: slot, rhs: null };
  const lhsNodes = slot.nodes.slice(0, eqIdx);
  const rhsNodes = slot.nodes.slice(eqIdx + 1);
  if (lhsNodes.length === 0 || rhsNodes.length === 0) {
    throw new CalcError('Syntax ERROR', 'Incomplete equation');
  }
  return {
    lhs: { id: `${slot.id}_lhs`, nodes: lhsNodes },
    rhs: { id: `${slot.id}_rhs`, nodes: rhsNodes },
  };
}

export interface SolveResult {
  x: number;
  lrResidual: number;
  iterations: number;
}

/**
 * Solve f(x) = lhs(x) - rhs(x) = 0 using damped Newton-Raphson with
 * automatic sign-change bracket search + Brent fallback.
 */
export function solveEquation(
  lhsFn: (x: number) => number,
  rhsFn: (x: number) => number,
  initialGuess = 0
): SolveResult {
  const f = (x: number): number => lhsFn(x) - rhsFn(x);

  const safeF = (x: number): number => {
    try {
      const v = f(x);
      return Number.isFinite(v) ? v : NaN;
    } catch {
      return NaN;
    }
  };

  const f0 = safeF(initialGuess);
  if (Number.isFinite(f0) && Math.abs(f0) < 1e-12) {
    return { x: cleanZero(initialGuess), lrResidual: 0, iterations: 0 };
  }

  // Phase 1: Damped Newton-Raphson
  let x = initialGuess;
  let fx = f0;
  for (let iter = 1; iter <= 60; iter++) {
    if (!Number.isFinite(fx)) break;
    const h = 1e-6 * Math.max(1, Math.abs(x));
    const fp = safeF(x + h);
    const fm = safeF(x - h);
    const df = (fp - fm) / (2 * h);
    if (!Number.isFinite(df) || Math.abs(df) < 1e-14) break;

    let step = fx / df;
    // Clamp absurd jumps and apply backtracking damping
    const maxStep = Math.max(10, Math.abs(x) * 4);
    if (Math.abs(step) > maxStep) step = Math.sign(step) * maxStep;

    let alpha = 1;
    let nextX = x - step;
    let nextF = safeF(nextX);
    let backtracks = 0;
    while ((!Number.isFinite(nextF) || Math.abs(nextF) > Math.abs(fx) * 1.5) && backtracks < 10) {
      alpha *= 0.5;
      nextX = x - alpha * step;
      nextF = safeF(nextX);
      backtracks++;
    }

    x = nextX;
    fx = nextF;
    if (Number.isFinite(fx) && (Math.abs(fx) < 1e-11 || Math.abs(alpha * step) < 1e-12 * Math.max(1, Math.abs(x)))) {
      if (Math.abs(fx) < 1e-7) {
        return {
          x: cleanZero(x),
          lrResidual: Math.abs(fx) < 1e-11 ? 0 : fx,
          iterations: iter,
        };
      }
    }
  }

  // Phase 2: Bracket search near initialGuess + Brent/bisection hybrid
  const radii = [0.5, 1, 2, 5, 10, 25, 100];
  let bracket: [number, number] | null = null;
  for (const r of radii) {
    const a = initialGuess - r;
    const b = initialGuess + r;
    const samples = 24;
    let prevX = a;
    let prevY = safeF(a);
    for (let i = 1; i <= samples; i++) {
      const curX = a + ((b - a) * i) / samples;
      const curY = safeF(curX);
      if (Number.isFinite(prevY) && Number.isFinite(curY)) {
        if (Math.abs(curY) < 1e-12) {
          return { x: cleanZero(curX), lrResidual: 0, iterations: i };
        }
        if (prevY * curY < 0) {
          bracket = [prevX, curX];
          break;
        }
      }
      prevX = curX;
      prevY = curY;
    }
    if (bracket) break;
  }

  if (!bracket) {
    throw new CalcError("Can't Solve", 'No root found near initial guess');
  }

  // Bisection + secant (Dekker/Brent-style) on bracket
  let [a, b] = bracket;
  let fa = safeF(a);
  let fb = safeF(b);
  for (let iter = 1; iter <= 80; iter++) {
    let c = 0.5 * (a + b);
    if (Math.abs(fb - fa) > 1e-15) {
      const sec = b - fb * ((b - a) / (fb - fa));
      if (sec > Math.min(a, b) && sec < Math.max(a, b)) {
        c = sec;
      }
    }
    const fc = safeF(c);
    if (!Number.isFinite(fc)) {
      c = 0.5 * (a + b);
    }
    const fmid = safeF(c);
    if (Math.abs(fmid) < 1e-11 || Math.abs(b - a) < 1e-13 * Math.max(1, Math.abs(c))) {
      return {
        x: cleanZero(c),
        lrResidual: Math.abs(fmid) < 1e-11 ? 0 : fmid,
        iterations: iter,
      };
    }
    if (fa * fmid < 0) {
      b = c;
      fb = fmid;
    } else {
      a = c;
      fa = fmid;
    }
  }

  const finalX = 0.5 * (a + b);
  const finalRes = safeF(finalX);
  if (!Number.isFinite(finalRes) || Math.abs(finalRes) > 1e-6) {
    throw new CalcError("Can't Solve", 'Solver did not converge');
  }
  return {
    x: cleanZero(finalX),
    lrResidual: Math.abs(finalRes) < 1e-11 ? 0 : finalRes,
    iterations: 80,
  };
}

function cleanZero(x: number): number {
  return Math.abs(x) < 1e-12 ? 0 : x;
}
