# Parallel Multi-Team QA Audit Report — Casio fx-991ES PLUS (2nd Edition)

Dispatched via **`superpowers:dispatching-parallel-agents`** (4 isolated QA team subagents running concurrently, zero file conflicts, all temporary probe files deleted after execution).

## Team Scorecard

| Team | Domain | Status | Bugs Found | HIGH | MEDIUM | LOW |
| --- | --- | --- | --- | --- | --- | --- |
| **Team 1** | Core Math, Exact `S⇔D`, Evaluator, Calculus, `SOLVE`, `CONST`/`CONV` | **FAIL** | 24 | 6 | 12 | 6 |
| **Team 2** | 2D AST, Cursor, `LineIO`, UI Chassis, Keyboard & DOM Guardrails | **FAIL** | 9 | 2 | 4 | 3 |
| **Team 3** | Mode 2 (`CMPLX`), Mode 4 (`BASE-N`), Mode 5 (`EQN`) | **FAIL** | 21 | 9 | 7 | 5 |
| **Team 4** | Mode 3 (`STAT`), Mode 6 (`MATRIX`), Mode 7 (`TABLE`), Mode 8 (`VECTOR`), Store & Persistence | **FAIL** | 15 | 4 | 6 | 5 |
| **Total** | *(incl. 2 cross-team duplicates noted below)* | **FAIL** | **69** | **21** | **29** | **19** |

> Cross-team duplicates: `BASE-N` `HEX` direct `B`/`DMS` shadowing (`T2-02` = `T3-01`); `CLR Memory` not clearing `complexMemory` (`T3-04` = `T4-04`).

---

## Team 1 — Core Math & Calculus (`FAIL`: 6 HIGH, 12 MEDIUM, 6 LOW)

- **T1-01 [HIGH]** `evaluator.ts:353,372` — `exp10` (`×10^`) uses `parseUnary()` instead of numeric/simple exponent, swallowing following `^2`, `(4)`, `×10^2`, `%`, `π`.
- **T1-02 [HIGH]** `evaluator.ts:366-378` — `2^3×10^2` swallows `×10^2` into `^` exponent (`2^(300)` instead of `800`).
- **T1-03 [HIGH]** `evaluator.ts:431-445` — Non-null assertion crash on `exactDiv` in `(sin(15)÷101)^2` masked as `Math ERROR: Power overflow`.
- **T1-04 [HIGH]** `exact.ts:337-354,420-421` — Dividing `extra`-term surd by negative rational leaves `den: -2n` and skips `MAX_BIG` check.
- **T1-05 [HIGH]** `exact.ts:303,308,358,439` — `exactAdd`/`exactMul`/`exactDiv` silently drop `extra` radical terms on unsupported operations.
- **T1-06 [HIGH]** `calculus.ts:122-153` — `differentiate` returns finite bogus values at poles/corners/step discontinuities (`1/x`, `1/x²`, `|x|`, step at `0`).
- **T1-07 [MEDIUM]** `evaluator.ts:349-352` — Mixed `PowerNode` followed by `^` token evaluates left-associatively (`64` instead of `512`).
- **T1-08 [MEDIUM]** `precision.ts:27,33` — `round15` checks `MAX_CASIO_MAG` *before* rounding, returning `1e+100` for `9.9999999999999995e99`.
- **T1-09 [MEDIUM]** `precision.ts:156` — `FIX` ignores 10-digit display limit when `abs < 1e10` or rounds up to `1e10`.
- **T1-10 [MEDIUM]** `precision.ts:190` — `SCI 0` rollover outputs `10×10^0` instead of `1×10^1`.
- **T1-11 [MEDIUM]** `calculus.ts:97,100` — `integrate` uses pure absolute tolerance (times out on `1e10*sin(x)`), misses ultra-narrow peaks (`exp(-1e6(x-0.37)^2)`), stops early on `1/√x`.
- **T1-12 [MEDIUM]** `calculus.ts:176` — `summation` Kahan fails when `|v| > |total|` (use Neumaier summation).
- **T1-13 [MEDIUM]** `solver.ts:169` — Bracket search breaks on sign changes across poles (`1/(x-0.3) = 1` guess `0`).
- **T1-14 [MEDIUM]** `solver.ts:201,230` — `solveEquation` returns fake root `x=0` without checking residual on `1e15*x - 1 = 0`.
- **T1-15 [MEDIUM]** `solver.ts:69` — `splitEquationSlot` allows multiple `=` tokens (`X = 1 = 2`).
- **T1-16 [MEDIUM]** `evaluator.ts:928,944,974` — `parsePlainExpressionToSlot` rejects `1e−3` (Unicode minus), `√X`, `√e`, `Pol(`, `Rec(`, `asin(`, `PreAns`.
- **T1-17 [MEDIUM]** `evaluator.ts:633` — Negative `mixedFraction` (`−1 1/2`) drops exact value (`exact: null`).
- **T1-18 [MEDIUM]** `evaluator.ts:513-520` — `DMS_SEP` stops parsing minute/second at implicit factor (`1°2X°`).
- **T1-19 [LOW]** `precision.ts:136,212` — Negative zero output (`−0`, `−0.00`, `−0°0′0″`) in `FIX` and `formatDMS`.
- **T1-20 [LOW]** `precision.ts:130` — `ENG` with `val === 0` and negative shift uses ASCII `-` (`0×10^-3`).
- **T1-21 [LOW]** `evaluator.ts:585` — `Ran#` can round up to `1` (should floor to `[0.000, 0.999]`).
- **T1-22 [LOW]** `exact.ts:593-594,666` — `hasExactForm` returns `true` for `{kind:'pi',num:0n,den:1n}`; `exactToAst` emits `0π+1/2`.
- **T1-23 [LOW]** `exact.ts:87` — `exactQuadraticRoots` leaves perfect-square discriminants `> 1e7` unsimplified.
- **T1-24 [LOW]** `exact.ts:358,439` — `(√3+√2)*(√3−√2)` and `(√3+√2)/(√3−√2)` return `exact: null`.

---

## Team 2 — AST, Cursor & UI (`FAIL`: 2 HIGH, 4 MEDIUM, 3 LOW)

- **T2-01 [HIGH]** `App.tsx:31-38,122-125` — Physical keyboard `Shift+1` (`!`) cancels `SHIFT` and inserts `x⁻¹` instead of `x!`.
- **T2-02 [HIGH]** `App.tsx:126-131`, `calculatorStore.ts:1030` — `BASE-N` `HEX` direct `B` / `DMS` key shadowed by global `DMS` handler (inserts `°` instead of `B`). *(Duplicate of T3-01)*
- **T2-03 [MEDIUM]** `cursor.ts:439-492` — `insertFractionSmart` fails to wrap `(1+2)!`, `sin(30)!`, `logBase`, and `exp10` (`2×10^3`).
- **T2-04 [MEDIUM]** `App.tsx:108-125` — Auto-repeat toggles `Shift`/`Alt`; unmapped `Shift+S` swallows `SHIFT`; on-screen `SHIFT` + physical `Shift+*` triggers `nPr`.
- **T2-05 [MEDIUM]** `App.tsx:155-160` — `UtilityBar` `Copy` copies `"0"` during `EQN_RESULT` (and non-`MAIN` result screens).
- **T2-06 [MEDIUM]** `App.tsx:105-146`, `UtilityBar.tsx:93-186` — Keyboard events leak behind open `?` modal; `Escape` clears calculator instead of closing modal.
- **T2-07 [LOW]** `App.tsx:122-132` — In `BASE-N` `HEX`, tap+release `Shift` then `a` inserts `∠`.
- **T2-08 [LOW]** `cursor.ts:706-709` — `deleteBackward` at index 0 of populated `power.exp` silently drops the exponent.
- **T2-09 [LOW]** `MathRenderer.tsx:71,170-171` — Duplicate identical `showEmptyBox` JSX branches; `scrollOffset` in `useEffect` deps.

---

## Team 3 — `CMPLX`, `BASE-N` & `EQN` (`FAIL`: 9 HIGH, 7 MEDIUM, 5 LOW)

- **T3-01 [HIGH]** `calculatorStore.ts:995-1006` — `BASE-N` `HEX` `B`/`DMS` shadowed by global `DMS`. *(Duplicate of T2-02)*
- **T3-02 [HIGH]** `complex.ts:294-305` — `2∠−90` / `2∠+90` throws `Syntax ERROR` (`parsePower` instead of `parseUnary`).
- **T3-03 [HIGH]** `complex.ts:325-333` — `×10^` greedily parses trailing `i`, `π`, `(3)` into exponent.
- **T3-04 [HIGH]** `calculatorStore.ts:1529-1531` — `CLR Memory` does not clear `complexMemory`. *(Duplicate of T4-04)*
- **T3-05 [HIGH]** `calculatorStore.ts:318-329` — `complexMemory` goes stale after `COMP` writes `STO`/`Ans`/`PreAns`/`M+`.
- **T3-06 [HIGH]** `equation.ts:191` — `CUBIC` unscaled `disc > 1e-12` shadows scaled double-root check on `(x−1000)²(x−1001)`.
- **T3-07 [HIGH]** `equation.ts:43-50` — `LIN2` unscaled singularity/consistency checks misclassify small-scale & zero-coef systems.
- **T3-08 [HIGH]** `equation.ts:74,92,95,108` — `LIN3` unscaled tolerances misclassify `No Solution`/`Infinite Sol` and small-scale `1e-12` systems.
- **T3-09 [HIGH]** `equation.ts:129-141` — `QUAD` unscaled `disc` threshold `1e-13` misclassifies `1e-7*x² − 3e-7*x + 2e-7 = 0` and `1e-7*x² + 1e-7 = 0`.
- **T3-10 [MEDIUM]** `calculatorStore.ts:959,968` — `CMPLX` `S⇔D` and `SHIFT+S⇔D` drop `FIX`/`SCI`/`NORM2` formatting.
- **T3-11 [MEDIUM]** `complex.ts:397` — `CMPLX` `tan(90°)` / `tan(100g)` does not throw `Math ERROR` (uses `Math.tan` instead of `casioTan`).
- **T3-12 [MEDIUM]** `calculatorStore.ts:813-820` — `BASE-N` `RCL` does not update `baseAns`.
- **T3-13 [MEDIUM]** `baseN.ts:175-182` — `−d2147483648` throws `Math ERROR: DEC overflow`.
- **T3-14 [MEDIUM]** `calculatorStore.ts:1033` — `BASE-N` `M+`/`M−` silently wraps 32-bit overflow instead of `Math ERROR`.
- **T3-15 [MEDIUM]** `equation.ts:131-132` — `QUAD` catastrophic cancellation on `x² + 1e8x + 1 = 0` (use Citardauq formula).
- **T3-16 [MEDIUM]** `calculatorStore.ts:1018` — `CMPLX` `M+`/`M−` with pure imaginary leaves `memory.M === '0'` (`M` indicator off).
- **T3-17 [LOW]** `calculatorStore.ts:1177-1185,1213-1226` — `CMPLX` & `BASE-N` leave stale `resultPrefix` on next `=`.
- **T3-18 [LOW]** `complex.ts:17-22` — `cClean` zeroes valid small magnitudes like `1e-14`.
- **T3-19 [LOW]** `complex.ts:53-58` — `cArg({re:-1,im:-0},'DEG')` returns `-180` instead of `+180`.
- **T3-20 [LOW]** `complex.ts:147,277-292` — `formatComplexExact` emits `'3/2+0i'` for tiny `im`; `(1+i)2` / `i2` fail `Syntax ERROR`.
- **T3-21 [LOW]** `equation.ts:121,199-203` — `QUAD` (`a=0`) and `CUBIC` (`disc > 0`) omit `exact` rational root.

---

## Team 4 — `STAT`, `MATRIX`, `VECTOR`, `TABLE`, Store & Persistence (`FAIL`: 4 HIGH, 6 MEDIUM, 5 LOW)

- **T4-01 [HIGH]** `statistics.ts:185-208,244-249` — Unshifted regression formulas cause catastrophic cancellation in `A+BX` and `_+CX2`.
- **T4-02 [HIGH]** `matrix.ts:306-318`, `vector.ts:217-229` — Scalar function parsing breaks on `×`/`÷` inside parens (`sin(2×3)`) and silently truncates `sin(30×MatA`.
- **T4-03 [HIGH]** `calculatorStore.ts:1061,1216` — Plain-object throws `{ code }` bypass `isCalcError()`, downgrading `Dimension ERROR`/`Syntax ERROR` to `Math ERROR`.
- **T4-04 [HIGH]** `calculatorStore.ts:1541-1543` — `CLR > 2:Memory` does not clear `complexMemory`. *(Duplicate of T3-04)*
- **T4-05 [MEDIUM]** `statistics.ts:169` — `1-VAR` unconditionally computes & overflows on `sumX4`/`sumX3` for `1e30`.
- **T4-06 [MEDIUM]** `calculatorStore.ts:1664` — `STAT_EDITOR` pressing `=` on empty cell overwrites existing value with `0`.
- **T4-07 [MEDIUM]** `vector.ts:162-177` — `VectorParser` lacks `parsePower()` (`2^3` throws `Syntax ERROR`).
- **T4-08 [MEDIUM]** `matrix.ts:253-260,269-330`, `vector.ts:167-174,180-241` — Missing `logBase` implicit-mul and `exp10` parsing.
- **T4-09 [MEDIUM]** `matrix.ts:205-245` — `MatrixParser` scalar ops skip `clean()` `1e100` overflow guard.
- **T4-10 [MEDIUM]** `matrix.ts:27,102` — `matInv` rejects valid small invertible matrices (`1e-7*I`).
- **T4-11 [LOW]** `statistics.ts:83-95` — Normal tail cancellation in `normalP`/`normalR` (use direct `0.5 * erfc(|t|/√2)`).
- **T4-12 [LOW]** `calculatorStore.ts:883-917` — Replay leaves stale `resultPolPair`/`resultRecPair`/`resultComplex`/`resultComplexFormat`/`resultDmsMode`/`resultEngExp`.
- **T4-13 [LOW]** `calculatorStore.ts:488-516` — `switchMode` leaves `resultPolPair`/`resultRecPair`/`historyIndex` stale.
- **T4-14 [LOW]** `statistics.ts:331` — `lookupStatValue(quadSummary, 'r')` silently returns `0` instead of erroring on `_+CX2`.
- **T4-15 [LOW]** `calculatorStore.ts:534-573` — `parseCellValue` returns `0` for bare `'-'` instead of `Syntax ERROR`.


---

## Resolution

All **69 findings** (**67 unique bugs** + 2 cross-team duplicates) have been fixed in `src/` and covered by permanent regression tests in `src/tests/parallel-qa-fixes.test.tsx`.

### Verification Summary

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npm run typecheck` | **PASS** (exit 0, 0 errors) |
| Test Suite | `npm test` | **PASS** (10/10 files, 82/82 tests, 0 warnings) |
| Production Build | `npm run build` | **PASS** (`dist/index.html`, `dist/assets/index-BZpoavg0.css`, `dist/assets/index-CQPVMmDu.js`) |

> Note: Two additional issues caught during verification were also resolved:
> 1. Removed duplicate unguarded `case 'Σx³'`, `case 'Σx²y'`, `case 'Σx⁴'` branches in `src/engine/modes/statistics.ts` that shadowed the overflow checks (`T4-05`).
> 2. Converted `parsePower()` in `src/engine/core/evaluator.ts` to a `while` loop so `2^3×10^2` and `1×10^2^2` chain cleanly (`T1-01`/`T1-02`), and extracted `rawDet()` in `src/engine/modes/matrix.ts` so `matInv(1e-7·I)` does not snap `det` to `0` (`T4-10`).

### Bug Resolution Table

| ID | Status | File(s) |
| --- | --- | --- |
| **T1-01** | FIXED | `src/engine/core/evaluator.ts` |
| **T1-02** | FIXED | `src/engine/core/evaluator.ts` |
| **T1-03** | FIXED | `src/engine/core/evaluator.ts` |
| **T1-04** | FIXED | `src/engine/core/exact.ts` |
| **T1-05** | FIXED | `src/engine/core/exact.ts` |
| **T1-06** | FIXED | `src/engine/core/calculus.ts` |
| **T1-07** | FIXED | `src/engine/core/evaluator.ts` |
| **T1-08** | FIXED | `src/engine/core/precision.ts` |
| **T1-09** | FIXED | `src/engine/core/precision.ts` |
| **T1-10** | FIXED | `src/engine/core/precision.ts` |
| **T1-11** | FIXED | `src/engine/core/calculus.ts` |
| **T1-12** | FIXED | `src/engine/core/calculus.ts` |
| **T1-13** | FIXED | `src/engine/core/solver.ts` |
| **T1-14** | FIXED | `src/engine/core/solver.ts` |
| **T1-15** | FIXED | `src/engine/core/solver.ts` |
| **T1-16** | FIXED | `src/engine/core/evaluator.ts` |
| **T1-17** | FIXED | `src/engine/core/evaluator.ts` |
| **T1-18** | FIXED | `src/engine/core/evaluator.ts` |
| **T1-19** | FIXED | `src/engine/core/precision.ts` |
| **T1-20** | FIXED | `src/engine/core/precision.ts` |
| **T1-21** | FIXED | `src/engine/core/evaluator.ts` |
| **T1-22** | FIXED | `src/engine/core/exact.ts` |
| **T1-23** | FIXED | `src/engine/core/exact.ts` |
| **T1-24** | FIXED | `src/engine/core/exact.ts` |
| **T2-01** | FIXED | `src/App.tsx` |
| **T2-02** | FIXED *(dup of T3-01)* | `src/state/calculatorStore.ts` |
| **T2-03** | FIXED | `src/engine/ast/cursor.ts` |
| **T2-04** | FIXED | `src/App.tsx` |
| **T2-05** | FIXED | `src/App.tsx` |
| **T2-06** | FIXED | `src/App.tsx`, `src/components/UtilityBar.tsx` |
| **T2-07** | FIXED | `src/state/calculatorStore.ts`, `src/App.tsx` |
| **T2-08** | FIXED | `src/engine/ast/cursor.ts` |
| **T2-09** | FIXED | `src/components/MathRenderer.tsx` |
| **T3-01** | FIXED *(dup of T2-02)* | `src/state/calculatorStore.ts` |
| **T3-02** | FIXED | `src/engine/modes/complex.ts` |
| **T3-03** | FIXED | `src/engine/modes/complex.ts` |
| **T3-04** | FIXED *(dup of T4-04)* | `src/state/calculatorStore.ts` |
| **T3-05** | FIXED | `src/state/calculatorStore.ts` |
| **T3-06** | FIXED | `src/engine/modes/equation.ts` |
| **T3-07** | FIXED | `src/engine/modes/equation.ts` |
| **T3-08** | FIXED | `src/engine/modes/equation.ts` |
| **T3-09** | FIXED | `src/engine/modes/equation.ts` |
| **T3-10** | FIXED | `src/state/calculatorStore.ts` |
| **T3-11** | FIXED | `src/engine/modes/complex.ts` |
| **T3-12** | FIXED | `src/state/calculatorStore.ts` |
| **T3-13** | FIXED | `src/engine/modes/baseN.ts` |
| **T3-14** | FIXED | `src/state/calculatorStore.ts` |
| **T3-15** | FIXED | `src/engine/modes/equation.ts` |
| **T3-16** | FIXED | `src/App.tsx` |
| **T3-17** | FIXED | `src/state/calculatorStore.ts` |
| **T3-18** | FIXED | `src/engine/modes/complex.ts` |
| **T3-19** | FIXED | `src/engine/modes/complex.ts` |
| **T3-20** | FIXED | `src/engine/modes/complex.ts` |
| **T3-21** | FIXED | `src/engine/modes/equation.ts` |
| **T4-01** | FIXED | `src/engine/modes/statistics.ts` |
| **T4-02** | FIXED | `src/engine/modes/matrix.ts`, `src/engine/modes/vector.ts` |
| **T4-03** | FIXED | `src/state/calculatorStore.ts` |
| **T4-04** | FIXED *(dup of T3-04)* | `src/state/calculatorStore.ts` |
| **T4-05** | FIXED | `src/engine/modes/statistics.ts` |
| **T4-06** | FIXED | `src/state/calculatorStore.ts` |
| **T4-07** | FIXED | `src/engine/modes/vector.ts` |
| **T4-08** | FIXED | `src/engine/modes/matrix.ts`, `src/engine/modes/vector.ts` |
| **T4-09** | FIXED | `src/engine/modes/matrix.ts` |
| **T4-10** | FIXED | `src/engine/modes/matrix.ts` |
| **T4-11** | FIXED | `src/engine/modes/statistics.ts` |
| **T4-12** | FIXED | `src/state/calculatorStore.ts` |
| **T4-13** | FIXED | `src/state/calculatorStore.ts` |
| **T4-14** | FIXED | `src/engine/modes/statistics.ts` |
| **T4-15** | FIXED | `src/state/calculatorStore.ts` |
