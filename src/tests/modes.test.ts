import { describe, expect, it } from 'vitest';
import { createPower, createSlot, createSqrt, createToken } from '../engine/ast/types';
import { CalcDecimal } from '../engine/core/precision';
import { evaluateBaseNSlot, formatBaseN } from '../engine/modes/baseN';
import { evaluateComplexSlot, formatComplex, type ComplexContext } from '../engine/modes/complex';
import { solveCubic, solveLinear2x2, solveLinear3x3, solveQuadratic } from '../engine/modes/equation';
import { matDet, matInv, matMul, matTrn, type Matrix } from '../engine/modes/matrix';
import { computeStatSummary, estimateY, normalP, normalQ, normalR } from '../engine/modes/statistics';
import { generateTable } from '../engine/modes/table';
import { vctAbs, vctCross, vctDot } from '../engine/modes/vector';

const cmplxCtx = (angleUnit: 'DEG' | 'RAD' = 'DEG', defaultFormat: 'a+bi' | 'r∠θ' = 'a+bi'): ComplexContext => ({
  angleUnit,
  defaultFormat,
  vars: { Ans: { re: 0, im: 0 } },
});

describe('Phase 5 — Mode 2 (CMPLX) & Mode 4 (BASE-N)', () => {
  it('computes complex division, √(-4)=2i, Conjg, arg, and polar conversion', () => {
    // √(-4) = 2i
    const sNeg = createSlot([createSqrt([createToken('op', '−'), createToken('digit', '4')])]);
    const rNeg = evaluateComplexSlot(sNeg, cmplxCtx());
    expect(formatComplex(rNeg.value, 'a+bi', 'DEG')).toBe('2i');

    // (1 + 2i) / (1 - i) = -0.5 + 1.5i
    const divExpr = createSlot([
      createToken('punct', '('),
      createToken('digit', '1'),
      createToken('op', '+'),
      createToken('digit', '2'),
      createToken('const', 'i'),
      createToken('punct', ')'),
      createToken('op', '÷'),
      createToken('punct', '('),
      createToken('digit', '1'),
      createToken('op', '−'),
      createToken('const', 'i'),
      createToken('punct', ')'),
    ]);
    const rDiv = evaluateComplexSlot(divExpr, cmplxCtx());
    expect(rDiv.value.re).toBeCloseTo(-0.5, 10);
    expect(rDiv.value.im).toBeCloseTo(1.5, 10);

    // Conjg(3 + 4i) = 3 - 4i
    const conjExpr = createSlot([
      createToken('func', 'Conjg('),
      createToken('digit', '3'),
      createToken('op', '+'),
      createToken('digit', '4'),
      createToken('const', 'i'),
      createToken('punct', ')'),
    ]);
    expect(formatComplex(evaluateComplexSlot(conjExpr, cmplxCtx()).value, 'a+bi', 'DEG')).toBe('3−4i');

    // 3 + 4i ▶r∠θ
    const polExpr = createSlot([
      createToken('digit', '3'),
      createToken('op', '+'),
      createToken('digit', '4'),
      createToken('const', 'i'),
      createToken('postfix', '▶r∠θ'),
    ]);
    const rPol = evaluateComplexSlot(polExpr, cmplxCtx('DEG'));
    expect(rPol.displayFormat).toBe('r∠θ');
    expect(formatComplex(rPol.value, rPol.displayFormat, 'DEG')).toContain('5∠53.130102');

    // arg(1 + i) = 45°
    const argExpr = createSlot([
      createToken('func', 'arg('),
      createToken('digit', '1'),
      createToken('op', '+'),
      createToken('const', 'i'),
      createToken('punct', ')'),
    ]);
    expect(evaluateComplexSlot(argExpr, cmplxCtx('DEG')).value.re).toBeCloseTo(45, 10);
  });

  it('handles 32-bit signed two\'s complement HEX/BIN/OCT formatting and bitwise ops', () => {
    expect(formatBaseN(-1, 'HEX')).toBe('FFFFFFFF');
    expect(formatBaseN(-1, 'BIN').replace(/\s/g, '')).toBe('1'.repeat(32));
    expect(formatBaseN(10, 'BIN')).toBe('1010');
    expect(formatBaseN(255, 'OCT')).toBe('377');

    // HEX FF + 1 = 256 (0x100)
    const hexAdd = createSlot([
      createToken('digit', 'F'),
      createToken('digit', 'F'),
      createToken('op', '+'),
      createToken('digit', '1'),
    ]);
    expect(evaluateBaseNSlot(hexAdd, 'HEX')).toBe(256);

    // Mixed-base: d10 + hA + b101 = 25
    const mixed = createSlot([
      createToken('basePrefix', 'd'),
      createToken('digit', '1'),
      createToken('digit', '0'),
      createToken('op', '+'),
      createToken('basePrefix', 'h'),
      createToken('digit', 'A'),
      createToken('op', '+'),
      createToken('basePrefix', 'b'),
      createToken('digit', '1'),
      createToken('digit', '0'),
      createToken('digit', '1'),
    ]);
    expect(evaluateBaseNSlot(mixed, 'DEC')).toBe(25);

    // Bitwise: 6 and 3 = 2, Not(0) = -1
    const bitAnd = createSlot([
      createToken('digit', '6'),
      createToken('op', 'and'),
      createToken('digit', '3'),
    ]);
    expect(evaluateBaseNSlot(bitAnd, 'DEC')).toBe(2);

    const bitNot = createSlot([
      createToken('func', 'Not('),
      createToken('digit', '0'),
      createToken('punct', ')'),
    ]);
    expect(evaluateBaseNSlot(bitNot, 'DEC')).toBe(-1);

    // Overflow throws Math ERROR
    const overflow = createSlot([
      createToken('digit', '2'),
      createToken('digit', '1'),
      createToken('digit', '4'),
      createToken('digit', '7'),
      createToken('digit', '4'),
      createToken('digit', '8'),
      createToken('digit', '3'),
      createToken('digit', '6'),
      createToken('digit', '4'),
      createToken('digit', '7'),
      createToken('op', '+'),
      createToken('digit', '1'),
    ]);
    expect(() => evaluateBaseNSlot(overflow, 'DEC')).toThrow(
      expect.objectContaining({ code: 'Math ERROR' })
    );
  });
});

describe('Phase 6 — Mode 5 (EQN), Mode 6 (MATRIX), Mode 8 (VECTOR)', () => {
  it('solves 2x2, 3x3 linear systems, quadratic (complex + vertex), and cubic equations', () => {
    // 2x + y = 5 ; x - y = 1 => x=2, y=1
    const l2 = solveLinear2x2(2, 1, 5, 1, -1, 1);
    expect((l2[0].value as { re: number }).re).toBeCloseTo(2, 10);
    expect((l2[1].value as { re: number }).re).toBeCloseTo(1, 10);

    // Parallel lines => No Solution
    expect(solveLinear2x2(1, 1, 2, 2, 2, 5)[0].value).toBe('No Solution');
    // Coincident => Infinite Sol
    expect(solveLinear2x2(1, 1, 2, 2, 2, 4)[0].value).toBe('Infinite Sol');

    // 3x3 system: x=1, y=2, z=3
    const l3 = solveLinear3x3([
      [1, 1, 1, 6],
      [0, 2, 5, 19],
      [2, 5, -1, 9],
    ]);
    expect((l3[0].value as { re: number }).re).toBeCloseTo(1, 10);
    expect((l3[1].value as { re: number }).re).toBeCloseTo(2, 10);
    expect((l3[2].value as { re: number }).re).toBeCloseTo(3, 10);

    // Quadratic complex: x² + 1 = 0 => ±i, min (0, 1)
    const qc = solveQuadratic(1, 0, 1);
    expect(qc[0].value).toEqual({ re: 0, im: 1 });
    expect(qc[1].value).toEqual({ re: 0, im: -1 });
    expect(qc[2].label).toBe('X-Minimum=');
    expect((qc[3].value as { re: number }).re).toBe(1);

    // Cubic 3 real roots: (x-1)(x-2)(x-3) = x³ - 6x² + 11x - 6 = 0
    const c3 = solveCubic(1, -6, 11, -6);
    expect((c3[0].value as { re: number }).re).toBeCloseTo(3, 9);
    expect((c3[1].value as { re: number }).re).toBeCloseTo(2, 9);
    expect((c3[2].value as { re: number }).re).toBeCloseTo(1, 9);

    // Cubic 1 real + 2 complex: x³ - 1 = 0 => 1, -0.5 ± 0.866i
    const c1 = solveCubic(1, 0, 0, -1);
    expect((c1[0].value as { re: number }).re).toBeCloseTo(1, 9);
    expect((c1[1].value as { re: number; im: number }).im).toBeCloseTo(Math.sqrt(3) / 2, 9);
  });

  it('computes matrix Det, Trn, Inv, Mul and throws Math ERROR / Dimension ERROR', () => {
    const A: Matrix = { rows: 2, cols: 2, data: [[4, 7], [2, 6]] };
    expect(matDet(A)).toBe(10);
    expect(matTrn(A).data).toEqual([[4, 2], [7, 6]]);
    const invA = matInv(A);
    expect(matMul(A, invA).data).toEqual([[1, 0], [0, 1]]);

    const singular: Matrix = { rows: 2, cols: 2, data: [[1, 2], [2, 4]] };
    expect(() => matInv(singular)).toThrow(expect.objectContaining({ code: 'Math ERROR' }));

    const C: Matrix = { rows: 3, cols: 1, data: [[1], [2], [3]] };
    expect(() => matMul(A, C)).toThrow(expect.objectContaining({ code: 'Dimension ERROR' }));
  });

  it('computes vector Dot, Cross, Abs and throws Dimension ERROR on mismatch', () => {
    const u = [1, 2, 3];
    const v = [4, 5, 6];
    expect(vctDot(u, v)).toBe(32);
    expect(vctCross(u, v)).toEqual([-3, 6, -3]);
    expect(vctAbs([3, 4])).toBe(5);
    expect(() => vctDot([1, 2], [1, 2, 3])).toThrow(
      expect.objectContaining({ code: 'Dimension ERROR' })
    );
  });
});

describe('Phase 7 — Mode 3 (STAT) & Mode 7 (TABLE)', () => {
  it('computes 1-VAR stats with and without frequency', () => {
    const s1 = computeStatSummary('1-VAR', [
      { x: 1, y: 0, freq: 1 },
      { x: 2, y: 0, freq: 1 },
      { x: 3, y: 0, freq: 1 },
      { x: 4, y: 0, freq: 1 },
    ]);
    expect(s1.n).toBe(4);
    expect(s1.meanX).toBe(2.5);
    expect(s1.sigmaX).toBeCloseTo(Math.sqrt(1.25), 10);
    expect(s1.sX).toBeCloseTo(Math.sqrt(5 / 3), 10);

    const sFreq = computeStatSummary(
      '1-VAR',
      [
        { x: 10, y: 0, freq: 2 },
        { x: 20, y: 0, freq: 3 },
      ],
      true
    );
    expect(sFreq.n).toBe(5);
    expect(sFreq.meanX).toBe(16);
  });

  it('fits linear, quadratic, logarithmic, exponential, ab-exp, power, and inverse regressions', () => {
    // Linear: y = 1 + 2x
    const lin = computeStatSummary('A+BX', [
      { x: 1, y: 3, freq: 1 },
      { x: 2, y: 5, freq: 1 },
      { x: 3, y: 7, freq: 1 },
    ]);
    expect(lin.regA).toBeCloseTo(1, 10);
    expect(lin.regB).toBeCloseTo(2, 10);
    expect(lin.regR).toBeCloseTo(1, 10);
    expect(estimateY(lin, 10)).toBeCloseTo(21, 10);

    // Quadratic: y = 1 + 0x + x^2
    const quad = computeStatSummary('_+CX2', [
      { x: -1, y: 2, freq: 1 },
      { x: 0, y: 1, freq: 1 },
      { x: 1, y: 2, freq: 1 },
      { x: 2, y: 5, freq: 1 },
    ]);
    expect(quad.regA).toBeCloseTo(1, 10);
    expect(quad.regB).toBeCloseTo(0, 10);
    expect(quad.regC).toBeCloseTo(1, 10);

    // Logarithmic: y = 2 + 3*ln(x)
    const lnReg = computeStatSummary('LN_X', [
      { x: 1, y: 2, freq: 1 },
      { x: Math.E, y: 5, freq: 1 },
      { x: Math.E * Math.E, y: 8, freq: 1 },
    ]);
    expect(lnReg.regA).toBeCloseTo(2, 9);
    expect(lnReg.regB).toBeCloseTo(3, 9);

    // e-Exp: y = 2 * e^(0.5x)
    const eReg = computeStatSummary('E_X', [
      { x: 0, y: 2, freq: 1 },
      { x: 2, y: 2 * Math.E, freq: 1 },
    ]);
    expect(eReg.regA).toBeCloseTo(2, 9);
    expect(eReg.regB).toBeCloseTo(0.5, 9);

    // ab-Exp: y = 3 * 2^x
    const abReg = computeStatSummary('AB_X', [
      { x: 0, y: 3, freq: 1 },
      { x: 1, y: 6, freq: 1 },
      { x: 2, y: 12, freq: 1 },
    ]);
    expect(abReg.regA).toBeCloseTo(3, 9);
    expect(abReg.regB).toBeCloseTo(2, 9);

    // Power: y = 2 * x^3
    const pReg = computeStatSummary('AX_B', [
      { x: 1, y: 2, freq: 1 },
      { x: 2, y: 16, freq: 1 },
      { x: 3, y: 54, freq: 1 },
    ]);
    expect(pReg.regA).toBeCloseTo(2, 9);
    expect(pReg.regB).toBeCloseTo(3, 9);

    // Inverse: y = 1 + 6/x
    const invReg = computeStatSummary('INV_X', [
      { x: 1, y: 7, freq: 1 },
      { x: 2, y: 4, freq: 1 },
      { x: 3, y: 3, freq: 1 },
    ]);
    expect(invReg.regA).toBeCloseTo(1, 9);
    expect(invReg.regB).toBeCloseTo(6, 9);
  });

  it('computes Normal Distribution P(1.96) ≈ 0.97500, Q(0) = 0, R(1.96) ≈ 0.02500', () => {
    expect(normalP(1.96)).toBeCloseTo(0.975002, 5);
    expect(normalQ(0)).toBe(0);
    expect(normalR(1.96)).toBeCloseTo(0.024998, 5);
  });

  it('generates TABLE rows for f(X)=X² and enforces Insufficient MEM (>30 rows)', () => {
    const fSlot = createSlot([createToken('var', 'X'), createPower([createToken('digit', '2')])]);
    const ctx = {
      angleUnit: 'DEG' as const,
      vars: {
        A: new CalcDecimal(0), B: new CalcDecimal(0), C: new CalcDecimal(0),
        D: new CalcDecimal(0), E: new CalcDecimal(0), F: new CalcDecimal(0),
        X: new CalcDecimal(0), Y: new CalcDecimal(0), M: new CalcDecimal(0),
        Ans: new CalcDecimal(0), PreAns: new CalcDecimal(0),
      },
    };
    const rows = generateTable(fSlot, 1, 5, 1, ctx);
    expect(rows).toEqual([
      { x: 1, fx: 1 },
      { x: 2, fx: 4 },
      { x: 3, fx: 9 },
      { x: 4, fx: 16 },
      { x: 5, fx: 25 },
    ]);

    expect(() => generateTable(fSlot, 1, 35, 1, ctx)).toThrow(
      expect.objectContaining({ code: 'Insufficient MEM' })
    );
  });
});
