import type { Slot } from '../engine/ast/types';
import type { Matrix, MatrixName } from '../engine/modes/matrix';
import type { StatModel, StatRow } from '../engine/modes/statistics';
import type { Vector, VectorName } from '../engine/modes/vector';

export type CalcMode = 'COMP' | 'CMPLX' | 'STAT' | 'BASE-N' | 'EQN' | 'MATRIX' | 'TABLE' | 'VECTOR';

export type AngleUnit = 'DEG' | 'RAD' | 'GRA';
export type DisplayFormat = 'NORM1' | 'NORM2' | 'FIX' | 'SCI';
export type FractionStyle = 'ab/c' | 'd/c';
export type CmplxFormat = 'a+bi' | 'r∠θ';
export type DecimalSeparator = 'DOT' | 'COMMA';

export interface SetupState {
  ioMode: 'MATH_O' | 'LINE_O' | 'LINE_IO';
  angleUnit: AngleUnit;
  displayFormat: DisplayFormat;
  fixDigits: number; // 0..9
  sciDigits: number; // 0..9
  fractionStyle: FractionStyle;
  cmplxFormat: CmplxFormat;
  statFreq: boolean;
  decimalSep: DecimalSeparator;
  contrast: number; // 0..16
}

export const DEFAULT_SETUP: SetupState = {
  ioMode: 'MATH_O',
  angleUnit: 'DEG',
  displayFormat: 'NORM1',
  fixDigits: 2,
  sciDigits: 5,
  fractionStyle: 'd/c',
  cmplxFormat: 'a+bi',
  statFreq: false,
  decimalSep: 'DOT',
  contrast: 8,
};

export interface PersistedMemory {
  A: string;
  B: string;
  C: string;
  D: string;
  E: string;
  F: string;
  X: string;
  Y: string;
  M: string;
  Ans: string;
  PreAns: string;
}

export const DEFAULT_MEMORY: PersistedMemory = {
  A: '0',
  B: '0',
  C: '0',
  D: '0',
  E: '0',
  F: '0',
  X: '0',
  Y: '0',
  M: '0',
  Ans: '0',
  PreAns: '0',
};

export interface ReplayEntry {
  expr: Slot;
  resultText: string;
}

export interface PersistedState {
  setup: SetupState;
  memory: PersistedMemory;
  statModel?: StatModel;
  statRows?: StatRow[];
  matrices?: Record<MatrixName, Matrix>;
  vectors?: Record<VectorName, Vector>;
}

const STORAGE_KEY_V2 = 'casio_fx991es_plus_state_v2';
const STORAGE_KEY_V1 = 'casio_fx991es_plus_state_v1';

export function loadPersistedState(): PersistedState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { setup: { ...DEFAULT_SETUP }, memory: { ...DEFAULT_MEMORY } };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY_V2) ?? window.localStorage.getItem(STORAGE_KEY_V1);
    if (!raw) return { setup: { ...DEFAULT_SETUP }, memory: { ...DEFAULT_MEMORY } };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      setup: { ...DEFAULT_SETUP, ...(parsed.setup ?? {}) },
      memory: { ...DEFAULT_MEMORY, ...(parsed.memory ?? {}) },
      statModel: parsed.statModel,
      statRows: Array.isArray(parsed.statRows) && parsed.statRows.length > 0 ? parsed.statRows : undefined,
      matrices: parsed.matrices,
      vectors: parsed.vectors,
    };
  } catch {
    return { setup: { ...DEFAULT_SETUP }, memory: { ...DEFAULT_MEMORY } };
  }
}

export function savePersistedState(state: PersistedState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPersistedState(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(STORAGE_KEY_V2);
    window.localStorage.removeItem(STORAGE_KEY_V1);
  } catch {
    // Ignore
  }
}
