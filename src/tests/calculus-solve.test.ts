import { describe, expect, it } from 'vitest';
import {
  createDemoIntegralAst,
  createDerivative,
  createFraction,
  createPower,
  createSlot,
  createSummation,
  createToken,
} from '../engine/ast/types';
import { createCalculusHooks } from '../engine/core/calculus';
import { evaluateSlot, type EvalContext } from '../engine/core/evaluator';
import { CalcDecimal } from '../engine/core/precision';
import { extractFreeVariables, solveEquation, splitEquationSlot } from '../engine/core/solver';

function makeCtx(angleUnit: 'DEG' | 'RAD' = 'RAD'): EvalContext {
  return {
    angleUnit,
    calculusHooks: createCalculusHooks(),
    vars: {
      A: new CalcDecimal(0), B: new CalcDecimal(0), C: new CalcDecimal(0),
      D: new CalcDecimal(0), E: new CalcDecimal(0), F: new CalcDecimal(0),
      X: new CalcDecimal(0), Y: new CalcDecimal(0), M: new CalcDecimal(0),
      Ans: new CalcDecimal(0), PreAns: new CalcDecimal(0),
    },
  };
}

describe('Phase 4 — Calculus, CALC, and SOLVE', () => {
  it('evaluates the reference-image expression ∫_0^(π/2) cos(X) dX = 1 in Rad mode', () => {
    const demoAst = createDemoIntegralAst();
    const res = evaluateSlot(demoAst, makeCtx('RAD'));
    expect(res.decimal.toNumber()).toBe(1);
  });

  it('evaluates ∫_0^1 X² dX ≈ 1/3, d/dx(X³)|_{X=2} = 12, and Σ_{X=1}^{10} X = 55', () => {
    const intX2 = createSlot([
      {
        id: 'ig_test',
        type: 'integral',
        expr: createSlot([createToken('var', 'X'), createPower([createToken('digit', '2')])]),
        lower: createSlot([createToken('digit', '0')]),
        upper: createSlot([createToken('digit', '1')]),
      },
    ]);
    expect(evaluateSlot(intX2, makeCtx('RAD')).decimal.toNumber()).toBeCloseTo(1 / 3, 9);

    const derivX3 = createSlot([
      createDerivative(
        [createToken('var', 'X'), createPower([createToken('digit', '3')])],
        [createToken('digit', '2')]
      ),
    ]);
    expect(evaluateSlot(derivX3, makeCtx('RAD')).decimal.toNumber()).toBe(12);

    const sum10 = createSlot([
      createSummation(
        [createToken('var', 'X')],
        [createToken('digit', '1')],
        [createToken('digit', '1'), createToken('digit', '0')]
      ),
    ]);
    expect(evaluateSlot(sum10, makeCtx('RAD')).decimal.toNumber()).toBe(55);
  });

  it('ignores bound variable X inside ∫, d/dx, Σ when extracting free variables for CALC/SOLVE', () => {
    const demoAst = createDemoIntegralAst();
    expect(extractFreeVariables(demoAst)).toEqual([]);

    const withParam = createSlot([
      createToken('var', 'A'),
      createToken('op', '+'),
      {
        id: 'ig_p',
        type: 'integral',
        expr: createSlot([createToken('var', 'X'), createToken('op', '+'), createToken('var', 'B')]),
        lower: createSlot([createToken('digit', '0')]),
        upper: createSlot([createFraction([createToken('const', 'π')], [createToken('digit', '2')])]),
      },
    ]);
    expect(extractFreeVariables(withParam)).toEqual(['A', 'B']);
  });

  it('solves X² - 2 = 0 and throws Can\'t Solve for X² + 1 = 0', () => {
    const res = solveEquation(
      (x) => x * x - 2,
      () => 0,
      1
    );
    expect(res.x).toBeCloseTo(Math.SQRT2, 8);
    expect(Math.abs(res.lrResidual)).toBeLessThan(1e-9);

    expect(() =>
      solveEquation(
        (x) => x * x + 1,
        () => 0,
        0
      )
    ).toThrow(expect.objectContaining({ code: "Can't Solve" }));
  });

  it('splits LHS = RHS equations cleanly', () => {
    const eq = createSlot([
      createToken('digit', '2'),
      createToken('var', 'X'),
      createToken('op', '='),
      createToken('digit', '1'),
      createToken('digit', '0'),
    ]);
    const { lhs, rhs } = splitEquationSlot(eq);
    expect(lhs.nodes).toHaveLength(2);
    expect(rhs?.nodes).toHaveLength(2);
  });
});
