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
  // Reject multiple '=' tokens (T1-15)
  const secondEq = slot.nodes.findIndex((n, i) => i > eqIdx && n.type === 'token' && n.value === '=');
  if (secondEq >= 0) {
    throw new CalcError('Syntax ERROR', 'Multiple "=" operators', slot.nodes[secondEq].id);
  }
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

  const snapZero = (val: number): number => {
    if (Math.abs(val) < 1e-12) {
      const fZero = safeF(0);
      if (Number.isFinite(fZero) && Math.abs(fZero) < 1e-11) return 0;
    }
    return val;
  };

  const f0 = safeF(initialGuess);
  if (Number.isFinite(f0) && Math.abs(f0) < 1e-12) {
    return { x: snapZero(initialGuess), lrResidual: 0, iterations: 0 };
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

  // Phase 2: Collect candidate brackets and skip fake sign changes across poles (T1-13, T1-14)
  const solveBracket = (a0: number, b0: number): SolveResult | null => {
    let a = a0;
    let b = b0;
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
      if (!Number.isFinite(fc)) c = 0.5 * (a + b);
      const fmid = safeF(c);
      if (Number.isFinite(fmid) && Math.abs(fmid) < 1e-11) {
        return { x: cleanZero(c), lrResidual: 0, iterations: iter };
      }
      if (Math.abs(b - a) < 1e-14 * Math.max(1, Math.abs(c))) {
        if (Number.isFinite(fmid) && Math.abs(fmid) < 1e-6) {
          return { x: cleanZero(c), lrResidual: Math.abs(fmid) < 1e-11 ? 0 : fmid, iterations: iter };
        }
        return null; // Converged onto a pole, not a root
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
    if (Number.isFinite(finalRes) && Math.abs(finalRes) <= 1e-6) {
      return { x: cleanZero(finalX), lrResidual: Math.abs(finalRes) < 1e-11 ? 0 : finalRes, iterations: 80 };
    }
    return null;
  };

  const radii = [0.5, 1, 2, 5, 10, 25, 100];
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
          const solved = solveBracket(prevX, curX);
          if (solved) return solved;
        }
      }
      prevX = curX;
      prevY = curY;
    }
  }

  throw new CalcError("Can't Solve", 'No root found near initial guess');
}

function cleanZero(x: number): number {
  return x === 0 ? 0 : x;
}
