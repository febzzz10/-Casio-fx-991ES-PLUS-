import {
  createAbs,
  createDerivative,
  createFraction,
  createIntegral,
  createLogBase,
  createMixedFraction,
  createNthRoot,
  createPower,
  createSlot,
  createSqrt,
  createSummation,
  createToken,
  type CursorPathSegment,
  type CursorPos,
  type ExprNode,
  type Slot,
  type SlotKey,
  type TokenKind,
  type TokenNode,
} from './types';

export interface AstState {
  root: Slot;
  cursor: CursorPos;
}

export interface VerticalNavResult {
  moved: boolean;
  cursor?: CursorPos;
  historyAction?: 'PREV' | 'NEXT';
}

export type TemplateKind =
  | 'fraction'
  | 'mixedFraction'
  | 'sqrt'
  | 'cbrt'
  | 'nthRoot'
  | 'sqr'
  | 'cube'
  | 'recip'
  | 'power'
  | 'pow10'
  | 'powE'
  | 'logBase'
  | 'abs'
  | 'integral'
  | 'derivative'
  | 'summation';

/** Canonical reading order of editable child slots inside a structured node. */
export function getChildSlots(node: ExprNode): Array<{ key: SlotKey; slot: Slot }> {
  switch (node.type) {
    case 'token':
      return [];
    case 'fraction':
      return [
        { key: 'num', slot: node.num },
        { key: 'den', slot: node.den },
      ];
    case 'mixedFraction':
      return [
        { key: 'whole', slot: node.whole },
        { key: 'num', slot: node.num },
        { key: 'den', slot: node.den },
      ];
    case 'sqrt':
      return [{ key: 'radicand', slot: node.radicand }];
    case 'nthRoot':
      return [
        { key: 'index', slot: node.index },
        { key: 'radicand', slot: node.radicand },
      ];
    case 'power':
      return [{ key: 'exp', slot: node.exp }];
    case 'logBase':
      return [
        { key: 'base', slot: node.base },
        { key: 'arg', slot: node.arg },
      ];
    case 'abs':
      return [{ key: 'inner', slot: node.inner }];
    case 'integral':
      return [
        { key: 'expr', slot: node.expr },
        { key: 'lower', slot: node.lower },
        { key: 'upper', slot: node.upper },
      ];
    case 'derivative':
      return [
        { key: 'expr', slot: node.expr },
        { key: 'at', slot: node.at },
      ];
    case 'summation':
      return [
        { key: 'expr', slot: node.expr },
        { key: 'start', slot: node.start },
        { key: 'end', slot: node.end },
      ];
  }
}

export function getSlotByKey(node: ExprNode, key: SlotKey): Slot | null {
  const found = getChildSlots(node).find((c) => c.key === key);
  return found ? found.slot : null;
}

function setSlotByKey(node: ExprNode, key: SlotKey, newSlot: Slot): ExprNode {
  switch (node.type) {
    case 'fraction':
      if (key === 'num') return { ...node, num: newSlot };
      if (key === 'den') return { ...node, den: newSlot };
      return node;
    case 'mixedFraction':
      if (key === 'whole') return { ...node, whole: newSlot };
      if (key === 'num') return { ...node, num: newSlot };
      if (key === 'den') return { ...node, den: newSlot };
      return node;
    case 'sqrt':
      return key === 'radicand' ? { ...node, radicand: newSlot } : node;
    case 'nthRoot':
      if (key === 'index') return { ...node, index: newSlot };
      if (key === 'radicand') return { ...node, radicand: newSlot };
      return node;
    case 'power':
      return key === 'exp' ? { ...node, exp: newSlot } : node;
    case 'logBase':
      if (key === 'base') return { ...node, base: newSlot };
      if (key === 'arg') return { ...node, arg: newSlot };
      return node;
    case 'abs':
      return key === 'inner' ? { ...node, inner: newSlot } : node;
    case 'integral':
      if (key === 'expr') return { ...node, expr: newSlot };
      if (key === 'lower') return { ...node, lower: newSlot };
      if (key === 'upper') return { ...node, upper: newSlot };
      return node;
    case 'derivative':
      if (key === 'expr') return { ...node, expr: newSlot };
      if (key === 'at') return { ...node, at: newSlot };
      return node;
    case 'summation':
      if (key === 'expr') return { ...node, expr: newSlot };
      if (key === 'start') return { ...node, start: newSlot };
      if (key === 'end') return { ...node, end: newSlot };
      return node;
    case 'token':
      return node;
  }
}

export function getSlotAtPath(root: Slot, path: CursorPathSegment[]): Slot {
  let current = root;
  for (const seg of path) {
    const node = current.nodes[seg.nodeIndex];
    if (!node) return current;
    const child = getSlotByKey(node, seg.slotKey);
    if (!child) return current;
    current = child;
  }
  return current;
}

export function updateSlotAtPath(
  root: Slot,
  path: CursorPathSegment[],
  updater: (slot: Slot) => Slot
): Slot {
  if (path.length === 0) {
    return updater(root);
  }
  const [head, ...rest] = path;
  const node = root.nodes[head.nodeIndex];
  if (!node) return root;
  const child = getSlotByKey(node, head.slotKey);
  if (!child) return root;
  const updatedChild = updateSlotAtPath(child, rest, updater);
  const updatedNode = setSlotByKey(node, head.slotKey, updatedChild);
  const nextNodes = root.nodes.slice();
  nextNodes[head.nodeIndex] = updatedNode;
  return { ...root, nodes: nextNodes };
}

export function cloneNode(node: ExprNode): ExprNode {
  switch (node.type) {
    case 'token':
      return createToken(node.kind, node.value, node.display);
    case 'fraction':
      return createFraction(node.num.nodes.map(cloneNode), node.den.nodes.map(cloneNode));
    case 'mixedFraction':
      return createMixedFraction(
        node.whole.nodes.map(cloneNode),
        node.num.nodes.map(cloneNode),
        node.den.nodes.map(cloneNode)
      );
    case 'sqrt':
      return createSqrt(node.radicand.nodes.map(cloneNode));
    case 'nthRoot':
      return createNthRoot(node.index.nodes.map(cloneNode), node.radicand.nodes.map(cloneNode));
    case 'power':
      return createPower(node.exp.nodes.map(cloneNode));
    case 'logBase':
      return createLogBase(node.base.nodes.map(cloneNode), node.arg.nodes.map(cloneNode));
    case 'abs':
      return createAbs(node.inner.nodes.map(cloneNode));
    case 'integral':
      return createIntegral(
        node.expr.nodes.map(cloneNode),
        node.lower.nodes.map(cloneNode),
        node.upper.nodes.map(cloneNode)
      );
    case 'derivative':
      return createDerivative(node.expr.nodes.map(cloneNode), node.at.nodes.map(cloneNode));
    case 'summation':
      return createSummation(
        node.expr.nodes.map(cloneNode),
        node.start.nodes.map(cloneNode),
        node.end.nodes.map(cloneNode)
      );
  }
}

export function cloneSlot(slot: Slot): Slot {
  return createSlot(slot.nodes.map(cloneNode));
}

export function isSlotEmpty(slot: Slot): boolean {
  return slot.nodes.length === 0;
}

export function countNodes(slot: Slot): number {
  let count = 0;
  for (const node of slot.nodes) {
    count += 1;
    for (const child of getChildSlots(node)) {
      count += countNodes(child.slot);
    }
  }
  return count;
}

/** Depth-first cursor movement RIGHT. Wraps from end of root back to start of root. */
export function moveRight(root: Slot, cursor: CursorPos): CursorPos {
  const currentSlot = getSlotAtPath(root, cursor.path);

  // If there's a node immediately to the right in this slot:
  if (cursor.index < currentSlot.nodes.length) {
    const nextNode = currentSlot.nodes[cursor.index];
    const children = getChildSlots(nextNode);
    if (children.length > 0) {
      // Enter first child slot at position 0
      return {
        path: [...cursor.path, { nodeIndex: cursor.index, slotKey: children[0].key }],
        index: 0,
      };
    }
    return { path: cursor.path, index: cursor.index + 1 };
  }

  // At end of current slot: step to next sibling slot or exit parent node
  if (cursor.path.length > 0) {
    const parentPath = cursor.path.slice(0, -1);
    const seg = cursor.path[cursor.path.length - 1];
    const parentSlot = getSlotAtPath(root, parentPath);
    const parentNode = parentSlot.nodes[seg.nodeIndex];
    if (parentNode) {
      const children = getChildSlots(parentNode);
      const childIdx = children.findIndex((c) => c.key === seg.slotKey);
      if (childIdx >= 0 && childIdx < children.length - 1) {
        return {
          path: [...parentPath, { nodeIndex: seg.nodeIndex, slotKey: children[childIdx + 1].key }],
          index: 0,
        };
      }
    }
    return { path: parentPath, index: seg.nodeIndex + 1 };
  }

  // At end of root: wrap to start (Casio behavior)
  return { path: [], index: 0 };
}

/** Depth-first cursor movement LEFT. Wraps from start of root to end of root. */
export function moveLeft(root: Slot, cursor: CursorPos): CursorPos {
  if (cursor.index > 0) {
    const prevNode = getSlotAtPath(root, cursor.path).nodes[cursor.index - 1];
    if (prevNode) {
      const children = getChildSlots(prevNode);
      if (children.length > 0) {
        const last = children[children.length - 1];
        return {
          path: [...cursor.path, { nodeIndex: cursor.index - 1, slotKey: last.key }],
          index: last.slot.nodes.length,
        };
      }
    }
    return { path: cursor.path, index: cursor.index - 1 };
  }

  // At start of current slot: step to previous sibling slot or exit parent node
  if (cursor.path.length > 0) {
    const parentPath = cursor.path.slice(0, -1);
    const seg = cursor.path[cursor.path.length - 1];
    const parentSlot = getSlotAtPath(root, parentPath);
    const parentNode = parentSlot.nodes[seg.nodeIndex];
    if (parentNode) {
      const children = getChildSlots(parentNode);
      const childIdx = children.findIndex((c) => c.key === seg.slotKey);
      if (childIdx > 0) {
        const prevChild = children[childIdx - 1];
        return {
          path: [...parentPath, { nodeIndex: seg.nodeIndex, slotKey: prevChild.key }],
          index: prevChild.slot.nodes.length,
        };
      }
    }
    return { path: parentPath, index: seg.nodeIndex };
  }

  // At start of root: wrap to end (Casio behavior)
  return { path: [], index: root.nodes.length };
}

/** Vertical cursor navigation inside 2D templates; signals history navigation at root. */
export function moveUp(root: Slot, cursor: CursorPos): VerticalNavResult {
  for (let depth = cursor.path.length - 1; depth >= 0; depth--) {
    const seg = cursor.path[depth];
    const parentPath = cursor.path.slice(0, depth);
    const parentSlot = getSlotAtPath(root, parentPath);
    const parentNode = parentSlot.nodes[seg.nodeIndex];
    if (!parentNode) continue;

    let targetKey: SlotKey | null = null;
    if (parentNode.type === 'fraction' && seg.slotKey === 'den') targetKey = 'num';
    else if (parentNode.type === 'mixedFraction' && seg.slotKey === 'den') targetKey = 'num';
    else if (parentNode.type === 'mixedFraction' && seg.slotKey === 'num') targetKey = 'whole';
    else if (parentNode.type === 'integral' && seg.slotKey === 'lower') targetKey = 'upper';
    else if (parentNode.type === 'summation' && seg.slotKey === 'start') targetKey = 'end';
    else if (parentNode.type === 'nthRoot' && seg.slotKey === 'radicand') targetKey = 'index';
    else if (parentNode.type === 'logBase' && seg.slotKey === 'arg') targetKey = 'base';

    if (targetKey) {
      const targetSlot = getSlotByKey(parentNode, targetKey);
      return {
        moved: true,
        cursor: {
          path: [...parentPath, { nodeIndex: seg.nodeIndex, slotKey: targetKey }],
          index: targetSlot ? Math.min(cursor.index, targetSlot.nodes.length) : 0,
        },
      };
    }
  }
  return { moved: false, historyAction: 'PREV' };
}

export function moveDown(root: Slot, cursor: CursorPos): VerticalNavResult {
  for (let depth = cursor.path.length - 1; depth >= 0; depth--) {
    const seg = cursor.path[depth];
    const parentPath = cursor.path.slice(0, depth);
    const parentSlot = getSlotAtPath(root, parentPath);
    const parentNode = parentSlot.nodes[seg.nodeIndex];
    if (!parentNode) continue;

    let targetKey: SlotKey | null = null;
    if (parentNode.type === 'fraction' && seg.slotKey === 'num') targetKey = 'den';
    else if (parentNode.type === 'mixedFraction' && seg.slotKey === 'whole') targetKey = 'num';
    else if (parentNode.type === 'mixedFraction' && seg.slotKey === 'num') targetKey = 'den';
    else if (parentNode.type === 'integral' && seg.slotKey === 'upper') targetKey = 'lower';
    else if (parentNode.type === 'summation' && seg.slotKey === 'end') targetKey = 'start';
    else if (parentNode.type === 'power' && seg.slotKey === 'exp') {
      return {
        moved: true,
        cursor: { path: parentPath, index: seg.nodeIndex + 1 },
      };
    } else if (parentNode.type === 'logBase' && seg.slotKey === 'base') {
      targetKey = 'arg';
    } else if (parentNode.type === 'nthRoot' && seg.slotKey === 'index') {
      targetKey = 'radicand';
    }

    if (targetKey) {
      const targetSlot = getSlotByKey(parentNode, targetKey);
      return {
        moved: true,
        cursor: {
          path: [...parentPath, { nodeIndex: seg.nodeIndex, slotKey: targetKey }],
          index: targetSlot ? Math.min(cursor.index, targetSlot.nodes.length) : 0,
        },
      };
    }
  }
  return { moved: false, historyAction: 'NEXT' };
}

export function insertNode(
  root: Slot,
  cursor: CursorPos,
  node: ExprNode,
  overwrite = false
): AstState {
  const nextRoot = updateSlotAtPath(root, cursor.path, (slot) => {
    const nextNodes = slot.nodes.slice();
    if (overwrite && cursor.index < nextNodes.length) {
      nextNodes[cursor.index] = node;
    } else {
      nextNodes.splice(cursor.index, 0, node);
    }
    return { ...slot, nodes: nextNodes };
  });
  return {
    root: nextRoot,
    cursor: { path: cursor.path, index: cursor.index + 1 },
  };
}

export function insertToken(
  root: Slot,
  cursor: CursorPos,
  kind: TokenKind,
  value: string,
  display?: string,
  overwrite = false
): AstState {
  return insertNode(root, cursor, createToken(kind, value, display), overwrite);
}

/** Check if a node is part of a contiguous operand suitable for smart fraction wrapping. */
function isWrappableOperandNode(node: ExprNode): boolean {
  if (node.type === 'token') {
    if (
      node.kind === 'digit' ||
      node.kind === 'dot' ||
      node.kind === 'const' ||
      node.kind === 'var' ||
      node.kind === 'mat' ||
      node.kind === 'vct' ||
      node.kind === 'stat'
    ) {
      return true;
    }
    if (node.kind === 'postfix') return true;
    return false;
  }
  return (
    node.type === 'power' ||
    node.type === 'sqrt' ||
    node.type === 'nthRoot' ||
    node.type === 'abs' ||
    node.type === 'logBase'
  );
}

/** Smart fraction insertion: wraps contiguous preceding operand (including `(expr)^n`, `(expr)!`, `2×10^3`, `log_b(x)`) into numerator. */
export function insertFractionSmart(root: Slot, cursor: CursorPos): AstState {
  const slot = getSlotAtPath(root, cursor.path);
  let start = cursor.index;

  // Step backward past any trailing power nodes or postfix tokens (!, %, °, etc.) first (T2-03)
  while (
    start > 0 &&
    (slot.nodes[start - 1].type === 'power' ||
      (slot.nodes[start - 1].type === 'token' && (slot.nodes[start - 1] as TokenNode).kind === 'postfix'))
  ) {
    start--;
  }

  // Handle wrapped trailing ')' matching a '(' or function call
  if (start > 0 && slot.nodes[start - 1].type === 'token' && (slot.nodes[start - 1] as TokenNode).value === ')') {
    let depth = 0;
    let i = start - 1;
    let matched = false;
    while (i >= 0) {
      const n = slot.nodes[i];
      if (n.type === 'token') {
        if (n.value === ')') depth++;
        else if (n.value === '(' || n.kind === 'func') {
          depth--;
          if (depth === 0) {
            start = i;
            matched = true;
            break;
          }
        }
      }
      i--;
    }
    if (!matched) {
      start = cursor.index;
    }
  } else {
    while (
      start > 0 &&
      (isWrappableOperandNode(slot.nodes[start - 1]) ||
        (slot.nodes[start - 1].type === 'token' && (slot.nodes[start - 1] as TokenNode).kind === 'exp10'))
    ) {
      start--;
    }
  }

  const wrapped = slot.nodes.slice(start, cursor.index);
  const frac = createFraction(wrapped, []);
  const nextRoot = updateSlotAtPath(root, cursor.path, (s) => {
    const nextNodes = s.nodes.slice();
    nextNodes.splice(start, cursor.index - start, frac);
    return { ...s, nodes: nextNodes };
  });

  if (wrapped.length > 0) {
    return {
      root: nextRoot,
      cursor: {
        path: [...cursor.path, { nodeIndex: start, slotKey: 'den' }],
        index: 0,
      },
    };
  }
  return {
    root: nextRoot,
    cursor: {
      path: [...cursor.path, { nodeIndex: start, slotKey: 'num' }],
      index: 0,
    },
  };
}

export function insertTemplate(root: Slot, cursor: CursorPos, kind: TemplateKind): AstState {
  switch (kind) {
    case 'fraction':
      return insertFractionSmart(root, cursor);
    case 'mixedFraction': {
      const mf = createMixedFraction();
      const s = insertNode(root, cursor, mf);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'whole' }], index: 0 },
      };
    }
    case 'sqrt': {
      const sq = createSqrt();
      const s = insertNode(root, cursor, sq);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'radicand' }], index: 0 },
      };
    }
    case 'cbrt': {
      const nr = createNthRoot([createToken('digit', '3')], []);
      const s = insertNode(root, cursor, nr);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'radicand' }], index: 0 },
      };
    }
    case 'nthRoot': {
      const nr = createNthRoot();
      const s = insertNode(root, cursor, nr);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'index' }], index: 0 },
      };
    }
    case 'sqr': {
      const pw = createPower([createToken('digit', '2')]);
      return insertNode(root, cursor, pw);
    }
    case 'cube': {
      const pw = createPower([createToken('digit', '3')]);
      return insertNode(root, cursor, pw);
    }
    case 'recip': {
      const pw = createPower([createToken('op', '−'), createToken('digit', '1')]);
      return insertNode(root, cursor, pw);
    }
    case 'power': {
      const pw = createPower();
      const s = insertNode(root, cursor, pw);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'exp' }], index: 0 },
      };
    }
    case 'pow10': {
      const base = insertNode(root, cursor, createToken('digit', '1'));
      const base2 = insertNode(base.root, base.cursor, createToken('digit', '0'));
      const pw = createPower();
      const s = insertNode(base2.root, base2.cursor, pw);
      return {
        root: s.root,
        cursor: { path: [...base2.cursor.path, { nodeIndex: base2.cursor.index, slotKey: 'exp' }], index: 0 },
      };
    }
    case 'powE': {
      const base = insertNode(root, cursor, createToken('const', 'e'));
      const pw = createPower();
      const s = insertNode(base.root, base.cursor, pw);
      return {
        root: s.root,
        cursor: { path: [...base.cursor.path, { nodeIndex: base.cursor.index, slotKey: 'exp' }], index: 0 },
      };
    }
    case 'logBase': {
      const lb = createLogBase();
      const s = insertNode(root, cursor, lb);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'base' }], index: 0 },
      };
    }
    case 'abs': {
      const ab = createAbs();
      const s = insertNode(root, cursor, ab);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'inner' }], index: 0 },
      };
    }
    case 'integral': {
      const ig = createIntegral();
      const s = insertNode(root, cursor, ig);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'expr' }], index: 0 },
      };
    }
    case 'derivative': {
      const dv = createDerivative();
      const s = insertNode(root, cursor, dv);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'expr' }], index: 0 },
      };
    }
    case 'summation': {
      const sm = createSummation();
      const s = insertNode(root, cursor, sm);
      return {
        root: s.root,
        cursor: { path: [...cursor.path, { nodeIndex: cursor.index, slotKey: 'expr' }], index: 0 },
      };
    }
  }
}

/** Delete backward (DEL key): removes token, unwraps non-empty wrapper, or removes empty template cleanly. */
export function deleteBackward(root: Slot, cursor: CursorPos): AstState {
  if (cursor.index > 0) {
    const slot = getSlotAtPath(root, cursor.path);
    const target = slot.nodes[cursor.index - 1];

    // If the node to the left is a structured node:
    if (target.type !== 'token') {
      const children = getChildSlots(target);
      const allEmpty = children.every((c) => isSlotEmpty(c.slot));
      if (allEmpty) {
        const nextRoot = updateSlotAtPath(root, cursor.path, (s) => {
          const next = s.nodes.slice();
          next.splice(cursor.index - 1, 1);
          return { ...s, nodes: next };
        });
        return { root: nextRoot, cursor: { path: cursor.path, index: cursor.index - 1 } };
      }
      // Step inside the last slot so user can edit/delete contents cleanly
      const lastChild = children[children.length - 1];
      return {
        root,
        cursor: {
          path: [...cursor.path, { nodeIndex: cursor.index - 1, slotKey: lastChild.key }],
          index: lastChild.slot.nodes.length,
        },
      };
    }

    const nextRoot = updateSlotAtPath(root, cursor.path, (s) => {
      const next = s.nodes.slice();
      next.splice(cursor.index - 1, 1);
      return { ...s, nodes: next };
    });
    return { root: nextRoot, cursor: { path: cursor.path, index: cursor.index - 1 } };
  }

  // At index 0 inside a nested slot: unwrap or delete the parent template node
  if (cursor.path.length > 0) {
    const parentPath = cursor.path.slice(0, -1);
    const seg = cursor.path[cursor.path.length - 1];
    const parentSlot = getSlotAtPath(root, parentPath);
    const parentNode = parentSlot.nodes[seg.nodeIndex];
    if (!parentNode) return { root, cursor };

    const children = getChildSlots(parentNode);
    const childIdx = children.findIndex((c) => c.key === seg.slotKey);

    // If in a non-first slot (e.g. denominator), jump back to end of previous slot
    if (childIdx > 0) {
      const prevChild = children[childIdx - 1];
      return {
        root,
        cursor: {
          path: [...parentPath, { nodeIndex: seg.nodeIndex, slotKey: prevChild.key }],
          index: prevChild.slot.nodes.length,
        },
      };
    }

    // If in a populated power.exp, exit before the power node without silently dropping the exponent (T2-08)
    if (parentNode.type === 'power' && parentNode.exp.nodes.length > 0) {
      return {
        root,
        cursor: { path: parentPath, index: seg.nodeIndex },
      };
    }

    // In first slot: unwrap surviving nodes back into parent slot without silently dropping siblings (BUG-23)
    const replacement: ExprNode[] = [];
    for (const c of children) {
      if (c.slot.nodes.length > 0) {
        replacement.push(...c.slot.nodes);
      }
    }

    const nextRoot = updateSlotAtPath(root, parentPath, (s) => {
      const next = s.nodes.slice();
      next.splice(seg.nodeIndex, 1, ...replacement);
      return { ...s, nodes: next };
    });
    return {
      root: nextRoot,
      cursor: { path: parentPath, index: seg.nodeIndex },
    };
  }

  return { root, cursor };
}

/** Locate cursor immediately after the offending AST node for [◀][▶]:Goto error recovery. */
export function findCursorForNodeId(
  root: Slot,
  nodeId: string | undefined,
  path: CursorPathSegment[] = []
): CursorPos | null {
  if (!nodeId) return null;
  if (root.id === nodeId) {
    return { path, index: root.nodes.length };
  }
  for (let i = 0; i < root.nodes.length; i++) {
    const node = root.nodes[i];
    if (node.id === nodeId) {
      return { path, index: i + 1 };
    }
    for (const child of getChildSlots(node)) {
      const found = findCursorForNodeId(child.slot, nodeId, [
        ...path,
        { nodeIndex: i, slotKey: child.key },
      ]);
      if (found) return found;
    }
  }
  return null;
}
