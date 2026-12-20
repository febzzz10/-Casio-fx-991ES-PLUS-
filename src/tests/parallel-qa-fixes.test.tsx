import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import type { KeyId } from '../data/keymap';
import { deleteBackward, insertFractionSmart } from '../engine/ast/cursor';
import { serializeToLineIO } from '../engine/ast/serializer';
import {
  createLogBase,
  createMixedFraction,
  createPower,
  createRootCursor,
  createSlot,
  createToken,
} from '../engine/ast/types';
import { differentiate, integrate, summation } from '../engine/core/calculus';
import { evaluateSlot, parsePlainExpressionToSlot, type EvalContext } from '../engine/core/evaluator';
import {
  exactAdd,
  exactDiv,
  exactMul,
  exactQuadraticRoots,
  exactToAst,
  exactToString,
  hasExactForm,
  makeSurd,
} from '../engine/core/exact';
import { CalcDecimal, formatDMS, formatDecimal, round15 } from '../engine/core/precision';
import { solveEquation, splitEquationSlot } from '../engine/core/solver';
import { evaluateBaseNSlot } from '../engine/modes/baseN';
import {
  cArg,
  cClean,
  evaluateComplexSlot,
  formatComplexExact,
} from '../engine/modes/complex';
import {
  solveCubic,
  solveLinear2x2,
  solveLinear3x3,
  solveQuadratic,
} from '../engine/modes/equation';
import { evaluateMatrixSlot, matInv, type Matrix } from '../engine/modes/matrix';
import {
  computeStatSummary,
  lookupStatValue,
  normalP,
  normalR,
} from '../engine/modes/statistics';
import { evaluateVectorSlot } from '../engine/modes/vector';
import { calculatorReducer, createInitialState, type CalculatorState } from '../state/calculatorStore';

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

describe('Parallel Multi-Team QA Audit Fixes (T1..T4)', () => {
  describe('Team 1 — Core Math, Exact S⇔D, Evaluator, Calculus & SOLVE', () => {
    it('T1-01 & T1-02 & T1-07: exp10 precedence and mixed PowerNode+^ right-associativity', () => {
      // 1×10^2^2 -> (1×10^2)^2 = 10000
      const expPow = createSlot([
        createToken('digit', '1'),
        createToken('exp10', '×10^'),
        createToken('digit', '2'),
        createToken('op', '^'),
        createToken('digit', '2'),
      ]);
      expect(evaluateSlot(expPow, makeCtx()).decimal.toNumber()).toBe(10000);

      // 1×10^2(4) -> 100 * 4 = 400
      const expParen = createSlot([
        createToken('digit', '1'),
        createToken('exp10', '×10^'),
        createToken('digit', '2'),
        createToken('punct', '('),
        createToken('digit', '4'),
        createToken('punct', ')'),
      ]);
      expect(evaluateSlot(expParen, makeCtx()).decimal.toNumber()).toBe(400);

      // 2^3×10^2 -> 8 * 100 = 800
      const powThenExp = createSlot([
        createToken('digit', '2'),
        createToken('op', '^'),
        createToken('digit', '3'),
        createToken('exp10', '×10^'),
        createToken('digit', '2'),
      ]);
      expect(evaluateSlot(powThenExp, makeCtx()).decimal.toNumber()).toBe(800);

      // 2^(3) ^ 2 mixed PowerNode + '^' token -> 2^(3^2) = 512
      const mixed = createSlot([
        createToken('digit', '2'),
        createPower([createToken('digit', '3')]),
        createToken('op', '^'),
        createToken('digit', '2'),
      ]);
      expect(evaluateSlot(mixed, makeCtx()).decimal.toNumber()).toBe(512);
    });

    it('T1-03: (sin(15)÷101)^2 evaluates without null-assertion crash', () => {
      const slot = parsePlainExpressionToSlot('(sin(15)÷101)^2');
      const val = evaluateSlot(slot, makeCtx('DEG')).decimal.toNumber();
      expect(val).toBeCloseTo((Math.sin((15 * Math.PI) / 180) / 101) ** 2, 12);
    });

    it('T1-04, T1-05, T1-22, T1-23, T1-24: exact.ts normalization, extra surds, zero-π, large roots', () => {
      // (√3+√2) / -2 -> positive den
      const s = makeSurd(0n, 1n, 3n, 1n, 2n, 1n);
      const negDiv = exactDiv(s, { kind: 'rational', num: -2n, den: 1n });
      expect(negDiv).not.toBeNull();
      if (negDiv && negDiv.kind === 'surd') {
        expect(negDiv.den > 0n).toBe(true);
      }

      // (√3+√2)*(√3−√2) = 1
      const sConj = makeSurd(0n, 1n, 3n, -1n, 2n, 1n);
      const prod = exactMul(s, sConj);
      expect(prod && exactToString(prod)).toBe('1');

      // (√3+√2)/(√3−√2) = 5+2√6
      const quot = exactDiv(s, sConj);
      expect(quot && exactToString(quot)).toBe('5+2√6');

      // Extra-term surd is never silently dropped when adding rational
      const three = exactMul(
        makeSurd(1n, 1n, 2n, 0n, 0n, 1n),
        makeSurd(1n, 1n, 3n, 0n, 0n, 1n)
      ); // 1 + √2 + √3 + √6 (has extra terms)
      expect(three && exactToString(three)).toBe('1+√2+√3+√6');
      expect(exactAdd(three!, { kind: 'rational', num: 1n, den: 1n })).toBeNull();

      // T1-22: 0π has no exact form and exactToAst omits 0π
      const zeroPi = { kind: 'pi' as const, num: 0n, den: 1n };
      expect(hasExactForm(zeroPi)).toBe(false);
      const zeroPiAst = exactToAst({ kind: 'pi', num: 0n, den: 1n, offsetNum: 1n, offsetDen: 2n });
      expect(zeroPiAst && serializeToLineIO(zeroPiAst)).not.toContain('π');

      // T1-23: large perfect square discriminant simplifies in exactQuadraticRoots
      const qr = exactQuadraticRoots(1, -10002, 10002 - 1); // (x - 1)(x - 10001) -> disc = 10000^2 = 1e8
      expect(qr).not.toBeNull();
      expect(exactToString(qr!.x1Re)).toBe('10001');
      expect(qr!.x2Re && exactToString(qr!.x2Re)).toBe('1');
    });

    it('T1-06, T1-11, T1-12: differentiate discontinuities, integrate scaling/peaks, Neumaier summation', () => {
      // Poles, corners, step discontinuities throw Math ERROR
      expect(() => differentiate((x) => 1 / x, 0)).toThrow(expect.objectContaining({ code: 'Math ERROR' }));
      expect(() => differentiate((x) => 1 / (x * x), 0)).toThrow(expect.objectContaining({ code: 'Math ERROR' }));
      expect(() => differentiate((x) => Math.abs(x), 0)).toThrow(expect.objectContaining({ code: 'Math ERROR' }));
      expect(() => differentiate((x) => (x < 0 ? 0 : 1), 0)).toThrow(expect.objectContaining({ code: 'Math ERROR' }));

      // Large-scale integral converges quickly
      expect(integrate((x) => 1e10 * Math.sin(x), 0, Math.PI)).toBeCloseTo(2e10, -3);
      // Narrow peak detected
      const peak = integrate((x) => Math.exp(-1e6 * (x - 0.37) ** 2), 0, 1);
      expect(peak).toBeCloseTo(Math.sqrt(Math.PI) * 1e-3, 5);
      // Endpoint singularity 1/√x throws Math ERROR or converges close to 2
      expect(integrate((x) => 1 / Math.sqrt(x), 0, 1)).toBeCloseTo(2, 1);

      // Neumaier summation handles |v| > |total|
      const neumaier = summation((k) => (k === 1 ? 1 : k === 2 ? 1e16 : k === 3 ? 1 : -1e16), 1, 4);
      expect(neumaier).toBe(2);
    });

    it('T1-08, T1-09, T1-10, T1-19, T1-20: precision rounding & formatting guards', () => {
      expect(() => round15(new CalcDecimal('9.9999999999999995e99'))).toThrow(
        expect.objectContaining({ code: 'Math ERROR' })
      );
      // FIX 10-digit cap
      const fixBig = formatDecimal(new CalcDecimal('12345678901'), {
        format: 'FIX', fixDigits: 2, sciDigits: 5, decimalSep: 'DOT',
      });
      expect(fixBig).toContain('×10^');

      // SCI 1 rollover (SCI 0 = 10 sig digits; SCI 0 rollover happens at 9.9999999996)
      const sciRoll = formatDecimal(new CalcDecimal('9.9999999996'), {
        format: 'SCI', fixDigits: 2, sciDigits: 0, decimalSep: 'DOT',
      });
      expect(sciRoll).toBe('1×10^1');
      const sci1Roll = formatDecimal(new CalcDecimal('9.6'), {
        format: 'SCI', fixDigits: 2, sciDigits: 1, decimalSep: 'DOT',
      });
      expect(sci1Roll).toBe('1×10^1');

      // No −0 / −0.00 / −0°0′0″
      expect(formatDecimal(new CalcDecimal('-1e-12'), {
        format: 'FIX', fixDigits: 2, sciDigits: 5, decimalSep: 'DOT',
      })).toBe('0.00');
      expect(formatDMS(new CalcDecimal('-1e-12'))).toBe('0°0′0″');

      // ENG zero uses Unicode minus
      const engZero = formatDecimal(new CalcDecimal('0'), {
        format: 'NORM1', fixDigits: 2, sciDigits: 5, decimalSep: 'DOT', engShift: -3,
      });
      expect(engZero).toBe('0×10^−3');
    });

    it('T1-13, T1-14, T1-15: solveEquation pole skip, residual check, multiple =', () => {
      // 1/(x-0.3) = 1 -> x = 1.3 (must not bracket across pole at 0.3)
      const poleRes = solveEquation(
        (x) => 1 / (x - 0.3),
        () => 1,
        0
      );
      expect(poleRes.x).toBeCloseTo(1.3, 6);

      // 1e15 * x - 1 = 0 -> x = 1e-15 (must not snap to 0)
      const tiny = solveEquation((x) => 1e15 * x - 1, () => 0, 0);
      expect(tiny.x).toBeCloseTo(1e-15, 20);

      // Multiple '=' rejected
      const multiEq = createSlot([
        createToken('var', 'X'),
        createToken('op', '='),
        createToken('digit', '1'),
        createToken('op', '='),
        createToken('digit', '2'),
      ]);
      expect(() => splitEquationSlot(multiEq)).toThrow(expect.objectContaining({ code: 'Syntax ERROR' }));
    });

    it('T1-16, T1-17, T1-18, T1-21: plain parser, negative mixedFraction, DMS_SEP, Ran#', () => {
      for (const expr of ['1e−3', '√X', '√e', 'Pol(3,4)', 'Rec(5,0)', 'asin(0.5)', 'PreAns']) {
        expect(parsePlainExpressionToSlot(expr).nodes.length).toBeGreaterThan(0);
      }

      // Negative mixedFraction −1 1/2 keeps exact rational −3/2
      const negMf = createSlot([
        createToken('op', '−'),
        createMixedFraction([createToken('digit', '1')], [createToken('digit', '1')], [createToken('digit', '2')]),
      ]);
      const mr = evaluateSlot(negMf, makeCtx());
      expect(mr.decimal.toNumber()).toBe(-1.5);
      expect(mr.exact && exactToString(mr.exact)).toBe('−3/2');

      // 1°2X° throws Syntax ERROR
      const badDms = createSlot([
        createToken('digit', '1'),
        createToken('postfix', 'DMS_SEP', '°'),
        createToken('digit', '2'),
        createToken('var', 'X'),
        createToken('postfix', 'DMS_SEP', '°'),
      ]);
      expect(() => evaluateSlot(badDms, makeCtx())).toThrow(expect.objectContaining({ code: 'Syntax ERROR' }));

      // Ran# stays in [0.000, 0.999]
      const ranSlot = createSlot([createToken('const', 'Ran#')]);
      for (let i = 0; i < 30; i++) {
        const v = evaluateSlot(ranSlot, makeCtx()).decimal.toNumber();
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(0.999);
      }
    });
  });

  describe('Team 2 — AST, Cursor, UI & Keyboard', () => {
    it('T2-01: Shift+1 (!) inserts factorial (!) and 5! evaluates to 120', () => {
      render(<App />);
      fireEvent.keyDown(window, { key: '5' });
      fireEvent.keyDown(window, { key: 'Shift' });
      fireEvent.keyDown(window, { key: '!', shiftKey: true });
      fireEvent.keyDown(window, { key: 'Enter' });
      expect(screen.getByText('120')).toBeInTheDocument();
    });

    it('T2-02 / T3-01 & T2-07: BASE-N HEX B/DMS and Shift+a guard', () => {
      let s = createInitialState(false);
      s = press(s, 'MODE', 'N4', 'POW', 'DMS', 'EQUALS'); // HEX B = 11
      expect(s.resultText).toBe('B');

      // Tap+release SHIFT then NEG (a) in BASE-N must not insert ∠
      let s2 = createInitialState(false);
      s2 = press(s2, 'MODE', 'N4', 'POW', 'SHIFT', 'NEG');
      expect(serializeToLineIO(s2.expr)).not.toContain('∠');
    });

    it('T2-03 & T2-08: insertFractionSmart wraps !, logBase, exp10; DEL at power.exp[0] keeps exponent', () => {
      // (1+2)! -> ((1+2)!)/()
      const factSlot = createSlot([
        createToken('punct', '('),
        createToken('digit', '1'),
        createToken('op', '+'),
        createToken('digit', '2'),
        createToken('punct', ')'),
        createToken('postfix', '!'),
      ]);
      const wrappedFact = insertFractionSmart(factSlot, createRootCursor(factSlot.nodes.length));
      expect(serializeToLineIO(wrappedFact.root)).toBe('((1+2)!)/()');

      // log_2(8)
      const lbSlot = createSlot([createLogBase([createToken('digit', '2')], [createToken('digit', '8')])]);
      expect(serializeToLineIO(insertFractionSmart(lbSlot, createRootCursor(lbSlot.nodes.length)).root)).toContain('/()');

      // 2×10^3
      const expSlot = createSlot([
        createToken('digit', '2'),
        createToken('exp10', '×10^'),
        createToken('digit', '3'),
      ]);
      const wrappedExp = insertFractionSmart(expSlot, createRootCursor(expSlot.nodes.length));
      expect(serializeToLineIO(wrappedExp.root)).toBe('(2×10^3)/()');

      // deleteBackward at index 0 of populated power.exp preserves exponent
      const powSlot = createSlot([
        createToken('digit', '2'),
        createPower([createToken('digit', '3')]),
      ]);
      const del = deleteBackward(powSlot, { path: [{ nodeIndex: 1, slotKey: 'exp' }], index: 0 });
      expect(serializeToLineIO(del.root)).toContain('3');
    });

    it('T2-04: ignores Shift/Alt repeat, keeps SHIFT on unmapped Shift+S, disarms click SHIFT on Shift+*', () => {
      const { container } = render(<App />);
      fireEvent.keyDown(window, { key: 'Shift' });
      expect(container.querySelector('.shift-armed')).not.toBeNull();
      // Auto-repeat must not toggle off
      fireEvent.keyDown(window, { key: 'Shift', repeat: true });
      expect(container.querySelector('.shift-armed')).not.toBeNull();
      // Unmapped Shift+S must not clear SHIFT
      fireEvent.keyDown(window, { key: 'S', shiftKey: true });
      expect(container.querySelector('.shift-armed')).not.toBeNull();
      // Printable shifted chord '*' disarms SHIFT and inserts '×', not nPr
      fireEvent.keyDown(window, { key: '*', shiftKey: true });
      expect(container.querySelector('.shift-armed')).toBeNull();
      const spoken = container.querySelector('.lcd-glass .sr-only')?.textContent ?? '';
      expect(spoken).toContain('times');
      expect(spoken).not.toContain('P');
    });

    it('T2-05: Copy button copies EQN_RESULT root instead of 0', () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });
      render(<App />);
      // MODE -> 5:EQN -> 3:QUAD -> a=1, b=-5, c=6 -> X1 = 3
      fireEvent.keyDown(window, { key: 'm' });
      fireEvent.keyDown(window, { key: '5' });
      fireEvent.keyDown(window, { key: '3' });
      fireEvent.keyDown(window, { key: '1' });
      fireEvent.keyDown(window, { key: 'Enter' });
      fireEvent.keyDown(window, { key: '-' });
      fireEvent.keyDown(window, { key: '5' });
      fireEvent.keyDown(window, { key: 'Enter' });
      fireEvent.keyDown(window, { key: '6' });
      fireEvent.keyDown(window, { key: 'Enter' });
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
      expect(writeText).toHaveBeenCalledWith('3');
    });

    it('T2-06: ? modal blocks calculator keys and Escape closes modal without clearing LCD', () => {
      const { container } = render(<App />);
      fireEvent.keyDown(window, { key: '7' });
      fireEvent.click(screen.getByRole('button', { name: '?' }));
      expect(screen.getByRole('dialog', { name: /Reference Cover Sheet/i })).toBeInTheDocument();
      // Pressing 9 while modal is open must not leak into calculator
      fireEvent.keyDown(window, { key: '9' });
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: /Reference Cover Sheet/i })).toBeNull();
      // 7 is still there and 9 was not leaked
      const lcdText = container.querySelector('.lcd-glass')?.textContent ?? '';
      expect(lcdText).toContain('7');
      expect(lcdText).not.toContain('79');
    });
  });

  describe('Team 3 — CMPLX, BASE-N & EQN', () => {
    it('T3-02, T3-03, T3-11, T3-18, T3-19, T3-20: CMPLX parser & math edge cases', () => {
      const ctx = { angleUnit: 'DEG' as const, defaultFormat: 'a+bi' as const, vars: {} };
      // 2∠−90 = −2i
      const pol = createSlot([
        createToken('digit', '2'),
        createToken('op', '∠'),
        createToken('op', '−'),
        createToken('digit', '9'),
        createToken('digit', '0'),
      ]);
      const polVal = evaluateComplexSlot(pol, ctx).value;
      expect(polVal.re).toBeCloseTo(0, 10);
      expect(polVal.im).toBeCloseTo(-2, 10);

      // 1×10^2i = 100i
      const expI = createSlot([
        createToken('digit', '1'),
        createToken('exp10', '×10^'),
        createToken('digit', '2'),
        createToken('const', 'i'),
      ]);
      expect(evaluateComplexSlot(expI, ctx).value).toEqual({ re: 0, im: 100 });

      // tan(90°) throws Math ERROR
      const tan90 = createSlot([
        createToken('func', 'tan('),
        createToken('digit', '9'),
        createToken('digit', '0'),
        createToken('punct', ')'),
      ]);
      expect(() => evaluateComplexSlot(tan90, ctx)).toThrow(expect.objectContaining({ code: 'Math ERROR' }));

      // cClean preserves 1e-14
      expect(cClean({ re: 1e-14, im: 0 }).re).toBe(1e-14);
      // cArg(-1, -0) = +180°
      expect(cArg({ re: -1, im: -0 }, 'DEG')).toBe(180);
      // formatComplexExact drops zero im
      expect(formatComplexExact({ re: 1.5, im: 0 }, 'a+bi', 'DEG', 'd/c', 'DOT')).toBe('3/2');
      // (1+i)2 and i2 implicit multiplication
      const imp1 = createSlot([
        createToken('punct', '('),
        createToken('digit', '1'),
        createToken('op', '+'),
        createToken('const', 'i'),
        createToken('punct', ')'),
        createToken('digit', '2'),
      ]);
      expect(evaluateComplexSlot(imp1, ctx).value).toEqual({ re: 2, im: 2 });
    });

    it('T3-04/T4-04, T3-05, T3-10, T3-16, T3-17: CMPLX memory, S⇔D format, M indicator, CLR & stale prefix', () => {
      // Pure imaginary M+ lights M indicator in App
      const { container } = render(<App />);
      fireEvent.keyDown(window, { key: 'm' });
      fireEvent.keyDown(window, { key: '2' });
      fireEvent.click(container.querySelector('[data-key-id="ENG"]')!); // i
      fireEvent.click(container.querySelector('[data-key-id="MPLUS"]')!);
      const mAnn = Array.from(container.querySelectorAll('.lcd-ann')).find((el) => el.textContent === 'M');
      expect(mAnn?.className).toContain('is-on');

      // CLR Memory clears complexMemory
      let s = createInitialState(false);
      s = press(s, 'MODE', 'N2', 'ENG', 'MPLUS'); // M = i
      expect(s.complexMemory.M?.im).toBe(1);
      s = press(s, 'SHIFT', 'N9', 'N2', 'EQUALS');
      expect(s.complexMemory).toEqual({});

      // COMP writing M invalidates stale complexMemory.M
      s = press(s, 'MODE', 'N2', 'ENG', 'MPLUS');
      s = press(s, 'MODE', 'N1', 'N5', 'SHIFT', 'RCL', 'MPLUS');
      expect(s.complexMemory.M).toBeUndefined();

      // CMPLX S⇔D preserves FIX 2 formatting when toggling exact ↔ decimal
      let c = createInitialState(false);
      c = press(c, 'MODE', 'N2', 'SHIFT', 'MODE', 'N6', 'N2', 'N1', 'FRAC', 'N2', 'EQUALS');
      expect(c.resultText).toBe('0.50');
      c = press(c, 'SD');
      expect(c.resultText).toBe('1/2');
      c = press(c, 'SD');
      expect(c.resultText).toBe('0.50');
      // Next '=' clears stale resultPrefix
      c = press(c, 'N3', 'EQUALS');
      expect(c.resultPrefix).toBe('');
    });

    it('T3-12, T3-13, T3-14: BASE-N −d2147483648, RCL updates baseAns, M+ overflow', () => {
      const minDec = createSlot([
        createToken('op', '−'),
        createToken('basePrefix', 'd'),
        ...'2147483648'.split('').map((d) => createToken('digit', d)),
      ]);
      expect(evaluateBaseNSlot(minDec, 'HEX')).toBe(-2147483648);

      let b = createInitialState(false);
      b = press(b, 'MODE', 'N4', 'N9', 'EQUALS', 'SHIFT', 'RCL', 'NEG'); // A = 9
      b = press(b, 'N1', 'EQUALS', 'RCL', 'NEG');
      expect(b.baseAns).toBe(9);

      let ov = createInitialState(false);
      ov = press(ov, 'MODE', 'N4');
      ov = { ...ov, memory: { ...ov.memory, M: '2147483647' } };
      ov = press(ov, 'N1', 'MPLUS');
      expect(ov.screen).toBe('ERROR');
      expect(ov.error?.code).toBe('Math ERROR');
    });

    it('T3-06, T3-07, T3-08, T3-09, T3-15, T3-21: EQN scaled tolerances, Citardauq & exact roots', () => {
      // CUBIC (x-1000)^2 (x-1001) = x^3 - 3001x^2 + 3002000x - 1001000000
      const cub = solveCubic(1, -3001, 3002000, -1001000000);
      const reals = cub.map((r) => (r.value as { re: number }).re).sort((a, b) => a - b);
      expect(reals[0]).toBeCloseTo(1000, 4);
      expect(reals[1]).toBeCloseTo(1000, 4);
      expect(reals[2]).toBeCloseTo(1001, 4);

      // LIN2 scaled small system
      const l2 = solveLinear2x2(1e-12, 0, 1e-12, 0, 1e-12, 2e-12);
      expect((l2[0].value as { re: number }).re).toBeCloseTo(1, 9);
      expect((l2[1].value as { re: number }).re).toBeCloseTo(2, 9);

      // LIN3 scaled small system
      const l3 = solveLinear3x3([
        [1e-12, 0, 0, 1e-12],
        [0, 1e-12, 0, 2e-12],
        [0, 0, 1e-12, 3e-12],
      ]);
      expect((l3[0].value as { re: number }).re).toBeCloseTo(1, 9);
      expect((l3[1].value as { re: number }).re).toBeCloseTo(2, 9);
      expect((l3[2].value as { re: number }).re).toBeCloseTo(3, 9);

      // QUAD scaled & Citardauq
      const qScaled = solveQuadratic(1e-7, -3e-7, 2e-7);
      expect((qScaled[0].value as { re: number }).re).toBeCloseTo(2, 9);
      expect((qScaled[1].value as { re: number }).re).toBeCloseTo(1, 9);

      const qCit = solveQuadratic(1, 1e8, 1);
      const qVals = qCit.map((r) => (r.value as { re: number }).re);
      expect(qVals.some((v) => Math.abs(v + 1e-8) < 1e-15)).toBe(true);

      // QUAD a=0 exact rational
      const qLin = solveQuadratic(0, 2, -3);
      expect(qLin[0].exact && exactToString(qLin[0].exact)).toBe('3/2');
    });
  });

  describe('Team 4 — STAT, MATRIX, VECTOR, TABLE & Store', () => {
    it('T4-01, T4-05, T4-11, T4-14: shifted regression, 1-VAR overflow on lookup, normalP/R, r on quad', () => {
      const lin = computeStatSummary('A+BX', [
        { x: 1e7 + 1, y: 2, freq: 1 },
        { x: 1e7 + 2, y: 4, freq: 1 },
        { x: 1e7 + 3, y: 6, freq: 1 },
      ]);
      expect(lin.regB).toBeCloseTo(2, 6);

      // 1-VAR with 1e35 succeeds until Σx³ (1e105) or Σx⁴ (1e140) is requested
      const big = computeStatSummary('1-VAR', [{ x: 1e35, y: 0, freq: 1 }]);
      expect(big.n).toBe(1);
      expect(() => lookupStatValue(big, 'Σx⁴')).toThrow(expect.objectContaining({ code: 'Math ERROR' }));
      expect(() => lookupStatValue(big, 'Σx³')).toThrow(expect.objectContaining({ code: 'Math ERROR' }));

      // Normal tail accuracy
      expect(normalR(5)).toBeGreaterThan(2e-7);
      expect(normalR(5)).toBeLessThan(3.5e-7);
      expect(normalP(-5)).toBeCloseTo(normalR(5), 12);

      // Quad 'r' throws Math ERROR
      const quad = computeStatSummary('_+CX2', [
        { x: 0, y: 0, freq: 1 },
        { x: 1, y: 1, freq: 1 },
        { x: 2, y: 4, freq: 1 },
      ]);
      expect(() => lookupStatValue(quad, 'r')).toThrow(expect.objectContaining({ code: 'Math ERROR' }));
    });

    it('T4-02, T4-07, T4-08, T4-09, T4-10: MATRIX & VECTOR parser and small invertible matInv', () => {
      const A: Matrix = { rows: 2, cols: 2, data: [[1, 0], [0, 1]] };
      const B: Matrix = { rows: 3, cols: 3, data: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
      const mats = { MatA: A, MatB: B, MatC: A, MatAns: A };
      const vcts = { VctA: [1, 2, 3], VctB: [0, 0, 0], VctC: [0, 0, 0], VctAns: [0, 0, 0] };

      // sin(2×3) inside MATRIX works
      const sinMul = createSlot([
        createToken('func', 'sin('),
        createToken('digit', '2'),
        createToken('op', '×'),
        createToken('digit', '3'),
        createToken('punct', ')'),
      ]);
      const smr = evaluateMatrixSlot(sinMul, mats, makeCtx('DEG'));
      expect(smr.kind === 'scalar' && smr.value).toBeCloseTo(Math.sin((6 * Math.PI) / 180), 10);

      // sin(30×MatA throws Syntax ERROR instead of truncating
      const badMatInSin = createSlot([
        createToken('func', 'sin('),
        createToken('digit', '3'),
        createToken('digit', '0'),
        createToken('op', '×'),
        createToken('mat', 'MatA'),
      ]);
      expect(() => evaluateMatrixSlot(badMatInSin, mats, makeCtx())).toThrow(
        expect.objectContaining({ code: 'Syntax ERROR' })
      );

      // VectorParser 2^3 = 8
      const vPow = createSlot([createToken('digit', '2'), createToken('op', '^'), createToken('digit', '3')]);
      expect(evaluateVectorSlot(vPow, vcts, makeCtx())).toEqual({ kind: 'scalar', value: 8 });

      // exp10 in VECTOR
      const vExp = createSlot([createToken('digit', '2'), createToken('exp10', '×10^'), createToken('digit', '2')]);
      expect(evaluateVectorSlot(vExp, vcts, makeCtx())).toEqual({ kind: 'scalar', value: 200 });

      // MATRIX scalar overflow (> 1e100)
      const matOv = createSlot([
        createToken('digit', '1'),
        createToken('exp10', '×10^'),
        createToken('digit', '6'),
        createToken('digit', '0'),
        createToken('op', '×'),
        createToken('digit', '1'),
        createToken('exp10', '×10^'),
        createToken('digit', '6'),
        createToken('digit', '0'),
      ]);
      expect(() => evaluateMatrixSlot(matOv, mats, makeCtx())).toThrow(
        expect.objectContaining({ code: 'Math ERROR' })
      );

      // matInv(1e-7 * I) succeeds
      const tinyI: Matrix = { rows: 2, cols: 2, data: [[1e-7, 0], [0, 1e-7]] };
      const inv = matInv(tinyI);
      expect(inv.data[0][0]).toBeCloseTo(1e7, 0);
    });

    it('T4-03, T4-06, T4-12, T4-13, T4-15: store error codes, STAT empty =, replay/mode resets, bare -', () => {
      // T4-03: MatA (2x2) + MatB (3x3) preserves Dimension ERROR
      let s = createInitialState(false);
      s = {
        ...s,
        mode: 'MATRIX',
        matrices: {
          ...s.matrices,
          MatA: { rows: 2, cols: 2, data: [[1, 0], [0, 1]] },
          MatB: { rows: 3, cols: 3, data: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] },
        },
        expr: createSlot([createToken('mat', 'MatA'), createToken('op', '+'), createToken('mat', 'MatB')]),
      };
      s = press(s, 'EQUALS');
      expect(s.screen).toBe('ERROR');
      expect(s.error?.code).toBe('Dimension ERROR');

      // T4-06: STAT_EDITOR '=' on empty cell preserves existing row value
      let st = createInitialState(false);
      st = press(st, 'MODE', 'N3', 'N1', 'N4', 'N2', 'EQUALS');
      expect(st.statRows[0].x).toBe(42);
      st = press(st, 'UP', 'EQUALS');
      expect(st.statRows[0].x).toBe(42);

      // T4-12 & T4-13: replay & switchMode clear stale resultPolPair / resultRecPair / historyIndex
      let r = createInitialState(false);
      r = press(r, 'N1', 'ADD', 'N1', 'EQUALS');
      r = { ...r, resultPolPair: { r: '5', theta: '53' }, resultRecPair: { x: '3', y: '4' }, historyIndex: 0 };
      r = press(r, 'MODE', 'N2');
      expect(r.resultPolPair).toBeNull();
      expect(r.resultRecPair).toBeNull();
      expect(r.historyIndex).toBe(-1);

      // T4-15: bare '-' in prompt throws Syntax ERROR
      let p = createInitialState(false);
      p = press(p, 'ALPHA', 'RPAREN', 'ALPHA', 'CALC', 'N1', 'SHIFT', 'CALC');
      p = { ...p, promptInput: '-', promptPristine: false };
      p = press(p, 'EQUALS');
      expect(p.screen).toBe('ERROR');
      expect(p.error?.code).toBe('Syntax ERROR');
    });
  });
});
