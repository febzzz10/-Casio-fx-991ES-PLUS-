import type { KeyId } from '../data/keymap';

/** Crisp inline SVG glyphs for hardware keycaps matching Casio fx-991ES PLUS 2nd Edition. */
export function renderKeyCapGlyph(id: KeyId, fallback: string) {
  switch (id) {
    case 'INTEGRAL':
      return (
        <svg viewBox="0 0 36 18" width="29" height="15" aria-hidden="true">
          <path
            d="M11.5 2.5 C9.8 2.5 9.2 4 9.2 6 L9.2 12 C9.2 14.3 8.5 15.6 6.8 15.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <rect x="12.2" y="1.5" width="4.2" height="4.8" fill="currentColor" opacity="0.92" />
          <rect x="10.2" y="12.2" width="4.2" height="4.4" fill="none" stroke="currentColor" strokeWidth="1" />
          <rect x="17.6" y="6.8" width="6.2" height="6.8" fill="currentColor" opacity="0.95" />
          <rect x="25.5" y="10.4" width="3.5" height="2" fill="currentColor" opacity="0.9" />
        </svg>
      );
    case 'RECIP':
      return (
        <svg viewBox="0 0 28 16" width="22" height="13" aria-hidden="true">
          <text x="5" y="13" fill="currentColor" fontSize="12" fontStyle="italic" fontFamily="'STIX Two Text', serif">
            x
          </text>
          <text x="12.5" y="7.5" fill="currentColor" fontSize="8" fontFamily="'Inter', sans-serif" fontWeight="600">
            −1
          </text>
        </svg>
      );
    case 'LOG_BASE':
      return (
        <svg viewBox="0 0 38 16" width="31" height="13" aria-hidden="true">
          <text x="2" y="12" fill="currentColor" fontSize="10.5" fontFamily="'Inter', sans-serif" fontWeight="600">
            log
          </text>
          <rect x="19" y="8.2" width="4.4" height="5.2" fill="currentColor" />
          <rect x="26" y="3.5" width="6.5" height="9" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case 'FRAC':
      return (
        <svg viewBox="0 0 22 18" width="18" height="15" aria-hidden="true">
          <rect x="7.5" y="1.4" width="7" height="5.8" fill="currentColor" />
          <line x1="4.5" y1="9" x2="17.5" y2="9" stroke="currentColor" strokeWidth="1.5" />
          <rect x="7.5" y="11" width="7" height="5.8" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case 'SQRT':
      return (
        <svg viewBox="0 0 28 16" width="22" height="13" aria-hidden="true">
          <path
            d="M3.5 9.5 L6.2 9.5 L8.6 13.8 L12.4 2.8 L24 2.8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="14.2" y="5.2" width="7.2" height="7.8" fill="currentColor" />
        </svg>
      );
    case 'SQR':
      return (
        <svg viewBox="0 0 24 16" width="19" height="13" aria-hidden="true">
          <text x="5" y="13" fill="currentColor" fontSize="12.5" fontStyle="italic" fontFamily="'STIX Two Text', serif">
            x
          </text>
          <text x="12.5" y="7.5" fill="currentColor" fontSize="8" fontFamily="'Inter', sans-serif" fontWeight="700">
            2
          </text>
        </svg>
      );
    case 'POW':
      return (
        <svg viewBox="0 0 26 16" width="20" height="13" aria-hidden="true">
          <text x="4.5" y="13" fill="currentColor" fontSize="12.5" fontStyle="italic" fontFamily="'STIX Two Text', serif">
            x
          </text>
          <rect x="13" y="2.2" width="6.2" height="6.8" fill="currentColor" />
        </svg>
      );
    case 'DMS':
      return (
        <svg viewBox="0 0 32 16" width="26" height="13" aria-hidden="true">
          <circle cx="5.5" cy="8.5" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <text x="10.5" y="11" fill="currentColor" fontSize="12" fontWeight="700" fontFamily="'Inter', sans-serif">
            ,
          </text>
          <text x="16" y="11" fill="currentColor" fontSize="12" fontWeight="700" fontFamily="'Inter', sans-serif">
            ,,
          </text>
          <text x="23.5" y="11" fill="currentColor" fontSize="12" fontWeight="700" fontFamily="'Inter', sans-serif">
            ,,
          </text>
        </svg>
      );
    case 'SD':
      return (
        <svg viewBox="0 0 36 16" width="30" height="13" aria-hidden="true">
          <text x="2.5" y="12.5" fill="currentColor" fontSize="11.5" fontWeight="700" fontFamily="'Inter', sans-serif">
            S
          </text>
          <path
            d="M12.5 8 L22.5 8 M15.2 5.4 L12.2 8 L15.2 10.6 M19.8 5.4 L22.8 8 L19.8 10.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="25" y="12.5" fill="currentColor" fontSize="11.5" fontWeight="700" fontFamily="'Inter', sans-serif">
            D
          </text>
        </svg>
      );
    case 'EXP10':
      return (
        <svg viewBox="0 0 46 20" width="40" height="17" aria-hidden="true">
          <text x="2" y="15.5" fill="currentColor" fontSize="14.5" fontWeight="600" fontFamily="'Inter', sans-serif">
            ×10
          </text>
          <text x="31.5" y="9" fill="currentColor" fontSize="10.5" fontStyle="italic" fontFamily="'STIX Two Text', serif">
            x
          </text>
        </svg>
      );
    case 'DOT':
      return <span style={{ fontSize: '26px', lineHeight: 0.5, transform: 'translateY(-1px)' }}>•</span>;
    case 'NEG':
      return <span style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '-0.02em' }}>(−)</span>;
    case 'UP':
      return (
        <svg viewBox="0 0 10 7" width="8" height="6" aria-hidden="true">
          <path d="M5 0.6 L9 6 L1 6 Z" fill="currentColor" />
        </svg>
      );
    case 'DOWN':
      return (
        <svg viewBox="0 0 10 7" width="8" height="6" aria-hidden="true">
          <path d="M5 6.4 L9 1 L1 1 Z" fill="currentColor" />
        </svg>
      );
    case 'LEFT':
      return (
        <svg viewBox="0 0 7 10" width="6" height="8" aria-hidden="true">
          <path d="M0.6 5 L6 1 L6 9 Z" fill="currentColor" />
        </svg>
      );
    case 'RIGHT':
      return (
        <svg viewBox="0 0 7 10" width="6" height="8" aria-hidden="true">
          <path d="M6.4 5 L1 1 L1 9 Z" fill="currentColor" />
        </svg>
      );
    default:
      return <span>{fallback}</span>;
  }
}

/** Crisp miniature legend SVGs printed directly on the chassis above keycaps. */
export function renderShiftLegend(text: string, bracketed?: boolean) {
  if (bracketed) {
    return <span className="legend-bracket">{text}</span>;
  }
  switch (text) {
    case 'd/dx':
      return (
        <svg viewBox="0 0 26 12" width="21" height="10" aria-hidden="true">
          <text x="1" y="6" fill="currentColor" fontSize="6.5" fontFamily="'Inter', sans-serif" fontWeight="700">
            d
          </text>
          <line x1="0" y1="7" x2="8" y2="7" stroke="currentColor" strokeWidth="0.8" />
          <text x="0" y="12" fill="currentColor" fontSize="5.8" fontFamily="'Inter', sans-serif" fontWeight="700">
            dx
          </text>
          <rect x="10.5" y="2.5" width="4.5" height="6.5" fill="currentColor" />
        </svg>
      );
    case '□ □/□':
      return (
        <svg viewBox="0 0 22 12" width="18" height="10" aria-hidden="true">
          <rect x="1" y="2.5" width="4.2" height="7" fill="currentColor" />
          <rect x="8.5" y="0.5" width="4.2" height="4.5" fill="currentColor" />
          <line x1="7" y1="6" x2="14.5" y2="6" stroke="currentColor" strokeWidth="0.9" />
          <rect x="8.5" y="7" width="4.2" height="4.5" fill="currentColor" />
        </svg>
      );
    case 'a b/c⇔d/c':
      return <span style={{ fontSize: '6.3px', letterSpacing: '-0.04em' }}>a b/c⇔d/c</span>;
    default:
      return <span>{text}</span>;
  }
}
