import Decimal from 'decimal.js';
import { CONST_BY_CODE } from '../data/constants';
import { CONV_BY_CODE } from '../data/conversions';
import type { KeyId } from '../data/keymap';
import {
  cloneSlot,
  deleteBackward,
  findCursorForNodeId,
  insertTemplate,
  insertToken,
  moveDown,
  moveLeft,
  moveRight,
  moveUp,
} from '../engine/ast/cursor';
import {
  createDemoIntegralAst,
  createRootCursor,
  createSlot,
  type CursorPos,
  type Slot,
} from '../engine/ast/types';
import { createCalculusHooks } from '../engine/core/calculus';
import {
  evaluateMultiStatement,
  evaluateSlot,
  parsePlainExpressionToSlot,
  type EvalContext,
  type EvalResult,
  type VarName,
} from '../engine/core/evaluator';
import { exactToAst, exactToString, hasExactForm, type ExactValue } from '../engine/core/exact';
import {
  CalcDecimal,
  defaultEngExponent,
  formatDMS,
  formatDecimal,
} from '../engine/core/precision';
import {
  extractFreeVariables,
  solveEquation,
  splitEquationSlot,
  type UserVar,
} from '../engine/core/solver';
import { CalcError, isCalcError, type CalcErrorCode } from '../engine/errors';
import { evaluateBaseNSlot, formatBaseN, type Radix } from '../engine/modes/baseN';
import {
  evaluateComplexSlot,
  formatComplex,
  formatComplexExact,
  type Complex,
} from '../engine/modes/complex';
import {
  solveCubic,
  solveLinear2x2,
  solveLinear3x3,
  solveQuadratic,
  type EqnResultRow,
  type EqnType,
} from '../engine/modes/equation';
import {
  createMatrix,
  evaluateMatrixSlot,
  type Matrix,
  type MatrixName,
} from '../engine/modes/matrix';
import {
  computeStatSummary,
  lookupStatValue,
  type StatModel,
  type StatRow,
} from '../engine/modes/statistics';
import { generateTable, type TableRow } from '../engine/modes/table';
import {
  createVector,
  evaluateVectorSlot,
  type Vector,
  type VectorName,
} from '../engine/modes/vector';
import {
  DEFAULT_MEMORY,
  DEFAULT_SETUP,
  type CalcMode,
  type PersistedMemory,
  type PersistedState,
  type ReplayEntry,
  type SetupState,
} from './persistence';

export type ScreenKind =
  | 'MAIN'
  | 'MODE_MENU'
  | 'SETUP_MENU'
  | 'SETUP_MTHIO'
  | 'SETUP_FIX'
  | 'SETUP_SCI'
  | 'SETUP_NORM'
  | 'SETUP_CMPLX'
  | 'SETUP_STAT'
  | 'SETUP_DISP'
  | 'SETUP_CONT'
  | 'HYP_MENU'
  | 'DRG_MENU'
  | 'CONST_PROMPT'
  | 'CONV_PROMPT'
  | 'CLR_MENU'
  | 'CLR_CONFIRM'
  | 'CMPLX_MENU'
  | 'BASE_MENU'
  | 'STAT_TYPE_MENU'
  | 'STAT_MENU'
  | 'STAT_SUM_MENU'
  | 'STAT_VAR_MENU'
  | 'STAT_DISTR_MENU'
  | 'STAT_REG_MENU'
  | 'STAT_MINMAX_MENU'
  | 'STAT_EDITOR'
  | 'EQN_MENU'
  | 'EQN_EDITOR'
  | 'EQN_RESULT'
  | 'MAT_MENU'
  | 'MAT_DIM_PICK'
  | 'MAT_DIM_SIZE'
  | 'MAT_EDITOR'
  | 'MAT_RESULT'
  | 'VCT_MENU'
  | 'VCT_DIM_PICK'
  | 'VCT_DIM_SIZE'
  | 'VCT_EDITOR'
  | 'VCT_RESULT'
  | 'TABLE_START'
  | 'TABLE_END'
  | 'TABLE_STEP'
  | 'TABLE_GRID'
  | 'CALC_PROMPT'
  | 'SOLVE_PROMPT'
  | 'SOLVE_RESULT'
  | 'ERROR';

export interface CalculatorState {
  mode: CalcMode;
  setup: SetupState;
  memory: PersistedMemory;
  expr: Slot;
  cursor: CursorPos;
  resultText: string;
  resultPrefix: string; // e.g. 'r=' or 'X='
  resultAst: Slot | null;
  resultExact: ExactValue | null;
  resultDecimal: string | null; // serialized Decimal for S⇔D / ENG / DMS
  resultComplex: Complex | null;
  resultComplexFormat: 'a+bi' | 'r∠θ' | null;
  resultShowingExact: boolean;
  resultDmsMode: boolean;
  resultEngExp: number | null;
  resultPolPair: { r: string; theta: string } | null;
  resultRecPair: { x: string; y: string } | null;
  hasResult: boolean;
  pendingStatements: EvalResult[];
  shiftArmed: boolean;
  alphaArmed: boolean;
  alphaLocked: boolean;
  stoArmed: boolean;
  rclArmed: boolean;
  overwrite: boolean;
  screen: ScreenKind;
  menuPage: number; // 0 or 1 for 2-page SETUP / BASE menus
  promptInput: string;
  promptPristine: boolean;
  clrTarget: 'SETUP' | 'MEMORY' | 'ALL';
  error: { code: CalcErrorCode; nodeId?: string } | null;
  history: ReplayEntry[];
  historyIndex: number;
  poweredOff: boolean;
  poweringOff: boolean;
  // Mode 2: CMPLX memory (preserves imaginary parts for A–F, X, Y, M, Ans, PreAns)
  complexMemory: Record<string, Complex>;
  // Mode 4: BASE-N
  baseRadix: Radix;
  baseAns: number;
  // Mode 3: STAT
  statModel: StatModel;
  statRows: StatRow[];
  statRowIdx: number;
  statColIdx: number; // 0: X, 1: Y/FREQ, 2: FREQ
  statCellBuf: string;
  // Mode 5: EQN
  eqnType: EqnType;
  eqnCoefs: number[];
  eqnIdx: number;
  eqnCellBuf: string;
  eqnResults: EqnResultRow[];
  eqnResultIdx: number;
  eqnShowExact: boolean;
  // Mode 6: MATRIX
  matrices: Record<MatrixName, Matrix>;
  matTarget: MatrixName;
  matPickAction: 'DIM' | 'DATA';
  matResult: Matrix;
  matRowIdx: number;
  matColIdx: number;
  matCellBuf: string;
  // Mode 8: VECTOR
  vectors: Record<VectorName, Vector>;
  vctTarget: VectorName;
  vctPickAction: 'DIM' | 'DATA';
  vctResult: Vector;
  vctIdx: number;
  vctCellBuf: string;
  // Mode 7: TABLE
  tableExpr: Slot;
  tableStart: number;
  tableEnd: number;
  tableStep: number;
  tableRows: TableRow[];
  tableRowIdx: number;
  // CALC / SOLVE
  calcVarsQueue: UserVar[];
  calcVarIdx: number;
  calcValues: Record<UserVar, string>;
  solveResult: { x: string; lr: string } | null;
}

const DEFAULT_MATRICES = (): Record<MatrixName, Matrix> => ({
  MatA: createMatrix(2, 2, 0),
  MatB: createMatrix(2, 2, 0),
  MatC: createMatrix(2, 2, 0),
  MatAns: createMatrix(2, 2, 0),
});

const DEFAULT_VECTORS = (): Record<VectorName, Vector> => ({
  VctA: createVector(3, 0),
  VctB: createVector(3, 0),
  VctC: createVector(3, 0),
  VctAns: createVector(3, 0),
});

export function createInitialState(demo = true, persisted?: PersistedState): CalculatorState {
  const setup = persisted?.setup ? { ...DEFAULT_SETUP, ...persisted.setup } : { ...DEFAULT_SETUP };
  const memory = persisted?.memory ? { ...DEFAULT_MEMORY, ...persisted.memory } : { ...DEFAULT_MEMORY };
  const demoExpr = demo ? createDemoIntegralAst() : createSlot([]);

  return {
    mode: 'COMP',
    setup: demo ? { ...setup, angleUnit: 'RAD' } : setup,
    memory,
    expr: demoExpr,
    cursor: createRootCursor(demoExpr.nodes.length),
    resultText: demo ? '1' : '',
    resultPrefix: '',
    resultAst: null,
    resultExact: demo ? { kind: 'rational', num: 1n, den: 1n } : null,
    resultDecimal: demo ? '1' : null,
    resultComplex: null,
    resultComplexFormat: null,
    resultShowingExact: false,
    resultDmsMode: false,
    resultEngExp: null,
    resultPolPair: null,
    resultRecPair: null,
    hasResult: demo,
    pendingStatements: [],
    shiftArmed: false,
    alphaArmed: false,
    alphaLocked: false,
    stoArmed: false,
    rclArmed: false,
    overwrite: false,
    screen: 'MAIN',
    menuPage: 0,
    promptInput: '',
    promptPristine: false,
    clrTarget: 'ALL',
    error: null,
    history: demo ? [{ expr: cloneSlot(demoExpr), resultText: '1' }] : [],
    historyIndex: demo ? 0 : -1,
    poweredOff: false,
    poweringOff: false,
    complexMemory: {},
    baseRadix: 'DEC',
    baseAns: 0,
    statModel: persisted?.statModel ?? '1-VAR',
    statRows: persisted?.statRows ?? [],
    statRowIdx: 0,
    statColIdx: 0,
    statCellBuf: '',
    eqnType: 'QUAD',
    eqnCoefs: [1, 0, -1],
    eqnIdx: 0,
    eqnCellBuf: '',
    eqnResults: [],
    eqnResultIdx: 0,
    eqnShowExact: true,
    matrices: persisted?.matrices ? { ...DEFAULT_MATRICES(), ...persisted.matrices } : DEFAULT_MATRICES(),
    matTarget: 'MatA',
    matPickAction: 'DIM',
    matResult: createMatrix(2, 2, 0),
    matRowIdx: 0,
    matColIdx: 0,
    matCellBuf: '',
    vectors: persisted?.vectors ? { ...DEFAULT_VECTORS(), ...persisted.vectors } : DEFAULT_VECTORS(),
    vctTarget: 'VctA',
    vctPickAction: 'DIM',
    vctResult: createVector(3, 0),
    vctIdx: 0,
    vctCellBuf: '',
    tableExpr: createSlot([]),
    tableStart: 1,
    tableEnd: 5,
    tableStep: 1,
    tableRows: [],
    tableRowIdx: 0,
    calcVarsQueue: [],
    calcVarIdx: 0,
    calcValues: { A: '0', B: '0', C: '0', D: '0', E: '0', F: '0', X: '0', Y: '0', M: '0' },
    solveResult: null,
  };
}

export function extractPersistedState(state: CalculatorState): PersistedState {
  return {
    setup: state.setup,
    memory: state.memory,
    statModel: state.statModel,
    statRows: state.statRows,
    matrices: state.matrices,
    vectors: state.vectors,
  };
}

function makeDecimalVars(memory: PersistedMemory): Record<VarName, Decimal> {
  return {
    A: new CalcDecimal(memory.A || '0'),
    B: new CalcDecimal(memory.B || '0'),
    C: new CalcDecimal(memory.C || '0'),
    D: new CalcDecimal(memory.D || '0'),
    E: new CalcDecimal(memory.E || '0'),
    F: new CalcDecimal(memory.F || '0'),
    X: new CalcDecimal(memory.X || '0'),
    Y: new CalcDecimal(memory.Y || '0'),
    M: new CalcDecimal(memory.M || '0'),
    Ans: new CalcDecimal(memory.Ans || '0'),
    PreAns: new CalcDecimal(memory.PreAns || '0'),
  };
}

function makeIntVars(memory: PersistedMemory): Record<string, number> {
  const keys: Array<keyof PersistedMemory> = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M', 'Ans'];
  const out: Record<string, number> = {};
  for (const k of keys) {
    const n = Number(memory[k] || '0');
    out[k] = Number.isFinite(n) ? Math.trunc(n) | 0 : 0;
  }
  return out;
}

function makeComplexVars(
  memory: PersistedMemory,
  ansComplex: Complex | null,
  complexMemory: Record<string, Complex> = {}
): Record<string, Complex> {
  const keys: Array<keyof PersistedMemory> = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];
  const out: Record<string, Complex> = {
    Ans: complexMemory.Ans ?? ansComplex ?? { re: Number(memory.Ans || '0') || 0, im: 0 },
    PreAns: complexMemory.PreAns ?? { re: Number(memory.PreAns || '0') || 0, im: 0 },
  };
  for (const k of keys) {
    out[k] = complexMemory[k] ?? { re: Number(memory[k] || '0') || 0, im: 0 };
  }
  return out;
}

function fmt(dec: Decimal, setup: SetupState, engShift: number | null = null): string {
  return formatDecimal(dec, {
    format: setup.displayFormat,
    fixDigits: setup.fixDigits,
    sciDigits: setup.sciDigits,
    decimalSep: setup.decimalSep,
    engShift,
  });
}

function keyDigit(key: KeyId): string | null {
  switch (key) {
    case 'N0': return '0';
    case 'N1': return '1';
    case 'N2': return '2';
    case 'N3': return '3';
    case 'N4': return '4';
    case 'N5': return '5';
    case 'N6': return '6';
    case 'N7': return '7';
    case 'N8': return '8';
    case 'N9': return '9';
    default: return null;
  }
}

function keyHexOrAlphaVar(key: KeyId): UserVar | null {
  switch (key) {
    case 'NEG': return 'A';
    case 'DMS': return 'B';
    case 'HYP': return 'C';
    case 'SIN': return 'D';
    case 'COS': return 'E';
    case 'TAN': return 'F';
    case 'RPAREN': return 'X';
    case 'SD': return 'Y';
    case 'MPLUS': return 'M';
    default: return null;
  }
}

function applyEvalResult(
  state: CalculatorState,
  res: EvalResult,
  forceDecimal: boolean,
  pending: EvalResult[] = [],
  recordHistory = true
): CalculatorState {
  const nextMem: PersistedMemory = {
    ...state.memory,
    PreAns: state.memory.Ans,
    Ans: res.decimal.toString(),
  };
  if (res.sideEffects) {
    for (const [k, v] of Object.entries(res.sideEffects)) {
      if (v && k in nextMem) {
        nextMem[k as VarName] = v.toString();
      }
    }
  }
  // Keep complexMemory in sync when COMP writes Ans/PreAns/sideEffects (T3-05)
  const nextComplexMem = { ...state.complexMemory };
  delete nextComplexMem.Ans;
  delete nextComplexMem.PreAns;
  if (res.sideEffects) {
    for (const k of Object.keys(res.sideEffects)) delete nextComplexMem[k];
  }

  const useExact =
    !forceDecimal &&
    state.setup.ioMode === 'MATH_O' &&
    hasExactForm(res.exact);

  const exactAst = useExact && res.exact ? exactToAst(res.exact, state.setup.fractionStyle) : null;
  const decimalText = fmt(res.decimal, state.setup);

  let resultText = decimalText;
  let resultPrefix = '';
  let resultPolPair: { r: string; theta: string } | null = null;
  let resultRecPair: { x: string; y: string } | null = null;

  if (res.isPolar && res.polR && res.polTheta) {
    const rS = fmt(res.polR, state.setup);
    const tS = fmt(res.polTheta, state.setup);
    resultPolPair = { r: rS, theta: tS };
    resultText = `r=${rS}, θ=${tS}`;
  } else if (res.recX && res.recY) {
    const xS = fmt(res.recX, state.setup);
    const yS = fmt(res.recY, state.setup);
    resultRecPair = { x: xS, y: yS };
    resultText = `X=${xS}, Y=${yS}`;
  } else if (useExact && res.exact) {
    resultText = exactToString(res.exact, state.setup.fractionStyle);
  }

  const history = recordHistory
    ? [{ expr: cloneSlot(state.expr), resultText }, ...state.history.slice(0, 29)]
    : state.history;

  return {
    ...state,
    memory: nextMem,
    complexMemory: nextComplexMem,
    resultText,
    resultPrefix,
    resultAst: exactAst,
    resultExact: res.exact,
    resultDecimal: res.decimal.toString(),
    resultComplex: null,
    resultComplexFormat: null,
    resultShowingExact: Boolean(exactAst),
    resultDmsMode: false,
    resultEngExp: null,
    resultPolPair,
    resultRecPair,
    hasResult: true,
    pendingStatements: pending,
    screen: 'MAIN',
    error: null,
    history,
    historyIndex: recordHistory ? 0 : state.historyIndex,
  };
}

function makeEvalContext(state: CalculatorState): EvalContext {
  return {
    angleUnit: state.setup.angleUnit,
    vars: makeDecimalVars(state.memory),
    calculusHooks: createCalculusHooks(),
    statLookup:
      state.mode === 'STAT'
        ? (token, arg) => {
            const sum = computeStatSummary(state.statModel, state.statRows, state.setup.statFreq);
            return new CalcDecimal(lookupStatValue(sum, token, arg?.toNumber()));
          }
        : undefined,
  };
}

function handleError(state: CalculatorState, err: unknown): CalculatorState {
  if (isCalcError(err)) {
    return {
      ...state,
      screen: 'ERROR',
      error: { code: err.code, nodeId: err.nodeId },
      shiftArmed: false,
      alphaArmed: false,
      stoArmed: false,
      rclArmed: false,
    };
  }
  return {
    ...state,
    screen: 'ERROR',
    error: { code: 'Math ERROR' },
    shiftArmed: false,
    alphaArmed: false,
    alphaLocked: false,
    stoArmed: false,
    rclArmed: false,
  };
}

function switchMode(state: CalculatorState, mode: CalcMode): CalculatorState {
  const clean: CalculatorState = {
    ...state,
    mode,
    expr: createSlot([]),
    cursor: createRootCursor(0),
    resultText: '',
    resultPrefix: '',
    resultAst: null,
    resultExact: null,
    resultDecimal: null,
    resultComplex: null,
    resultComplexFormat: null,
    resultShowingExact: false,
    resultDmsMode: false,
    resultEngExp: null,
    resultPolPair: null,
    resultRecPair: null,
    hasResult: false,
    pendingStatements: [],
    shiftArmed: false,
    alphaArmed: false,
    alphaLocked: false,
    stoArmed: false,
    rclArmed: false,
    overwrite: false,
    error: null,
    historyIndex: -1,
    menuPage: 0,
    promptInput: '',
    matPickAction: 'DIM',
    vctPickAction: 'DIM',
  };
  if (mode === 'STAT') return { ...clean, screen: 'STAT_TYPE_MENU' };
  if (mode === 'EQN') return { ...clean, screen: 'EQN_MENU' };
  if (mode === 'MATRIX') return { ...clean, screen: 'MAT_DIM_PICK' };
  if (mode === 'VECTOR') return { ...clean, screen: 'VCT_DIM_PICK' };
  if (mode === 'BASE-N') return { ...clean, baseRadix: 'DEC', screen: 'MAIN' };
  return { ...clean, screen: 'MAIN' };
}

function initEqnCoefs(type: EqnType): number[] {
  if (type === 'LIN2') return [1, 0, 0, 0, 1, 0];
  if (type === 'LIN3') return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  if (type === 'QUAD') return [1, 0, 0];
  return [1, 0, 0, 0];
}

function editBufferKey(buf: string, key: KeyId, pristine = false, shift = false): string | null {
  const effective = pristine ? '' : buf;
  const d = keyDigit(key);
  if (d !== null && !shift) return effective + d;
  if (key === 'DOT' && !shift) return effective + '.';
  if (key === 'NEG') {
    if (!pristine && effective.startsWith('-') && /^-\d*\.?\d*$/.test(effective)) {
      return effective.slice(1);
    }
    return effective + '-';
  }
  if (key === 'SUB' && !shift) return effective + '-';
  if (key === 'ADD' && !shift) return effective + '+';
  if (key === 'MUL' && !shift) return effective + '*';
  if (key === 'DIV' && !shift) return effective + '/';
  if (key === 'LPAREN' && !shift) return effective + '(';
  if (key === 'RPAREN' && !shift) return effective + ')';
  if (key === 'POW' && !shift) return effective + '^';
  if (key === 'SQRT' && !shift) return effective + '√(';
  if (key === 'EXP10' && shift) return effective + 'π';
  if (key === 'SIN' && !shift) return effective + 'sin(';
  if (key === 'COS' && !shift) return effective + 'cos(';
  if (key === 'TAN' && !shift) return effective + 'tan(';
  if (key === 'LN' && !shift) return effective + 'ln(';
  if (key === 'LOG' && !shift) return effective + 'log(';
  if (key === 'FRAC' && !shift) return effective + '/';
  if (key === 'DEL') return buf.slice(0, -1);
  return null;
}

function parseCellValue(buf: string, fallback = 0, state?: CalculatorState): number {
  const t = buf.trim();
  if (!t || t === '.') return fallback;
  if (t === '-') throw new CalcError('Syntax ERROR', 'Invalid literal "-"');
  const direct = Number(t);
  if (Number.isFinite(direct)) return direct;
  if (state) {
    const slot = parsePlainExpressionToSlot(t);
    return evaluateSlot(slot, makeEvalContext(state)).decimal.toNumber();
  }
  return fallback;
}

function continuationTarget(state: CalculatorState): { kind: 'var' | 'mat' | 'vct'; value: string } {
  if (state.mode === 'MATRIX') return { kind: 'mat', value: 'MatAns' };
  if (state.mode === 'VECTOR') return { kind: 'vct', value: 'VctAns' };
  return { kind: 'var', value: 'Ans' };
}

function insertFunc(state: CalculatorState, fnName: string): CalculatorState {
  const editExpr = state.hasResult ? createSlot([]) : state.expr;
  const editCursor = state.hasResult ? createRootCursor(0) : state.cursor;
  const next = insertToken(editExpr, editCursor, 'func', fnName, undefined, state.overwrite);
  return { ...state, expr: next.root, cursor: next.cursor, hasResult: false, screen: 'MAIN' };
}

function insertRawToken(
  state: CalculatorState,
  kind: Parameters<typeof insertToken>[2],
  value: string,
  display?: string,
  continueAns = false
): CalculatorState {
  let editExpr = state.hasResult ? createSlot([]) : state.expr;
  let editCursor = state.hasResult ? createRootCursor(0) : state.cursor;
  if (state.hasResult && continueAns) {
    const ans = continuationTarget(state);
    const seeded = insertToken(editExpr, editCursor, ans.kind, ans.value, undefined, false);
    editExpr = seeded.root;
    editCursor = seeded.cursor;
  }
  const next = insertToken(editExpr, editCursor, kind, value, display, state.overwrite);
  return { ...state, expr: next.root, cursor: next.cursor, hasResult: false, screen: 'MAIN' };
}

function insertTemplateAction(
  state: CalculatorState,
  tmpl: Parameters<typeof insertTemplate>[2],
  continueAns = false
): CalculatorState {
  let editExpr = state.hasResult ? createSlot([]) : state.expr;
  let editCursor = state.hasResult ? createRootCursor(0) : state.cursor;
  if (state.hasResult && continueAns) {
    const ans = continuationTarget(state);
    const seeded = insertToken(editExpr, editCursor, ans.kind, ans.value, undefined, false);
    editExpr = seeded.root;
    editCursor = seeded.cursor;
  } else if (!state.hasResult && state.overwrite && editCursor.index < editExpr.nodes.length) {
    // Overwrite mode replaces the single node at cursor before inserting the template (BUG-24)
    const deleted = deleteBackward(editExpr, { path: editCursor.path, index: editCursor.index + 1 });
    editExpr = deleted.root;
    editCursor = deleted.cursor;
  }
  const next = insertTemplate(editExpr, editCursor, tmpl);
  return { ...state, expr: next.root, cursor: next.cursor, hasResult: false, screen: 'MAIN' };
}

/** Complete pure Casio fx-991ES PLUS (2nd Edition) reducer handling all 50 keys & 8 modes. */
export function calculatorReducer(state: CalculatorState, key: KeyId): CalculatorState {
  // Power ON always wakes calculator and clears active line (preserving memory/setup)
  if (key === 'ON') {
    return {
      ...state,
      poweredOff: false,
      poweringOff: false,
      screen: 'MAIN',
      error: null,
      expr: createSlot([]),
      cursor: createRootCursor(0),
      resultText: '',
      resultPrefix: '',
      resultAst: null,
      resultExact: null,
      resultDecimal: null,
      resultComplex: null,
      resultPolPair: null,
      resultRecPair: null,
      hasResult: false,
      pendingStatements: [],
      shiftArmed: false,
      alphaArmed: false,
      alphaLocked: false,
      stoArmed: false,
      rclArmed: false,
    };
  }

  // Internal power-off complete check handled by App timer; ignore keys when off
  if (state.poweredOff || state.poweringOff) return state;

  // Modifiers (supports persistent SHIFT + ALPHA alpha-lock)
  if (key === 'SHIFT') {
    return { ...state, shiftArmed: !state.shiftArmed, alphaArmed: false, alphaLocked: false };
  }
  if (key === 'ALPHA') {
    if (state.shiftArmed) {
      return { ...state, shiftArmed: false, alphaArmed: true, alphaLocked: true };
    }
    if (state.alphaLocked || state.alphaArmed) {
      return { ...state, shiftArmed: false, alphaArmed: false, alphaLocked: false };
    }
    return { ...state, shiftArmed: false, alphaArmed: true, alphaLocked: false };
  }

  const S = state.shiftArmed;
  const A = state.alphaArmed;
  const base: CalculatorState = {
    ...state,
    shiftArmed: false,
    alphaArmed: state.alphaLocked ? true : false,
  };

  // Global SHIFT+AC => OFF splash
  if (key === 'AC' && S) {
    return { ...base, poweringOff: true, poweredOff: false, screen: 'MAIN' };
  }

  // Global MODE / SETUP
  if (key === 'MODE') {
    return { ...base, screen: S ? 'SETUP_MENU' : 'MODE_MENU', menuPage: 0 };
  }

  // Error Overlay handling: [AC]:Cancel, [◀][▶]:Goto
  if (base.screen === 'ERROR') {
    if (key === 'AC') {
      return {
        ...base,
        screen: 'MAIN',
        error: null,
        expr: createSlot([]),
        cursor: createRootCursor(0),
        hasResult: false,
      };
    }
    if (key === 'LEFT' || key === 'RIGHT') {
      const targetCursor =
        findCursorForNodeId(base.expr, base.error?.nodeId) ?? createRootCursor(base.expr.nodes.length);
      return { ...base, screen: 'MAIN', error: null, hasResult: false, cursor: targetCursor };
    }
    return base;
  }

  // Global AC returns to MAIN screen (except inside STAT/MATRIX/VECTOR where it keeps data)
  if (key === 'AC' && base.screen !== 'MAIN') {
    if (base.screen === 'CLR_CONFIRM') {
      return { ...base, screen: 'MAIN' };
    }
    return { ...base, screen: 'MAIN', promptInput: '', pendingStatements: [] };
  }

  // Screen-specific routers
  if (base.screen !== 'MAIN') {
    return handleSubScreen(base, key, S, A);
  }

  // Pending multi-statement stepping (`Disp`)
  if (base.pendingStatements.length > 0 && key === 'EQUALS') {
    const [nextRes, ...rest] = base.pendingStatements;
    return applyEvalResult(base, nextRes, S, rest, rest.length === 0);
  }

  // STO / RCL variable capture (shared across COMP, BASE-N, CMPLX)
  if (base.stoArmed || base.rclArmed) {
    const v = keyHexOrAlphaVar(key);
    if (v) {
      if (base.stoArmed) {
        try {
          let valStr: string;
          let displayTxt: string;
          let nextComplexMem = base.complexMemory;
          if (base.mode === 'BASE-N') {
            const iv = base.hasResult
              ? base.baseAns
              : evaluateBaseNSlot(base.expr, base.baseRadix, base.baseAns, makeIntVars(base.memory));
            valStr = String(iv);
            displayTxt = formatBaseN(iv, base.baseRadix);
          } else if (base.mode === 'CMPLX') {
            const z = base.hasResult && base.resultComplex
              ? base.resultComplex
              : evaluateComplexSlot(base.expr, {
                  angleUnit: base.setup.angleUnit,
                  defaultFormat: base.setup.cmplxFormat,
                  vars: makeComplexVars(base.memory, base.resultComplex, base.complexMemory),
                }).value;
            valStr = `${z.re}`;
            nextComplexMem = { ...base.complexMemory, [v]: z };
            displayTxt = formatComplex(
              z,
              base.setup.cmplxFormat,
              base.setup.angleUnit,
              base.setup.decimalSep,
              base.setup.displayFormat,
              base.setup.fixDigits,
              base.setup.sciDigits
            );
          } else {
            const val = base.hasResult && base.resultDecimal
              ? new CalcDecimal(base.resultDecimal)
              : evaluateSlot(base.expr, makeEvalContext(base)).decimal;
            valStr = val.toString();
            displayTxt = fmt(val, base.setup);
          }
          const nextMem = { ...base.memory, [v]: valStr };
          const syncedComplexMem = base.mode === 'CMPLX'
            ? nextComplexMem
            : (() => {
                const copy = { ...base.complexMemory };
                delete copy[v];
                return copy;
              })();
          return {
            ...base,
            memory: nextMem,
            complexMemory: syncedComplexMem,
            stoArmed: false,
            resultPrefix: `Ans→${v}`,
            resultText: displayTxt,
            resultDecimal: valStr,
            resultAst: null,
            hasResult: true,
          };
        } catch (err) {
          return handleError({ ...base, stoArmed: false }, err);
        }
      }
      // RCL
      const raw = base.memory[v] || '0';
      const val = new CalcDecimal(raw);
      if (base.mode === 'CMPLX') {
        const z = base.complexMemory[v] ?? { re: Number(raw) || 0, im: 0 };
        return {
          ...base,
          rclArmed: false,
          resultPrefix: `${v}=`,
          resultComplex: z,
          resultComplexFormat: base.setup.cmplxFormat,
          resultText: formatComplex(
            z,
            base.setup.cmplxFormat,
            base.setup.angleUnit,
            base.setup.decimalSep,
            base.setup.displayFormat,
            base.setup.fixDigits,
            base.setup.sciDigits
          ),
          resultDecimal: String(z.re),
          resultAst: null,
          hasResult: true,
        };
      }
      const recalledInt = Math.trunc(Number(raw)) | 0;
      return {
        ...base,
        rclArmed: false,
        ...(base.mode === 'BASE-N' ? { baseAns: recalledInt } : {}),
        resultPrefix: `${v}=`,
        resultText: base.mode === 'BASE-N' ? formatBaseN(recalledInt, base.baseRadix) : fmt(val, base.setup),
        resultDecimal: val.toString(),
        resultAst: null,
        hasResult: true,
      };
    }
    // Cancel armed flag on other keys
    return { ...base, stoArmed: false, rclArmed: false };
  }

  // D-pad navigation & Replay History
  if (key === 'LEFT') {
    return { ...base, hasResult: false, cursor: moveLeft(base.expr, base.cursor) };
  }
  if (key === 'RIGHT') {
    return { ...base, hasResult: false, cursor: moveRight(base.expr, base.cursor) };
  }
  if (key === 'UP') {
    if (!base.hasResult) {
      const up = moveUp(base.expr, base.cursor);
      if (up.moved && up.cursor) return { ...base, cursor: up.cursor };
    }
    if (base.history.length > 0) {
      const nextIdx = base.historyIndex < base.history.length - 1 ? base.historyIndex + 1 : base.historyIndex;
      const entry = base.history[nextIdx];
      if (entry) {
        const cloned = cloneSlot(entry.expr);
        return {
          ...base,
          expr: cloned,
          cursor: createRootCursor(cloned.nodes.length),
          resultText: entry.resultText,
          resultPrefix: '',
          resultAst: null,
          resultExact: null,
          resultDecimal: null,
          resultComplex: null,
          resultComplexFormat: null,
          resultPolPair: null,
          resultRecPair: null,
          resultDmsMode: false,
          resultEngExp: null,
          resultShowingExact: false,
          hasResult: true,
          historyIndex: nextIdx,
        };
      }
    }
    return base;
  }
  if (key === 'DOWN') {
    if (!base.hasResult) {
      const dn = moveDown(base.expr, base.cursor);
      if (dn.moved && dn.cursor) return { ...base, cursor: dn.cursor };
    }
    if (base.historyIndex > 0) {
      const nextIdx = base.historyIndex - 1;
      const entry = base.history[nextIdx];
      const cloned = cloneSlot(entry.expr);
      return {
        ...base,
        expr: cloned,
        cursor: createRootCursor(cloned.nodes.length),
        resultText: entry.resultText,
        resultPrefix: '',
        resultAst: null,
        resultExact: null,
        resultDecimal: null,
        resultComplex: null,
        resultComplexFormat: null,
        resultPolPair: null,
        resultRecPair: null,
        resultDmsMode: false,
        resultEngExp: null,
        resultShowingExact: false,
        hasResult: true,
        historyIndex: nextIdx,
      };
    }
    return base;
  }

  // DEL / INS & AC
  if (key === 'DEL') {
    if (S) return { ...base, overwrite: !base.overwrite };
    const next = deleteBackward(base.expr, base.cursor);
    return { ...base, expr: next.root, cursor: next.cursor, hasResult: false };
  }
  // AC clears expression and unlocks alpha-lock
  if (key === 'AC') {
    return {
      ...base,
      expr: createSlot([]),
      cursor: createRootCursor(0),
      resultText: '',
      resultPrefix: '',
      resultAst: null,
      resultExact: null,
      resultDecimal: null,
      resultComplex: null,
      resultPolPair: null,
      resultRecPair: null,
      hasResult: false,
      alphaArmed: false,
      alphaLocked: false,
      pendingStatements: [],
      historyIndex: -1,
    };
  }

  // Result transformations (S⇔D, ab/c⇔d/c, ENG, DMS)
  if (key === 'SD' && !A) {
    if (base.hasResult && base.mode === 'CMPLX' && base.resultComplex) {
      const fmtKind = base.resultComplexFormat ?? base.setup.cmplxFormat;
      const exactStr = formatComplexExact(
        base.resultComplex,
        fmtKind,
        base.setup.angleUnit,
        base.setup.fractionStyle,
        base.setup.decimalSep
      );
      if (!S && exactStr) {
        const toExact = !base.resultShowingExact;
        return {
          ...base,
          resultShowingExact: toExact,
          resultText: toExact
            ? exactStr
            : formatComplex(
                base.resultComplex,
                fmtKind,
                base.setup.angleUnit,
                base.setup.decimalSep,
                base.setup.displayFormat,
                base.setup.fixDigits,
                base.setup.sciDigits
              ),
        };
      }
      const nextFmt = fmtKind === 'r∠θ' ? 'a+bi' : 'r∠θ';
      return {
        ...base,
        resultComplexFormat: nextFmt,
        resultShowingExact: false,
        resultText: formatComplex(
          base.resultComplex,
          nextFmt,
          base.setup.angleUnit,
          base.setup.decimalSep,
          base.setup.displayFormat,
          base.setup.fixDigits,
          base.setup.sciDigits
        ),
      };
    }
    if (base.hasResult && base.resultDecimal) {
      if (S && base.resultExact?.kind === 'rational') {
        const nextStyle = base.setup.fractionStyle === 'd/c' ? 'ab/c' : 'd/c';
        return {
          ...base,
          setup: { ...base.setup, fractionStyle: nextStyle },
          resultAst: exactToAst(base.resultExact, nextStyle),
          resultText: exactToString(base.resultExact, nextStyle),
          resultShowingExact: true,
        };
      }
      if (hasExactForm(base.resultExact)) {
        const toExact = !base.resultShowingExact;
        const ast = toExact && base.resultExact ? exactToAst(base.resultExact, base.setup.fractionStyle) : null;
        return {
          ...base,
          resultShowingExact: Boolean(ast),
          resultAst: ast,
          resultDmsMode: false,
          resultEngExp: null,
          resultText:
            toExact && base.resultExact
              ? exactToString(base.resultExact, base.setup.fractionStyle)
              : fmt(new CalcDecimal(base.resultDecimal), base.setup),
        };
      }
    }
    return base;
  }

  if (key === 'ENG' && !A && base.mode !== 'CMPLX' && base.hasResult && base.resultDecimal) {
    const val = new CalcDecimal(base.resultDecimal);
    const curExp = base.resultEngExp ?? defaultEngExponent(val);
    const nextExp = base.resultEngExp === null ? curExp : curExp + (S ? 3 : -3);
    return {
      ...base,
      resultEngExp: nextExp,
      resultShowingExact: false,
      resultAst: null,
      resultText: fmt(val, base.setup, nextExp),
    };
  }

  // Handle BASE-N HEX direct A–F (incl. DMS -> B!) BEFORE global DMS handler (T2-02 / T3-01)
  if (base.mode === 'BASE-N' && !S && !A) {
    if (key === 'SQR' || key === 'POW' || key === 'LOG' || key === 'LN') {
      const targetRadix: Radix =
        key === 'SQR' ? 'DEC' : key === 'POW' ? 'HEX' : key === 'LOG' ? 'BIN' : 'OCT';
      if (base.hasResult) {
        return {
          ...base,
          baseRadix: targetRadix,
          resultText: formatBaseN(base.baseAns, targetRadix),
        };
      }
      return { ...base, baseRadix: targetRadix };
    }
    if (base.baseRadix === 'HEX') {
      const hexMap: Partial<Record<KeyId, string>> = {
        NEG: 'A', DMS: 'B', HYP: 'C', SIN: 'D', COS: 'E', TAN: 'F',
      };
      if (hexMap[key]) {
        return insertRawToken(base, 'digit', hexMap[key]!);
      }
    }
  }

  if (key === 'DMS' && !A && !S) {
    if (base.hasResult && base.resultDecimal) {
      const val = new CalcDecimal(base.resultDecimal);
      const nextDms = !base.resultDmsMode;
      return {
        ...base,
        resultDmsMode: nextDms,
        resultShowingExact: false,
        resultAst: null,
        resultText: nextDms ? formatDMS(val) : fmt(val, base.setup),
      };
    }
    return insertRawToken(base, 'postfix', 'DMS_SEP', '°');
  }

  // Memory M+ / M− (mode-aware for COMP, STAT, CMPLX, BASE-N, MATRIX, VECTOR)
  if (key === 'MPLUS' && !A) {
    try {
      if (base.mode === 'CMPLX') {
        const z = base.hasResult && base.resultComplex
          ? base.resultComplex
          : evaluateComplexSlot(base.expr, {
              angleUnit: base.setup.angleUnit,
              defaultFormat: base.setup.cmplxFormat,
              vars: makeComplexVars(base.memory, base.resultComplex, base.complexMemory),
            }).value;
        const curM = base.complexMemory.M ?? { re: Number(base.memory.M || '0') || 0, im: 0 };
        const nextM: Complex = S
          ? { re: curM.re - z.re, im: curM.im - z.im }
          : { re: curM.re + z.re, im: curM.im + z.im };
        return {
          ...base,
          memory: { ...base.memory, M: String(nextM.re) },
          complexMemory: { ...base.complexMemory, M: nextM },
          resultPrefix: S ? 'Ans→M−' : 'Ans→M+',
          resultComplex: z,
          resultText: formatComplex(
            z,
            base.setup.cmplxFormat,
            base.setup.angleUnit,
            base.setup.decimalSep,
            base.setup.displayFormat,
            base.setup.fixDigits,
            base.setup.sciDigits
          ),
          resultAst: null,
          hasResult: true,
        };
      }
      if (base.mode === 'BASE-N') {
        const iv = base.hasResult
          ? base.baseAns
          : evaluateBaseNSlot(base.expr, base.baseRadix, base.baseAns, makeIntVars(base.memory));
        const curM = Math.trunc(Number(base.memory.M || '0'));
        const sumM = S ? curM - iv : curM + iv;
        if (!Number.isSafeInteger(sumM) || sumM < -2147483648 || sumM > 2147483647) {
          throw new CalcError('Math ERROR', '32-bit integer overflow');
        }
        const nextM = sumM | 0;
        const copyComplex = { ...base.complexMemory };
        delete copyComplex.M;
        return {
          ...base,
          memory: { ...base.memory, M: String(nextM) },
          complexMemory: copyComplex,
          baseAns: iv,
          resultPrefix: S ? 'Ans→M−' : 'Ans→M+',
          resultText: formatBaseN(iv, base.baseRadix),
          resultAst: null,
          hasResult: true,
        };
      }
      if (base.mode === 'MATRIX' || base.mode === 'VECTOR') {
        // Only scalar matrix/vector results can accumulate into scalar M
        const val = base.hasResult && base.resultDecimal
          ? new CalcDecimal(base.resultDecimal)
          : (() => {
              const r = base.mode === 'MATRIX'
                ? evaluateMatrixSlot(base.expr, base.matrices, makeEvalContext(base))
                : evaluateVectorSlot(base.expr, base.vectors, makeEvalContext(base));
              if (r.kind !== 'scalar') throw new CalcError('Dimension ERROR', 'M+ requires scalar');
              return new CalcDecimal(r.value);
            })();
        const curM = new CalcDecimal(base.memory.M || '0');
        const nextM = S ? curM.minus(val) : curM.plus(val);
        const copyComplex = { ...base.complexMemory };
        delete copyComplex.M;
        return {
          ...base,
          memory: { ...base.memory, M: nextM.toString() },
          complexMemory: copyComplex,
          resultPrefix: S ? 'Ans→M−' : 'Ans→M+',
          resultText: fmt(val, base.setup),
          resultDecimal: val.toString(),
          resultAst: null,
          hasResult: true,
        };
      }
      const val =
        base.hasResult && base.resultDecimal
          ? new CalcDecimal(base.resultDecimal)
          : evaluateSlot(base.expr, makeEvalContext(base)).decimal;
      const curM = new CalcDecimal(base.memory.M || '0');
      const nextM = S ? curM.minus(val) : curM.plus(val);
      const copyComplex = { ...base.complexMemory };
      delete copyComplex.M;
      return {
        ...base,
        memory: { ...base.memory, M: nextM.toString() },
        complexMemory: copyComplex,
        resultPrefix: S ? 'Ans→M−' : 'Ans→M+',
        resultText: fmt(val, base.setup),
        resultDecimal: val.toString(),
        resultAst: null,
        hasResult: true,
      };
    } catch (err) {
      return handleError(base, err);
    }
  }

  // STO / RCL arm
  if (key === 'RCL') {
    return { ...base, stoArmed: S, rclArmed: !S };
  }

  // Mode-specific SHIFT menus & direct BASE-N radix keys
  if (base.mode === 'BASE-N' && !S && !A) {
    if (key === 'SQR' || key === 'POW' || key === 'LOG' || key === 'LN') {
      const targetRadix: Radix =
        key === 'SQR' ? 'DEC' : key === 'POW' ? 'HEX' : key === 'LOG' ? 'BIN' : 'OCT';
      if (base.hasResult) {
        return {
          ...base,
          baseRadix: targetRadix,
          resultText: formatBaseN(base.baseAns, targetRadix),
        };
      }
      return { ...base, baseRadix: targetRadix };
    }
    // Direct A–F input in HEX mode without pressing ALPHA
    if (base.baseRadix === 'HEX') {
      const hexMap: Partial<Record<KeyId, string>> = {
        NEG: 'A', DMS: 'B', HYP: 'C', SIN: 'D', COS: 'E', TAN: 'F',
      };
      if (hexMap[key]) {
        return insertRawToken(base, 'digit', hexMap[key]!);
      }
    }
  }

  if (key === 'N1' && S) return base.mode === 'STAT' ? { ...base, screen: 'STAT_MENU' } : base;
  if (key === 'N2' && S) return base.mode === 'CMPLX' ? { ...base, screen: 'CMPLX_MENU' } : base;
  if (key === 'N3' && S) return base.mode === 'BASE-N' ? { ...base, screen: 'BASE_MENU', menuPage: 0 } : base;
  if (key === 'N4' && S) return base.mode === 'MATRIX' ? { ...base, screen: 'MAT_MENU' } : base;
  if (key === 'N5' && S) return base.mode === 'VECTOR' ? { ...base, screen: 'VCT_MENU' } : base;
  if (key === 'N7' && S) return { ...base, screen: 'CONST_PROMPT', promptInput: '' };
  if (key === 'N8' && S) return { ...base, screen: 'CONV_PROMPT', promptInput: '' };
  if (key === 'N9' && S) return { ...base, screen: 'CLR_MENU' };
  if (key === 'ANS' && S) return { ...base, screen: 'DRG_MENU' };

  // CALC / SOLVE / '=' token
  if (key === 'CALC') {
    if (A) return insertRawToken(base, 'op', '=');
    if (S) {
      // SOLVE
      try {
        splitEquationSlot(base.expr);
        const free = extractFreeVariables(base.expr).filter((v) => v !== 'X');
        return {
          ...base,
          screen: 'SOLVE_PROMPT',
          calcVarsQueue: [...free, 'X'],
          calcVarIdx: 0,
          promptInput: base.memory[free[0] ?? 'X'] || '0',
          promptPristine: true,
        };
      } catch (err) {
        return handleError(base, err);
      }
    }
    // CALC
    const free = extractFreeVariables(base.expr);
    if (free.length === 0) {
      return evaluateCurrentExpression(base, false);
    }
    return {
      ...base,
      screen: 'CALC_PROMPT',
      calcVarsQueue: free,
      calcVarIdx: 0,
      promptInput: base.memory[free[0]] || '0',
      promptPristine: true,
    };
  }

  // Evaluate (`=`)
  if (key === 'EQUALS') {
    return evaluateCurrentExpression(base, S);
  }

  // ALPHA variable letters (A–F, X, Y, M, i, e, :, RanInt#)
  if (A) {
    if (key === 'INTEGRAL') return insertRawToken(base, 'punct', ':');
    if (key === 'ENG') return insertRawToken(base, 'const', 'i');
    if (key === 'EXP10') return insertRawToken(base, 'const', 'e');
    if (key === 'DOT') return insertFunc(base, 'RanInt#(');
    const v = keyHexOrAlphaVar(key);
    if (v) return insertRawToken(base, 'var', v);
    return base;
  }

  // Direct digits & operators
  const digit = keyDigit(key);
  if (digit !== null && !S) {
    return insertRawToken(base, 'digit', digit);
  }
  if (key === 'N0' && S) return insertFunc(base, 'Rnd(');
  if (key === 'DOT') return S ? insertRawToken(base, 'const', 'Ran#') : insertRawToken(base, 'dot', '.');
  if (key === 'EXP10') return S ? insertRawToken(base, 'const', 'π') : insertRawToken(base, 'exp10', '×10^', '×10');
  if (key === 'ANS') return insertRawToken(base, 'var', 'Ans');

  // Arithmetic & combinatorics (auto-prepend Ans/MatAns/VctAns on binary/postfix continuation)
  if (key === 'ADD') return S ? insertFunc(base, 'Pol(') : insertRawToken(base, 'op', '+', undefined, true);
  if (key === 'SUB') return S ? insertFunc(base, 'Rec(') : insertRawToken(base, 'op', '−', undefined, true);
  if (key === 'MUL') return S ? insertRawToken(base, 'op', 'P', undefined, true) : insertRawToken(base, 'op', '×', undefined, true);
  if (key === 'DIV') return S ? insertRawToken(base, 'op', 'C', undefined, true) : insertRawToken(base, 'op', '÷', undefined, true);
  if (key === 'LPAREN') return S ? insertRawToken(base, 'postfix', '%', undefined, true) : insertRawToken(base, 'punct', '(');
  if (key === 'RPAREN') return S ? insertRawToken(base, 'punct', ',') : insertRawToken(base, 'punct', ')');
  if (key === 'NEG') {
    if (S && base.mode === 'BASE-N') return base;
    return S ? insertRawToken(base, 'op', '∠') : insertRawToken(base, 'op', '−');
  }
  if (key === 'ENG' && base.mode === 'CMPLX') return insertRawToken(base, 'const', 'i');

  // Scientific templates & functions (auto-prepend Ans for postfix powers/recip/factorial)
  if (key === 'FRAC') return insertTemplateAction(base, S ? 'mixedFraction' : 'fraction');
  if (key === 'SQRT') return insertTemplateAction(base, S ? 'cbrt' : 'sqrt');
  if (key === 'SQR') return insertTemplateAction(base, S ? 'cube' : 'sqr', true);
  if (key === 'POW') return insertTemplateAction(base, S ? 'nthRoot' : 'power', !S);
  if (key === 'RECIP') return S ? insertRawToken(base, 'postfix', '!', undefined, true) : insertTemplateAction(base, 'recip', true);
  if (key === 'LOG_BASE') return insertTemplateAction(base, S ? 'summation' : 'logBase');
  if (key === 'INTEGRAL') return insertTemplateAction(base, S ? 'derivative' : 'integral');
  if (key === 'LOG') return S ? insertTemplateAction(base, 'pow10') : insertFunc(base, 'log(');
  if (key === 'LN') return S ? insertTemplateAction(base, 'powE') : insertFunc(base, 'ln(');
  if (key === 'HYP') return S ? insertTemplateAction(base, 'abs') : { ...base, screen: 'HYP_MENU' };
  if (key === 'SIN') return insertFunc(base, S ? 'sin⁻¹(' : 'sin(');
  if (key === 'COS') return insertFunc(base, S ? 'cos⁻¹(' : 'cos(');
  if (key === 'TAN') return insertFunc(base, S ? 'tan⁻¹(' : 'tan(');

  return base;
}

function evaluateCurrentExpression(state: CalculatorState, forceDecimal: boolean): CalculatorState {
  // Mode 7: TABLE transitions to Start? prompt
  if (state.mode === 'TABLE') {
    if (state.expr.nodes.length === 0) return handleError(state, new CalcError('Syntax ERROR', 'Empty expression'));
    return {
      ...state,
      tableExpr: cloneSlot(state.expr),
      screen: 'TABLE_START',
      promptInput: String(state.tableStart),
      promptPristine: true,
    };
  }

  // Mode 4: BASE-N
  if (state.mode === 'BASE-N') {
    try {
      const val = evaluateBaseNSlot(state.expr, state.baseRadix, state.baseAns, makeIntVars(state.memory));
      return {
        ...state,
        baseAns: val,
        resultPrefix: '',
        resultText: formatBaseN(val, state.baseRadix),
        resultAst: null,
        hasResult: true,
        history: [{ expr: cloneSlot(state.expr), resultText: formatBaseN(val, state.baseRadix) }, ...state.history.slice(0, 29)],
        historyIndex: 0,
      };
    } catch (err) {
      return handleError(state, err);
    }
  }

  // Mode 2: CMPLX
  if (state.mode === 'CMPLX') {
    try {
      const vars = makeComplexVars(state.memory, state.resultComplex, state.complexMemory);
      const res = evaluateComplexSlot(state.expr, {
        angleUnit: state.setup.angleUnit,
        defaultFormat: state.setup.cmplxFormat,
        vars,
      });
      const text = formatComplex(
        res.value,
        res.displayFormat,
        state.setup.angleUnit,
        state.setup.decimalSep,
        state.setup.displayFormat,
        state.setup.fixDigits,
        state.setup.sciDigits
      );
      const nextComplexMem: Record<string, Complex> = {
        ...state.complexMemory,
        PreAns: vars.Ans,
        Ans: res.value,
      };
      const nextMem: PersistedMemory = {
        ...state.memory,
        PreAns: state.memory.Ans,
        Ans: String(res.value.re),
      };
      return {
        ...state,
        memory: nextMem,
        complexMemory: nextComplexMem,
        resultComplex: res.value,
        resultComplexFormat: res.displayFormat,
        resultShowingExact: false,
        resultDecimal: String(res.value.re),
        resultPrefix: '',
        resultText: text,
        resultAst: null,
        hasResult: true,
        history: [{ expr: cloneSlot(state.expr), resultText: text }, ...state.history.slice(0, 29)],
        historyIndex: 0,
      };
    } catch (err) {
      return handleError(state, err);
    }
  }

  // Mode 6: MATRIX
  if (state.mode === 'MATRIX') {
    try {
      const res = evaluateMatrixSlot(state.expr, state.matrices, makeEvalContext(state));
      if (res.kind === 'matrix') {
        return {
          ...state,
          matrices: { ...state.matrices, MatAns: res.value },
          matResult: res.value,
          matRowIdx: 0,
          matColIdx: 0,
          screen: 'MAT_RESULT',
        };
      }
      return {
        ...state,
        resultText: fmt(new CalcDecimal(res.value), state.setup),
        resultDecimal: String(res.value),
        resultAst: null,
        hasResult: true,
      };
    } catch (err) {
      return handleError(state, err);
    }
  }

  // Mode 8: VECTOR
  if (state.mode === 'VECTOR') {
    try {
      const res = evaluateVectorSlot(state.expr, state.vectors, makeEvalContext(state));
      if (res.kind === 'vector') {
        return {
          ...state,
          vectors: { ...state.vectors, VctAns: res.value },
          vctResult: res.value,
          vctIdx: 0,
          screen: 'VCT_RESULT',
        };
      }
      return {
        ...state,
        resultText: fmt(new CalcDecimal(res.value), state.setup),
        resultDecimal: String(res.value),
        resultAst: null,
        hasResult: true,
      };
    } catch (err) {
      return handleError(state, err);
    }
  }

  // Mode 1: COMP (and Mode 3: STAT calculation screen)
  try {
    const results = evaluateMultiStatement(state.expr, makeEvalContext(state));
    const [first, ...rest] = results;
    return applyEvalResult(state, first, forceDecimal, rest, true);
  } catch (err) {
    return handleError(state, err);
  }
}

function handleSubScreen(state: CalculatorState, key: KeyId, _S: boolean, _A: boolean): CalculatorState {
  const digit = keyDigit(key);

  switch (state.screen) {
    case 'MODE_MENU': {
      const map: Record<string, CalcMode> = {
        '1': 'COMP', '2': 'CMPLX', '3': 'STAT', '4': 'BASE-N',
        '5': 'EQN', '6': 'MATRIX', '7': 'TABLE', '8': 'VECTOR',
      };
      if (digit && map[digit]) return switchMode(state, map[digit]);
      return state;
    }

    case 'SETUP_MENU': {
      if (key === 'DOWN') return { ...state, menuPage: 1 };
      if (key === 'UP') return { ...state, menuPage: 0 };
      if (state.menuPage === 0) {
        if (digit === '1') return { ...state, screen: 'SETUP_MTHIO' };
        if (digit === '2') return { ...state, setup: { ...state.setup, ioMode: 'LINE_IO' }, screen: 'MAIN' };
        if (digit === '3') return { ...state, setup: { ...state.setup, angleUnit: 'DEG' }, screen: 'MAIN' };
        if (digit === '4') return { ...state, setup: { ...state.setup, angleUnit: 'RAD' }, screen: 'MAIN' };
        if (digit === '5') return { ...state, setup: { ...state.setup, angleUnit: 'GRA' }, screen: 'MAIN' };
        if (digit === '6') return { ...state, screen: 'SETUP_FIX' };
        if (digit === '7') return { ...state, screen: 'SETUP_SCI' };
        if (digit === '8') return { ...state, screen: 'SETUP_NORM' };
      } else {
        if (digit === '1') return { ...state, setup: { ...state.setup, fractionStyle: 'ab/c' }, screen: 'MAIN' };
        if (digit === '2') return { ...state, setup: { ...state.setup, fractionStyle: 'd/c' }, screen: 'MAIN' };
        if (digit === '3') return { ...state, screen: 'SETUP_CMPLX' };
        if (digit === '4') return { ...state, screen: 'SETUP_STAT' };
        if (digit === '5') return { ...state, screen: 'SETUP_DISP' };
        if (digit === '6') return { ...state, screen: 'SETUP_CONT' };
      }
      return state;
    }

    case 'SETUP_MTHIO':
      if (digit === '1') return { ...state, setup: { ...state.setup, ioMode: 'MATH_O' }, screen: 'MAIN' };
      if (digit === '2') return { ...state, setup: { ...state.setup, ioMode: 'LINE_O' }, screen: 'MAIN' };
      return state;

    case 'SETUP_FIX':
      if (digit !== null) return { ...state, setup: { ...state.setup, displayFormat: 'FIX', fixDigits: Number(digit) }, screen: 'MAIN' };
      return state;

    case 'SETUP_SCI':
      if (digit !== null) return { ...state, setup: { ...state.setup, displayFormat: 'SCI', sciDigits: Number(digit) }, screen: 'MAIN' };
      return state;

    case 'SETUP_NORM':
      if (digit === '1') return { ...state, setup: { ...state.setup, displayFormat: 'NORM1' }, screen: 'MAIN' };
      if (digit === '2') return { ...state, setup: { ...state.setup, displayFormat: 'NORM2' }, screen: 'MAIN' };
      return state;

    case 'SETUP_CMPLX':
      if (digit === '1') return { ...state, setup: { ...state.setup, cmplxFormat: 'a+bi' }, screen: 'MAIN' };
      if (digit === '2') return { ...state, setup: { ...state.setup, cmplxFormat: 'r∠θ' }, screen: 'MAIN' };
      return state;

    case 'SETUP_STAT':
      if (digit === '1') return { ...state, setup: { ...state.setup, statFreq: true }, screen: 'MAIN' };
      if (digit === '2') return { ...state, setup: { ...state.setup, statFreq: false }, screen: 'MAIN' };
      return state;

    case 'SETUP_DISP':
      if (digit === '1') return { ...state, setup: { ...state.setup, decimalSep: 'DOT' }, screen: 'MAIN' };
      if (digit === '2') return { ...state, setup: { ...state.setup, decimalSep: 'COMMA' }, screen: 'MAIN' };
      return state;

    case 'SETUP_CONT':
      if (key === 'LEFT') return { ...state, setup: { ...state.setup, contrast: Math.max(0, state.setup.contrast - 1) } };
      if (key === 'RIGHT') return { ...state, setup: { ...state.setup, contrast: Math.min(16, state.setup.contrast + 1) } };
      if (key === 'EQUALS') return { ...state, screen: 'MAIN' };
      return state;

    case 'HYP_MENU': {
      const fns: Record<string, string> = {
        '1': 'sinh(', '2': 'cosh(', '3': 'tanh(',
        '4': 'sinh⁻¹(', '5': 'cosh⁻¹(', '6': 'tanh⁻¹(',
      };
      if (digit && fns[digit]) return insertFunc(state, fns[digit]);
      return state;
    }

    case 'DRG_MENU': {
      const units: Record<string, string> = { '1': '°', '2': 'r', '3': 'g' };
      if (digit && units[digit]) return insertRawToken(state, 'unit', units[digit]);
      return state;
    }

    case 'CONST_PROMPT': {
      if (digit !== null) {
        const next = state.promptInput + digit;
        if (next.length === 2) {
          const item = CONST_BY_CODE[next];
          if (!item) return { ...state, promptInput: '' };
          return insertRawToken({ ...state, promptInput: '' }, 'const', `CONST_${next}`, item.symbol);
        }
        return { ...state, promptInput: next };
      }
      if (key === 'DEL') return { ...state, promptInput: state.promptInput.slice(0, -1) };
      return state;
    }

    case 'CONV_PROMPT': {
      if (digit !== null) {
        const next = state.promptInput + digit;
        if (next.length === 2) {
          const item = CONV_BY_CODE[next];
          if (!item) return { ...state, promptInput: '' };
          return insertRawToken({ ...state, promptInput: '' }, 'conv', `CONV_${next}`, item.label, true);
        }
        return { ...state, promptInput: next };
      }
      if (key === 'DEL') return { ...state, promptInput: state.promptInput.slice(0, -1) };
      return state;
    }

    case 'CLR_MENU':
      if (digit === '1') return { ...state, clrTarget: 'SETUP', screen: 'CLR_CONFIRM' };
      if (digit === '2') return { ...state, clrTarget: 'MEMORY', screen: 'CLR_CONFIRM' };
      if (digit === '3') return { ...state, clrTarget: 'ALL', screen: 'CLR_CONFIRM' };
      return state;

    case 'CLR_CONFIRM':
      if (key === 'EQUALS') {
        if (state.clrTarget === 'SETUP') {
          return { ...state, setup: { ...DEFAULT_SETUP }, screen: 'MAIN', resultText: 'Reset Setup', hasResult: true };
        }
        if (state.clrTarget === 'MEMORY') {
          return { ...state, memory: { ...DEFAULT_MEMORY }, complexMemory: {}, screen: 'MAIN', resultText: 'Reset Memory', hasResult: true };
        }
        return createInitialState(false);
      }
      return state;

    case 'CMPLX_MENU':
      if (digit === '1') return insertFunc(state, 'arg(');
      if (digit === '2') return insertFunc(state, 'Conjg(');
      if (digit === '3') return insertRawToken(state, 'postfix', '▶r∠θ', undefined, true);
      if (digit === '4') return insertRawToken(state, 'postfix', '▶a+bi', undefined, true);
      return state;

    case 'BASE_MENU':
      if (key === 'DOWN') return { ...state, menuPage: 1 };
      if (key === 'UP') return { ...state, menuPage: 0 };
      if (state.menuPage === 0) {
        if (digit === '1') return insertRawToken(state, 'op', 'and', ' and ', true);
        if (digit === '2') return insertRawToken(state, 'op', 'or', ' or ', true);
        if (digit === '3') return insertRawToken(state, 'op', 'xor', ' xor ', true);
        if (digit === '4') return insertRawToken(state, 'op', 'xnor', ' xnor ', true);
        if (digit === '5') return insertFunc(state, 'Not(');
        if (digit === '6') return insertFunc(state, 'Neg(');
      } else {
        if (digit === '1') return insertRawToken(state, 'basePrefix', 'd');
        if (digit === '2') return insertRawToken(state, 'basePrefix', 'h');
        if (digit === '3') return insertRawToken(state, 'basePrefix', 'b');
        if (digit === '4') return insertRawToken(state, 'basePrefix', 'o');
      }
      return state;

    case 'CALC_PROMPT': {
      const buf = editBufferKey(state.promptInput, key, state.promptPristine, _S);
      if (buf !== null) return { ...state, promptInput: buf, promptPristine: false };
      if (key === 'EQUALS') {
        try {
          const vName = state.calcVarsQueue[state.calcVarIdx];
          const nextVal = parseCellValue(state.promptInput, 0, state);
          const nextMem = { ...state.memory, [vName]: String(nextVal) };
          if (state.calcVarIdx + 1 < state.calcVarsQueue.length) {
            const nextV = state.calcVarsQueue[state.calcVarIdx + 1];
            return {
              ...state,
              memory: nextMem,
              calcVarIdx: state.calcVarIdx + 1,
              promptInput: nextMem[nextV] || '0',
              promptPristine: true,
            };
          }
          return evaluateCurrentExpression({ ...state, memory: nextMem, screen: 'MAIN' }, false);
        } catch (err) {
          return handleError(state, err);
        }
      }
      return state;
    }

    case 'SOLVE_PROMPT': {
      const buf = editBufferKey(state.promptInput, key, state.promptPristine, _S);
      if (buf !== null) return { ...state, promptInput: buf, promptPristine: false };
      if (key === 'EQUALS') {
        try {
          const vName = state.calcVarsQueue[state.calcVarIdx];
          const nextVal = parseCellValue(state.promptInput, 0, state);
          const nextMem = { ...state.memory, [vName]: String(nextVal) };
          if (state.calcVarIdx + 1 < state.calcVarsQueue.length) {
            const nextV = state.calcVarsQueue[state.calcVarIdx + 1];
            return {
              ...state,
              memory: nextMem,
              calcVarIdx: state.calcVarIdx + 1,
              promptInput: nextMem[nextV] || '0',
              promptPristine: true,
            };
          }
          const { lhs, rhs } = splitEquationSlot(state.expr);
          const ctx = makeEvalContext({ ...state, memory: nextMem });
          const lhsFn = (x: number) => evaluateSlot(lhs, { ...ctx, vars: { ...ctx.vars, X: new CalcDecimal(x) } }).decimal.toNumber();
          const rhsFn = rhs
            ? (x: number) => evaluateSlot(rhs, { ...ctx, vars: { ...ctx.vars, X: new CalcDecimal(x) } }).decimal.toNumber()
            : () => 0;
          const res = solveEquation(lhsFn, rhsFn, nextVal);
          return {
            ...state,
            memory: { ...nextMem, X: String(res.x) },
            solveResult: {
              x: fmt(new CalcDecimal(res.x), state.setup),
              lr: fmt(new CalcDecimal(res.lrResidual), state.setup),
            },
            screen: 'SOLVE_RESULT',
          };
        } catch (err) {
          return handleError(state, err);
        }
      }
      return state;
    }

    case 'SOLVE_RESULT':
      if (key === 'EQUALS' || key === 'AC') return { ...state, screen: 'MAIN' };
      return state;

    case 'STAT_TYPE_MENU': {
      const models: Record<string, StatModel> = {
        '1': '1-VAR', '2': 'A+BX', '3': '_+CX2', '4': 'LN_X',
        '5': 'E_X', '6': 'AB_X', '7': 'AX_B', '8': 'INV_X',
      };
      if (digit && models[digit]) {
        return {
          ...state,
          statModel: models[digit],
          statRows: [],
          statRowIdx: 0,
          statColIdx: 0,
          statCellBuf: '',
          screen: 'STAT_EDITOR',
        };
      }
      return state;
    }

    case 'STAT_EDITOR': {
      const is1Var = state.statModel === '1-VAR';
      const maxCol = is1Var ? (state.setup.statFreq ? 1 : 0) : (state.setup.statFreq ? 2 : 1);
      const buf = editBufferKey(state.statCellBuf, key, false, _S);
      if (buf !== null) return { ...state, statCellBuf: buf };
      if (key === 'EQUALS') {
        try {
          const rows = state.statRows.map((r) => ({ ...r }));
          // Pressing = on empty cell preserves existing row value (T4-06)
          if (state.statCellBuf.trim() !== '') {
            const val = parseCellValue(state.statCellBuf, 0, state);
            while (rows.length <= state.statRowIdx) rows.push({ x: 0, y: 0, freq: 1 });
            if (state.statColIdx === 0) rows[state.statRowIdx].x = val;
            else if (is1Var && state.statColIdx === 1) rows[state.statRowIdx].freq = val;
            else if (state.statColIdx === 1) rows[state.statRowIdx].y = val;
            else rows[state.statRowIdx].freq = val;
          }
          const nextRow = Math.min(rows.length, state.statRowIdx + 1);
          return { ...state, statRows: rows, statRowIdx: nextRow, statCellBuf: '' };
        } catch (err) {
          return handleError(state, err);
        }
      }
      if (key === 'UP') return { ...state, statRowIdx: Math.max(0, state.statRowIdx - 1), statCellBuf: '' };
      if (key === 'DOWN') {
        const nextRow = Math.min(state.statRows.length, state.statRowIdx + 1);
        return { ...state, statRowIdx: nextRow, statCellBuf: '' };
      }
      if (key === 'LEFT') return { ...state, statColIdx: Math.max(0, state.statColIdx - 1), statCellBuf: '' };
      if (key === 'RIGHT') return { ...state, statColIdx: Math.min(maxCol, state.statColIdx + 1), statCellBuf: '' };
      if (key === 'AC') return { ...state, screen: 'MAIN' };
      return state;
    }

    case 'STAT_MENU':
      if (digit === '1') return { ...state, screen: 'STAT_TYPE_MENU' };
      if (digit === '2') return { ...state, screen: 'STAT_EDITOR' };
      if (digit === '3') return { ...state, screen: 'STAT_SUM_MENU', menuPage: 0 };
      if (digit === '4') return { ...state, screen: 'STAT_VAR_MENU', menuPage: 0 };
      if (digit === '5') return { ...state, screen: state.statModel === '1-VAR' ? 'STAT_DISTR_MENU' : 'STAT_REG_MENU' };
      if (digit === '6') return { ...state, screen: 'STAT_MINMAX_MENU' };
      return state;

    case 'STAT_SUM_MENU': {
      if (key === 'DOWN') return { ...state, menuPage: 1 };
      if (key === 'UP') return { ...state, menuPage: 0 };
      if (state.menuPage === 0) {
        const toks: Record<string, string> = { '1': 'Σx²', '2': 'Σx', '3': 'Σy²', '4': 'Σy', '5': 'Σxy', '6': 'Σx³' };
        if (digit && toks[digit]) return insertRawToken(state, 'stat', toks[digit]);
      } else {
        const toks: Record<string, string> = { '1': 'Σx²y', '2': 'Σx⁴' };
        if (digit && toks[digit]) return insertRawToken(state, 'stat', toks[digit]);
      }
      return state;
    }
    case 'STAT_VAR_MENU': {
      if (key === 'DOWN') return { ...state, menuPage: 1 };
      if (key === 'UP') return { ...state, menuPage: 0 };
      if (state.menuPage === 0) {
        const toks: Record<string, string> = { '1': 'n', '2': 'x̄', '3': 'σx', '4': 'sx', '5': 'ȳ', '6': 'σy' };
        if (digit && toks[digit]) return insertRawToken(state, 'stat', toks[digit]);
      } else {
        const toks: Record<string, string> = { '1': 'sy' };
        if (digit && toks[digit]) return insertRawToken(state, 'stat', toks[digit]);
      }
      return state;
    }
    case 'STAT_DISTR_MENU': {
      const toks: Record<string, string> = { '1': 'P(', '2': 'Q(', '3': 'R(', '4': 't' };
      if (digit && toks[digit]) return digit === '4' ? insertRawToken(state, 'stat', 't', 't', true) : insertFunc(state, toks[digit]);
      return state;
    }
    case 'STAT_REG_MENU': {
      const toks: Record<string, string> = { '1': 'A', '2': 'B', '3': 'r', '4': 'x̂', '5': 'ŷ', '6': 'C' };
      if (digit && toks[digit]) return insertRawToken(state, 'stat', toks[digit], undefined, digit === '4' || digit === '5');
      return state;
    }
    case 'STAT_MINMAX_MENU': {
      const toks: Record<string, string> = { '1': 'minX', '2': 'maxX', '3': 'minY', '4': 'maxY' };
      if (digit && toks[digit]) return insertRawToken(state, 'stat', toks[digit]);
      return state;
    }

    case 'EQN_MENU': {
      const types: Record<string, EqnType> = { '1': 'LIN2', '2': 'LIN3', '3': 'QUAD', '4': 'CUBIC' };
      if (digit && types[digit]) {
        const t = types[digit];
        return { ...state, eqnType: t, eqnCoefs: initEqnCoefs(t), eqnIdx: 0, eqnCellBuf: '', screen: 'EQN_EDITOR' };
      }
      return state;
    }

    case 'EQN_EDITOR': {
      const buf = editBufferKey(state.eqnCellBuf, key, false, _S);
      if (buf !== null) return { ...state, eqnCellBuf: buf };
      if (key === 'EQUALS') {
        try {
          const coefs = state.eqnCoefs.slice();
          if (state.eqnCellBuf !== '') coefs[state.eqnIdx] = parseCellValue(state.eqnCellBuf, 0, state);
          if (state.eqnIdx + 1 < coefs.length) {
            return { ...state, eqnCoefs: coefs, eqnIdx: state.eqnIdx + 1, eqnCellBuf: '' };
          }
          let results: EqnResultRow[];
          if (state.eqnType === 'LIN2') results = solveLinear2x2(coefs[0], coefs[1], coefs[2], coefs[3], coefs[4], coefs[5]);
          else if (state.eqnType === 'LIN3') results = solveLinear3x3([coefs.slice(0, 4), coefs.slice(4, 8), coefs.slice(8, 12)]);
          else if (state.eqnType === 'QUAD') results = solveQuadratic(coefs[0], coefs[1], coefs[2]);
          else results = solveCubic(coefs[0], coefs[1], coefs[2], coefs[3]);
          return { ...state, eqnCoefs: coefs, eqnCellBuf: '', eqnResults: results, eqnResultIdx: 0, eqnShowExact: true, screen: 'EQN_RESULT' };
        } catch (err) {
          return handleError(state, err);
        }
      }
      if (key === 'LEFT' || key === 'UP') return { ...state, eqnIdx: Math.max(0, state.eqnIdx - 1), eqnCellBuf: '' };
      if (key === 'RIGHT' || key === 'DOWN') return { ...state, eqnIdx: Math.min(state.eqnCoefs.length - 1, state.eqnIdx + 1), eqnCellBuf: '' };
      return state;
    }

    case 'EQN_RESULT':
      if (key === 'SD') return { ...state, eqnShowExact: !state.eqnShowExact };
      if (key === 'DOWN' || key === 'EQUALS') {
        return { ...state, eqnResultIdx: (state.eqnResultIdx + 1) % Math.max(1, state.eqnResults.length) };
      }
      if (key === 'UP') {
        return { ...state, eqnResultIdx: (state.eqnResultIdx - 1 + state.eqnResults.length) % Math.max(1, state.eqnResults.length) };
      }
      if (key === 'AC') return { ...state, screen: 'EQN_EDITOR' };
      return state;

    case 'MAT_MENU':
      if (digit === '1') return { ...state, matPickAction: 'DIM', screen: 'MAT_DIM_PICK' };
      if (digit === '2') return { ...state, matPickAction: 'DATA', screen: 'MAT_DIM_PICK' };
      if (digit === '3') return insertRawToken(state, 'mat', 'MatA');
      if (digit === '4') return insertRawToken(state, 'mat', 'MatB');
      if (digit === '5') return insertRawToken(state, 'mat', 'MatC');
      if (digit === '6') return insertRawToken(state, 'mat', 'MatAns');
      if (digit === '7') return insertFunc(state, 'det(');
      if (digit === '8') return insertFunc(state, 'Trn(');
      return state;

    case 'MAT_DIM_PICK': {
      const target: MatrixName | null = digit === '1' ? 'MatA' : digit === '2' ? 'MatB' : digit === '3' ? 'MatC' : null;
      if (target) {
        if (state.matPickAction === 'DATA') {
          return { ...state, matTarget: target, matRowIdx: 0, matColIdx: 0, matCellBuf: '', screen: 'MAT_EDITOR' };
        }
        return { ...state, matTarget: target, screen: 'MAT_DIM_SIZE' };
      }
      return state;
    }

    case 'MAT_DIM_SIZE': {
      const dims: Record<string, [number, number]> = {
        '1': [3, 3], '2': [3, 2], '3': [3, 1],
        '4': [2, 3], '5': [2, 2], '6': [2, 1],
        '7': [1, 3], '8': [1, 2], '9': [1, 1],
      };
      if (digit && dims[digit]) {
        const [r, c] = dims[digit];
        return {
          ...state,
          matrices: { ...state.matrices, [state.matTarget]: createMatrix(r, c, 0) },
          matRowIdx: 0,
          matColIdx: 0,
          matCellBuf: '',
          screen: 'MAT_EDITOR',
        };
      }
      return state;
    }

    case 'MAT_EDITOR': {
      const m = state.matrices[state.matTarget];
      const buf = editBufferKey(state.matCellBuf, key, false, _S);
      if (buf !== null) return { ...state, matCellBuf: buf };
      if (key === 'EQUALS') {
        try {
          const nextData = m.data.map((r) => r.slice());
          if (state.matCellBuf !== '') nextData[state.matRowIdx][state.matColIdx] = parseCellValue(state.matCellBuf, 0, state);
          const nextCol = (state.matColIdx + 1) % m.cols;
          const nextRow = nextCol === 0 ? Math.min(m.rows - 1, state.matRowIdx + 1) : state.matRowIdx;
          return {
            ...state,
            matrices: { ...state.matrices, [state.matTarget]: { ...m, data: nextData } },
            matRowIdx: nextRow,
            matColIdx: nextCol,
            matCellBuf: '',
          };
        } catch (err) {
          return handleError(state, err);
        }
      }
      if (key === 'UP') return { ...state, matRowIdx: Math.max(0, state.matRowIdx - 1), matCellBuf: '' };
      if (key === 'DOWN') return { ...state, matRowIdx: Math.min(m.rows - 1, state.matRowIdx + 1), matCellBuf: '' };
      if (key === 'LEFT') return { ...state, matColIdx: Math.max(0, state.matColIdx - 1), matCellBuf: '' };
      if (key === 'RIGHT') return { ...state, matColIdx: Math.min(m.cols - 1, state.matColIdx + 1), matCellBuf: '' };
      if (key === 'AC') return { ...state, screen: 'MAIN' };
      return state;
    }

    case 'MAT_RESULT': {
      const m = state.matResult;
      if (key === 'UP') return { ...state, matRowIdx: Math.max(0, state.matRowIdx - 1) };
      if (key === 'DOWN') return { ...state, matRowIdx: Math.min(m.rows - 1, state.matRowIdx + 1) };
      if (key === 'LEFT') return { ...state, matColIdx: Math.max(0, state.matColIdx - 1) };
      if (key === 'RIGHT') return { ...state, matColIdx: Math.min(m.cols - 1, state.matColIdx + 1) };
      if (key === 'AC') return { ...state, screen: 'MAIN' };
      return state;
    }

    case 'VCT_MENU':
      if (digit === '1') return { ...state, vctPickAction: 'DIM', screen: 'VCT_DIM_PICK' };
      if (digit === '2') return { ...state, vctPickAction: 'DATA', screen: 'VCT_DIM_PICK' };
      if (digit === '3') return insertRawToken(state, 'vct', 'VctA');
      if (digit === '4') return insertRawToken(state, 'vct', 'VctB');
      if (digit === '5') return insertRawToken(state, 'vct', 'VctC');
      if (digit === '6') return insertRawToken(state, 'vct', 'VctAns');
      if (digit === '7') return insertRawToken(state, 'op', 'Dot', '·');
      return state;

    case 'VCT_DIM_PICK': {
      const target: VectorName | null = digit === '1' ? 'VctA' : digit === '2' ? 'VctB' : digit === '3' ? 'VctC' : null;
      if (target) {
        if (state.vctPickAction === 'DATA') {
          return { ...state, vctTarget: target, vctIdx: 0, vctCellBuf: '', screen: 'VCT_EDITOR' };
        }
        return { ...state, vctTarget: target, screen: 'VCT_DIM_SIZE' };
      }
      return state;
    }

    case 'VCT_DIM_SIZE':
      if (digit === '1' || digit === '2') {
        const dim = digit === '1' ? 3 : 2;
        return {
          ...state,
          vectors: { ...state.vectors, [state.vctTarget]: createVector(dim, 0) },
          vctIdx: 0,
          vctCellBuf: '',
          screen: 'VCT_EDITOR',
        };
      }
      return state;

    case 'VCT_EDITOR': {
      const v = state.vectors[state.vctTarget];
      const buf = editBufferKey(state.vctCellBuf, key, false, _S);
      if (buf !== null) return { ...state, vctCellBuf: buf };
      if (key === 'EQUALS') {
        try {
          const next = v.slice();
          if (state.vctCellBuf !== '') next[state.vctIdx] = parseCellValue(state.vctCellBuf, 0, state);
          return {
            ...state,
            vectors: { ...state.vectors, [state.vctTarget]: next },
            vctIdx: Math.min(v.length - 1, state.vctIdx + 1),
            vctCellBuf: '',
          };
        } catch (err) {
          return handleError(state, err);
        }
      }
      if (key === 'UP' || key === 'LEFT') return { ...state, vctIdx: Math.max(0, state.vctIdx - 1), vctCellBuf: '' };
      if (key === 'DOWN' || key === 'RIGHT') return { ...state, vctIdx: Math.min(v.length - 1, state.vctIdx + 1), vctCellBuf: '' };
      if (key === 'AC') return { ...state, screen: 'MAIN' };
      return state;
    }

    case 'VCT_RESULT':
      if (key === 'UP' || key === 'LEFT') return { ...state, vctIdx: Math.max(0, state.vctIdx - 1) };
      if (key === 'DOWN' || key === 'RIGHT') return { ...state, vctIdx: Math.min(state.vctResult.length - 1, state.vctIdx + 1) };
      if (key === 'AC') return { ...state, screen: 'MAIN' };
      return state;

    case 'TABLE_START': {
      const buf = editBufferKey(state.promptInput, key, state.promptPristine, _S);
      if (buf !== null) return { ...state, promptInput: buf, promptPristine: false };
      if (key === 'EQUALS') {
        try {
          return {
            ...state,
            tableStart: parseCellValue(state.promptInput, 1, state),
            screen: 'TABLE_END',
            promptInput: String(state.tableEnd),
            promptPristine: true,
          };
        } catch (err) {
          return handleError(state, err);
        }
      }
      return state;
    }

    case 'TABLE_END': {
      const buf = editBufferKey(state.promptInput, key, state.promptPristine, _S);
      if (buf !== null) return { ...state, promptInput: buf, promptPristine: false };
      if (key === 'EQUALS') {
        try {
          return {
            ...state,
            tableEnd: parseCellValue(state.promptInput, 5, state),
            screen: 'TABLE_STEP',
            promptInput: String(state.tableStep),
            promptPristine: true,
          };
        } catch (err) {
          return handleError(state, err);
        }
      }
      return state;
    }

    case 'TABLE_STEP': {
      const buf = editBufferKey(state.promptInput, key, state.promptPristine, _S);
      if (buf !== null) return { ...state, promptInput: buf, promptPristine: false };
      if (key === 'EQUALS') {
        try {
          const step = parseCellValue(state.promptInput, 1, state);
          const rows = generateTable(state.tableExpr, state.tableStart, state.tableEnd, step, makeEvalContext(state));
          return { ...state, tableStep: step, tableRows: rows, tableRowIdx: 0, screen: 'TABLE_GRID', promptPristine: false };
        } catch (err) {
          return handleError(state, err);
        }
      }
      return state;
    }

    case 'TABLE_GRID':
      if (key === 'UP') return { ...state, tableRowIdx: Math.max(0, state.tableRowIdx - 1) };
      if (key === 'DOWN') return { ...state, tableRowIdx: Math.min(Math.max(0, state.tableRows.length - 1), state.tableRowIdx + 1) };
      if (key === 'AC') return { ...state, screen: 'MAIN' };
      return state;

    default:
      return state;
  }
}
