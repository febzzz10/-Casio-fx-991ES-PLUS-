import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { CalculatorChassis } from './components/CalculatorChassis';
import { LcdScreen } from './components/LcdScreen';
import { MathRenderer } from './components/MathRenderer';
import {
  LcdConfirmScreen,
  LcdContrastScreen,
  LcdErrorScreen,
  LcdGrid,
  LcdMenu,
  LcdPrompt,
  type MenuOption,
} from './components/ScreenMenus';
import { UtilityBar, type ReferenceItem } from './components/UtilityBar';
import { SCIENTIFIC_CONSTANTS } from './data/constants';
import { METRIC_CONVERSIONS } from './data/conversions';
import type { KeyId } from './data/keymap';
import { serializeToSpoken } from './engine/ast/serializer';
import { CalcDecimal, formatDecimal } from './engine/core/precision';
import { exactToAst, exactToString } from './engine/core/exact';
import { formatComplex } from './engine/modes/complex';
import { radixLabel } from './engine/modes/baseN';
import {
  calculatorReducer,
  createInitialState,
  extractPersistedState,
  type CalculatorState,
} from './state/calculatorStore';
import { clearPersistedState, loadPersistedState, savePersistedState } from './state/persistence';
import { getKeyClickProfile, playKeyClick, unlockAudio } from './utils/sound';

const SFX_STORAGE_KEY = 'casio_fx991es_plus_sfx';

function loadSoundPreference(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(SFX_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const KEYBOARD_MAP: Record<string, KeyId> = {
  '0': 'N0', '1': 'N1', '2': 'N2', '3': 'N3', '4': 'N4',
  '5': 'N5', '6': 'N6', '7': 'N7', '8': 'N8', '9': 'N9',
  '.': 'DOT', '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV',
  '(': 'LPAREN', ')': 'RPAREN', ',': 'RPAREN', '^': 'POW', '!': 'RECIP',
  Enter: 'EQUALS', '=': 'EQUALS', Backspace: 'DEL', Delete: 'DEL', Escape: 'AC',
  ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
  s: 'SIN', c: 'COS', t: 'TAN', l: 'LN', r: 'SQRT', p: 'EXP10', d: 'SD', m: 'MODE',
};

const DIGIT_KEYS: KeyId[] = ['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9'];

type AppAction =
  | { type: 'KEY'; id: KeyId }
  | { type: 'FINISH_OFF' }
  | { type: 'LOAD_DEMO' };

function appReducer(state: CalculatorState, action: AppAction): CalculatorState {
  if (action.type === 'FINISH_OFF') {
    return { ...state, poweringOff: false, poweredOff: true };
  }
  if (action.type === 'LOAD_DEMO') {
    return createInitialState(true, extractPersistedState(state));
  }
  const next = calculatorReducer(state, action.id);
  if (state.screen === 'CLR_CONFIRM' && action.id === 'EQUALS' && state.clrTarget === 'ALL') {
    clearPersistedState();
  }
  return next;
}

export function App() {
  const [state, dispatch] = useReducer(
    appReducer,
    undefined,
    () => createInitialState(true, loadPersistedState())
  );
  const [pressedKey, setPressedKey] = useState<KeyId | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(loadSoundPreference);
  const [lightDesk, setLightDesk] = useState(false);
  const [solarCovered, setSolarCovered] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const pressTimerRef = useRef<number | null>(null);
  const skipNextPersistRef = useRef(false);
  const kbdShiftArmedRef = useRef(false);

  // Persist setup, memory, STAT table, matrices, and vectors to localStorage (skip right after CLR All)
  useEffect(() => {
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    savePersistedState(extractPersistedState(state));
  }, [state.setup, state.memory, state.statModel, state.statRows, state.matrices, state.vectors]);

  // Complete 450ms power-off splash transition
  useEffect(() => {
    if (!state.poweringOff) return;
    const t = window.setTimeout(() => dispatch({ type: 'FINISH_OFF' }), 450);
    return () => window.clearTimeout(t);
  }, [state.poweringOff]);

  // Unlock Web Audio on first user gesture if SFX preference was restored from localStorage
  useEffect(() => {
    if (!soundEnabled) return;
    const onFirstGesture = () => {
      unlockAudio();
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true, capture: true });
    window.addEventListener('keydown', onFirstGesture, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture, { capture: true });
      window.removeEventListener('keydown', onFirstGesture, { capture: true });
    };
  }, [soundEnabled]);

  const handleToggleSound = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(SFX_STORAGE_KEY, next ? '1' : '0');
      }
    } catch {
      // Ignore storage errors
    }
    if (next) {
      unlockAudio();
      playKeyClick(true, 'primary');
    }
  }, [soundEnabled]);

  const handlePress = useCallback(
    (id: KeyId) => {
      playKeyClick(soundEnabled, getKeyClickProfile(id));
      setPressedKey(id);
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = window.setTimeout(() => setPressedKey(null), 95);
      if (state.screen === 'CLR_CONFIRM' && id === 'EQUALS' && state.clrTarget === 'ALL') {
        skipNextPersistRef.current = true;
      }
      dispatch({ type: 'KEY', id });
    },
    [soundEnabled, state.screen, state.clrTarget]
  );

  // Physical keyboard support (handles Shift chords without corrupting *, +, (, ), ^, !, and respects alpha-lock / modal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (helpOpen) return;
      if (e.ctrlKey || e.metaKey) return;
      if (e.key === 'Shift') {
        if (e.repeat) return;
        kbdShiftArmedRef.current = true;
        handlePress('SHIFT');
        return;
      }
      if (e.key === 'Alt') {
        if (e.repeat) return;
        e.preventDefault();
        kbdShiftArmedRef.current = false;
        handlePress('ALPHA');
        return;
      }
      if (e.key === '!') {
        e.preventDefault();
        kbdShiftArmedRef.current = false;
        if (!state.shiftArmed) {
          dispatch({ type: 'KEY', id: 'SHIFT' });
        }
        handlePress('RECIP');
        return;
      }
      const isHexKey = state.mode === 'BASE-N' && state.baseRadix === 'HEX' && /^[a-fA-F]$/.test(e.key);
      const isXKey = e.key === 'x' || e.key === 'X';
      const mapped = KEYBOARD_MAP[e.key];
      // Do not swallow SHIFT on unmapped keys (e.g. Shift+S).
      if (!isHexKey && !isXKey && !mapped) return;

      // Cancel SHIFT on printable shifted chords (even if SHIFT was armed via click)
      // so physical keyboard characters like *, +, (, ), ^, X match what the user typed.
      if (e.shiftKey && e.key.length === 1 && state.shiftArmed) {
        kbdShiftArmedRef.current = false;
        dispatch({ type: 'KEY', id: 'SHIFT' });
      }
      if (isHexKey) {
        const hexKey: Record<string, KeyId> = {
          A: 'NEG', B: 'DMS', C: 'HYP', D: 'SIN', E: 'COS', F: 'TAN',
        };
        e.preventDefault();
        kbdShiftArmedRef.current = false;
        handlePress(hexKey[e.key.toUpperCase()]);
        return;
      }
      if (isXKey) {
        e.preventDefault();
        kbdShiftArmedRef.current = false;
        playKeyClick(soundEnabled, 'secondary');
        setPressedKey('RPAREN');
        if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
        pressTimerRef.current = window.setTimeout(() => setPressedKey(null), 95);
        if (!state.alphaArmed && !state.alphaLocked) {
          dispatch({ type: 'KEY', id: 'ALPHA' });
        }
        dispatch({ type: 'KEY', id: 'RPAREN' });
        return;
      }
      if (!mapped) return;
      e.preventDefault();
      kbdShiftArmedRef.current = false;
      handlePress(mapped);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePress, soundEnabled, helpOpen, state.mode, state.baseRadix, state.shiftArmed, state.alphaArmed, state.alphaLocked]);

  const constantsRef: ReferenceItem[] = useMemo(
    () => SCIENTIFIC_CONSTANTS.map((c) => ({ code: c.code, label: `${c.symbol} (${c.name})`, detail: `${c.value} ${c.unit}` })),
    []
  );
  const conversionsRef: ReferenceItem[] = useMemo(
    () => METRIC_CONVERSIONS.map((c) => ({ code: c.code, label: c.label, detail: c.detail })),
    []
  );

  const fmtNum = useCallback(
    (n: number | null) => {
      if (n === null || !Number.isFinite(n)) return 'ERROR';
      return formatDecimal(new CalcDecimal(n), {
        format: state.setup.displayFormat,
        fixDigits: state.setup.fixDigits,
        sciDigits: state.setup.sciDigits,
        decimalSep: state.setup.decimalSep,
      });
    },
    [state.setup.displayFormat, state.setup.fixDigits, state.setup.sciDigits, state.setup.decimalSep]
  );

  const formatEqnResultValue = useCallback(
    (cur: CalculatorState['eqnResults'][number] | undefined) => {
      if (!cur) return '';
      if (typeof cur.value === 'string') return cur.value;
      if (state.eqnShowExact && cur.exact) {
        const reStr = exactToString(cur.exact, state.setup.fractionStyle);
        if (!cur.exactIm) return reStr;
        const imRaw = exactToString(cur.exactIm, state.setup.fractionStyle);
        const imNeg = imRaw.startsWith('−') || imRaw.startsWith('-');
        const imMag = imNeg ? imRaw.slice(1) : imRaw;
        const imUnit = imMag === '1' ? 'i' : `${imMag}i`;
        if (reStr === '0') return imNeg ? `−${imUnit}` : imUnit;
        return `${reStr}${imNeg ? '−' : '+'}${imUnit}`;
      }
      return formatComplex(
        cur.value,
        'a+bi',
        state.setup.angleUnit,
        state.setup.decimalSep,
        state.setup.displayFormat,
        state.setup.fixDigits,
        state.setup.sciDigits
      );
    },
    [
      state.eqnShowExact,
      state.setup.fractionStyle,
      state.setup.angleUnit,
      state.setup.decimalSep,
      state.setup.displayFormat,
      state.setup.fixDigits,
      state.setup.sciDigits,
    ]
  );

  const handleCopy = useCallback(() => {
    let text = state.resultText || '0';
    if (state.screen === 'EQN_RESULT') {
      text = formatEqnResultValue(state.eqnResults[state.eqnResultIdx]) || '0';
    } else if (state.screen === 'SOLVE_RESULT') {
      text = state.solveResult?.x ?? '0';
    } else if (state.screen === 'TABLE_GRID') {
      const fx = state.tableRows[state.tableRowIdx]?.fx;
      text = fx === null || fx === undefined ? 'ERROR' : fmtNum(fx);
    } else if (state.screen === 'MAT_RESULT') {
      text = fmtNum(state.matResult.data[state.matRowIdx]?.[state.matColIdx] ?? 0);
    } else if (state.screen === 'VCT_RESULT') {
      text = fmtNum(state.vctResult[state.vctIdx] ?? 0);
    }
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    }
  }, [
    state.screen,
    state.resultText,
    state.eqnResults,
    state.eqnResultIdx,
    state.solveResult,
    state.tableRows,
    state.tableRowIdx,
    state.matResult,
    state.matRowIdx,
    state.matColIdx,
    state.vctResult,
    state.vctIdx,
    formatEqnResultValue,
    fmtNum,
  ]);

  const pressDigit = (n: number) => () => handlePress(DIGIT_KEYS[n]);

  const memNonZero = useMemo(() => {
    try {
      const cm = state.complexMemory.M;
      if (cm && (Math.abs(cm.re) > 0 || Math.abs(cm.im) > 0)) return true;
      return !new CalcDecimal(state.memory.M || '0').isZero();
    } catch {
      return false;
    }
  }, [state.memory.M, state.complexMemory.M]);

  const canScrollUp =
    state.screen === 'SETUP_MENU' ||
    state.screen === 'BASE_MENU' ||
    state.screen === 'STAT_SUM_MENU' ||
    state.screen === 'STAT_VAR_MENU'
      ? state.menuPage === 1
      : state.screen === 'EQN_RESULT'
        ? state.eqnResultIdx > 0
        : state.screen === 'TABLE_GRID'
          ? state.tableRowIdx > 0
          : state.history.length > 0 && state.historyIndex < state.history.length - 1;

  const canScrollDown =
    state.screen === 'SETUP_MENU' ||
    state.screen === 'BASE_MENU' ||
    state.screen === 'STAT_SUM_MENU' ||
    state.screen === 'STAT_VAR_MENU'
      ? state.menuPage === 0
      : state.screen === 'EQN_RESULT'
        ? state.eqnResultIdx < state.eqnResults.length - 1
          : state.screen === 'TABLE_GRID'
            ? state.tableRowIdx < state.tableRows.length - 1
            : state.historyIndex > 0;

  const renderLcdContent = () => {
    const makeOpts = (items: Array<[string, string]>): MenuOption[] =>
      items.map(([num, label]) => ({ num, label, onSelect: pressDigit(Number(num)) }));

    switch (state.screen) {
      case 'MODE_MENU':
        return (
          <LcdMenu
            options={makeOpts([
              ['1', 'COMP'], ['2', 'CMPLX'],
              ['3', 'STAT'], ['4', 'BASE-N'],
              ['5', 'EQN'], ['6', 'MATRIX'],
              ['7', 'TABLE'], ['8', 'VECTOR'],
            ])}
          />
        );
      case 'SETUP_MENU':
        return state.menuPage === 0 ? (
          <LcdMenu
            options={makeOpts([
              ['1', 'MthIO'], ['2', 'LineIO'],
              ['3', 'Deg'], ['4', 'Rad'],
              ['5', 'Gra'], ['6', 'Fix'],
              ['7', 'Sci'], ['8', 'Norm'],
            ])}
          />
        ) : (
          <LcdMenu
            options={makeOpts([
              ['1', 'ab/c'], ['2', 'd/c'],
              ['3', 'CMPLX'], ['4', 'STAT'],
              ['5', 'Disp'], ['6', '◄CONT►'],
            ])}
          />
        );
      case 'SETUP_MTHIO':
        return <LcdMenu title="Display Format?" options={makeOpts([['1', 'MathO'], ['2', 'LineO']])} />;
      case 'SETUP_FIX':
        return <LcdPrompt title="Fix 0~9?" inputText={String(state.setup.fixDigits)} footer="Press digit 0–9" />;
      case 'SETUP_SCI':
        return <LcdPrompt title="Sci 0~9?" inputText={String(state.setup.sciDigits)} footer="Press digit 0–9" />;
      case 'SETUP_NORM':
        return <LcdMenu title="Norm 1~2?" options={makeOpts([['1', 'Norm1'], ['2', 'Norm2']])} />;
      case 'SETUP_CMPLX':
        return <LcdMenu title="CMPLX Format" options={makeOpts([['1', 'a+bi'], ['2', 'r∠θ']])} />;
      case 'SETUP_STAT':
        return <LcdMenu title="Frequency?" options={makeOpts([['1', 'ON'], ['2', 'OFF']])} />;
      case 'SETUP_DISP':
        return <LcdMenu title="Decimal Mark" options={makeOpts([['1', 'Dot'], ['2', 'Comma']])} />;
      case 'SETUP_CONT':
        return <LcdContrastScreen contrast={state.setup.contrast} />;
      case 'HYP_MENU':
        return (
          <LcdMenu
            options={makeOpts([
              ['1', 'sinh'], ['2', 'cosh'],
              ['3', 'tanh'], ['4', 'sinh⁻¹'],
              ['5', 'cosh⁻¹'], ['6', 'tanh⁻¹'],
            ])}
          />
        );
      case 'DRG_MENU':
        return <LcdMenu options={makeOpts([['1', '°'], ['2', 'r'], ['3', 'g']])} />;
      case 'CONST_PROMPT':
        return <LcdPrompt title="CONST 01–40?" inputText={state.promptInput} footer="See ? Cover Sheet" />;
      case 'CONV_PROMPT':
        return <LcdPrompt title="CONV 01–40?" inputText={state.promptInput} footer="See ? Cover Sheet" />;
      case 'CLR_MENU':
        return <LcdMenu title="Clear?" options={makeOpts([['1', 'Setup'], ['2', 'Memory'], ['3', 'All']])} columns={1} />;
      case 'CLR_CONFIRM':
        return (
          <LcdConfirmScreen
            title={
              state.clrTarget === 'ALL'
                ? 'Reset All?'
                : state.clrTarget === 'MEMORY'
                  ? 'Clear Memory?'
                  : 'Reset Setup?'
            }
          />
        );
      case 'CMPLX_MENU':
        return <LcdMenu options={makeOpts([['1', 'arg'], ['2', 'Conjg'], ['3', '▶r∠θ'], ['4', '▶a+bi']])} />;
      case 'BASE_MENU':
        return state.menuPage === 0 ? (
          <LcdMenu options={makeOpts([['1', 'and'], ['2', 'or'], ['3', 'xor'], ['4', 'xnor'], ['5', 'Not'], ['6', 'Neg']])} />
        ) : (
          <LcdMenu options={makeOpts([['1', 'd'], ['2', 'h'], ['3', 'b'], ['4', 'o']])} />
        );
      case 'STAT_TYPE_MENU':
        return (
          <LcdMenu
            options={makeOpts([
              ['1', '1-VAR'], ['2', 'A+BX'],
              ['3', '_+CX²'], ['4', 'ln X'],
              ['5', 'e^X'], ['6', 'A·B^X'],
              ['7', 'A·X^B'], ['8', '1/X'],
            ])}
          />
        );
      case 'STAT_MENU':
        return (
          <LcdMenu
            options={makeOpts([
              ['1', 'Type'], ['2', 'Data'],
              ['3', 'Sum'], ['4', 'Var'],
              ['5', state.statModel === '1-VAR' ? 'Distr' : 'Reg'], ['6', 'MinMax'],
            ])}
          />
        );
      case 'STAT_SUM_MENU':
        return state.menuPage === 0 ? (
          <LcdMenu options={makeOpts([['1', 'Σx²'], ['2', 'Σx'], ['3', 'Σy²'], ['4', 'Σy'], ['5', 'Σxy'], ['6', 'Σx³']])} />
        ) : (
          <LcdMenu options={makeOpts([['1', 'Σx²y'], ['2', 'Σx⁴']])} />
        );
      case 'STAT_VAR_MENU':
        return state.menuPage === 0 ? (
          <LcdMenu options={makeOpts([['1', 'n'], ['2', 'x̄'], ['3', 'σx'], ['4', 'sx'], ['5', 'ȳ'], ['6', 'σy']])} />
        ) : (
          <LcdMenu options={makeOpts([['1', 'sy']])} />
        );
      case 'STAT_DISTR_MENU':
        return <LcdMenu options={makeOpts([['1', 'P('], ['2', 'Q('], ['3', 'R('], ['4', 't']])} />;
      case 'STAT_REG_MENU':
        return <LcdMenu options={makeOpts([['1', 'A'], ['2', 'B'], ['3', 'r'], ['4', 'x̂'], ['5', 'ŷ'], ['6', 'C']])} />;
      case 'STAT_MINMAX_MENU':
        return <LcdMenu options={makeOpts([['1', 'minX'], ['2', 'maxX'], ['3', 'minY'], ['4', 'maxY']])} />;
      case 'STAT_EDITOR': {
        const is1Var = state.statModel === '1-VAR';
        const headers = is1Var
          ? state.setup.statFreq ? ['X', 'FREQ'] : ['X']
          : state.setup.statFreq ? ['X', 'Y', 'FREQ'] : ['X', 'Y'];
        const dataRows = state.statRows.map((r, i) => ({
          idx: String(i + 1),
          cells: is1Var
            ? state.setup.statFreq ? [fmtNum(r.x), fmtNum(r.freq)] : [fmtNum(r.x)]
            : state.setup.statFreq ? [fmtNum(r.x), fmtNum(r.y), fmtNum(r.freq)] : [fmtNum(r.x), fmtNum(r.y)],
        }));
        // Display a blank trailing entry row without polluting state.statRows (BUG-01)
        const rows = [
          ...dataRows,
          { idx: String(dataRows.length + 1), cells: headers.map(() => '') },
        ];
        const curCell = state.statCellBuf || rows[state.statRowIdx]?.cells[state.statColIdx] || '';
        return (
          <LcdGrid
            headers={headers}
            rows={rows}
            selectedRow={state.statRowIdx}
            selectedCol={state.statColIdx}
            previewLabel="[AC]:Calc"
            previewText={curCell}
          />
        );
      }
      case 'EQN_MENU':
        return (
          <LcdMenu
            columns={1}
            options={makeOpts([
              ['1', 'anX+bnY=cn'],
              ['2', 'anX+bnY+cnZ=dn'],
              ['3', 'aX²+bX+c=0'],
              ['4', 'aX³+bX²+cX+d=0'],
            ])}
          />
        );
      case 'EQN_EDITOR': {
        const labels =
          state.eqnType === 'LIN2'
            ? ['a1', 'b1', 'c1', 'a2', 'b2', 'c2']
            : state.eqnType === 'LIN3'
              ? ['a1', 'b1', 'c1', 'd1', 'a2', 'b2', 'c2', 'd2', 'a3', 'b3', 'c3', 'd3']
              : state.eqnType === 'QUAD'
                ? ['a', 'b', 'c']
                : ['a', 'b', 'c', 'd'];
        const rows = labels.map((lbl, i) => ({ idx: lbl, cells: [fmtNum(state.eqnCoefs[i] ?? 0)] }));
        return (
          <LcdGrid
            headers={['Coef']}
            rows={rows}
            selectedRow={state.eqnIdx}
            selectedCol={0}
            previewLabel={labels[state.eqnIdx]}
            previewText={state.eqnCellBuf || fmtNum(state.eqnCoefs[state.eqnIdx] ?? 0)}
          />
        );
      }
      case 'EQN_RESULT': {
        const cur = state.eqnResults[state.eqnResultIdx];
        const exactAst =
          cur && state.eqnShowExact && cur.exact && !cur.exactIm && state.setup.ioMode === 'MATH_O'
            ? exactToAst(cur.exact, state.setup.fractionStyle)
            : null;
        const valText = formatEqnResultValue(cur);
        return (
          <div className="lcd-menu" style={{ justifyContent: 'space-between' }}>
            <div className="lcd-prompt-line">{cur?.label ?? 'Result'}</div>
            <div style={{ fontSize: '20px', fontWeight: 600, display: 'flex', justifyContent: 'flex-end' }}>
              {exactAst ? (
                <div className="lcd-result-math">
                  <MathRenderer root={exactAst} readOnly />
                </div>
              ) : (
                <span>{valText}</span>
              )}
            </div>
            <div style={{ fontSize: '9px', opacity: 0.78 }}>[▲][▼]:Next  [S⇔D]:Fmt  [AC]:Edit</div>
          </div>
        );
      }
      case 'MAT_MENU':
        return (
          <LcdMenu
            options={makeOpts([
              ['1', 'Dim'], ['2', 'Data'],
              ['3', 'MatA'], ['4', 'MatB'],
              ['5', 'MatC'], ['6', 'MatAns'],
              ['7', 'det('], ['8', 'Trn('],
            ])}
          />
        );
      case 'MAT_DIM_PICK':
        return <LcdMenu title="Matrix?" options={makeOpts([['1', 'MatA'], ['2', 'MatB'], ['3', 'MatC']])} columns={1} />;
      case 'MAT_DIM_SIZE':
        return (
          <LcdMenu
            title={`${state.matTarget}(m×n)`}
            options={makeOpts([
              ['1', '3×3'], ['2', '3×2'], ['3', '3×1'],
              ['4', '2×3'], ['5', '2×2'], ['6', '2×1'],
              ['7', '1×3'], ['8', '1×2'], ['9', '1×1'],
            ])}
          />
        );
      case 'MAT_EDITOR': {
        const m = state.matrices[state.matTarget];
        return (
          <LcdGrid
            headers={Array.from({ length: m.cols }, (_, c) => String(c + 1))}
            rows={m.data.map((r, i) => ({ idx: String(i + 1), cells: r.map(fmtNum) }))}
            selectedRow={state.matRowIdx}
            selectedCol={state.matColIdx}
            previewLabel={state.matTarget}
            previewText={state.matCellBuf || fmtNum(m.data[state.matRowIdx]?.[state.matColIdx] ?? 0)}
          />
        );
      }
      case 'MAT_RESULT': {
        const m = state.matResult;
        return (
          <LcdGrid
            headers={Array.from({ length: m.cols }, (_, c) => String(c + 1))}
            rows={m.data.map((r, i) => ({ idx: String(i + 1), cells: r.map(fmtNum) }))}
            selectedRow={state.matRowIdx}
            selectedCol={state.matColIdx}
            previewLabel="MatAns"
            previewText={fmtNum(m.data[state.matRowIdx]?.[state.matColIdx] ?? 0)}
          />
        );
      }
      case 'VCT_MENU':
        return (
          <LcdMenu
            options={makeOpts([
              ['1', 'Dim'], ['2', 'Data'],
              ['3', 'VctA'], ['4', 'VctB'],
              ['5', 'VctC'], ['6', 'VctAns'],
              ['7', 'Dot'],
            ])}
          />
        );
      case 'VCT_DIM_PICK':
        return <LcdMenu title="Vector?" options={makeOpts([['1', 'VctA'], ['2', 'VctB'], ['3', 'VctC']])} columns={1} />;
      case 'VCT_DIM_SIZE':
        return <LcdMenu title={`${state.vctTarget}(m)`} options={makeOpts([['1', '3'], ['2', '2']])} columns={1} />;
      case 'VCT_EDITOR': {
        const v = state.vectors[state.vctTarget];
        return (
          <LcdGrid
            headers={[state.vctTarget]}
            rows={v.map((val, i) => ({ idx: String(i + 1), cells: [fmtNum(val)] }))}
            selectedRow={state.vctIdx}
            selectedCol={0}
            previewLabel={state.vctTarget}
            previewText={state.vctCellBuf || fmtNum(v[state.vctIdx] ?? 0)}
          />
        );
      }
      case 'VCT_RESULT':
        return (
          <LcdGrid
            headers={['VctAns']}
            rows={state.vctResult.map((val, i) => ({ idx: String(i + 1), cells: [fmtNum(val)] }))}
            selectedRow={state.vctIdx}
            selectedCol={0}
            previewLabel="VctAns"
            previewText={fmtNum(state.vctResult[state.vctIdx] ?? 0)}
          />
        );
      case 'TABLE_START':
        return <LcdPrompt title="Start?" inputText={state.promptInput} footer="Enter start X" />;
      case 'TABLE_END':
        return <LcdPrompt title="End?" inputText={state.promptInput} footer="Enter end X" />;
      case 'TABLE_STEP':
        return <LcdPrompt title="Step?" inputText={state.promptInput} footer="Enter step (max 30 rows)" />;
      case 'TABLE_GRID': {
        const rows = state.tableRows.map((r, i) => ({
          idx: String(i + 1),
          cells: [fmtNum(r.x), r.fx === null ? 'ERROR' : fmtNum(r.fx)],
        }));
        const curFx = state.tableRows[state.tableRowIdx]?.fx;
        return (
          <LcdGrid
            headers={['X', 'f(X)']}
            rows={rows}
            selectedRow={state.tableRowIdx}
            selectedCol={1}
            previewLabel={`X=${fmtNum(state.tableRows[state.tableRowIdx]?.x ?? 0)}`}
            previewText={curFx === null || curFx === undefined ? 'ERROR' : fmtNum(curFx)}
          />
        );
      }
      case 'CALC_PROMPT': {
        const vName = state.calcVarsQueue[state.calcVarIdx] ?? 'X';
        return <LcdPrompt title={`${vName}?`} inputText={state.promptInput} footer="[=]:OK  [AC]:Cancel" />;
      }
      case 'SOLVE_PROMPT': {
        const vName = state.calcVarsQueue[state.calcVarIdx] ?? 'X';
        return (
          <LcdPrompt
            title={vName === 'X' ? 'Solve for X' : `${vName}?`}
            inputText={state.promptInput}
            footer="[=]:Solve  [AC]:Cancel"
          />
        );
      }
      case 'SOLVE_RESULT':
        return (
          <div className="lcd-menu" style={{ justifyContent: 'space-between' }}>
            <div style={{ fontSize: '18px', fontWeight: 600 }}>
              X = {state.solveResult?.x ?? ''}
            </div>
            <div style={{ fontSize: '12px', textAlign: 'right' }}>
              L−R = {state.solveResult?.lr ?? '0'}
            </div>
            <div style={{ fontSize: '9px', opacity: 0.78 }}>[=]/[AC]:Done</div>
          </div>
        );
      case 'ERROR':
        return (
          <LcdErrorScreen
            code={state.error?.code ?? 'Math ERROR'}
            onCancel={() => handlePress('AC')}
            onGoto={() => handlePress('LEFT')}
          />
        );
      default:
        return (
          <>
            <MathRenderer
              root={state.expr}
              cursor={state.hasResult ? null : state.cursor}
              overwrite={state.overwrite}
              lineIO={state.setup.ioMode === 'LINE_IO'}
              readOnly={state.hasResult}
            />
            <div className="lcd-result-area">
              {state.resultPrefix && (
                <span className="lcd-result-prefix">{state.resultPrefix}</span>
              )}
              {state.resultAst && state.setup.ioMode === 'MATH_O' ? (
                <div className="lcd-result-math">
                  <MathRenderer root={state.resultAst} readOnly />
                </div>
              ) : (
                <span>{state.resultText}</span>
              )}
            </div>
          </>
        );
    }
  };

  return (
    <div className={`studio-desk ${lightDesk ? 'studio-desk--light' : ''}`}>
      <UtilityBar
        soundEnabled={soundEnabled}
        lightDesk={lightDesk}
        onCopyResult={handleCopy}
        onToggleSound={handleToggleSound}
        onToggleDesk={() => setLightDesk((v) => !v)}
        onLoadDemo={() => dispatch({ type: 'LOAD_DEMO' })}
        onHelpOpenChange={setHelpOpen}
        constantsRef={constantsRef}
        conversionsRef={conversionsRef}
      />
      <CalculatorChassis
        pressedKey={pressedKey}
        shiftArmed={state.shiftArmed}
        alphaArmed={state.alphaArmed}
        isBaseN={state.mode === 'BASE-N'}
        onPress={handlePress}
        onSolarCoverChange={setSolarCovered}
        lcd={
          <LcdScreen
            contrast={state.setup.contrast}
            isPoweredOff={state.poweredOff}
            isPoweringOff={state.poweringOff}
            solarCovered={solarCovered}
            spokenText={`${serializeToSpoken(state.expr)} ${state.resultText ? `equals ${state.resultText}` : ''}`}
            status={{
              shift: state.shiftArmed,
              alpha: state.alphaArmed,
              memory: memNonZero,
              sto: state.stoArmed,
              rcl: state.rclArmed,
              stat: state.mode === 'STAT',
              cmplx: state.mode === 'CMPLX',
              mat: state.mode === 'MATRIX',
              vct: state.mode === 'VECTOR',
              angleUnit: state.setup.angleUnit === 'RAD' ? 'R' : state.setup.angleUnit === 'GRA' ? 'G' : 'D',
              fix: state.setup.displayFormat === 'FIX',
              sci: state.setup.displayFormat === 'SCI',
              math: state.setup.ioMode === 'MATH_O' || state.setup.ioMode === 'LINE_O',
              canScrollUp,
              canScrollDown,
              disp: state.pendingStatements.length > 0,
              baseLabel: state.mode === 'BASE-N' ? radixLabel(state.baseRadix) : undefined,
            }}
          >
            {renderLcdContent()}
          </LcdScreen>
        }
      />
    </div>
  );
}
