
```markdown
# Casio fx-991ES PLUS (2nd Edition) — UI/UX & Visual Design Specification

## 1. Visual Fidelity Mandate
Replicate the **Casio fx-991ES PLUS (2nd Edition)** physical hardware as shown in the attached reference image with industrial-design precision.

- **Strict Hardware Realism:** Use matte plastics, micro-bevels, recessed bezels, metallic brushed domes, and reflective monochrome TN-LCD optics.
- **Zero Generic Web Clutter:** Never place web dropdowns, browser scrollbars, toast popups, or modern SaaS cards *inside* the calculator body. All modes, menus, tables, and errors must render strictly inside the monochrome LCD.
- **Host Viewport Separation:** Any web-only helper controls (keyboard shortcut legend, tactile click sound toggle, desk lighting preset) must sit cleanly outside the calculator chassis as a minimal, collapsible toolbar.

---

## 2. Proportions, Layout & Responsive Scaling

Design the calculator against a canonical logical coordinate system matching the physical 2nd Edition ratio (`77 mm × 161.5 mm`, aspect ratio `1 : 2.10`):

- **Canonical Chassis Frame:** `384px × 804px` (`aspect-ratio: 384 / 804`)
- **Outer Corner Radius:** `30px` top and bottom, with subtle vertical curved side rails (`~10px` chamfer highlight along left/right edges).
- **Vertical Zone Allocation (`804px` total height):**
  1. **Header & Solar Zone:** `106px` (Branding left, solar panel right, `2nd edition` badge bottom-right)
  2. **LCD Bezel & Screen:** `148px` (Recessed frame `~14px` padding, active LCD glass `~324px × 114px`)
  3. **Upper Control & Split D-Pad Zone:** `108px` (`SHIFT`, `ALPHA`, 4-button D-pad, `MODE/SETUP`, `ON`)
  4. **Scientific Keypad (4 × 6):** `188px` (Compact dark-graphite keys + legend rows above each row)
  5. **Main Keypad (4 × 5):** `226px` (Larger slate-grey numeric/operator keys + lime-green `DEL`/`AC`)
  6. **Bottom Chin Margin:** `28px`

### Responsive Rules
- **Desktop (`>= 640px`):** Center the calculator vertically on a clean, low-contrast studio surface (`#0e1013` dark desk or `#e9ecef` matte light desk) with soft grounded elevation shadow (`0 28px 60px rgba(0,0,0,0.48), 0 8px 20px rgba(0,0,0,0.32)`). Scale proportionally using CSS `min(94vh / 804, 94vw / 384)` so the entire calculator is always visible without vertical scrolling.
- **Mobile (`< 640px`):** Fill `min(100vw, 430px)` width cleanly with `touch-action: manipulation` and `user-select: none` across all keys to prevent accidental double-tap zoom or text selection during rapid calculation.

---

## 3. Color System & Material Tokens

```css
:root {
  /* Chassis & Bezel */
  --body-base: #191b1e;
  --body-surface-top: #23262a;
  --body-surface-bottom: #131518;
  --body-edge-highlight: rgba(255, 255, 255, 0.14);
  --body-recess: #0c0d0f;
  --bezel-gloss: #101214;

  /* Solar Panel */
  --solar-bg: #321d1a;
  --solar-cell-line: rgba(20, 9, 8, 0.72);
  --solar-glare: linear-gradient(135deg, rgba(255,255,255,0.12) 0%, transparent 45%, rgba(255,255,255,0.04) 100%);

  /* Monochrome TN-LCD */
  --lcd-bg-top: #d6e3da;
  --lcd-bg-bottom: #e2ece5;
  --lcd-ink: #17201b;
  --lcd-ink-ghost: rgba(23, 32, 27, 0.055); /* subtle inactive pixel shadow */
  --lcd-inner-shadow: inset 0 4px 8px rgba(0, 0, 0, 0.28), inset 2px 0 4px rgba(0, 0, 0, 0.14);

  /* Keycap Materials */
  --key-metallic-top: #7b8086;
  --key-metallic-mid: #4e5258;
  --key-metallic-bot: #33363b;

  --key-sci-top: #2f3237;
  --key-sci-bot: #1e2024;
  --key-sci-border: #111315;

  --key-num-top: #6b6f75;
  --key-num-bot: #505358;
  --key-num-border: #25272a;

  --key-accent-green-top: #9ac341;
  --key-accent-green-bot: #7ca32b;
  --key-accent-green-border: #445b16;

  /* Printed Legend Inks */
  --ink-primary: #f4f6f8;       /* Primary white key labels & CASIO branding */
  --ink-shift: #d3a654;         /* Gold / Amber SHIFT labels */
  --ink-alpha: #cc6d82;         /* Rose / Pink ALPHA labels */
  --ink-basen: #5eaad1;         /* Cyan-Blue BASE-N labels (DEC/HEX/BIN/OCT) */
  --ink-sub-white: #cfd4da;     /* Secondary white branding (2nd edition) */
}

```

---

## 4. Chassis Anatomy & Component Details

### 4.1 Header & Branding Block

* **Top-Left Stack (`padding-left: 22px`, `padding-top: 20px`):**
* `CASIO`: Bold geometric wide-tracked sans (`font-weight: 800`, `letter-spacing: 0.09em`, `font-size: 19px`, `#f4f6f8`).
* `fx-991ES PLUS`: Crisp semi-bold sans (`font-size: 11px`, `letter-spacing: 0.03em`, `margin-top: 3px`).
* `NATURAL-V.P.A.M.`: Italic bold condensed (`font-style: italic`, `font-size: 10.5px`, `letter-spacing: 0.04em`, `#dce1e6`).


* **Top-Right Solar Cell (`width: 150px`, `height: 40px`, `border-radius: 5px`):**
* Recessed dark frame (`border: 1.5px solid #090a0b`, `box-shadow: inset 0 2px 5px rgba(0,0,0,0.8)`).
* Internal 4-segment photovoltaic grid using faint `1px` vertical dividers and subtle angled glass reflection.


* **Edition Badge:** Right-aligned directly below the solar cell and above the LCD bezel: `2nd edition` (`font-size: 9px`, `font-weight: 600`, `#cfd4da`).

### 4.2 Recessed LCD Window

* **Outer Frame:** Rounded dark-black bevel (`border-radius: 10px`, `padding: 6px 8px 8px`, subtle bottom-edge rim highlight `rgba(255,255,255,0.12)` to simulate inset depth).
* **Glass Pane (`border-radius: 4px`):**
* Gradient from `--lcd-bg-top` to `--lcd-bg-bottom`.
* Apply `--lcd-inner-shadow` on top/left to create authentic ~2mm depth between top glass and LCD plane.
* Optional subtle dot-matrix pixel texture overlay (`background-size: 2px 2px` micro-grid at `3%` opacity).
* Live `CONT` contrast control from `SETUP` maps smoothly to CSS `filter: contrast(0.7..1.45) brightness(1.08..0.90)`.



### 4.3 Upper Control Row & 2nd Edition Split D-Pad

* **Visual Sculpting:** Place the control cluster inside a very subtle recessed matte saddle beneath the LCD.
* **Circular Metallic Keys (`SHIFT`, `ALPHA`, `MODE`, `ON`):**
* Diameter: `28px × 20px` (soft pill-oval dome matching the 2nd Edition hardware).
* Conical/radial brushed metallic gradient (`--key-metallic-top` → `--key-metallic-bot`) with crisp `1px` top specular rim.
* Labels printed *above* each button on the chassis:
* `SHIFT` (gold)
* `ALPHA` (pink)
* `MODE` (white) + `SETUP` (gold) side by side
* `ON` (white)




* **4-Button Split D-Pad (Center — Critical 2nd Edition Signature):**
* **Do NOT render a single giant oval.** Render **4 distinct metallic directional pill keys** (`▲`, `▼`, `◀`, `▶`) arranged orthogonally around a `24px` recessed circular dark-textured hub (micro-dot/knurled pattern).
* Top/Bottom pills: `28px × 18px`; Left/Right pills: `24px × 20px`; each beveled with subtle radial metallic sheen and small engraved directional triangles.
* Flanking Row 1 scientific keys (`CALC`, `∫□` on left; `x⁻¹`, `log_□` on right) align cleanly alongside the lower half of the D-pad, matching the reference image.



---

## 5. LCD Screen Layout & Natural-V.P.A.M. Rendering

### 5.1 Top Annunciator Bar (`height: 15px`)

Fixed horizontal grid of crisp `8px` uppercase pixel glyphs across the top of the LCD. Inactive indicators stay hidden (`opacity: 0`) or ultra-faint (`opacity: 0.03` optional realism toggle); active indicators snap to `opacity: 1`:

```text
[S] [A] [M] [STO] [RCL] [STAT] [CMPLX] [MAT] [VCT]  [D/R/G] [FIX] [SCI] [Math] [▼] [▲] [Disp]

```

* Boxed/inverted micro-badges for `S`, `A`, `D`, `R`, `G` (dark square with light glyph inside, exactly like the boxed `D` in the reference image).
* `▲` and `▼` light up whenever replay history or multi-page menus can scroll up/down.

### 5.2 Natural-V.P.A.M. 2D Expression Canvas (`MathIO`)

* **Typography:**
* Load a clean technical/math sans-serif + pixel-crisp numeral font (e.g., `STIX Two Math` / `Cambria Math` for integrals, radicals, and Greek symbols paired with crisp monospace/LCD-styled digits such as `JetBrains Mono` or custom pixel-crisp CSS rendering).
* Input expression area: Top-left aligned, `18px–22px` base font size, auto-scales down slightly (`min 13px`) only when deeply nested (e.g., fraction inside an integral limit), and scrolls horizontally with `◀`/`▶` overflow arrows (`◂` / `▸`) if width exceeds LCD bounds.
* Result area: Bottom-right aligned, `22px–26px` bold crisp numerals (matching the large right-aligned `1` in the reference image).


* **2D Structural Templates:**
* **Fraction (`□/□`):** Vertical flex stack with `1.5px solid var(--lcd-ink)` vinculum bar, centered numerator/denominator (`0.8em` scale).
* **Integral (`∫_a^b f(X) dX`):** Tall SVG integral glyph (`height: 2.4em`) with upper limit `b` stacked right of top hook and lower limit `a` stacked right of bottom hook, matching the exact geometry of $\int_0^{\pi/2}\cos(X)\,dx$ in the reference image.
* **Square / Nth Root:** Crisp SVG radical sign whose overbar stretches dynamically across the exact width of the radicand slot.
* **Superscript Power & Log Base:** True vertical offset (`top: -0.55em` for exponent, `bottom: -0.35em` for log base) at `0.72em` scale.
* **Empty Editable Slot:** `10px × 12px` dotted-outline square (`border: 1px dashed var(--lcd-ink)`).


* **Blinking Cursor:**
* **Insert Mode (default):** `1.5px` solid dark vertical bar (`I-beam`) blinking at `530ms` step interval (`animation: blink 1.06s steps(1) infinite`).
* **Overwrite Mode (`INS` toggled):** Solid inverted dark block highlighting the current token.
* **Shift/Alpha Indicator Cursor:** When `S` or `A` is active, optionally echo subtle indicator in the top annunciator bar while keeping the cursor crisp.



### 5.3 Monochrome LCD Menus, Grids & Error Overlays

All non-calculation screens must feel 100% native to the `96 × 31` / `192 × 63` dot-matrix display:

* **Numbered Menus (`MODE`, `SETUP`, `STAT`, `CMPLX`, `MATRIX`, `VECTOR`, `BASE`, `CLR`):**
* 2-column numbered grid (`1:COMP   2:CMPLX`, `3:STAT   4:BASE-N`, etc.) using tight `11px` pixel-monospace font (`line-height: 1.45`).
* Multi-page menus display `▼` / `▲` in the annunciator bar.


* **Spreadsheet / Data Grids (`STAT`, `MATRIX`, `VECTOR`, `EQN`, `TABLE`):**
* Header row inverted (`background: var(--lcd-ink); color: var(--lcd-bg-bottom)`).
* Thin `1px` cell borders, active cell highlighted with inverted dark fill, full-precision value of the active cell echoed in a dedicated bottom-right preview bar.


* **Error Screen:**
* Centered/left-aligned bold title (`Math ERROR`, `Syntax ERROR`, `Dimension ERROR`, etc.), empty spacer line, then exact Casio footer:
```text
[AC]      :Cancel
[◀][▶]    :Goto

```




* **Power-Off Splash (`SHIFT + AC`):**
* Displays crisp centered `CASIO` wordmark in LCD ink for `450ms`, fades out to blank `--lcd-bg-bottom` glass, and stays dark until `ON` is clicked.



---

## 6. Keypad Grid, Legend Alignment & Micro-Details

### 6.1 Legend Placement Law

Every secondary label sits **directly on the dark chassis above its keycap** in a dedicated `13px` legend strip—never crammed onto the key face itself:

* Single SHIFT label: centered directly above key in `--ink-shift` (`#d3a654`).
* SHIFT + ALPHA pair: SHIFT left-aligned (`#d3a654`), ALPHA right-aligned (`#cc6d82`) within the key's column width.
* Row 2 BASE-N labels (`DEC`, `HEX`, `BIN`, `OCT`): positioned top-right above `x²`, `x^□`, `log`, `ln` in `--ink-basen` (`#5eaad1`), beside the gold SHIFT label on the top-left.
* Bracketed mode-menu labels (`MATRIX`, `VECTOR`, `STAT`, `CMPLX`, `BASE`): render with subtle micro side brackets or bold tight uppercase tracking (`font-size: 7.5px`, `font-weight: 700`) just like the physical unit.

### 6.2 Keycap Geometry & 3D Bevels

* **Scientific Keys (4 × 6 grid):**
* Size: `~46px × 24px`, `border-radius: 5px`, column gap `8px`, row gap `15px` (accommodating the legend strip).
* Bevel CSS:
```css
background: linear-gradient(180deg, var(--key-sci-top) 0%, var(--key-sci-bot) 100%);
border: 1px solid var(--key-sci-border);
box-shadow:
  inset 0 1px 0 rgba(255, 255, 255, 0.14),
  0 2px 0 #090a0b,
  0 3px 4px rgba(0, 0, 0, 0.45);

```




* **Main Keypad Keys (4 × 5 grid):**
* Size: `~58px × 34px`, `border-radius: 7px`, column gap `10px`, row gap `16px`.
* Larger bold white typography (`18px` for digits `0–9`, `19px` for `× ÷ + − =`, `14px` bold for `DEL`, `AC`, `Ans`, `×10ˣ`).
* **`DEL` & `AC` Keys:** Identical geometry to numeric keys, styled with `--key-accent-green-top` → `--key-accent-green-bot`, crisp white bold text (`#ffffff`) with subtle dark text-shadow (`0 1px 1px rgba(0,0,0,0.22)`), and deep olive bottom edge (`0 2px 0 #3a4f12`).


* **Math Glyphs on Keycaps:** Render keycap symbols (`∫□`, `□/□`, `√□`, `x^□`, `log_□(□)`, `S⇔D`, `×10ˣ`) using crisp inline SVGs rather than raw Unicode fallbacks so they render identically across Windows, macOS, Android, and iOS.

---

## 7. Tactile Micro-Interactions, Keyboard UX & Accessibility

### 7.1 Press Physics

* **Active / Pressed State (`:active` or physical keyboard keydown):**
* Vertical depression: `transform: translateY(1.5px)`
* Shadow collapse: `box-shadow: inset 0 1px 2px rgba(0,0,0,0.35), 0 0.5px 0 #090a0b;`
* Transition duration: `45ms ease-out` (snappy elastomer dome feel—never sluggish `200ms` web transitions).


* **Modifier Feedback:**
* When `SHIFT` is armed, subtly brighten all gold legend labels (`filter: brightness(1.25)`) for instant visual discoverability without altering the authentic dark look.
* When `ALPHA` is armed, subtly brighten all pink legend labels (`filter: brightness(1.25)`).
* When in `BASE-N` mode, subtly brighten the blue `DEC`/`HEX`/`BIN`/`OCT` labels and highlight the active radix indicator on the LCD.


* **Optional Web Audio Tactile Click:** Synthesize a tiny `12ms` soft elastomer click via Web Audio API (muted or subtle by default, toggleable from the external utility bar).

### 7.2 Desktop Keyboard Ergonomics

Provide full physical keyboard control with visual keycap depression mirroring the pressed hardware button:

* `0–9`, `.`, `+`, `-`, `*`, `/`, `(`, `)`, `^` → corresponding keys
* `Enter` or `=` → `=`
* `Backspace` → `DEL`
* `Escape` → `AC`
* `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight` → 4-way D-pad
* `Shift` (tap or chord) / `s` `c` `t` `l` `p` → quick shortcuts for `SHIFT`, `sin`, `cos`, `tan`, `ln`, `π` (documented in an external collapsible `? Shortcuts` drawer outside the chassis)

### 7.3 Accessibility

* Every button has an explicit `aria-label` describing primary, SHIFT, and ALPHA functions (e.g., `aria-label="Sine, Shift Inverse Sine, Alpha D"`).
* The LCD output container uses `aria-live="polite"` with a clean plain-text spoken readout alongside the visual 2D math tree.
* Keyboard `:focus-visible` renders a crisp thin `1.5px` ring (`rgba(211, 166, 84, 0.75)`) only on Tab navigation, never cluttering pointer clicks.

---

## 8. External Utility Bar (Outside the Chassis)

Keep a minimal pill toolbar docked unobtrusively at the top-right (desktop) or collapsible drawer (mobile) with only 4 utilities:

1. **Copy Result** — copies the current LCD answer (exact or decimal) to clipboard.
2. **Sound Toggle** — toggles synthetic tactile keypad click.
3. **Keyboard Map (`?`)** — opens a clean translucent overlay showing physical keyboard shortcuts + quick reference for `CONST 01–40` and `CONV 01–40` lookup codes (just like the inside of the physical Casio slide-on hard cover!).
4. **Demo Preset** — 1-click button to load $\int_0^{\pi/2}\cos(X)\,dx = 1$ (matching the reference image) or reset to clean boot.

```

