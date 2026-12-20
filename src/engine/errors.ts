export type CalcErrorCode =
  | 'Math ERROR'
  | 'Syntax ERROR'
  | 'Stack ERROR'
  | 'Dimension ERROR'
  | "Can't Solve"
  | 'Insufficient MEM'
  | 'Time Out';

export class CalcError extends Error {
  public readonly code: CalcErrorCode;
  public readonly nodeId?: string;

  constructor(code: CalcErrorCode, message?: string, nodeId?: string) {
    super(message ?? code);
    this.name = 'CalcError';
    this.code = code;
    this.nodeId = nodeId;
  }
}

export function isCalcError(err: unknown): err is CalcError {
  return err instanceof CalcError;
}
