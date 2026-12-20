# Adversarial QA Audit Report — Casio fx-991ES PLUS (2nd Edition)

## Summary

- **Total tested areas:** 18 (all 8 modes, 50 hardware keys & modifiers, 2D AST templates/cursor, LineIO, core evaluator & precedence, exact `S⇔D`/`ab/c⇔d/c`, `CONST 01–40`, `CONV 01–40`, `Pol`/`Rec`/`hyp`/`DRG▸`/`Ran#`/`RanInt#`/`Rnd`/`ENG`/`DMS`, multi-statement `:`, `CALC`/`SOLVE`/calculus, `SETUP`/`CLR`/`OFF`/`ON`, Error Overlay, `localStorage` v2, keyboard shortcuts & DOM guardrails)
- **Passed (no bugs found in core path):** 6 areas verified clean (see bottom section)
- **Total bugs found:** **28**
  - **HIGH:** 10
  - **MEDIUM:** 12
  - **LOW:** 6

> Note: No existing files under `src/` were modified during this audit. All temporary Vitest probe files created during investigation were deleted after execution.

---

## Findings

### BUG-01 — `STAT` Editor appends a phantom `{ x: 0, y: 0, freq: 1 }` row on `=` and `▼`, corrupting stats & breaking log/exp/inv regressions
- **Severity:** `HIGH`
- **Area / Mode:** Mode 3 (`STAT`) / `STAT_EDITOR`
- **File & Line:** `src/state/calculatorStore.ts:1486-1509`
- **Reproduction Steps:**
  1. `MODE` → `3` (`STAT`) → `1` (`1-VAR`).
  2. Type `10`, press `=`.
  3. Press `AC`, `SHIFT` → `1` (`STAT`) → `4` (`Var`) → `1` (`n`) → `=`.
  4. Also reproduce with `LN_X`: `MODE` → `3` → `4` (`ln X`), enter `X=1`, `▶`, `Y=2`, `=`, `AC`, `SHIFT` → `1` → `5` (`Reg`) → `1` (`A`) → `=`.
- **Expected:** `n = 1` with `statRows = [{ x: 10, y: 0, freq: 1 }]`; `LN_X` regression computes cleanly without extra zero rows.
- **Actual:** Pressing `=` (or `▼`) unconditionally pushes `{ x: 0, y: 0, freq: 1 }` onto `statRows`. `1-VAR` reports `n = 2` (`[{ x: 10, y: 0, freq: 1 }, { x: 0, y: 0, freq: 1 }]`). In `LN_X` (and `E_X`, `AB_X`, `AX_B`, `INV_X`), the phantom zero row immediately triggers `Math ERROR`.

---

### BUG-02 — Physical keyboard `Shift` arms calculator `SHIFT`, corrupting `*`, `+`, `(`, `)`, `^`
- **Severity:** `HIGH`
- **Area / Mode:** Physical Keyboard Input / Global
- **File & Line:** `src/App.tsx:102-105`
- **Reproduction Steps:**
  1. On a physical keyboard, press `2`, then `Shift+8` (`*`), then `3`.
  2. Or press `2`, then `Shift+=` (`+`).
  3. Or press `Shift+9` (`(`) or `Shift+0` (`)`) or `Shift+6` (`^`).
- **Expected:** `2×3`, `2+`, `(`, `)`, `^`.
- **Actual:** Browser fires `keydown` with `e.key === 'Shift'` first, which calls `handlePress('SHIFT')` and sets `shiftArmed = true`. The immediately following character keydown executes the shifted calculator function instead: `2P3` (`nPr`), `2Pol(`, `%`, `,`, and `ⁿ√□`.

---

### BUG-03 — Replay History (`▲`/`▼`) keeps stale `resultAst` (wrong rendered answer) and is blocked when hidden cursor is inside a template
- **Severity:** `HIGH`
- **Area / Mode:** Replay History / `MathO` Display
- **File & Line:** `src/state/calculatorStore.ts:817-853`
- **Reproduction Steps:**
  - **Case A (Stale AST):** `2 + 2 =` (`4`), then `7 □/□ 3 ▶ =` (`7/3`), then press `▲`.
  - **Case B (Blocked History):** `2 + 2 =` (`4`), then `7 □/□ 3 =` (cursor stays inside `den`), then press `▲`.
- **Expected:** Case A renders `2+2` with result `4` (`resultAst: null`). Case B scrolls history to `2+2 = 4` because `hasResult === true`.
- **Actual:**
  - Case A sets `expr = 2+2`, `resultText = '4'`, `historyIndex = 1`, **but leaves `resultAst = (7)/(3)` and `resultShowingExact = true`**, so `MathO` renders **`7/3`** as the answer to `2+2`.
  - Case B invokes `moveUp()` on the hidden cursor inside `fraction.den`, moving it to `fraction.num` instead of navigating replay history (`historyIndex` remains `0`).

---

### BUG-04 — Divergent integral `∫_0^1 (1/X) dX` silently returns finite bogus value
- **Severity:** `HIGH`
- **Area / Mode:** Calculus (`∫`)
- **File & Line:** `src/engine/core/calculus.ts:95-105`
- **Reproduction Steps:** Evaluate `integrate((x) => 1 / x, 0, 1)`.
- **Expected:** `Math ERROR` or `Time Out` (integral diverges at `x = 0`).
- **Actual:** Because Gauss-Kronrod is an open quadrature rule that never samples the endpoint `x = 0` and stops recursing at `MAX_DEPTH = 14`, it silently returns `16.735861499539887`.

---

### BUG-05 — `STAT` variance suffers catastrophic cancellation on large shifted datasets
- **Severity:** `HIGH`
- **Area / Mode:** Mode 3 (`STAT`) / `computeStatSummary`
- **File & Line:** `src/engine/modes/statistics.ts:157-162`
- **Reproduction Steps:** Compute `computeStatSummary('1-VAR', [{ x: 100000001, y: 0, freq: 1 }, { x: 100000002, y: 0, freq: 1 }, { x: 100000003, y: 0, freq: 1 }])`.
- **Expected:** `sigmaX ≈ 0.816496580927726` (`√(2/3)`).
- **Actual:** Textbook formula `sumX2 / n - meanX * meanX` cancels out in IEEE-754 double precision and returns `sigmaX = 0` (should use Welford's / two-pass shifted variance).

---

### BUG-06 — `CMPLX` `STO`/`RCL` drops imaginary part and `=` never updates `Ans`/`PreAns`
- **Severity:** `HIGH`
- **Area / Mode:** Mode 2 (`CMPLX`) / Memory & `Ans`
- **File & Line:** `src/state/calculatorStore.ts:769, 795-805, 1155-1172`
- **Reproduction Steps:**
  1. `MODE` → `2` (`CMPLX`).
  2. Type `3 + 4i`, press `=`. Inspect `state.memory.Ans`.
  3. Press `SHIFT` → `RCL` (`STO`) → `(−)` (`A`), then `RCL` → `(−)` (`A`).
- **Expected:** `Ans` stores `3+4i`; `STO A` stores `3+4i`; `RCL A` displays `3+4i`.
- **Actual:** `memory.Ans` stays `"0"`. `STO A` sets `memory.A = "3"` (silently discarding `4i`), and `RCL A` displays `"3"`.

---

### BUG-07 — `M+` / `M−` fails with `Syntax ERROR` / `Math ERROR` outside `COMP` mode
- **Severity:** `HIGH`
- **Area / Mode:** Memory (`M+` / `M−`) in `CMPLX`, `BASE-N`, `MATRIX`, `VECTOR`
- **File & Line:** `src/state/calculatorStore.ts:972-991`
- **Reproduction Steps:**
  1. In `CMPLX`, enter `3+4i` and press `M+`.
  2. In `BASE-N` (`HEX`), enter `A` and press `M+`.
- **Expected:** Evaluates using the active mode's evaluator (or disables `M+`/`M−` safely in incompatible modes).
- **Actual:** Unconditionally calls COMP `evaluateSlot()`. `CMPLX` throws `Syntax ERROR`; `BASE-N` `HEX` throws `Math ERROR`.

---

### BUG-08 — Stacked `PowerNode` (`2^3^2`) evaluates left-associatively (`64`) instead of right-associatively (`512`)
- **Severity:** `HIGH`
- **Area / Mode:** Core Evaluator / Operator Precedence
- **File & Line:** `src/engine/core/evaluator.ts:321-338`
- **Reproduction Steps:** Via keypad: `2`, `x^□`, `3`, `▶`, `x^□`, `2`, `=` (produces AST `[2, ^(3), ^(2)]`).
- **Expected:** `512` (`2^(3^2)`), matching the code's own comment `"Level 3: right-associative powers"`.
- **Actual:** The `while` loop folds left-to-right and returns `64` (`(2^3)^2`).

---

### BUG-09 — `BASE-N` cannot enter `INT32_MIN` (`−2147483648`) in `DEC`, and `Neg(h80000000)` silently wraps
- **Severity:** `HIGH`
- **Area / Mode:** Mode 4 (`BASE-N`)
- **File & Line:** `src/engine/modes/baseN.ts:59-63, 180-185, 215`
- **Reproduction Steps:**
  1. In `BASE-N` (`DEC`), evaluate `−2147483648`.
  2. In `BASE-N` (`HEX`), evaluate `Neg(h80000000)` vs `−h80000000`.
- **Expected:** `−2147483648` evaluates to `-2147483648`. `Neg(h80000000)` and `−h80000000` behave consistently (`Math ERROR`).
- **Actual:** `−2147483648` throws `Math ERROR` because `parseBaseNLiteral('2147483648', 'DEC')` rejects `> INT32_MAX` before unary negation applies. `Neg(h80000000)` silently returns `-2147483648` while `−h80000000` throws `Math ERROR`.

---

### BUG-10 — `BASE-N` `consumeLiteral` swallows mixed-base prefix tokens `b` and `d` in `HEX`
- **Severity:** `HIGH`
- **Area / Mode:** Mode 4 (`BASE-N`) / Mixed-base prefixes
- **File & Line:** `src/engine/modes/baseN.ts:244-254`
- **Reproduction Steps:**
  1. Evaluate AST `[basePrefix('h'), digit('1'), basePrefix('d'), digit('2')]`.
  2. Evaluate AST `[basePrefix('h'), digit('A'), basePrefix('b'), digit('1'), digit('0')]`.
- **Expected:** `Syntax ERROR` (missing operator between two mixed-base literals).
- **Actual:** `consumeLiteral()` checks `/^[A-Fa-f]$/` without excluding `kind === 'basePrefix'`, so it swallows `d` and `b` as hex digits, silently returning `466` (`0x1D2`) and `43792` (`0xAB10`).

---

### BUG-11 — Auto-`Ans` continuation missing for `CONV`, `▶r∠θ`, `▶a+bi`, and `BASE-N` bitwise ops
- **Severity:** `MEDIUM`
- **Area / Mode:** Auto-`Ans` Continuation (`COMP`, `CMPLX`, `BASE-N`)
- **File & Line:** `src/state/calculatorStore.ts:1351, 1378-1379, 1387-1390`
- **Reproduction Steps:**
  1. `10 =`, then `SHIFT` → `8` (`CONV`) → `01` (`in▸cm`) → `=`.
  2. In `CMPLX`: `3 + 4i =`, then `SHIFT` → `2` → `3` (`▶r∠θ`) → `=`.
  3. In `BASE-N`: `6 =`, then `SHIFT` → `3` → `1` (`and`) → `3` → `=`.
- **Expected:** Prepends `Ans` automatically (`Ans in▸cm`, `Ans▶r∠θ`, `Ans and 3`).
- **Actual:** All three omit `continueAns = true` and throw `Syntax ERROR`.

---

### BUG-12 — `insertFractionSmart` mis-wraps `(1+2)^2`, `sin(30)^2`, and orphaned `)`
- **Severity:** `MEDIUM`
- **Area / Mode:** 2D AST Editor / Smart Fraction Wrapping
- **File & Line:** `src/engine/ast/cursor.ts:446-480`
- **Reproduction Steps:**
  1. Type `(1+2)^2`, then press `□/□`.
  2. Type `sin(30)^2`, then press `□/□`.
  3. Type `5)`, then press `□/□`.
- **Expected:** Wraps full base+power `(1+2)^2` / `sin(30)^2` into numerator; handles unmatched `)` cleanly.
- **Actual:** Produces `(1+2)(^(2))/()`, `sin(30)(^(2))/()`, and `5)()/()`.

---

### BUG-13 — `editBufferKey` strips leading `-` when pressing `(−)` mid-expression in prompts/editors
- **Severity:** `MEDIUM`
- **Area / Mode:** Prompt & Grid Editors (`CALC`, `SOLVE`, `TABLE`, `STAT`, `EQN`, `MAT`, `VCT`)
- **File & Line:** `src/state/calculatorStore.ts:553-558`
- **Reproduction Steps:** In `SOLVE_PROMPT`, press `(−)`, `2`, `+`, `(−)`, `3`.
- **Expected:** `promptInput` is `"-2+-3"`.
- **Actual:** Because `effective.startsWith('-')` is true, pressing `(−)` strips the leading minus sign, producing `"2+3"`.

---

### BUG-14 — `parseCellValue` silently swallows errors and substitutes `0` in all prompts/editors
- **Severity:** `MEDIUM`
- **Area / Mode:** `CALC`, `SOLVE`, `TABLE`, `STAT`, `EQN`, `MAT`, `VCT` Editors
- **File & Line:** `src/state/calculatorStore.ts:578-589`
- **Reproduction Steps:** Solve `X = 5` and enter `1/0` as the initial guess in `SOLVE_PROMPT`, then press `=`.
- **Expected:** `Math ERROR`.
- **Actual:** `catch { return fallback; }` silently converts `1/0` to `0` and returns `SOLVE_RESULT: X = 5, L−R = 0`.

---

### BUG-15 — `solveLinear2x2` uses absolute threshold `|det| < 1e-13`, breaking small-scale well-conditioned systems
- **Severity:** `MEDIUM`
- **Area / Mode:** Mode 5 (`EQN`) / `LIN2`
- **File & Line:** `src/engine/modes/equation.ts:37-44`
- **Reproduction Steps:** Call `solveLinear2x2(1e-7, 0, 1e-7, 0, 1e-7, 2e-7)`.
- **Expected:** `X = 1, Y = 2`.
- **Actual:** `det = 1e-14 < 1e-13`, so it falsely returns `[{ label: '', value: 'Infinite Sol' }]`.

---

### BUG-16 — `MATRIX` and `VECTOR` implicit-mul rejects `2√(4)MatA`, `2πMatA`, `2Abs(MatA)`, `2√(4)VctA`, `2πVctA`; `MATRIX` evaluates `.` as `NaN`
- **Severity:** `MEDIUM`
- **Area / Mode:** Mode 6 (`MATRIX`) & Mode 8 (`VECTOR`)
- **File & Line:** `src/engine/modes/matrix.ts:260-268, 294-305, 333-342`, `src/engine/modes/vector.ts:160-169, 227-236`
- **Reproduction Steps:**
  1. Evaluate `2√(4)MatA`, `2πMatA`, `2Abs(MatA)`, `sin(30×MatA` (omitted `)`) in `MATRIX`.
  2. Evaluate `2√(4)VctA`, `2πVctA` in `VECTOR`.
  3. Evaluate bare `.` in `MATRIX`.
- **Expected:** Implicit scalar multiplication succeeds (or closing `)` optional like `COMP`); bare `.` throws `Syntax ERROR`.
- **Actual:** All implicit-mul expressions above and unclosed `sin(30×MatA` throw `Syntax ERROR`. Bare `.` returns `{ kind: 'scalar', value: NaN }`.

---

### BUG-17 — `CMPLX` rejects `×10^`, ignores `FIX`/`SCI`/`NORM2` settings, and returns `arg(0) = 0`
- **Severity:** `MEDIUM`
- **Area / Mode:** Mode 2 (`CMPLX`)
- **File & Line:** `src/engine/modes/complex.ts:53-55, 119-125, 326-417`
- **Reproduction Steps:**
  1. In `CMPLX`, evaluate `1×10^2`.
  2. Set `SETUP` → `Fix 2`, evaluate `1 + 2i`.
  3. Evaluate `arg(0)`.
- **Expected:** `100`; `1.00+2.00i`; `Math ERROR` for `arg(0)` (official fx-991ES PLUS behavior).
- **Actual:** `1×10^2` throws `Syntax ERROR`; `formatComplex()` hardcodes `format: 'NORM1'` and outputs `1+2i`; `arg(0)` returns `0`.

---

### BUG-18 — `formatDecimal` bugs with `SCI 0`, `FIX` overflow, negative `ENG` exponent sign, and extreme `ENG` shift
- **Severity:** `MEDIUM`
- **Area / Mode:** Core Display Formatting (`precision.ts`)
- **File & Line:** `src/engine/core/precision.ts:140-145, 151-155, 185`
- **Reproduction Steps:**
  1. Format `123456` with `SCI 0`.
  2. Format `1.2345e12` with `FIX 2`.
  3. Format `0.00123` with `engShift = -3`.
  4. Format `1` with `engShift = -30`.
- **Expected:** `SCI 0` displays 10 sig digits (Casio spec); `FIX 2` overflow keeps valid mantissa precision; negative `ENG` exponent uses Unicode minus `−` consistently with `formatSciString`; extreme `ENG` shift stays within display width.
- **Actual:** Outputs `"1×10^5"`, `"1.2×10^12"`, `"1.23×10^-3"` (ASCII hyphen), and `"1000000000000000000000000000000×10^-30"` (31 digits).

---

### BUG-19 — Physical keyboard `x`/`X` inserts `)` instead of `X` when `ALPHA`-lock is active
- **Severity:** `MEDIUM`
- **Area / Mode:** Physical Keyboard Input / `ALPHA`-Lock
- **File & Line:** `src/App.tsx:119-124`
- **Reproduction Steps:** Press `SHIFT`, `ALPHA` (enables `alphaLocked`), then press `x` on the physical keyboard.
- **Expected:** Inserts `X` and preserves `alphaLocked`.
- **Actual:** Dispatches `ALPHA` (which unlocks alpha-lock!) followed by `RPAREN`, inserting `)`.

---

### BUG-20 — Exact engine gaps (`π÷π`, `1/(√3+√2)`, `(1+√2)(1+√3)`, `sin(15°)^2`) and evaluator gaps (`(-8)^(1/3)`, `(1+2)3`)
- **Severity:** `MEDIUM`
- **Area / Mode:** Core Exact `S⇔D` & Evaluator
- **File & Line:** `src/engine/core/exact.ts:276-340`, `src/engine/core/evaluator.ts:299-318, 355-360`
- **Reproduction Steps:** Evaluate `π÷π`, `2π÷π`, `1/(√3+√2)`, `(1+√2)(1+√3)`, `sin(15°)^2`, `(-8)^(1/3)`, `(1+2)3`.
- **Expected:** Exact values `1`, `2`, `√3−√2`, `1+√2+√3+√6`, `(2−√3)/4`; `-2` for `(-8)^(1/3)`; `9` for `(1+2)3`.
- **Actual:** All 5 exact expressions return `exact: null` (decimal fallback). `(-8)^(1/3)` throws `Math ERROR`. `(1+2)3` throws `Syntax ERROR`.

---

### BUG-21 — `STAT` gaps: `sy` unreachable in `STAT_VAR_MENU`, `sx` returns `0` when `n=1`, `estimateX` throws on `_+CX2`, `1:Type` retains old rows
- **Severity:** `MEDIUM`
- **Area / Mode:** Mode 3 (`STAT`)
- **File & Line:** `src/state/calculatorStore.ts:1468-1483, 1537-1540`, `src/engine/modes/statistics.ts:161, 325-326`
- **Reproduction Steps:**
  1. Open `SHIFT` → `1` → `4` (`Var`). Look for `sy`.
  2. Compute `sX` for `[{ x: 5, y: 0, freq: 1 }]`.
  3. Call `estimateX()` on a `_+CX2` quadratic regression summary.
  4. Enter data in `1-VAR`, then switch to `A+BX` via `SHIFT` → `1` → `1` → `2`.
- **Expected:** `sy` accessible; `sx` throws `Math ERROR` for `n=1`; quadratic `x̂` solves quadratic; changing `Type` clears old table.
- **Actual:** `STAT_VAR_MENU` only lists `1:n, 2:x̄, 3:σx, 4:sx, 5:ȳ, 6:σy`; `sX = 0` for `n=1`; `estimateX` throws `Math ERROR`; switching model keeps old rows.

---

### BUG-22 — `EQN_RESULT` formats `x²+1=0` as `0+1i`; `solveCubic` loses precision on double roots & lacks exact `S⇔D`
- **Severity:** `MEDIUM`
- **Area / Mode:** Mode 5 (`EQN`)
- **File & Line:** `src/App.tsx:379-381`, `src/engine/modes/equation.ts:163-212`
- **Reproduction Steps:**
  1. Solve `QUAD` `x² + 1 = 0`.
  2. Solve `CUBIC` `(x-1)²(x-2) = x³ - 4x² + 5x - 2 = 0`.
  3. Press `S⇔D` on any `CUBIC` result.
- **Expected:** `X1 = i`, `X2 = −i`; double root accurately polished to `1`; exact toggle works if rational.
- **Actual:** UI displays `"X1=0+1i"`. `solveCubic` returns `X2 = 1.0000000125094135, X3 = 0.9999999973467892` (8-digit accuracy). `solveCubic` never sets `exact`, making `S⇔D` a no-op.

---

### BUG-23 — `deleteBackward` at index 0 of first child slot silently discards sibling slots and turns `2^3` into `23`
- **Severity:** `LOW`
- **Area / Mode:** 2D AST Editor / `DEL` Unwrapping
- **File & Line:** `src/engine/ast/cursor.ts:686-700`
- **Reproduction Steps:** Place cursor at index 0 of `fraction.num` (`1/2`), `logBase.base` (`log_2(8)`), `mixedFraction.whole` (`1 2/3`), `nthRoot.index` (`³√8`), or `power.exp` (`2^3`) and press `DEL`.
- **Expected:** Preserves sibling data or cleanly prompts/removes the whole template wrapper.
- **Actual:** Silently drops secondary slots (`"1"`, `"2"`, `"1"`, `"3"`) and merges `2^3` into `"23"`.

---

### BUG-24 — Incomplete 2D vertical cursor nav and `overwrite` (`INS`) ignored by `insertTemplate`
- **Severity:** `LOW`
- **Area / Mode:** 2D AST Cursor & `INS` Overwrite Mode
- **File & Line:** `src/engine/ast/cursor.ts:352-415`, `src/state/calculatorStore.ts:625-642`
- **Reproduction Steps:**
  1. Press `▲` from `logBase.arg`, `▼` from `mixedFraction.whole`, or `▲` from `mixedFraction.num`.
  2. Arm `SHIFT` → `DEL` (`INS`/`overwrite = true`) on `12` with cursor before `2`, then press `□/□`.
- **Expected:** Vertical arrow navigates between slots; overwrite mode replaces target node or applies consistently.
- **Actual:** `moveUp`/`moveDown` return `{ moved: false }`; `insertTemplateAction()` ignores `state.overwrite` and inserts `(1)/()2`.

---

### BUG-25 — `parsePlainExpressionToSlot` rejects `sinh⁻¹(`, `cosh⁻¹(`, `tanh⁻¹(`, `Rnd(`, `RanInt#(`, and `√-4`
- **Severity:** `LOW`
- **Area / Mode:** Plain Expression Parser
- **File & Line:** `src/engine/core/evaluator.ts:865-935`
- **Reproduction Steps:** Call `parsePlainExpressionToSlot` with `'sinh⁻¹(0)'`, `'Rnd(1÷3)'`, `'RanInt#(5,1)'`, or `'√-4'`.
- **Expected:** Parses cleanly into AST tokens/nodes.
- **Actual:** All four throw `Syntax ERROR`.

---

### BUG-26 — `CLR All` removes `localStorage`, then `useEffect` immediately re-writes default state JSON
- **Severity:** `LOW`
- **Area / Mode:** Persistence (`localStorage` v2) / `CLR All`
- **File & Line:** `src/App.tsx:58, 71-73`
- **Reproduction Steps:** Run `SHIFT` → `9` (`CLR`) → `3` (`All`) → `=`, then read `localStorage.getItem('casio_fx991es_plus_state_v2')`.
- **Expected:** Key absent until next user mutation (or intentionally cleared).
- **Actual:** Immediately re-populated with default JSON string by the persistence `useEffect`.

---

### BUG-27 — `MATRIX`/`VECTOR` `2: Data` skips matrix/vector picker; `switchMode` retains armed modifier flags
- **Severity:** `LOW`
- **Area / Mode:** Mode 6 (`MATRIX`), Mode 8 (`VECTOR`), Mode Switching
- **File & Line:** `src/state/calculatorStore.ts:516-542, 1605, 1677`
- **Reproduction Steps:**
  1. Press `SHIFT` → `RCL` (`STO`), then `MODE` → `2` (`CMPLX`).
  2. Press `SHIFT` → `4` (`MATRIX`) → `2` (`Data`).
- **Expected:** Mode switch clears `stoArmed`/`rclArmed`/`overwrite`; `2: Data` offers `1:MatA 2:MatB 3:MatC`.
- **Actual:** `stoArmed` remains `true` after mode switch; `2: Data` jumps straight to editing the last `matTarget`.

---

### BUG-28 — Dead export `vctAngleDeg` and unguarded mode-specific `SHIFT` menus
- **Severity:** `LOW`
- **Area / Mode:** Code Health / Menu Guarding
- **File & Line:** `src/engine/modes/vector.ts:53`, `src/state/calculatorStore.ts:965-969`
- **Reproduction Steps:** Press `SHIFT` → `2` (`CMPLX`) or `SHIFT` → `3` (`BASE`) while in `COMP` mode.
- **Expected:** `SHIFT+2`/`SHIFT+3`/`SHIFT+1`/`SHIFT+4`/`SHIFT+5` only open in their respective modes (or no-op elsewhere); unused functions removed.
- **Actual:** Mode menus open in any mode and insert tokens that fail with `Syntax ERROR` on `=`. `vctAngleDeg` is exported but never referenced anywhere in `src/`.

---

## Verified-Passing Areas

- **Hardware Key Count & DOM Guardrails:** Exactly `50` `button[data-key-id]` keys rendered inside `.calc-chassis`; `0` `<select>`, `0` `<input>`, `0` `<textarea>`.
- **Constants & Conversions:** All `40` `SCIENTIFIC_CONSTANTS` (`01`–`40`) and all `40` `METRIC_CONVERSIONS` (`01`–`40`) present; affine `32°F▸°C = 0`, `−40°F▸°C = −40`, `100°C▸°F = 212`, `212°F▸°C = 100`.
- **Core Evaluator Valid Paths:** `6÷2(1+2) = 1`, `1÷2π ≈ 0.1591549431`, `1÷2sin(30°) = 1`, `1÷2×10^3 = 0.0005`, `2×10^3×4 = 8000`, `12°30°45° = 12.5125`, `−1°30° = −1.5`, `sin(30°_unit) = 1/2` in `RAD`, `Pol(3,4)` & `Rec(5,90)` update `X`/`Y`, all 6 `hyp` functions (`sinh`/`cosh`/`tanh`/`sinh⁻¹`/`cosh⁻¹`/`tanh⁻¹`), `Rnd(1÷3) = 0.3333333333`, `RanInt#(5,1)` throws `Math ERROR`, multi-statement `2+3:Ans×2` steps cleanly (`5` → `10`).
- **Calculus & `SOLVE` Valid Paths:** Swapped bounds (`∫_{π/2}^0 cos X = -1`), negative/equal bounds, `∫_{-1}^1 |X| = 1`, singular interior `∫_{-1}^1 1/X` → `Math ERROR`, `d/dx(X³, 2) = 12`, `d/dx(ln X, 0)` → `Math ERROR`, `Σ(X, 1, 100) = 5050`, swapped/non-int `Σ` → `Math ERROR`, `Σ` > 100k → `Time Out`, bound `X` excluded by `extractFreeVariables`, `SOLVE` finds linear/quadratic/double roots and throws `Can't Solve` on `X²+1=0` / `sin(X)=2`, `SOLVE` after `CALC` works.
- **`TABLE` Valid Paths:** Negative step (`5..1 step -1`), `step=0` → `Math ERROR`, wrong direction → `Math ERROR`, `30` rows succeed, `31` rows throw `Insufficient MEM`, `1/X` at `X=0` yields `fx: null` (`ERROR`), `0..1 step 0.1` cleanly rounded.
- **`MATRIX`, `VECTOR`, `EQN` (`LIN3`/`QUAD`/`CUBIC`), `BASE-N` Valid Paths:** `3×3` inverse identity, singular `3×3` → `Math ERROR`, non-square `det` / dimension mismatch → `Dimension ERROR`, `VctA × VctB` / `Dot` / `Abs`, `LIN3` zero-pivot / infinite / inconsistent, `QUAD` `a=0` & `a=b=0` → `Math ERROR`, `CUBIC` triple roots (`1` and `10`) & `a=0` delegation, `BASE-N` radix switching (`255` → `FF` → `1111 1111` → `377`), `HEX` direct keyboard `a`/`f`, `BIN` `2` / `OCT` `8` / `DEC` `A` → `Syntax ERROR`, `HEX` `DEL` works, `INT32_MIN ÷ -1` → `Math ERROR`.
- **`SETUP`, `CLR`, Power & `LineIO`:** `CLR Setup` resets angle unit while preserving memory; `CLR Memory` clears `A`–`M`; `SHIFT+AC` → `CASIO` fade-out → `ON` wakeup; `LineIO` renders `(1)/(2)` cleanly; `erf(x)` is smooth across the `2.2` splice (`normP(-1.96) ≈ 0.025`, `normQ(1.96) ≈ 0.475`, `normR(1.96) ≈ 0.025`).

---

## Fixes Applied

All **28** bugs (`BUG-01` through `BUG-28`) have been fixed by the main agent and verified with targeted regression tests in `src/tests/qa-report-fixes.test.ts`:

| ID | Severity | Status | Fix Location |
| --- | --- | --- | --- |
| BUG-01 | HIGH | FIXED | `src/state/calculatorStore.ts`, `src/App.tsx` (removed phantom zero row; blank trailing entry row rendered visually only) |
| BUG-02 | HIGH | FIXED | `src/App.tsx` (cancel auto-armed keyboard `Shift` on shifted printable chords `*`, `+`, `(`, `)`, `^`, `!`, `X`) |
| BUG-03 | HIGH | FIXED | `src/state/calculatorStore.ts` (replay clears stale `resultAst`/`resultExact`/`resultShowingExact` and runs when `hasResult` is true) |
| BUG-04 | HIGH | FIXED | `src/engine/core/calculus.ts` (throws `Math ERROR` on non-convergent singularity at `MAX_DEPTH`) |
| BUG-05 | HIGH | FIXED | `src/engine/modes/statistics.ts` (two-pass shifted variance eliminates catastrophic cancellation) |
| BUG-06 | HIGH | FIXED | `src/state/calculatorStore.ts` (`complexMemory` preserves imaginary parts across `Ans`/`PreAns`/`STO`/`RCL`) |
| BUG-07 | HIGH | FIXED | `src/state/calculatorStore.ts` (mode-aware `M+`/`M−` for `CMPLX`, `BASE-N`, `MATRIX`, `VECTOR`) |
| BUG-08 | HIGH | FIXED | `src/engine/core/evaluator.ts` (right-associative stacked `PowerNode` evaluation: `2^3^2 = 512`) |
| BUG-09 | HIGH | FIXED | `src/engine/modes/baseN.ts` (`−2147483648` allowed in `DEC`; `Neg(h80000000)` throws `Math ERROR`) |
| BUG-10 | HIGH | FIXED | `src/engine/modes/baseN.ts` (`consumeLiteral` excludes `kind === 'basePrefix'`) |
| BUG-11 | MEDIUM | FIXED | `src/state/calculatorStore.ts` (`continueAns = true` on `CONV`, `▶r∠θ`, `▶a+bi`, and `BASE-N` bitwise ops) |
| BUG-12 | MEDIUM | FIXED | `src/engine/ast/cursor.ts` (`insertFractionSmart` wraps `(1+2)^2` / `sin(30)^2` and ignores unmatched `)`) |
| BUG-13 | MEDIUM | FIXED | `src/state/calculatorStore.ts` (`editBufferKey` only toggles leading `-` on single signed literal) |
| BUG-14 | MEDIUM | FIXED | `src/state/calculatorStore.ts` (`parseCellValue` propagates `CalcError` to `handleError` in all prompts/editors) |
| BUG-15 | MEDIUM | FIXED | `src/engine/modes/equation.ts` (relative determinant scale check in `solveLinear2x2`) |
| BUG-16 | MEDIUM | FIXED | `src/engine/modes/matrix.ts`, `src/engine/modes/vector.ts` (implicit mul before `√`/`π`/`Abs`, optional `)`, bare `.` throws `Syntax ERROR`) |
| BUG-17 | MEDIUM | FIXED | `src/engine/modes/complex.ts` (`×10^` support, `formatComplex` honors `FIX`/`SCI`/`NORM2`, `arg(0)` throws `Math ERROR`) |
| BUG-18 | MEDIUM | FIXED | `src/engine/core/precision.ts` (`SCI 0` = 10 sig digits, `FIX` overflow keeps precision, Unicode `−` & clamp on `ENG`) |
| BUG-19 | MEDIUM | FIXED | `src/App.tsx` (physical `x`/`X` preserves `alphaLocked` / `alphaArmed`) |
| BUG-20 | MEDIUM | FIXED | `src/engine/core/exact.ts`, `src/engine/core/evaluator.ts` (`π÷π`, `1/(√3+√2)`, `(1+√2)(1+√3)`, `sin(15°)^2`, `(-8)^(1/3)`, `(1+2)3`) |
| BUG-21 | MEDIUM | FIXED | `src/engine/modes/statistics.ts`, `src/state/calculatorStore.ts`, `src/App.tsx` (2-page `STAT_VAR_MENU` with `sy`, `sx`/`sy` error at `n=1`, quadratic `x̂`, `1:Type` clears rows) |
| BUG-22 | MEDIUM | FIXED | `src/engine/modes/equation.ts`, `src/App.tsx` (exact depressed-cubic double root formula, `exact` on `CUBIC`, clean `i`/`−i` display) |
| BUG-23 | LOW | FIXED | `src/engine/ast/cursor.ts` (`deleteBackward` unwrapping preserves sibling slots) |
| BUG-24 | LOW | FIXED | `src/engine/ast/cursor.ts`, `src/state/calculatorStore.ts` (vertical nav for `logBase`/`mixedFraction`; `insertTemplateAction` respects `overwrite`) |
| BUG-25 | LOW | FIXED | `src/engine/core/evaluator.ts` (`parsePlainExpressionToSlot` supports `sinh⁻¹(`, `cosh⁻¹(`, `tanh⁻¹(`, `Rnd(`, `RanInt#(`, `Ran#`, `√-4`) |
| BUG-26 | LOW | FIXED | `src/App.tsx` (`skipNextPersistRef` prevents `useEffect` from rewriting `localStorage` immediately after `CLR All`) |
| BUG-27 | LOW | FIXED | `src/state/calculatorStore.ts` (`switchMode` clears modifier flags; `MATRIX`/`VECTOR` `2:Data` opens picker) |
| BUG-28 | LOW | FIXED | `src/state/calculatorStore.ts`, `src/engine/modes/vector.ts` (guarded mode-specific `SHIFT` menus; removed dead `vctAngleDeg`) |
