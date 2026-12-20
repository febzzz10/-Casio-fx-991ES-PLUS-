import { describe, expect, it } from 'vitest';
import {
  deleteBackward,
  insertFractionSmart,
  moveDown,
  moveUp,
} from '../engine/ast/cursor';
import { serializeToLineIO } from '../engine/ast/serializer';
import {
  createFraction,
  createLogBase,
  createMixedFraction,
  createPower,
  createRootCursor,
  createSlot,
  createSqrt,
  createToken,
} from '../engine/ast/types';
import { integrate } from '../engine/core/calculus';
import { evaluateSlot, parsePlainExpressionToSlot, type EvalContext } from '../engine/core/evaluator';
import { exactDiv, exactMul, exactToString, makeSurd } from '../engine/core/exact';
import { CalcDecimal, formatDecimal } from '../engine/core/precision';
import { evaluateBaseNSlot } from '../engine/modes/baseN';
import { cArg, evaluateComplexSlot, formatComplex } from '../engine/modes/complex';
import { solveCubic, solveLinear2x2 } from '../engine/modes/equation';
import { evaluateMatrixSlot, type Matrix } from '../engine/modes/matrix';
import { computeStatSummary, estimateX, lookupStatValue } from '../engine/modes/statistics';
import { evaluateVectorSlot } from '../engine/modes/vector';
import { calculatorReducer, createInitialState, type CalculatorState } from '../state/calculatorStore';
import type { KeyId } from '../data/keymap';

function makeCtx(angleUnit: 'DEG' | 'RAD' = 'DEG'): EvalContext {
  return {
    angleUnit,
    vars: {
      A: new CalcDecimal(0), B: new CalcDecimal(0), C: new CalcDecimal(0),
      D: new CalcDecimal(0), E: new CalcDecimal(0), F: new CalcDecimal(0),
      X: new CalcDecimal(0), Y: new CalcDecimal(0), M: new CalcDecimal(0),
      Ans: new CalcDecimal(0), PreAns: new CalcDecimal(0),
    },
  };
}

function press(state: CalculatorState, ...keys: KeyId[]): CalculatorState {
  let cur = state;
  for (const k of keys) cur = calculatorReducer(cur, k);
  return cur;
}

describe('QA Report Fixes (BUG-01 .. BUG-28)', () => {
  it('BUG-01: STAT editor does not append phantom zero rows on = or ▼', () => {
    let s = createInitialState(false);
    s = press(s, 'MODE', 'N3', 'N1', 'N1', 'N0', 'EQUALS');
    expect(s.statRows).toEqual([{ x: 10, y: 0, freq: 1 }]);
    s = press(s, 'DOWN');
    expect(s.statRows).toHaveLength(1);
    s = press(s, 'AC', 'SHIFT', 'N1', 'N4', 'N1', 'EQUALS');
    expect(s.resultText).toBe('1');
  });

  it('BUG-03: Replay history clears stale resultAst and works after fraction result', () => {
    let s = createInitialState(false);
    s = press(s, 'N2', 'ADD', 'N2', 'EQUALS');
    expect(s.resultText).toBe('4');
    s = press(s, 'N7', 'FRAC', 'N3', 'EQUALS');
    expect(s.resultAst).not.toBeNull();
    s = press(s, 'UP');
    expect(s.resultText).toBe('4');
    expect(s.resultAst).toBeNull();
    expect(s.resultShowingExact).toBe(false);
  });

  it('BUG-04: Divergent integral ∫_0^1 (1/X) dX throws Math ERROR', () => {
    expect(() => integrate((x) => 1 / x, 0, 1)).toThrow(
      expect.objectContaining({ code: 'Math ERROR' })
    );
  });

  it('BUG-05: STAT two-pass shifted variance avoids catastrophic cancellation', () => {
    const sum = computeStatSummary('1-VAR', [
      { x: 100000001, y: 0, freq: 1 },
      { x: 100000002, y: 0, freq: 1 },
      { x: 100000003, y: 0, freq: 1 },
    ]);
    expect(sum.sigmaX).toBeCloseTo(Math.sqrt(2 / 3), 10);
  });

  it('BUG-06 & BUG-07: CMPLX updates Ans/PreAns, preserves imaginary STO/RCL, and supports M+/M−', () => {
    let s = createInitialState(false);
    s = press(s, 'MODE', 'N2', 'N3', 'ADD', 'N4', 'ENG', 'EQUALS');
    expect(s.complexMemory.Ans).toEqual({ re: 3, im: 4 });
    expect(s.memory.Ans).toBe('3');
    s = press(s, 'SHIFT', 'RCL', 'NEG');
    expect(s.complexMemory.A).toEqual({ re: 3, im: 4 });
    s = press(s, 'AC', 'RCL', 'NEG');
    expect(s.resultText).toBe('3+4i');
    s = press(s, 'MPLUS');
    expect(s.complexMemory.M).toEqual({ re: 3, im: 4 });

    // BASE-N M+
    let b = createInitialState(false);
    b = press(b, 'MODE', 'N4', 'POW', 'NEG', 'MPLUS'); // HEX A = 10
    expect(b.memory.M).toBe('10');
  });

  it('BUG-08: Stacked PowerNode 2^3^2 evaluates right-associatively to 512', () => {
    const s = createSlot([
      createToken('digit', '2'),
      createPower([createToken('digit', '3')]),
      createPower([createToken('digit', '2')]),
    ]);
    expect(evaluateSlot(s, makeCtx()).decimal.toNumber()).toBe(512);
  });

  it('BUG-09 & BUG-10: BASE-N allows −2147483648, rejects Neg(h80000000), and never swallows basePrefix', () => {
    const minSlot = createSlot([
      createToken('op', '−'),
      ...'2147483648'.split('').map((d) => createToken('digit', d)),
    ]);
    expect(evaluateBaseNSlot(minSlot, 'DEC')).toBe(-2147483648);

    const negOverflow = createSlot([
      createToken('func', 'Neg('),
      createToken('basePrefix', 'h'),
      ...'80000000'.split('').map((d) => createToken('digit', d)),
      createToken('punct', ')'),
    ]);
    expect(() => evaluateBaseNSlot(negOverflow, 'DEC')).toThrow(
      expect.objectContaining({ code: 'Math ERROR' })
    );

    const swallowed = createSlot([
      createToken('basePrefix', 'h'),
      createToken('digit', '1'),
      createToken('basePrefix', 'd'),
      createToken('digit', '2'),
    ]);
    expect(() => evaluateBaseNSlot(swallowed, 'DEC')).toThrow(
      expect.objectContaining({ code: 'Syntax ERROR' })
    );
  });

  it('BUG-11: Auto-Ans continuation on CONV, ▶r∠θ, and BASE-N bitwise ops', () => {
    let s = createInitialState(false);
    s = press(s, 'N1', 'N0', 'EQUALS', 'SHIFT', 'N8', 'N0', 'N1', 'EQUALS');
    expect(Number(s.resultDecimal)).toBeCloseTo(25.4, 8);

    let c = createInitialState(false);
    c = press(c, 'MODE', 'N2', 'N3', 'ADD', 'N4', 'ENG', 'EQUALS', 'SHIFT', 'N2', 'N3', 'EQUALS');
    expect(c.resultText).toContain('5∠53.130102');

    let b = createInitialState(false);
    b = press(b, 'MODE', 'N4', 'N6', 'EQUALS', 'SHIFT', 'N3', 'N1', 'N3', 'EQUALS');
    expect(b.resultText).toBe('2');
  });

  it('BUG-12, BUG-23, BUG-24: Smart fraction wrap, non-destructive DEL unwrap, and 2D vertical nav', () => {
    // (1+2)^2 + fraction -> wraps whole (1+2)^2
    const expr = createSlot([
      createToken('punct', '('),
      createToken('digit', '1'),
      createToken('op', '+'),
      createToken('digit', '2'),
      createToken('punct', ')'),
      createPower([createToken('digit', '2')]),
    ]);
    const wrapped = insertFractionSmart(expr, createRootCursor(expr.nodes.length));
    expect(serializeToLineIO(wrapped.root)).toBe('((1+2)^(2))/()');

    // DEL at index 0 of fraction num preserves den
    const f = createSlot([createFraction([createToken('digit', '1')], [createToken('digit', '2')])]);
    const del = deleteBackward(f, { path: [{ nodeIndex: 0, slotKey: 'num' }], index: 0 });
    expect(serializeToLineIO(del.root)).toBe('12');

    // Vertical nav on logBase & mixedFraction
    const lb = createSlot([createLogBase([createToken('digit', '2')], [createToken('digit', '8')])]);
    expect(moveUp(lb, { path: [{ nodeIndex: 0, slotKey: 'arg' }], index: 0 }).cursor?.path).toEqual([
      { nodeIndex: 0, slotKey: 'base' },
    ]);
    const mf = createSlot([
      createMixedFraction([createToken('digit', '1')], [createToken('digit', '2')], [createToken('digit', '3')]),
    ]);
    expect(moveDown(mf, { path: [{ nodeIndex: 0, slotKey: 'whole' }], index: 0 }).cursor?.path).toEqual([
      { nodeIndex: 0, slotKey: 'num' },
    ]);
  });

  it('BUG-13 & BUG-14: Mid-expr negation and strict parseCellValue errors in prompts', () => {
    let s = createInitialState(false);
    s = press(s, 'ALPHA', 'RPAREN', 'ALPHA', 'CALC', 'N5', 'SHIFT', 'CALC');
    s = press(s, 'NEG', 'N2', 'ADD', 'NEG', 'N3');
    expect(s.promptInput).toBe('-2+-3');

    s = press(s, 'N1', 'DIV', 'N0');
    // Force clean 1/0 guess
    s = { ...s, promptInput: '1/0', promptPristine: false };
    s = press(s, 'EQUALS');
    expect(s.screen).toBe('ERROR');
    expect(s.error?.code).toBe('Math ERROR');
  });

  it('BUG-15 & BUG-22: Relative det threshold in LIN2 and accurate double root + exact in CUBIC', () => {
    const l2 = solveLinear2x2(1e-7, 0, 1e-7, 0, 1e-7, 2e-7);
    expect((l2[0].value as { re: number }).re).toBeCloseTo(1, 10);
    expect((l2[1].value as { re: number }).re).toBeCloseTo(2, 10);

    const c = solveCubic(1, -4, 5, -2);
    expect((c[0].value as { re: number }).re).toBeCloseTo(2, 10);
    expect((c[1].value as { re: number }).re).toBeCloseTo(1, 10);
    expect(c[1].exact).toBeDefined();
  });

  it('BUG-16: MATRIX/VECTOR implicit mul with √, π, Abs and bare `.` error', () => {
    const A: Matrix = { rows: 2, cols: 2, data: [[1, 0], [0, 1]] };
    const mats = { MatA: A, MatB: A, MatC: A, MatAns: A };
    const mSlot = createSlot([createToken('digit', '2'), createSqrt([createToken('digit', '4')]), createToken('mat', 'MatA')]);
    const mr = evaluateMatrixSlot(mSlot, mats, makeCtx());
    expect(mr.kind === 'matrix' && mr.value.data[0][0]).toBe(4);

    const badDot = createSlot([createToken('dot', '.')]);
    expect(() => evaluateMatrixSlot(badDot, mats, makeCtx())).toThrow(
      expect.objectContaining({ code: 'Syntax ERROR' })
    );

    const vSlot = createSlot([createToken('digit', '2'), createSqrt([createToken('digit', '4')]), createToken('vct', 'VctA')]);
    const vr = evaluateVectorSlot(vSlot, { VctA: [1, 2, 3], VctB: [0, 0, 0], VctC: [0, 0, 0], VctAns: [0, 0, 0] }, makeCtx());
    expect(vr).toEqual({ kind: 'vector', value: [4, 8, 12] });
  });

  it('BUG-17 & BUG-18: CMPLX ×10^/FIX/arg(0) and precision formatting (SCI 0, ENG −, clamp)', () => {
    const sciC = createSlot([createToken('digit', '1'), createToken('exp10', '×10^'), createToken('digit', '2')]);
    expect(evaluateComplexSlot(sciC, { angleUnit: 'DEG', defaultFormat: 'a+bi', vars: {} }).value.re).toBe(100);
    expect(formatComplex({ re: 1, im: 2 }, 'a+bi', 'DEG', 'DOT', 'FIX', 2, 5)).toBe('1.00+2.00i');
    expect(() => cArg({ re: 0, im: 0 }, 'DEG')).toThrow(expect.objectContaining({ code: 'Math ERROR' }));

    expect(formatDecimal(new CalcDecimal('123456'), { format: 'SCI', fixDigits: 2, sciDigits: 0, decimalSep: 'DOT' })).toBe('1.23456×10^5');
    expect(formatDecimal(new CalcDecimal('0.00123'), { format: 'NORM1', fixDigits: 2, sciDigits: 5, decimalSep: 'DOT', engShift: -3 })).toBe('1.23×10^−3');
  });

  it('BUG-20 & BUG-25: Exact π÷π, 1/(√3+√2), (1+√2)(1+√3), (-8)^(1/3), (1+2)3, and parsePlainExpressionToSlot', () => {
    expect(exactToString(exactDiv({ kind: 'pi', num: 1n, den: 1n }, { kind: 'pi', num: 1n, den: 1n })!)).toBe('1');
    expect(exactToString(exactDiv({ kind: 'rational', num: 1n, den: 1n }, makeSurd(0n, 1n, 3n, 1n, 2n, 1n))!)).toBe('√3−√2');
    expect(exactToString(exactMul(makeSurd(1n, 1n, 2n, 0n, 0n, 1n), makeSurd(1n, 1n, 3n, 0n, 0n, 1n))!)).toBe('1+√2+√3+√6');

    const cbrtNeg = createSlot([
      createToken('punct', '('),
      createToken('op', '−'),
      createToken('digit', '8'),
      createToken('punct', ')'),
      createPower([createFraction([createToken('digit', '1')], [createToken('digit', '3')])]),
    ]);
    expect(evaluateSlot(cbrtNeg, makeCtx()).decimal.toNumber()).toBe(-2);

    const impRight = createSlot([
      createToken('punct', '('),
      createToken('digit', '1'),
      createToken('op', '+'),
      createToken('digit', '2'),
      createToken('punct', ')'),
      createToken('digit', '3'),
    ]);
    expect(evaluateSlot(impRight, makeCtx()).decimal.toNumber()).toBe(9);

    expect(parsePlainExpressionToSlot('sinh⁻¹(0)').nodes.length).toBeGreaterThan(0);
    expect(parsePlainExpressionToSlot('Rnd(1÷3)').nodes.length).toBeGreaterThan(0);
    expect(parsePlainExpressionToSlot('RanInt#(5,1)').nodes.length).toBeGreaterThan(0);
    expect(parsePlainExpressionToSlot('√-4').nodes.length).toBeGreaterThan(0);
  });

  it('BUG-21, BUG-27, BUG-28: STAT sy/n=1/quadratic x̂, switchMode resets modifiers, guarded SHIFT menus', () => {
    const one = computeStatSummary('1-VAR', [{ x: 5, y: 0, freq: 1 }]);
    expect(() => lookupStatValue(one, 'sx')).toThrow(expect.objectContaining({ code: 'Math ERROR' }));

    const quad = computeStatSummary('_+CX2', [
      { x: 0, y: 0, freq: 1 },
      { x: 1, y: 1, freq: 1 },
      { x: 2, y: 4, freq: 1 },
    ]);
    expect(estimateX(quad, 9)).toBeCloseTo(3, 9);

    // switchMode clears stoArmed and SHIFT+2 in COMP is a no-op
    let s = createInitialState(false);
    s = press(s, 'SHIFT', 'N2');
    expect(s.screen).toBe('MAIN');
    s = press(s, 'SHIFT', 'RCL', 'MODE', 'N2');
    expect(s.stoArmed).toBe(false);
  });
});
