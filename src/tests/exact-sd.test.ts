import { describe, expect, it } from 'vitest';
import { createFraction, createSlot, createSqrt, createToken } from '../engine/ast/types';
import { evaluateSlot, type EvalContext } from '../engine/core/evaluator';
import { exactToString } from '../engine/core/exact';
import { CalcDecimal } from '../engine/core/precision';

function ctx(angleUnit: 'DEG' | 'RAD' = 'DEG'): EvalContext {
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

describe('Phase 3 — Exact Symbolic Engine & S⇔D / ab/c⇔d/c', () => {
  it('computes 1/3 + 1/6 = 1/2 exactly', () => {
    const slot = createSlot([
      createFraction([createToken('digit', '1')], [createToken('digit', '3')]),
      createToken('op', '+'),
      createFraction([createToken('digit', '1')], [createToken('digit', '6')]),
    ]);
    const res = evaluateSlot(slot, ctx());
    expect(exactToString(res.exact!)).toBe('1/2');
    expect(res.decimal.toNumber()).toBe(0.5);
  });

  it('toggles improper d/c and mixed a b/c fraction formatting', () => {
    const slot = createSlot([
      createFraction([createToken('digit', '7')], [createToken('digit', '3')]),
    ]);
    const res = evaluateSlot(slot, ctx());
    expect(exactToString(res.exact!, 'd/c')).toBe('7/3');
    expect(exactToString(res.exact!, 'ab/c')).toBe('2 1/3');
  });

  it('computes exact trig values: sin(60°)=√3/2, sin(15°)=(√6−√2)/4, tan(30°)=√3/3', () => {
    const s60 = evaluateSlot(
      createSlot([createToken('func', 'sin('), createToken('digit', '6'), createToken('digit', '0'), createToken('punct', ')')]),
      ctx('DEG')
    );
    expect(exactToString(s60.exact!)).toBe('√3/2');

    const s15 = evaluateSlot(
      createSlot([createToken('func', 'sin('), createToken('digit', '1'), createToken('digit', '5'), createToken('punct', ')')]),
      ctx('DEG')
    );
    expect(exactToString(s15.exact!)).toBe('(√6−√2)/4');

    const t30 = evaluateSlot(
      createSlot([createToken('func', 'tan('), createToken('digit', '3'), createToken('digit', '0'), createToken('punct', ')')]),
      ctx('DEG')
    );
    expect(exactToString(t30.exact!)).toBe('√3/3');
  });

  it('rationalizes surd denominators and computes exact π multiples', () => {
    const invS2 = evaluateSlot(
      createSlot([createFraction([createToken('digit', '1')], [createSqrt([createToken('digit', '2')])])]),
      ctx()
    );
    expect(exactToString(invS2.exact!)).toBe('√2/2');

    const asin1 = evaluateSlot(
      createSlot([createToken('func', 'sin⁻¹('), createToken('digit', '1'), createToken('punct', ')')]),
      ctx('RAD')
    );
    expect(exactToString(asin1.exact!)).toBe('π/2');
  });
});
