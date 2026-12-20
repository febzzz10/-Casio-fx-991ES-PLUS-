import { describe, expect, it } from 'vitest';
import { createFraction, createSlot, createSqrt, createToken } from '../engine/ast/types';
import { evaluateSlot, parsePlainExpressionToSlot, type EvalContext } from '../engine/core/evaluator';
import { exactAdd, exactDiv, exactMul, exactToString, makeSurd } from '../engine/core/exact';
import { CalcDecimal } from '../engine/core/precision';
import { evaluateBaseNSlot } from '../engine/modes/baseN';
import { formatComplexExact } from '../engine/modes/complex';
import { solveQuadratic } from '../engine/modes/equation';
import { evaluateMatrixSlot, type Matrix } from '../engine/modes/matrix';
import { evaluateVectorSlot } from '../engine/modes/vector';
import { calculatorReducer, createInitialState, extractPersistedState, type CalculatorState } from '../state/calculatorStore';
import { loadPersistedState, savePersistedState } from '../state/persistence';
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

describe('All Limitations Fixed', () => {
  it('supports binomial surd rationalization, multiplication, and mixed π + rational forms', () => {
    // 1 / (1 + √2) = -1 + √2
    const one = { kind: 'rational' as const, num: 1n, den: 1n };
    const onePlusS2 = makeSurd(1n, 1n, 2n, 0n, 0n, 1n);
    const rat = exactDiv(one, onePlusS2);
    expect(exactToString(rat!)).toBe('−1+√2');

    // (1 + √2) * (1 + √2) = 3 + 2√2
    const prod = exactMul(onePlusS2, onePlusS2);
    expect(exactToString(prod!)).toBe('3+2√2');

    // π + 1 and 2*(π + 1)
    const pi = { kind: 'pi' as const, num: 1n, den: 1n };
    const piPlus1 = exactAdd(pi, one);
    expect(exactToString(piPlus1!)).toBe('π+1');
    const twoPiPlus2 = exactMul({ kind: 'rational', num: 2n, den: 1n }, piPlus1!);
    expect(exactToString(twoPiPlus2!)).toBe('2π+2');

    // End-to-end evaluator: 1 / (2 - √3) = 2 + √3
    const slot = createSlot([
      createFraction(
        [createToken('digit', '1')],
        [createToken('digit', '2'), createToken('op', '−'), createSqrt([createToken('digit', '3')])]
      ),
    ]);
    const res = evaluateSlot(slot, makeCtx());
    expect(exactToString(res.exact!)).toBe('2+√3');
  });

  it('parses DMS sexagesimal literals (12°30°45° = 12.5125)', () => {
    let s = createInitialState(false);
    s = press(s, 'N1', 'N2', 'DMS', 'N3', 'N0', 'DMS', 'N4', 'N5', 'DMS', 'EQUALS');
    expect(Number(s.resultDecimal)).toBeCloseTo(12.5125, 10);

    // Toggle result back to DMS string
    s = press(s, 'DMS');
    expect(s.resultText).toBe('12°30′45″');
  });

  it('supports auto-Ans continuation on binary/postfix operators after =', () => {
    let s = createInitialState(false);
    s = press(s, 'N5', 'EQUALS', 'ADD', 'N3', 'EQUALS');
    expect(s.resultText).toBe('8');
    // Postfix x² continuation
    s = press(s, 'SQR', 'EQUALS');
    expect(s.resultText).toBe('64');
  });

  it('supports persistent SHIFT+ALPHA alpha-lock', () => {
    let s = createInitialState(false);
    s = press(s, 'SHIFT', 'ALPHA');
    expect(s.alphaLocked).toBe(true);
    expect(s.alphaArmed).toBe(true);
    // Typing A and B keeps alpha armed
    s = press(s, 'NEG', 'DMS');
    expect(s.expr.nodes).toHaveLength(2);
    expect(s.alphaArmed).toBe(true);
    // Pressing ALPHA unlocks
    s = press(s, 'ALPHA');
    expect(s.alphaLocked).toBe(false);
    expect(s.alphaArmed).toBe(false);
  });

  it('supports exact S⇔D in EQN and CMPLX results', () => {
    // x² - x - 1 = 0 => (1 + √5)/2
    const roots = solveQuadratic(1, -1, -1);
    expect(exactToString(roots[0].exact!)).toBe('(1+√5)/2');

    // CMPLX exact rational
    expect(formatComplexExact({ re: 0.5, im: -1.5 }, 'a+bi', 'DEG')).toBe('1/2−3/2i');

    // EQN_RESULT S⇔D toggle in store
    let s = createInitialState(false);
    s = press(s, 'MODE', 'N5', 'N3', 'N1', 'EQUALS', 'NEG', 'N1', 'EQUALS', 'NEG', 'N1', 'EQUALS');
    expect(s.screen).toBe('EQN_RESULT');
    expect(s.eqnShowExact).toBe(true);
    s = press(s, 'SD');
    expect(s.eqnShowExact).toBe(false);
  });

  it('supports expression-capable prompt/grid editors via parsePlainExpressionToSlot', () => {
    const slot = parsePlainExpressionToSlot('√(4)+π/π');
    expect(evaluateSlot(slot, makeCtx('RAD')).decimal.toNumber()).toBeCloseTo(3, 10);

    // TABLE Start = 1+1 = 2, End = 2*2 = 4, Step = 1
    let s = createInitialState(false);
    s = press(
      s, 'MODE', 'N7', 'ALPHA', 'RPAREN', 'EQUALS',
      'N1', 'ADD', 'N1', 'EQUALS',
      'N2', 'MUL', 'N2', 'EQUALS',
      'N1', 'EQUALS'
    );
    expect(s.screen).toBe('TABLE_GRID');
    expect(s.tableRows.map((r) => r.x)).toEqual([2, 3, 4]);
  });

  it('supports scalar trig/sqrt/vars inside MATRIX and VECTOR formulas and shared BASE-N vars', () => {
    const A: Matrix = { rows: 2, cols: 2, data: [[2, 4], [6, 8]] };
    const mSlot = createSlot([
      createToken('func', 'sin('),
      createToken('digit', '3'),
      createToken('digit', '0'),
      createToken('punct', ')'),
      createToken('op', '×'),
      createToken('mat', 'MatA'),
    ]);
    const mRes = evaluateMatrixSlot(mSlot, { MatA: A, MatB: A, MatC: A, MatAns: A }, makeCtx('DEG'));
    expect(mRes.kind).toBe('matrix');
    if (mRes.kind === 'matrix') {
      expect(mRes.value.data).toEqual([[1, 2], [3, 4]]);
    }

    const vSlot = createSlot([
      createSqrt([createToken('digit', '4')]),
      createToken('vct', 'VctA'),
    ]);
    const vRes = evaluateVectorSlot(vSlot, { VctA: [1, 2, 3], VctB: [0, 0, 0], VctC: [0, 0, 0], VctAns: [0, 0, 0] }, makeCtx());
    expect(vRes).toEqual({ kind: 'vector', value: [2, 4, 6] });

    // BASE-N shared variable X
    const bSlot = createSlot([createToken('var', 'X'), createToken('op', '+'), createToken('digit', '5')]);
    expect(evaluateBaseNSlot(bSlot, 'DEC', 0, { X: 10 })).toBe(15);
  });

  it('persists STAT rows, MatA–C, and VctA–C and exposes 2-page STAT_SUM_MENU', () => {
    let s = createInitialState(false);
    s = {
      ...s,
      statModel: 'A+BX',
      statRows: [{ x: 1, y: 3, freq: 1 }, { x: 2, y: 5, freq: 1 }],
      matrices: { ...s.matrices, MatA: { rows: 2, cols: 2, data: [[7, 8], [9, 10]] } },
      vectors: { ...s.vectors, VctA: [3, 4, 5] },
    };
    savePersistedState(extractPersistedState(s));
    const loaded = loadPersistedState();
    expect(loaded.statModel).toBe('A+BX');
    expect(loaded.statRows).toHaveLength(2);
    expect(loaded.matrices?.MatA.data).toEqual([[7, 8], [9, 10]]);
    expect(loaded.vectors?.VctA).toEqual([3, 4, 5]);

    // 2-page STAT_SUM_MENU -> DOWN -> 1 inserts Σx²y (in STAT mode)
    s = { ...s, mode: 'STAT' };
    s = press(s, 'SHIFT', 'N1', 'N3');
    expect(s.screen).toBe('STAT_SUM_MENU');
    expect(s.menuPage).toBe(0);
    s = press(s, 'DOWN');
    expect(s.menuPage).toBe(1);
    s = press(s, 'N1');
    expect(s.expr.nodes[0]).toMatchObject({ type: 'token', kind: 'stat', value: 'Σx²y' });
  });
});
