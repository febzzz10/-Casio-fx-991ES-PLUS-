# Casio fx-991ES PLUS (2nd Edition) — Implementation Plan

## 1. Architecture Overview

Build a zero-backend, deterministic scientific calculator engine separated cleanly from the hardware UI layer so all mathematical behavior is 100% unit-testable in Vitest.

### Tech Stack
- **Framework:** Vite + React 18 + TypeScript (strict mode)
- **Styling:** Tailwind CSS + custom CSS for tactile key bevels, matte body grain, LCD scanline/pixel feel, and responsive scaling
- **Math Precision:** `decimal.js` (configured to 15 significant internal digits, rounded to 10-digit display precision to match Casio hardware)
- **Testing:** Vitest + React Testing Library

### Directory Structure
```text
src/
├── main.tsx
├── App.tsx
├── styles/
│   ├── chassis.css            # Matte black body, solar cell, metallic bezel, 3D key press states
│   └── lcd.css                # Monochrome dot-matrix screen, pixel font, cursor blink
├── data/
│   ├── keymap.ts              # Complete 49-key hardware matrix (primary, shift, alpha, baseN, keyboard shortcuts)
│   ├── constants.ts           # All 40 Casio scientific constants (CONST 01–40, CODATA values + units)
│   └── conversions.ts         # All 40 Casio metric conversions (CONV 01–40)
├── engine/
│   ├── ast/
│   │   ├── types.ts           # ExprNode union (Slot, Fraction, Sqrt, NthRoot, Power, Integral, Deriv, Sum, LogBase, Abs, Token)
│   │   ├── cursor.ts          # Tree-path cursor navigation (Left, Right, Up, Down, Insert, Delete, Wrap-selection)
│   │   └── serializer.ts      # AST <-> MathIO JSX tree, LineIO string, and evaluator IR
│   ├── core/
│   │   ├── precision.ts       # 15-digit Decimal wrapper, 10-digit display formatting (Norm1/2, Fix, Sci, Eng, DMS)
│   │   ├── exact.ts           # Exact symbolic arithmetic (Rational p/q, Surd a√b, π multiples, S⇔D & a b/c ⇔ d/c)
│   │   ├── evaluator.ts       # Recursive-descent / Pratt evaluator supporting implicit multiplication & Casio precedence
│   │   ├── calculus.ts        # Adaptive Gauss-Kronrod 15-point quadrature (∫), central-difference Richardson (d/dx), Σ
│   │   └── solver.ts          # CALC variable prompting & SOLVE (Newton-Raphson + secant/Brent fallback, L−R residual)
│   ├── modes/
│   │   ├── complex.ts         # Mode 2: CMPLX (a+bi, r∠θ, arg, Conjg, complex trig/pow/sqrt)
│   │   ├── statistics.ts      # Mode 3: STAT (1-VAR + 7 regression models, frequency table, Normal Distr P/Q/R/t)
│   │   ├── baseN.ts           # Mode 4: BASE-N (32-bit signed two's complement DEC/HEX/BIN/OCT + bitwise logic)
│   │   ├── equation.ts        # Mode 5: EQN (2x2 & 3x3 linear systems, quadratic + vertex, cubic with complex roots)
│   │   ├── matrix.ts          # Mode 6: MATRIX (MatA–C up to 3x3, MatAns, Det, Trn, Inv, Mul, Add, Sub)
│   │   ├── table.ts           # Mode 7: TABLE (f(X) range evaluator, Start/End/Step, max 30 rows, scrollable grid)
│   │   └── vector.ts          # Mode 8: VECTOR (VctA–C 2D/3D, VctAns, Dot, Cross, Abs, angle)
│   └── errors.ts              # Authentic Casio error classes + token position for [◀][▶] Goto
├── state/
│   ├── calculatorStore.ts     # Central reducer: mode, setup, shift/alpha/sto/rcl/hyp flags, memory A–F/X/Y/M/Ans, replay stack
│   └── persistence.ts         # localStorage persistence for Memory, Setup, Matrix/Vector/Stat tables (resettable via CLR)
├── components/
│   ├── CalculatorChassis.tsx  # Outer body, branding, solar cell (interactive light-dim easter egg optional), bezel
│   ├── LcdScreen.tsx          # Annunciator bar + screen router (MathIO, LineIO, Menu, Table, Editor, Error, Off)
│   ├── MathRenderer.tsx       # Recursive 2D Natural-V.P.A.M. renderer with blinking cursor inside active slot
│   ├── StatusBar.tsx          # Exact annunciators: S A M STO RCL STAT CMPLX MAT VCT D/R/G FIX SCI Math ▲ ▼ Disp
│   ├── ScreenMenus.tsx        # MODE, SETUP (2 pages), CONST, CONV, CLR, STAT/CMPLX/BASE/MAT/VCT menus, EQN/Matrix/Stat grids
│   ├── Keypad.tsx             # Control row + 4-button split D-pad + 4x6 sci grid + 4x5 main grid
│   └── KeyButton.tsx          # Hardware-styled key with primary, shift (gold), alpha (pink), base (blue) legends
└── tests/
    ├── evaluator.test.ts
    ├── exact-sd.test.ts
    ├── calculus-solve.test.ts
    ├── modes.test.ts
    └── ast-cursor.test.ts

## 2. Complete Hardware Keypad Specification (2nd Edition)

Every key in `src/data/keymap.ts` maps strictly to the reference hardware layout:

### Control Row & Split D-Pad

| Key | Primary | SHIFT (Gold) | ALPHA (Pink) | Notes |
| --- | --- | --- | --- | --- |
| `SHIFT` | Toggle `S` flag | — | — | Single-use modifier |
| `ALPHA` | Toggle `A` flag | — | — | Single-use modifier (stays on with `SHIFT+ALPHA` if desired) |
| `D-PAD` | `▲`, `▼`, `◀`, `▶` | — | — | 4 distinct metallic pill buttons around recessed center |
| `MODE` | `MODE` menu (1–8) | `SETUP` menu (2 pages) | — | Opens full-screen numbered menu |
| `ON` | Power ON / Clear screen | — | — | Clears active line, preserves memory/setup |

### Scientific Keypad (4 Rows × 6 Columns)

| Row | Col 1 | Col 2 | Col 3 | Col 4 | Col 5 | Col 6 |
| --- | --- | --- | --- | --- | --- | --- |
| **R1** | `CALC` / `SOLVE` / `=` | `∫□` / `d/dx` / `:` | *(D-pad)* | *(D-pad)* | `x⁻¹` / `x!` | `log_□(□)` / `Σ` |
| **R2** | `□/□` / `□ □/□` | `√□` / `³√□` | `x²` / `x³` / *(blue)* `DEC` | `x^□` / `^□√□` / *(blue)* `HEX` | `log` / `10^□` / *(blue)* `BIN` | `ln` / `e^□` / *(blue)* `OCT` |
| **R3** | `(−)` / `∠` / `A` | `° ' "` / `←` / `B` | `hyp` / `Abs` / `C` | `sin` / `sin⁻¹` / `D` | `cos` / `cos⁻¹` / `E` | `tan` / `tan⁻¹` / `F` |
| **R4** | `RCL` / `STO` | `ENG` / `←` / `i` | `(` / `%` | `)` / `,` / `X` | `S⇔D` / `ab/c⇔d/c` / `Y` | `M+` / `M−` / `M` |

### Main Numeric & Operator Keypad (4 Rows × 5 Columns)

| Row | Col 1 | Col 2 | Col 3 | Col 4 | Col 5 |
| --- | --- | --- | --- | --- | --- |
| **R5** | `7` / `CONST` | `8` / `CONV` | `9` / `CLR` | `DEL` *(lime green)* / `INS` | `AC` *(lime green)* / `OFF` |
| **R6** | `4` / `[MATRIX]` | `5` / `[VECTOR]` | `6` | `×` / `nPr` | `÷` / `nCr` |
| **R7** | `1` / `[STAT]` | `2` / `[CMPLX]` | `3` / `[BASE]` | `+` / `Pol` | `−` / `Rec` |
| **R8** | `0` / `Rnd` | `.` / `Ran#` / `RanInt` | `×10ˣ` / `π` / `e` | `Ans` / `DRG▸` | `=` / `≈` |

---

## 3. Core Engine Specifications

### 3.1 Natural-V.P.A.M. 2D AST & Cursor Rules

* **Node Types:**
* `Slot`: ordered array of `ExprNode[]` (empty slot renders a dotted square `□` inside structured templates).
* `Token`: digit, decimal point, operator (`+`, `−`, `×`, `÷`, `^`, `!`, `%`, `∠`, `P`, `C`, `,`, `:`), function call (`sin(`, `cos(`, `tan(`, `sinh(`, `Pol(`, `Rec(`, `Det(`, `Trn(`, `arg(`, `Conjg(`, etc.), constant (`π`, `e`, `i`, `CONST_01..40`), variable (`A–F, X, Y, M, Ans, PreAns`), `×10^`.
* `Fraction`: `{ num: Slot, den: Slot }`
* `MixedFraction`: `{ whole: Slot, num: Slot, den: Slot }`
* `Sqrt`: `{ radicand: Slot }`
* `NthRoot`: `{ index: Slot, radicand: Slot }`
* `Power`: `{ base?: ExprNode, exp: Slot }` (base inferred from immediately preceding term; superscript slot)
* `LogBase`: `{ base: Slot, arg: Slot }`
* `Abs`: `{ inner: Slot }`
* `Integral`: `{ expr: Slot, lower: Slot, upper: Slot }` (variable fixed to `X`)
* `Derivative`: `{ expr: Slot, at: Slot }` (variable fixed to `X`)
* `Summation`: `{ expr: Slot, start: Slot, end: Slot }` (variable fixed to `X`)


* **Smart Wrapping:** Pressing `□/□` after typing `12` wraps `12` into the numerator and moves cursor into the denominator. Pressing `DEL` on an empty template unwraps or deletes the node cleanly.
* **Navigation:**
* `◀` / `▶` traverse depth-first through every slot in natural reading order.
* `▲` / `▼` jump vertically between numerator/denominator, upper/lower limits of `∫` and `Σ`, or scroll through Replay History when at the top-level expression.


* **Multi-Statement (`:`):** Expressions separated by `ALPHA + ∫` (`:`) execute sequentially, showing `Disp` annunciator and stepping on `=`.

### 3.2 Casio Operator Precedence & Implicit Multiplication

Implement exact fx-991ES PLUS precedence (highest to lowest):

1. Parentheses `( ... )`
2. Postfix functions: `x²`, `x³`, `x⁻¹`, `x!`, `° ' "`, `%`, `°`, `r`, `g` (DRG)
3. Powers & roots: `x^y`, `^x√y` (right-associative)
4. Fractions `a/b`
5. Negation `(−)` (note: `-2^2 = -4`)
6. Implicit multiplication before constants/variables/parentheses/functions (`2π`, `2X`, `2sin(30)`, `sin 2X`) — higher priority than `÷` for `1÷2X` matching Casio ES PLUS behavior
7. `nPr`, `nCr`, `∠`
8. `×`, `÷`
9. `+`, `−`
10. Bitwise operators in `BASE-N`: `Not`, `and`, `or`, `xor`, `xnor`

### 3.3 Exact Symbolic Engine (`MathIO` & `S⇔D`)

* Maintain an `ExactValue` representation alongside the 15-digit `Decimal` value:
* Rational `p / q` (reduced via GCD, max denominator 9999 for Casio display)
* Surd form `(a + b√c) / d` (simplifies square factors, rationalizes denominators, handles trig exact angles: multiples of `15°` / `π/12` like `sin(60°) = √3/2`, `cos(45°) = √2/2`, `tan(30°) = √3/3`)
* `π`-multiple form `(p/q)π` (e.g., `sin⁻¹(1) = π/2` in Rad mode)


* `S⇔D` cycles between Exact (fraction/surd/π) and Decimal.
* `SHIFT + S⇔D` toggles improper fraction `d/c` ↔ mixed fraction `a b/c`.
* `SHIFT + =` forces immediate decimal output (`≈`).
* `ENG` and `SHIFT + ENG` shift engineering exponent by `±3`.
* `° ' "` toggles result between decimal degrees and `DD°MM'SS.SS"`.

### 3.4 All 8 Modes Detailed Requirements

#### Mode 1: `COMP`

* Full scientific arithmetic, trig/inverse trig, hyperbolic (`hyp` opens `1:sinh 2:cosh 3:tanh 4:sinh⁻¹ 5:cosh⁻¹ 6:tanh⁻¹`).
* `Pol(x, y)` stores `r` in `X` and `θ` in `Y`; `Rec(r, θ)` stores `x` in `X` and `y` in `Y`.
* `CALC`: Scans AST for free variables (`A–F, X, Y, M`), prompts `X?` with current stored value, accepts numeric input or expression per variable, evaluates and displays result.
* `SOLVE` (`SHIFT + CALC`): Accepts expression `LHS = RHS` (or `expr = 0`), prompts for non-`X` parameters, asks `Solve for X` initial guess, runs damped Newton-Raphson + Brent bracket fallback, displays `X = ...` and `L−R = ...`. Throws `Can't Solve` on divergence.
* Calculus:
* `∫_a^b f(X) dX`: Adaptive 15-point Gauss-Kronrod quadrature with tolerance `1e-8` and max recursion depth limit (`Time Out` protection).
* `d/dx(f(X))|_{x=a}`: Central difference with Richardson extrapolation.
* `Σ_{X=a}^b f(X)`: Integer loop with validation `a <= b` and cap for browser responsiveness.


* `CONST` (01–40): Prompt `CONST 01–40`, insert symbol (e.g., `c₀`, `g`, `h`, `N_A`, `R`, `k`) with exact CODATA value.
* `CONV` (01–40): Prompt `CONV 01–40`, insert conversion tag (e.g., `in▶cm`, `°F▶°C`, `km/h▶m/s`, `atm▶Pa`) as postfix operator.

#### Mode 2: `CMPLX`

* `i` enabled via `ENG` key.
* Supports `a + bi` and polar `r∠θ` (`SHIFT + (−)`), respecting `Deg`/`Rad`/`Gra`.
* Supports `+`, `−`, `×`, `÷`, `x²`, `x³`, `x⁻¹`, `Abs`, `√` (of negative numbers).
* `SHIFT + 2` (`CMPLX`) menu: `1:arg`, `2:Conjg`, `3:▶r∠θ`, `4:▶a+bi`.

#### Mode 3: `STAT`

* On entering Mode 3, show model selection menu:
* `1: 1-VAR`
* `2: A+BX` (Linear)
* `3: _+CX²` (Quadratic)
* `4: ln X` (Logarithmic)
* `5: e^X` (e-Exponential)
* `6: A·B^X` (ab-Exponential)
* `7: A·X^B` (Power)
* `8: 1/X` (Inverse)


* Editable tabular data editor (`X`, optional `Y`, optional `FREQ` controlled by SETUP). Pressing `AC` returns to STAT calculation screen.
* `SHIFT + 1` (`STAT`) menu:
* `1:Type` (switch model)
* `2:Data` (re-open table)
* `3:Sum` (`Σx²`, `Σx`, `Σy²`, `Σy`, `Σxy`, `Σx³`, `Σx²y`, `Σx⁴`)
* `4:Var` (`n`, `x̄`, `σx`, `sx`, `ȳ`, `σy`, `sy`)
* `5:Distr` (1-VAR only: `P(t)`, `Q(t)`, `R(t)`, `t` using error function `erf`) OR `5:Reg` (2-VAR: `A`, `B`, `C`, `r`, `x̂`, `ŷ`)
* `6:MinMax` (`minX`, `maxX`, `minY`, `maxY`)



#### Mode 4: `BASE-N`

* Switch active radix via `DEC` (`x²`), `HEX` (`x^□`), `BIN` (`log`), `OCT` (`ln`).
* `A–F` keys work directly without pressing `ALPHA` when in `HEX`.
* Signed 32-bit two's complement integer arithmetic (`-2147483648` to `2147483647`), overflow throws `Math ERROR`.
* `SHIFT + 3` (`BASE`) menu:
* Page 1: `1:and`, `2:or`, `3:xor`, `4:xnor`, `5:Not(`, `6:Neg(`
* Page 2 (`▼`): Base prefix overrides `1:d`, `2:h`, `3:b`, `4:o` for mixed-base expressions.



#### Mode 5: `EQN`

* Menu:
* `1: anX + bnY = cn` (Gaussian elimination; handles `Infinite Sol` / `No Solution` -> `Math ERROR`)
* `2: anX + bnY + cnZ = dn`
* `3: aX² + bX + c = 0` (Outputs `X1`, `X2` exact/complex, plus `X-Value Minimum/Maximum` and `Y-Value Minimum/Maximum`)
* `4: aX³ + bX² + cX + d = 0` (Cardano / trigonometric depressed cubic solver supporting 3 real or 1 real + 2 complex conjugate roots)


* Interactive coefficient grid (`a`, `b`, `c`, `d`), navigate results with `▼`/`▲` and `=`, toggle `S⇔D`.

#### Mode 6: `MATRIX`

* Store `MatA`, `MatB`, `MatC` with dimensions `m×n` (`1–3` × `1–3`) via interactive cell editor.
* `SHIFT + 4` (`MATRIX`) menu:
* `1:Dim`, `2:Data`, `3:MatA`, `4:MatB`, `5:MatC`, `6:MatAns`, `7:det(`, `8:Trn(`


* Matrix operations: addition, subtraction, multiplication, scalar multiply, `MatA⁻¹` (throws `Math ERROR` if singular), `MatA²`, `MatA³`, `Abs(MatA)` (determinant alias). Dimension mismatch throws `Dimension ERROR`.

#### Mode 7: `TABLE`

* Prompts `f(X)=`, then `Start?` (default 1), `End?` (default 5), `Step?` (default 1).
* Validates row count `<= 30` (otherwise `Insufficient MEM`).
* Renders scrollable 2-column LCD table (`X` | `f(X)`) with highlighted cell value shown in full precision at bottom-right.

#### Mode 8: `VECTOR`

* Store `VctA`, `VctB`, `VctC` in 2D or 3D via cell editor.
* `SHIFT + 5` (`VECTOR`) menu:
* `1:Dim`, `2:Data`, `3:VctA`, `4:VctB`, `5:VctC`, `6:VctAns`, `7:Dot`


* Operations: `VctA + VctB`, `VctA − VctB`, scalar multiply, cross product (`VctA × VctB`), dot product (`VctA Dot VctB`), magnitude (`Abs(VctA)`).

### 3.5 SETUP, Memory, CLR & Errors

* **`SETUP` (`SHIFT + MODE`):**
* Page 1: `1:MthIO` (`1:MathO` / `2:LineO`), `2:LineIO`, `3:Deg`, `4:Rad`, `5:Gra`, `6:Fix` (`0–9`), `7:Sci` (`0–9`), `8:Norm` (`1` or `2`).
* Page 2 (`▼`): `1:ab/c`, `2:d/c`, `3:CMPLX` (`1:a+bi` / `2:r∠θ`), `4:STAT` (`1:ON` / `2:OFF`), `5:Disp` (`1:Dot` / `2:Comma`), `6:CONT` (interactive LCD contrast slider `◀`/`▶`).


* **Memory (`A, B, C, D, E, F, X, Y, M` + `Ans` + `PreAns`):**
* `SHIFT + RCL (STO) + [Var]` evaluates & stores current value.
* `RCL + [Var]` displays stored value.
* `M+` adds current result to `M`; `SHIFT + M+ (M−)` subtracts from `M`; `M` annunciator lights whenever `M ≠ 0`.


* **`CLR` (`SHIFT + 9`):** `1:Setup`, `2:Memory`, `3:All` with confirmation prompt `[=]:Yes`, `[AC]:Cancel`.
* **Power (`SHIFT + AC`):** Displays `CASIO` fade-out splash, blanks LCD, powers back on when pressing `ON`.
* **Error Overlay:** Shows exact Casio error title (`Math ERROR`, `Syntax ERROR`, `Stack ERROR`, `Dimension ERROR`, `Can't Solve`, `Insufficient MEM`, `Time Out`) with `[AC] :Cancel` and `[◀][▶]:Goto` (restoring cursor directly to the offending AST node).

---

## 4. Phased Build & Verification Plan

### Phase 1 — Project Scaffold & Hardware Chassis UI

* Initialize Vite + React + TypeScript + Tailwind + Vitest.
* Build `CalculatorChassis`, `LcdScreen`, `StatusBar`, `Keypad`, and `KeyButton` matching the 2nd Edition reference image (matte black casing, solar panel, metallic bezel, 4-button split D-pad, green `DEL`/`AC`, exact legend colors).
* Wire physical keyboard shortcuts (`0–9`, `+`, `-`, `*`, `/`, `Enter`, `Backspace`, `Escape`, Arrow keys, `s`/`c`/`t`, `^`, `(` `)`).
* **Exit Gate:** Visual layout renders responsively at desktop & mobile sizes with tactile button press feedback and accurate key legends.

### Phase 2 — 2D Natural-V.P.A.M. AST & Cursor Engine

* Implement `ExprNode` AST, `cursor.ts` navigation (`◀`, `▶`, `▲`, `▼`, `DEL`, `INS`), smart fraction/root wrapping, `MathRenderer.tsx`, and `LineIO` serializer.
* Implement Replay History (`▲`/`▼` through previous calculations) and `PreAns`/`Ans`.
* **Exit Gate:** Vitest suite confirms cursor traversal into/out of deeply nested fractions, integrals, roots, powers, and logs without orphaned slots.

### Phase 3 — Core Math Evaluator, Exact Symbolic Engine & `COMP`

* Implement `precision.ts` (15-digit Decimal, 10-digit display formatting), `exact.ts` (rational/surd/π reduction + `S⇔D` + `ab/c ⇔ d/c`), and `evaluator.ts` with Casio precedence.
* Implement `hyp`, `Pol`/`Rec`, `° ' "`, `ENG`, `nPr`/`nCr`, `Ran#`/`RanInt#`, `Rnd`, `DRG▸`, `M+`/`M−`/`STO`/`RCL`, `CONST` (40 items), `CONV` (40 items).
* **Exit Gate:** Vitest passes exact tests (`sin(60°)=√3/2`, `1/3+1/6=1/2`, `2×10^3`, `Pol(3,4) -> r=5, θ=53.13010235°`, `CONV` & `CONST` spot checks).

### Phase 4 — Calculus, `CALC`, and `SOLVE`

* Implement `calculus.ts` (`∫`, `d/dx`, `Σ`) and `solver.ts` (`CALC` interactive prompts and `SOLVE` Newton-Raphson/Brent).
* **Exit Gate:** Reference image test passes: $\int_0^{\pi/2} \cos(X)\,dX = 1$ in `Rad` mode (plus `d/dx(X³)|_{X=2} = 12`, `Σ_{X=1}^{10} X = 55`, `SOLVE` on `X² - 2 = 0`).

### Phase 5 — `CMPLX` (Mode 2) & `BASE-N` (Mode 4)

* Build complex arithmetic, polar/rectangular conversions, `SHIFT+2` menu.
* Build 32-bit signed two's complement `DEC`/`HEX`/`BIN`/`OCT`, direct `A–F` input in `HEX`, and `SHIFT+3` bitwise menu.
* **Exit Gate:** Vitest passes complex division/polar conversions and 32-bit negative binary/hex wraparound + bitwise operations.

### Phase 6 — `EQN` (Mode 5), `MATRIX` (Mode 6), `VECTOR` (Mode 8)

* Build grid editors and solvers for 2×2 & 3×3 linear systems, quadratics (including complex roots + vertex), cubics.
* Build `MatA–C` editors, `Det`, `Trn`, `Inv`, multiplication, and `VctA–C` dot/cross/magnitude operations.
* **Exit Gate:** Vitest verifies singular matrix `Math ERROR`, dimension mismatch `Dimension ERROR`, cubic complex roots, and 3D cross products.

### Phase 7 — `STAT` (Mode 3) & `TABLE` (Mode 7)

* Build `STAT` data table (`X`, `Y`, `FREQ`), 1-VAR + all 7 regression models, `Sum`/`Var`/`Reg`/`MinMax`/`Distr` (`P/Q/R/t`) menus.
* Build `TABLE` evaluator (`Start`, `End`, `Step`, scrollable grid, `Insufficient MEM` guard).
* **Exit Gate:** Vitest validates linear/quadratic/exponential regressions against known reference datasets and Normal `P(1.96) ≈ 0.97500`.

### Phase 8 — `SETUP`, `CLR`, Error-Goto, Polish & Full QA

* Wire all 2 pages of `SETUP` (including live LCD `CONT` contrast adjustment and `Dot`/`Comma` decimal formatting), `CLR`, `SHIFT+AC` power-off splash, and `[◀][▶]:Goto` error recovery.
* Load the default boot demo or quick-test preset matching the reference image ($\int_0^{\pi/2}\cos(X)\,dX = 1$).
* **Exit Gate:** `npm run typecheck`, `npm run build`, and 100% of Vitest suites pass with zero console warnings or dead keys.

```

<FollowUp label="Want me to generate the complete 40 CONST and 40 CONV TypeScript data files?" query="Yes, generate the complete TypeScript data files for all 40 Casio fx-991ES PLUS scientific constants (constants.ts) and all 40 metric conversions (conversions.ts)."/>

```
