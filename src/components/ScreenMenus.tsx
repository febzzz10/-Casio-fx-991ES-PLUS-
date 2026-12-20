export interface MenuOption {
  num: string;
  label: string;
  onSelect: () => void;
}

interface LcdMenuProps {
  title?: string;
  options: MenuOption[];
  columns?: 1 | 2;
}

/** Native monochrome dot-matrix numbered menu rendered strictly inside the LCD. */
export function LcdMenu({ title, options, columns = 2 }: LcdMenuProps) {
  return (
    <div className="lcd-menu" role="menu" aria-label={title ?? 'Calculator menu'}>
      {title && <div className="lcd-menu-title">{title}</div>}
      <div
        className="lcd-menu-grid"
        style={columns === 1 ? { gridTemplateColumns: '1fr' } : undefined}
      >
        {options.map((opt) => (
          <div
            key={opt.num + opt.label}
            className="lcd-menu-item"
            role="menuitem"
            onClick={opt.onSelect}
          >
            {opt.num}:{opt.label}
          </div>
        ))}
      </div>
    </div>
  );
}

interface LcdPromptProps {
  title: string;
  subtitle?: string;
  inputText: string;
  footer?: string;
}

/** Native LCD numeric prompt (CONST 01–40, CONV 01–40, CALC X?, SOLVE Solve for X, TABLE Start/End/Step). */
export function LcdPrompt({ title, subtitle, inputText, footer }: LcdPromptProps) {
  return (
    <div className="lcd-menu" style={{ justifyContent: 'space-between' }}>
      <div>
        <div className="lcd-prompt-line">{title}</div>
        {subtitle && <div style={{ fontSize: '9.5px', opacity: 0.85 }}>{subtitle}</div>}
      </div>
      <div
        style={{
          fontSize: '20px',
          fontWeight: 600,
          textAlign: 'right',
          paddingRight: '2px',
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
        }}
      >
        <span>{inputText}</span>
        <span className="math-cursor" />
      </div>
      {footer && <div style={{ fontSize: '9px', opacity: 0.78 }}>{footer}</div>}
    </div>
  );
}

interface LcdErrorScreenProps {
  code: string;
  onCancel?: () => void;
  onGoto?: () => void;
}

export function LcdErrorScreen({ code, onCancel, onGoto }: LcdErrorScreenProps) {
  return (
    <div className="lcd-error" role="alert">
      <div className="lcd-error-title">{code}</div>
      <div className="lcd-error-row" onClick={onCancel} style={{ cursor: onCancel ? 'pointer' : undefined }}>
        <span className="lcd-error-key">[AC]</span>
        <span>:Cancel</span>
      </div>
      <div className="lcd-error-row" onClick={onGoto} style={{ cursor: onGoto ? 'pointer' : undefined }}>
        <span className="lcd-error-key">[◀][▶]</span>
        <span>:Goto</span>
      </div>
    </div>
  );
}

interface LcdContrastScreenProps {
  contrast: number; // 0..16
}

export function LcdContrastScreen({ contrast }: LcdContrastScreenProps) {
  return (
    <div className="lcd-menu" style={{ justifyContent: 'center' }}>
      <div className="lcd-prompt-line" style={{ textAlign: 'center' }}>
        CONTRAST
      </div>
      <div className="lcd-contrast-bar">
        <span>LIGHT</span>
        <div className="lcd-contrast-track">
          {Array.from({ length: 16 }, (_, i) => (
            <div
              key={i}
              className={`lcd-contrast-block ${i < contrast ? 'is-filled' : ''}`}
            />
          ))}
        </div>
        <span>DARK</span>
      </div>
      <div style={{ fontSize: '9px', textAlign: 'center', marginTop: '8px', opacity: 0.85 }}>
        [◀][▶]:Adjust  [=]:OK
      </div>
    </div>
  );
}

interface LcdConfirmScreenProps {
  title: string;
}

export function LcdConfirmScreen({ title }: LcdConfirmScreenProps) {
  return (
    <div className="lcd-error">
      <div className="lcd-error-title" style={{ marginBottom: '10px' }}>
        {title}
      </div>
      <div className="lcd-error-row">
        <span className="lcd-error-key">[=]</span>
        <span>:Yes</span>
      </div>
      <div className="lcd-error-row">
        <span className="lcd-error-key">[AC]</span>
        <span>:Cancel</span>
      </div>
    </div>
  );
}

interface LcdGridProps {
  headers: string[];
  rows: Array<{ idx: string; cells: string[] }>;
  selectedRow: number;
  selectedCol: number;
  previewText: string;
  previewLabel?: string;
}

/** Native monochrome spreadsheet / matrix / vector / table grid (max 3 visible rows, no browser scrollbars). */
export function LcdGrid({
  headers,
  rows,
  selectedRow,
  selectedCol,
  previewText,
  previewLabel,
}: LcdGridProps) {
  const windowSize = 3;
  const startIdx = Math.max(0, Math.min(rows.length - windowSize, selectedRow - 1));
  const visible = rows.slice(startIdx, startIdx + windowSize);

  return (
    <div className="lcd-table-wrap">
      <table className="lcd-table">
        <thead>
          <tr>
            <th style={{ width: '24px' }} />
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((row, offset) => {
            const absR = startIdx + offset;
            return (
              <tr key={row.idx + absR}>
                <td className="lcd-cell-idx">{row.idx}</td>
                {row.cells.map((cell, cIdx) => {
                  const isSel = absR === selectedRow && cIdx === selectedCol;
                  return (
                    <td key={cIdx} className={isSel ? 'is-selected' : undefined}>
                      {cell}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="lcd-table-preview">
        <span style={{ fontSize: '9.5px', opacity: 0.8 }}>{previewLabel ?? ''}</span>
        <span>{previewText}</span>
      </div>
    </div>
  );
}
