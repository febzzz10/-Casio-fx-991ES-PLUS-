import type { Slot } from '../ast/types';
import { evaluateSlot, type EvalContext } from '../core/evaluator';
import { CalcDecimal } from '../core/precision';
import { CalcError } from '../errors';

export interface TableRow {
  x: number;
  fx: number | null; // null if f(X) threw Math ERROR at this X
}

export const MAX_TABLE_ROWS = 30;

/** Generate f(X) values from Start to End in increments of Step (max 30 rows, else Insufficient MEM). */
export function generateTable(
  exprSlot: Slot,
  start: number,
  end: number,
  step: number,
  ctx: EvalContext
): TableRow[] {
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(step)) {
    throw new CalcError('Math ERROR', 'Non-finite table bound');
  }
  if (step === 0) {
    throw new CalcError('Math ERROR', 'Step cannot be zero');
  }
  if ((end > start && step < 0) || (end < start && step > 0)) {
    throw new CalcError('Math ERROR', 'Invalid step direction');
  }

  const count = Math.floor(Math.abs((end - start) / step) + 1e-12) + 1;
  if (count > MAX_TABLE_ROWS) {
    throw new CalcError('Insufficient MEM', `Table exceeds ${MAX_TABLE_ROWS} rows`);
  }

  const rows: TableRow[] = [];
  for (let i = 0; i < count; i++) {
    const xRaw = start + i * step;
    const x = Math.abs(xRaw) < 1e-13 ? 0 : Number(xRaw.toPrecision(12));
    try {
      const res = evaluateSlot(exprSlot, {
        ...ctx,
        vars: { ...ctx.vars, X: new CalcDecimal(x) },
      });
      rows.push({ x, fx: res.decimal.toNumber() });
    } catch {
      rows.push({ x, fx: null });
    }
  }
  return rows;
}
