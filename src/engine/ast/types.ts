let nextIdCounter = 1;

export function createNodeId(prefix = 'n'): string {
  return `${prefix}_${nextIdCounter++}`;
}

export function resetNodeIdCounter(): void {
  nextIdCounter = 1;
}

export type TokenKind =
  | 'digit'
  | 'dot'
  | 'op'
  | 'func'
  | 'const'
  | 'var'
  | 'unit'
  | 'conv'
  | 'exp10'
  | 'postfix'
  | 'punct'
  | 'basePrefix'
  | 'mat'
  | 'vct'
  | 'stat';

export interface TokenNode {
  id: string;
  type: 'token';
  kind: TokenKind;
  value: string; // canonical engine value (e.g. 'sin(', 'π', 'CONST_01', 'CONV_01', 'MatA', '×')
  display?: string; // optional LCD display glyph (e.g. 'c₀', 'in▸cm', '×10')
}

export interface Slot {
  id: string;
  nodes: ExprNode[];
}

export interface FractionNode {
  id: string;
  type: 'fraction';
  num: Slot;
  den: Slot;
}

export interface MixedFractionNode {
  id: string;
  type: 'mixedFraction';
  whole: Slot;
  num: Slot;
  den: Slot;
}

export interface SqrtNode {
  id: string;
  type: 'sqrt';
  radicand: Slot;
}

export interface NthRootNode {
  id: string;
  type: 'nthRoot';
  index: Slot;
  radicand: Slot;
}

export interface PowerNode {
  id: string;
  type: 'power';
  exp: Slot;
}

export interface LogBaseNode {
  id: string;
  type: 'logBase';
  base: Slot;
  arg: Slot;
}

export interface AbsNode {
  id: string;
  type: 'abs';
  inner: Slot;
}

export interface IntegralNode {
  id: string;
  type: 'integral';
  expr: Slot;
  lower: Slot;
  upper: Slot;
}

export interface DerivativeNode {
  id: string;
  type: 'derivative';
  expr: Slot;
  at: Slot;
}

export interface SummationNode {
  id: string;
  type: 'summation';
  expr: Slot;
  start: Slot;
  end: Slot;
}

export type ExprNode =
  | TokenNode
  | FractionNode
  | MixedFractionNode
  | SqrtNode
  | NthRootNode
  | PowerNode
  | LogBaseNode
  | AbsNode
  | IntegralNode
  | DerivativeNode
  | SummationNode;

export type SlotKey =
  | 'num'
  | 'den'
  | 'whole'
  | 'radicand'
  | 'index'
  | 'exp'
  | 'base'
  | 'arg'
  | 'inner'
  | 'expr'
  | 'lower'
  | 'upper'
  | 'at'
  | 'start'
  | 'end';

export interface CursorPathSegment {
  nodeIndex: number;
  slotKey: SlotKey;
}

export interface CursorPos {
  path: CursorPathSegment[];
  index: number; // insertion index within the target slot (0..slot.nodes.length)
}

export function createSlot(nodes: ExprNode[] = []): Slot {
  return { id: createNodeId('s'), nodes };
}

export function createToken(kind: TokenKind, value: string, display?: string): TokenNode {
  return { id: createNodeId('t'), type: 'token', kind, value, display };
}

export function createFraction(numNodes: ExprNode[] = [], denNodes: ExprNode[] = []): FractionNode {
  return { id: createNodeId('fr'), type: 'fraction', num: createSlot(numNodes), den: createSlot(denNodes) };
}

export function createMixedFraction(
  wholeNodes: ExprNode[] = [],
  numNodes: ExprNode[] = [],
  denNodes: ExprNode[] = []
): MixedFractionNode {
  return {
    id: createNodeId('mf'),
    type: 'mixedFraction',
    whole: createSlot(wholeNodes),
    num: createSlot(numNodes),
    den: createSlot(denNodes),
  };
}

export function createSqrt(radicandNodes: ExprNode[] = []): SqrtNode {
  return { id: createNodeId('sq'), type: 'sqrt', radicand: createSlot(radicandNodes) };
}

export function createNthRoot(indexNodes: ExprNode[] = [], radicandNodes: ExprNode[] = []): NthRootNode {
  return {
    id: createNodeId('nr'),
    type: 'nthRoot',
    index: createSlot(indexNodes),
    radicand: createSlot(radicandNodes),
  };
}

export function createPower(expNodes: ExprNode[] = []): PowerNode {
  return { id: createNodeId('pw'), type: 'power', exp: createSlot(expNodes) };
}

export function createLogBase(baseNodes: ExprNode[] = [], argNodes: ExprNode[] = []): LogBaseNode {
  return { id: createNodeId('lb'), type: 'logBase', base: createSlot(baseNodes), arg: createSlot(argNodes) };
}

export function createAbs(innerNodes: ExprNode[] = []): AbsNode {
  return { id: createNodeId('ab'), type: 'abs', inner: createSlot(innerNodes) };
}

export function createIntegral(
  exprNodes: ExprNode[] = [],
  lowerNodes: ExprNode[] = [],
  upperNodes: ExprNode[] = []
): IntegralNode {
  return {
    id: createNodeId('in'),
    type: 'integral',
    expr: createSlot(exprNodes),
    lower: createSlot(lowerNodes),
    upper: createSlot(upperNodes),
  };
}

export function createDerivative(exprNodes: ExprNode[] = [], atNodes: ExprNode[] = []): DerivativeNode {
  return {
    id: createNodeId('dv'),
    type: 'derivative',
    expr: createSlot(exprNodes),
    at: createSlot(atNodes),
  };
}

export function createSummation(
  exprNodes: ExprNode[] = [],
  startNodes: ExprNode[] = [],
  endNodes: ExprNode[] = []
): SummationNode {
  return {
    id: createNodeId('sm'),
    type: 'summation',
    expr: createSlot(exprNodes),
    start: createSlot(startNodes),
    end: createSlot(endNodes),
  };
}

export function createRootCursor(index = 0): CursorPos {
  return { path: [], index };
}

/** Build the reference-image expression: ∫_0^(π/2) cos(X) dX */
export function createDemoIntegralAst(): Slot {
  return createSlot([
    createIntegral(
      [
        createToken('func', 'cos('),
        createToken('var', 'X'),
        createToken('punct', ')'),
      ],
      [createToken('digit', '0')],
      [createFraction([createToken('const', 'π')], [createToken('digit', '2')])]
    ),
  ]);
}
