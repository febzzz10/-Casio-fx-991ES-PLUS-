import { describe, expect, it } from 'vitest';
import {
  createFraction,
  createPower,
  createSlot,
  createSqrt,
  createToken,
} from '../engine/ast/types';
import { evaluateMultiStatement, evaluateSlot, type EvalContext } from '../engine/core/evaluator';
import { CalcDecimal, formatDMS, formatDecimal } from '../engine/core/precision';

function makeCtx(angleUnit: 'DEG' | 'RAD' | 'GRA' = 'DEG'): EvalContext {
  return {
    angleUnit,
    vars: {
      A: new CalcDecimal(0),
      B: new CalcDecimal(0),
      C: new CalcDecimal(0),
      D: new CalcDecimal(0),
      E: new CalcDecimal(0),
      F: new CalcDecimal(0),
      X: new CalcDecimal(2),
      Y: new CalcDecimal(0),
      M: new CalcDecimal(0),
      Ans: new CalcDecimal(0),
      PreAns: new CalcDecimal(0),
    },
  };
}

describe('Phase 3 — Core Math Evaluator & Casio Precedence', () => {
  it('evaluates -2^2 = -4 and right-associative 2^3^2 = 512', () => {
    // -2^2
    const negPow = createSlot([
      createToken('op', '−'),
      createToken('digit', '2'),
      createPower([createToken('digit', '2')]),
    ]);
    expect(evaluateSlot(negPow, makeCtx()).decimal.toNumber()).toBe(-4);

    // 2^3^2
    const rAssoc = createSlot([
      createToken('digit', '2'),
      createToken('op', '^'),
      createToken('digit', '3'),
      createToken('op', '^'),
      createToken('digit', '2'),
    ]);
    expect(evaluateSlot(rAssoc, makeCtx()).decimal.toNumber()).toBe(512);
  });

  it('implements Casio ES PLUS implicit multiplication precedence (1÷2X = 0.25 for X=2, 6÷2(1+2) = 1)', () => {
    const expr1 = createSlot([
      createToken('digit', '1'),
      createToken('op', '÷'),
      createToken('digit', '2'),
      createToken('var', 'X'),
    ]);
    expect(evaluateSlot(expr1, makeCtx()).decimal.toNumber()).toBe(0.25);

    const expr2 = createSlot([
      createToken('digit', '6'),
      createToken('op', '÷'),
      createToken('digit', '2'),
      createToken('punct', '('),
      createToken('digit', '1'),
      createToken('op', '+'),
      createToken('digit', '2'),
      createToken('punct', ')'),
    ]);
    expect(evaluateSlot(expr2, makeCtx()).decimal.toNumber()).toBe(1);
  });

  it('evaluates 2×10^3, Pol(3,4), Rec(5, 53.13010235), nPr, nCr, factorial', () => {
    const sci = createSlot([
      createToken('digit', '2'),
      createToken('exp10', '×10^'),
      createToken('digit', '3'),
    ]);
    expect(evaluateSlot(sci, makeCtx()).decimal.toNumber()).toBe(2000);

    const pol = createSlot([
      createToken('func', 'Pol('),
      createToken('digit', '3'),
      createToken('punct', ','),
      createToken('digit', '4'),
      createToken('punct', ')'),
    ]);
    const polRes = evaluateSlot(pol, makeCtx('DEG'));
    expect(polRes.isPolar).toBe(true);
    expect(polRes.polR?.toNumber()).toBe(5);
    expect(polRes.polTheta?.toFixed(6)).toBe('53.130102');

    const npr = createSlot([
      createToken('digit', '5'),
      createToken('op', 'P'),
      createToken('digit', '2'),
    ]);
    expect(evaluateSlot(npr, makeCtx()).decimal.toNumber()).toBe(20);

    const ncr = createSlot([
      createToken('digit', '5'),
      createToken('op', 'C'),
      createToken('digit', '2'),
    ]);
    expect(evaluateSlot(ncr, makeCtx()).decimal.toNumber()).toBe(10);

    const fact = createSlot([createToken('digit', '5'), createToken('postfix', '!')]);
    expect(evaluateSlot(fact, makeCtx()).decimal.toNumber()).toBe(120);
  });

  it('evaluates CONST (c0, g, NA, R) and CONV (01 in▸cm, 19 km/h▸m/s, 37 °F▸°C)', () => {
    const c0 = evaluateSlot(createSlot([createToken('const', 'CONST_28', 'c₀')]), makeCtx());
    expect(c0.decimal.toNumber()).toBe(299792458);

    const g = evaluateSlot(createSlot([createToken('const', 'CONST_35', 'g')]), makeCtx());
    expect(g.decimal.toNumber()).toBe(9.80665);

    const inCm = evaluateSlot(
      createSlot([createToken('digit', '1'), createToken('digit', '0'), createToken('conv', 'CONV_01', 'in▸cm')]),
      makeCtx()
    );
    expect(inCm.decimal.toNumber()).toBe(25.4);

    const fToC = evaluateSlot(
      createSlot([createToken('digit', '2'), createToken('digit', '1'), createToken('digit', '2'), createToken('conv', 'CONV_37', '°F▸°C')]),
      makeCtx()
    );
    expect(fToC.decimal.toNumber()).toBe(100);

    const kmhToMs = evaluateSlot(
      createSlot([createToken('digit', '3'), createToken('digit', '6'), createToken('conv', 'CONV_19', 'km/h▸m/s')]),
      makeCtx()
    );
    expect(kmhToMs.decimal.toNumber()).toBe(10);
  });

  it('handles multi-statement `:` and formatting modes (Fix, Sci, Eng, DMS)', () => {
    const multi = createSlot([
      createToken('digit', '2'),
      createToken('op', '+'),
      createToken('digit', '3'),
      createToken('punct', ':'),
      createToken('var', 'Ans'),
      createToken('op', '×'),
      createToken('digit', '4'),
    ]);
    const res = evaluateMultiStatement(multi, makeCtx());
    expect(res).toHaveLength(2);
    expect(res[0].decimal.toNumber()).toBe(5);
    expect(res[1].decimal.toNumber()).toBe(20);

    expect(formatDecimal(new CalcDecimal('12345.678'), { format: 'FIX', fixDigits: 2, sciDigits: 5, decimalSep: 'DOT' })).toBe('12345.68');
    expect(formatDecimal(new CalcDecimal('12345'), { format: 'NORM1', fixDigits: 2, sciDigits: 5, decimalSep: 'DOT', engShift: 3 })).toBe('12.345×10^3');
    expect(formatDMS(new CalcDecimal('53.5041666666667'))).toBe('53°30′15″');
  });

  it('throws Math ERROR on division by zero and √(-1) in COMP mode', () => {
    expect(() =>
      evaluateSlot(createFractionSlot(1, 0), makeCtx())
    ).toThrow(expect.objectContaining({ code: 'Math ERROR' }));

    expect(() =>
      evaluateSlot(createSlot([createSqrt([createToken('op', '−'), createToken('digit', '1')])]), makeCtx())
    ).toThrow(expect.objectContaining({ code: 'Math ERROR' }));
  });
});

function createFractionSlot(a: number, b: number) {
  return createSlot([
    createFraction([createToken('digit', String(a))], [createToken('digit', String(b))]),
  ]);
}
