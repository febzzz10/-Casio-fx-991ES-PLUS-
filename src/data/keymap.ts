export type KeyId =
  // Upper control row (4)
  | 'SHIFT'
  | 'ALPHA'
  | 'MODE'
  | 'ON'
  // 4-button split metallic D-pad (4)
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  // Scientific Row 1 flanking D-pad (4)
  | 'CALC'
  | 'INTEGRAL'
  | 'RECIP'
  | 'LOG_BASE'
  // Scientific Row 2 (6)
  | 'FRAC'
  | 'SQRT'
  | 'SQR'
  | 'POW'
  | 'LOG'
  | 'LN'
  // Scientific Row 3 (6)
  | 'NEG'
  | 'DMS'
  | 'HYP'
  | 'SIN'
  | 'COS'
  | 'TAN'
  // Scientific Row 4 (6)
  | 'RCL'
  | 'ENG'
  | 'LPAREN'
  | 'RPAREN'
  | 'SD'
  | 'MPLUS'
  // Main Keypad Row 5 (5)
  | 'N7'
  | 'N8'
  | 'N9'
  | 'DEL'
  | 'AC'
  // Main Keypad Row 6 (5)
  | 'N4'
  | 'N5'
  | 'N6'
  | 'MUL'
  | 'DIV'
  // Main Keypad Row 7 (5)
  | 'N1'
  | 'N2'
  | 'N3'
  | 'ADD'
  | 'SUB'
  // Main Keypad Row 8 (5)
  | 'N0'
  | 'DOT'
  | 'EXP10'
  | 'ANS'
  | 'EQUALS';

export type KeyVariant = 'metallic' | 'dpad' | 'sci' | 'num' | 'op' | 'word' | 'green';

export interface KeyDef {
  id: KeyId;
  primary: string;
  shift?: string;
  alpha?: string;
  baseN?: string;
  bracketShift?: boolean;
  shiftWithPrimary?: boolean; // MODE + SETUP side-by-side
  ariaLabel: string;
  variant: KeyVariant;
  shortcuts?: string[];
}

export const CONTROL_LEFT_KEYS: KeyDef[] = [
  {
    id: 'SHIFT',
    primary: '',
    shift: 'SHIFT',
    ariaLabel: 'Shift modifier',
    variant: 'metallic',
    shortcuts: ['Shift'],
  },
  {
    id: 'ALPHA',
    primary: '',
    alpha: 'ALPHA',
    ariaLabel: 'Alpha modifier',
    variant: 'metallic',
    shortcuts: ['Alt'],
  },
];

export const CONTROL_RIGHT_KEYS: KeyDef[] = [
  {
    id: 'MODE',
    primary: 'MODE',
    shift: 'SETUP',
    shiftWithPrimary: true,
    ariaLabel: 'Mode, Shift Setup',
    variant: 'metallic',
    shortcuts: ['m'],
  },
  {
    id: 'ON',
    primary: 'ON',
    ariaLabel: 'Power On or Clear screen',
    variant: 'metallic',
  },
];

export const DPAD_KEYS: KeyDef[] = [
  { id: 'UP', primary: '▲', ariaLabel: 'Cursor Up or History Previous', variant: 'dpad', shortcuts: ['ArrowUp'] },
  { id: 'DOWN', primary: '▼', ariaLabel: 'Cursor Down or History Next', variant: 'dpad', shortcuts: ['ArrowDown'] },
  { id: 'LEFT', primary: '◀', ariaLabel: 'Cursor Left', variant: 'dpad', shortcuts: ['ArrowLeft'] },
  { id: 'RIGHT', primary: '▶', ariaLabel: 'Cursor Right', variant: 'dpad', shortcuts: ['ArrowRight'] },
];

export const SCI_R1_LEFT_KEYS: KeyDef[] = [
  {
    id: 'CALC',
    primary: 'CALC',
    shift: 'SOLVE',
    alpha: '=',
    ariaLabel: 'Calc, Shift Solve, Alpha Equals',
    variant: 'sci',
  },
  {
    id: 'INTEGRAL',
    primary: '∫□',
    shift: 'd/dx',
    alpha: ':',
    ariaLabel: 'Integral, Shift Derivative, Alpha Colon',
    variant: 'sci',
  },
];

export const SCI_R1_RIGHT_KEYS: KeyDef[] = [
  {
    id: 'RECIP',
    primary: 'x⁻¹',
    shift: 'x!',
    ariaLabel: 'Reciprocal, Shift Factorial',
    variant: 'sci',
    shortcuts: ['!'],
  },
  {
    id: 'LOG_BASE',
    primary: 'log□',
    shift: 'Σ',
    ariaLabel: 'Log base, Shift Summation',
    variant: 'sci',
  },
];

export const SCI_GRID_KEYS: KeyDef[] = [
  // Row 2
  {
    id: 'FRAC',
    primary: '□/□',
    shift: '□ □/□',
    ariaLabel: 'Fraction, Shift Mixed Fraction',
    variant: 'sci',
  },
  {
    id: 'SQRT',
    primary: '√□',
    shift: '³√□',
    ariaLabel: 'Square root, Shift Cube root',
    variant: 'sci',
    shortcuts: ['r'],
  },
  {
    id: 'SQR',
    primary: 'x²',
    shift: 'x³',
    baseN: 'DEC',
    ariaLabel: 'Square, Shift Cube, Base-N Decimal',
    variant: 'sci',
  },
  {
    id: 'POW',
    primary: 'x^□',
    shift: 'ⁿ√□',
    baseN: 'HEX',
    ariaLabel: 'Power, Shift Nth root, Base-N Hexadecimal',
    variant: 'sci',
    shortcuts: ['^'],
  },
  {
    id: 'LOG',
    primary: 'log',
    shift: '10^□',
    baseN: 'BIN',
    ariaLabel: 'Logarithm base 10, Shift 10 to the x, Base-N Binary',
    variant: 'sci',
  },
  {
    id: 'LN',
    primary: 'ln',
    shift: 'e^□',
    baseN: 'OCT',
    ariaLabel: 'Natural logarithm, Shift e to the x, Base-N Octal',
    variant: 'sci',
    shortcuts: ['l'],
  },
  // Row 3
  {
    id: 'NEG',
    primary: '(−)',
    shift: '∠',
    alpha: 'A',
    ariaLabel: 'Negation, Shift Angle, Alpha A',
    variant: 'sci',
  },
  {
    id: 'DMS',
    primary: '°\'″',
    shift: '←',
    alpha: 'B',
    ariaLabel: 'Degrees Minutes Seconds, Shift Back, Alpha B',
    variant: 'sci',
  },
  {
    id: 'HYP',
    primary: 'hyp',
    shift: 'Abs',
    alpha: 'C',
    ariaLabel: 'Hyperbolic, Shift Absolute value, Alpha C',
    variant: 'sci',
  },
  {
    id: 'SIN',
    primary: 'sin',
    shift: 'sin⁻¹',
    alpha: 'D',
    ariaLabel: 'Sine, Shift Inverse Sine, Alpha D',
    variant: 'sci',
    shortcuts: ['s'],
  },
  {
    id: 'COS',
    primary: 'cos',
    shift: 'cos⁻¹',
    alpha: 'E',
    ariaLabel: 'Cosine, Shift Inverse Cosine, Alpha E',
    variant: 'sci',
    shortcuts: ['c'],
  },
  {
    id: 'TAN',
    primary: 'tan',
    shift: 'tan⁻¹',
    alpha: 'F',
    ariaLabel: 'Tangent, Shift Inverse Tangent, Alpha F',
    variant: 'sci',
    shortcuts: ['t'],
  },
  // Row 4
  {
    id: 'RCL',
    primary: 'RCL',
    shift: 'STO',
    ariaLabel: 'Recall, Shift Store',
    variant: 'sci',
  },
  {
    id: 'ENG',
    primary: 'ENG',
    shift: '←',
    alpha: 'i',
    ariaLabel: 'Engineering notation, Shift Left, Alpha i',
    variant: 'sci',
  },
  {
    id: 'LPAREN',
    primary: '(',
    shift: '%',
    ariaLabel: 'Left parenthesis, Shift Percent',
    variant: 'sci',
    shortcuts: ['('],
  },
  {
    id: 'RPAREN',
    primary: ')',
    shift: ',',
    alpha: 'X',
    ariaLabel: 'Right parenthesis, Shift Comma, Alpha X',
    variant: 'sci',
    shortcuts: [')', ','],
  },
  {
    id: 'SD',
    primary: 'S⇔D',
    shift: 'a b/c⇔d/c',
    alpha: 'Y',
    ariaLabel: 'Standard to Decimal toggle, Shift Mixed to Improper fraction, Alpha Y',
    variant: 'sci',
    shortcuts: ['d'],
  },
  {
    id: 'MPLUS',
    primary: 'M+',
    shift: 'M−',
    alpha: 'M',
    ariaLabel: 'Memory Plus, Shift Memory Minus, Alpha M',
    variant: 'sci',
  },
];

export const MAIN_GRID_KEYS: KeyDef[] = [
  // Row 5
  { id: 'N7', primary: '7', shift: 'CONST', ariaLabel: '7, Shift Constants', variant: 'num', shortcuts: ['7'] },
  { id: 'N8', primary: '8', shift: 'CONV', ariaLabel: '8, Shift Conversions', variant: 'num', shortcuts: ['8'] },
  { id: 'N9', primary: '9', shift: 'CLR', ariaLabel: '9, Shift Clear', variant: 'num', shortcuts: ['9'] },
  { id: 'DEL', primary: 'DEL', shift: 'INS', ariaLabel: 'Delete, Shift Insert mode', variant: 'green', shortcuts: ['Backspace', 'Delete'] },
  { id: 'AC', primary: 'AC', shift: 'OFF', ariaLabel: 'All Clear, Shift Power Off', variant: 'green', shortcuts: ['Escape'] },
  // Row 6
  { id: 'N4', primary: '4', shift: 'MATRIX', bracketShift: true, ariaLabel: '4, Shift Matrix menu', variant: 'num', shortcuts: ['4'] },
  { id: 'N5', primary: '5', shift: 'VECTOR', bracketShift: true, ariaLabel: '5, Shift Vector menu', variant: 'num', shortcuts: ['5'] },
  { id: 'N6', primary: '6', ariaLabel: '6', variant: 'num', shortcuts: ['6'] },
  { id: 'MUL', primary: '×', shift: 'nPr', ariaLabel: 'Multiply, Shift Permutation nPr', variant: 'op', shortcuts: ['*'] },
  { id: 'DIV', primary: '÷', shift: 'nCr', ariaLabel: 'Divide, Shift Combination nCr', variant: 'op', shortcuts: ['/'] },
  // Row 7
  { id: 'N1', primary: '1', shift: 'STAT', bracketShift: true, ariaLabel: '1, Shift Statistics menu', variant: 'num', shortcuts: ['1'] },
  { id: 'N2', primary: '2', shift: 'CMPLX', bracketShift: true, ariaLabel: '2, Shift Complex menu', variant: 'num', shortcuts: ['2'] },
  { id: 'N3', primary: '3', shift: 'BASE', bracketShift: true, ariaLabel: '3, Shift Base-N menu', variant: 'num', shortcuts: ['3'] },
  { id: 'ADD', primary: '+', shift: 'Pol', ariaLabel: 'Plus, Shift Polar conversion', variant: 'op', shortcuts: ['+'] },
  { id: 'SUB', primary: '−', shift: 'Rec', ariaLabel: 'Minus, Shift Rectangular conversion', variant: 'op', shortcuts: ['-'] },
  // Row 8
  { id: 'N0', primary: '0', shift: 'Rnd', ariaLabel: '0, Shift Round', variant: 'num', shortcuts: ['0'] },
  { id: 'DOT', primary: '·', shift: 'Ran#', alpha: 'RanInt', ariaLabel: 'Decimal point, Shift Random, Alpha Random Integer', variant: 'num', shortcuts: ['.'] },
  { id: 'EXP10', primary: '×10ˣ', shift: 'π', alpha: 'e', ariaLabel: 'Times 10 to the x, Shift Pi, Alpha e', variant: 'word', shortcuts: ['p'] },
  { id: 'ANS', primary: 'Ans', shift: 'DRG▸', ariaLabel: 'Answer, Shift Angle Unit menu', variant: 'word' },
  { id: 'EQUALS', primary: '=', shift: '≈', ariaLabel: 'Equals, Shift Approximate Decimal', variant: 'op', shortcuts: ['Enter', '='] },
];

export const ALL_KEY_DEFS: KeyDef[] = [
  ...CONTROL_LEFT_KEYS,
  ...CONTROL_RIGHT_KEYS,
  ...DPAD_KEYS,
  ...SCI_R1_LEFT_KEYS,
  ...SCI_R1_RIGHT_KEYS,
  ...SCI_GRID_KEYS,
  ...MAIN_GRID_KEYS,
];

export const ALL_KEY_IDS: KeyId[] = ALL_KEY_DEFS.map((k) => k.id);

export const KEY_DEF_MAP: Record<KeyId, KeyDef> = Object.fromEntries(
  ALL_KEY_DEFS.map((k) => [k.id, k])
) as Record<KeyId, KeyDef>;

export const KEYBOARD_SHORTCUTS: Array<{ keys: string; desc: string }> = [
  { keys: '0 – 9  .', desc: 'Digits & decimal point' },
  { keys: '+  −  *  /', desc: 'Add, subtract, multiply, divide' },
  { keys: 'Enter / =', desc: 'Evaluate expression (=)' },
  { keys: 'Backspace / Delete', desc: 'DEL backward / unwrap template' },
  { keys: 'Escape', desc: 'AC (All Clear / Cancel)' },
  { keys: 'Arrow Keys', desc: '4-way D-pad & replay history' },
  { keys: '(  )  ,  ^  !', desc: 'Parens, comma, power, factorial' },
  { keys: 's  c  t  l  r  p', desc: 'sin, cos, tan, ln, √, π' },
  { keys: 'd  m', desc: 'S⇔D toggle, MODE menu' },
  { keys: 'Shift (tap)', desc: 'Arm SHIFT modifier' },
  { keys: 'Alt (tap)', desc: 'Arm ALPHA modifier' },
];
