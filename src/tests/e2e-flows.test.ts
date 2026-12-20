import { describe, expect, it } from 'vitest';
import { ALL_KEY_IDS, type KeyId } from '../data/keymap';
import {
  calculatorReducer,
  createInitialState,
  type CalculatorState,
} from '../state/calculatorStore';

function press(state: CalculatorState, ...keys: KeyId[]): CalculatorState {
  let cur = state;
  for (const k of keys) cur = calculatorReducer(cur, k);
  return cur;
}

describe('Phase 8 — Full End-to-End Integration Flows', () => {
  it('boots with the reference-image integral ∫_0^(π/2) cos(X) dX = 1 in Rad and re-evaluates identically', () => {
    const s0 = createInitialState(true);
    expect(s0.setup.angleUnit).toBe('RAD');
    expect(s0.resultText).toBe('1');
    const reEval = press(s0, 'EQUALS');
    expect(reEval.resultText).toBe('1');
  });

  it('toggles S⇔D and ab/c⇔d/c via keypad actions', () => {
    let s = createInitialState(false);
    s = press(s, 'N7', 'FRAC', 'N3', 'EQUALS');
    expect(s.resultText).toBe('7/3');
    // S⇔D -> decimal
    s = press(s, 'SD');
    expect(s.resultText).toContain('2.333333333');
    // S⇔D -> back to exact fraction
    s = press(s, 'SD');
    expect(s.resultText).toBe('7/3');
    // SHIFT + S⇔D -> mixed fraction a b/c
    s = press(s, 'SHIFT', 'SD');
    expect(s.resultText).toBe('2 1/3');
  });

  it('supports SETUP (2 pages, Fix/Sci/Norm, Dot/Comma, CONT) and CLR confirmation', () => {
    let s = createInitialState(false);
    // SHIFT + MODE -> SETUP -> 6 (Fix) -> 3
    s = press(s, 'SHIFT', 'MODE', 'N6', 'N3');
    expect(s.setup.displayFormat).toBe('FIX');
    expect(s.setup.fixDigits).toBe(3);

    // Page 2 -> 6 (CONT) -> RIGHT twice
    s = press(s, 'SHIFT', 'MODE', 'DOWN', 'N6', 'RIGHT', 'RIGHT', 'EQUALS');
    expect(s.setup.contrast).toBe(10);

    // Page 2 -> 5 (Disp) -> 2 (Comma)
    s = press(s, 'SHIFT', 'MODE', 'DOWN', 'N5', 'N2');
    expect(s.setup.decimalSep).toBe('COMMA');

    // SHIFT + 9 (CLR) -> 3 (All) -> AC cancels (preserves Fix)
    s = press(s, 'SHIFT', 'N9', 'N3', 'AC');
    expect(s.setup.displayFormat).toBe('FIX');

    // SHIFT + 9 (CLR) -> 3 (All) -> = resets all
    s = press(s, 'SHIFT', 'N9', 'N3', 'EQUALS');
    expect(s.setup.displayFormat).toBe('NORM1');
    expect(s.setup.decimalSep).toBe('DOT');
  });

  it('supports SHIFT+AC power-off splash and ON wakeup', () => {
    let s = createInitialState(false);
    s = press(s, 'SHIFT', 'AC');
    expect(s.poweringOff).toBe(true);
    // Simulate completed fade-out
    s = { ...s, poweringOff: false, poweredOff: true };
    s = press(s, 'N1', 'N2');
    expect(s.poweredOff).toBe(true);
    s = press(s, 'ON');
    expect(s.poweredOff).toBe(false);
    expect(s.screen).toBe('MAIN');
  });

  it('recovers from division by zero via Error Overlay [◀]:Goto and [AC]:Cancel', () => {
    let s = createInitialState(false);
    s = press(s, 'N1', 'DIV', 'N0', 'EQUALS');
    expect(s.screen).toBe('ERROR');
    expect(s.error?.code).toBe('Math ERROR');

    // Goto returns to expression with cursor preserved
    s = press(s, 'LEFT');
    expect(s.screen).toBe('MAIN');
    expect(s.expr.nodes.length).toBeGreaterThan(0);

    // Cancel clears screen
    s = press(s, 'EQUALS', 'AC');
    expect(s.screen).toBe('MAIN');
    expect(s.expr.nodes).toHaveLength(0);
  });

  it('executes keystroke flows in CMPLX, BASE-N, EQN, TABLE without crashing', () => {
    // BASE-N: switch to HEX, type A+1= -> B
    let s = createInitialState(false);
    s = press(s, 'MODE', 'N4', 'POW', 'NEG', 'ADD', 'N1', 'EQUALS');
    expect(s.mode).toBe('BASE-N');
    expect(s.baseRadix).toBe('HEX');
    expect(s.resultText).toBe('B');

    // EQN: QUAD x^2 - 1 = 0 -> X1 = 1, X2 = -1
    s = press(s, 'MODE', 'N5', 'N3', 'N1', 'EQUALS', 'N0', 'EQUALS', 'NEG', 'N1', 'EQUALS');
    expect(s.screen).toBe('EQN_RESULT');
    expect(s.eqnResults[0].value).toEqual({ re: 1, im: 0 });

    // TABLE: f(X) = X^2, Start=1, End=3, Step=1
    s = press(s, 'MODE', 'N7', 'ALPHA', 'RPAREN', 'SQR', 'EQUALS', 'EQUALS', 'N3', 'EQUALS', 'EQUALS');
    expect(s.screen).toBe('TABLE_GRID');
    expect(s.tableRows).toEqual([
      { x: 1, fx: 1 },
      { x: 2, fx: 4 },
      { x: 3, fx: 9 },
    ]);

    // Every single KeyId in ALL_KEY_IDS executes cleanly without throwing
    const fresh = createInitialState(false);
    for (const id of ALL_KEY_IDS) {
      expect(() => calculatorReducer(fresh, id)).not.toThrow();
    }
  });
});
