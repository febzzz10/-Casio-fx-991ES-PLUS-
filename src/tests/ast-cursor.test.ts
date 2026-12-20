import { describe, expect, it } from 'vitest';
import {
  deleteBackward,
  findCursorForNodeId,
  insertTemplate,
  insertToken,
  moveDown,
  moveLeft,
  moveRight,
  moveUp,
} from '../engine/ast/cursor';
import { serializeToLineIO } from '../engine/ast/serializer';
import {
  createDemoIntegralAst,
  createFraction,
  createRootCursor,
  createSlot,
  createToken,
} from '../engine/ast/types';

describe('Phase 2 — 2D Natural-V.P.A.M. AST & Cursor Engine', () => {
  it('wraps preceding operand into fraction numerator (12 + □/□ -> 12/□)', () => {
    let state = { root: createSlot([]), cursor: createRootCursor(0) };
    state = insertToken(state.root, state.cursor, 'digit', '1');
    state = insertToken(state.root, state.cursor, 'digit', '2');
    state = insertTemplate(state.root, state.cursor, 'fraction');

    // Cursor should now be inside the denominator slot
    expect(state.cursor.path).toEqual([{ nodeIndex: 0, slotKey: 'den' }]);
    expect(state.cursor.index).toBe(0);

    state = insertToken(state.root, state.cursor, 'digit', '5');
    expect(serializeToLineIO(state.root)).toBe('(12)/(5)');
  });

  it('traverses depth-first through nested integral ∫_0^(π/2) cos(X) dX with ◀/▶ and ▲/▼', () => {
    const root = createDemoIntegralAst();
    let cursor = createRootCursor(0);

    // Move right enters integral -> expr -> c, o, s, (, X, ) -> lower -> 0 -> upper -> fraction -> num (π) -> den (2)
    cursor = moveRight(root, cursor);
    expect(cursor.path).toEqual([{ nodeIndex: 0, slotKey: 'expr' }]);

    // Step to end of expr and into lower limit
    for (let i = 0; i < 4; i++) cursor = moveRight(root, cursor);
    expect(cursor.path).toEqual([{ nodeIndex: 0, slotKey: 'lower' }]);

    // Vertical UP jumps from lower limit straight to upper limit
    const up = moveUp(root, cursor);
    expect(up.moved).toBe(true);
    expect(up.cursor?.path).toEqual([{ nodeIndex: 0, slotKey: 'upper' }]);

    // Vertical DOWN returns to lower limit
    const down = moveDown(root, up.cursor!);
    expect(down.moved).toBe(true);
    expect(down.cursor?.path).toEqual([{ nodeIndex: 0, slotKey: 'lower' }]);

    // Left from start of root wraps to end of root
    const wrapped = moveLeft(root, createRootCursor(0));
    expect(wrapped).toEqual({ path: [], index: 1 });
  });

  it('navigates up/down between numerator and denominator of a fraction', () => {
    const frac = createFraction([createToken('digit', '3')], [createToken('digit', '4')]);
    const root = createSlot([frac]);

    const inNum = { path: [{ nodeIndex: 0, slotKey: 'num' as const }], index: 1 };
    const down = moveDown(root, inNum);
    expect(down.moved).toBe(true);
    expect(down.cursor?.path).toEqual([{ nodeIndex: 0, slotKey: 'den' }]);

    const up = moveUp(root, down.cursor!);
    expect(up.moved).toBe(true);
    expect(up.cursor?.path).toEqual([{ nodeIndex: 0, slotKey: 'num' }]);
  });

  it('signals history navigation when ▲/▼ pressed at root', () => {
    const root = createSlot([createToken('digit', '7')]);
    const c = createRootCursor(1);
    expect(moveUp(root, c)).toEqual({ moved: false, historyAction: 'PREV' });
    expect(moveDown(root, c)).toEqual({ moved: false, historyAction: 'NEXT' });
  });

  it('deletes backward and unwraps templates cleanly without orphaned slots', () => {
    let state = { root: createSlot([]), cursor: createRootCursor(0) };
    state = insertTemplate(state.root, state.cursor, 'sqrt');
    state = insertToken(state.root, state.cursor, 'digit', '9');
    expect(serializeToLineIO(state.root)).toBe('√(9)');

    // Move to index 0 inside radicand and press DEL -> unwraps √(9) to 9
    state = { ...state, cursor: { path: [{ nodeIndex: 0, slotKey: 'radicand' }], index: 0 } };
    state = deleteBackward(state.root, state.cursor);
    expect(serializeToLineIO(state.root)).toBe('9');
    expect(state.cursor.path).toEqual([]);
  });

  it('supports overwrite (INS) mode and findCursorForNodeId for Goto error recovery', () => {
    let state = { root: createSlot([]), cursor: createRootCursor(0) };
    state = insertToken(state.root, state.cursor, 'digit', '1');
    state = insertToken(state.root, state.cursor, 'digit', '2');
    state = { ...state, cursor: createRootCursor(0) };
    state = insertToken(state.root, state.cursor, 'digit', '9', undefined, true);
    expect(serializeToLineIO(state.root)).toBe('92');

    const root = createDemoIntegralAst();
    const ig = root.nodes[0];
    if (ig.type === 'integral') {
      const piToken = (ig.upper.nodes[0] as Extract<typeof ig.upper.nodes[0], { type: 'fraction' }>).num.nodes[0];
      const found = findCursorForNodeId(root, piToken.id);
      expect(found).toEqual({
        path: [
          { nodeIndex: 0, slotKey: 'upper' },
          { nodeIndex: 0, slotKey: 'num' },
        ],
        index: 1,
      });
    }
  });
});
