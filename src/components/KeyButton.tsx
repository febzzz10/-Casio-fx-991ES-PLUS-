import type { KeyDef, KeyId } from '../data/keymap';
import { renderKeyCapGlyph, renderShiftLegend } from './KeyGlyphs';

interface KeyButtonProps {
  def: KeyDef;
  isPressed: boolean;
  isArmed?: boolean;
  isMainGrid?: boolean;
  onPress: (id: KeyId) => void;
}

export function KeyButton({ def, isPressed, isArmed, isMainGrid, onPress }: KeyButtonProps) {
  const isMetallic = def.variant === 'metallic';
  const variantClass =
    def.variant === 'metallic'
      ? 'key-btn--metallic'
      : def.variant === 'sci'
        ? 'key-btn--sci'
        : def.variant === 'green'
          ? 'key-btn--green'
          : def.variant === 'op'
            ? 'key-btn--num key-btn--op'
            : def.variant === 'word'
              ? 'key-btn--num key-btn--word'
              : 'key-btn--num';

  const hasSplit =
    Boolean(def.shift && def.alpha) ||
    Boolean(def.shift && def.baseN) ||
    Boolean(def.shiftWithPrimary);

  return (
    <div className="key-cell">
      <div
        className={`key-legends ${hasSplit ? 'key-legends--split' : 'key-legends--single'} ${
          isMainGrid ? 'key-legends--main' : ''
        }`}
        aria-hidden="true"
      >
        {def.shiftWithPrimary ? (
          <>
            <span className="legend-primary">{def.primary}</span>
            <span className="legend-shift">{def.shift}</span>
          </>
        ) : def.id === 'ON' ? (
          <span className="legend-primary">{def.primary}</span>
        ) : (
          <>
            {def.shift && (
              <span className="legend-shift">{renderShiftLegend(def.shift, def.bracketShift)}</span>
            )}
            {def.baseN && <span className="legend-basen">{def.baseN}</span>}
            {def.alpha && <span className="legend-alpha">{def.alpha}</span>}
          </>
        )}
      </div>
      <button
        type="button"
        data-key-id={def.id}
        aria-label={def.ariaLabel}
        className={`key-btn ${variantClass} ${isPressed ? 'is-pressed' : ''} ${
          isArmed ? 'is-armed' : ''
        }`}
        onPointerDown={(e) => {
          // Keep focus clean on pointer clicks while still triggering instant press
          e.preventDefault();
          onPress(def.id);
        }}
        onClick={(e) => {
          // Support keyboard activation (Enter/Space on focused button)
          if (e.detail === 0) {
            onPress(def.id);
          }
        }}
      >
        {isMetallic ? null : renderKeyCapGlyph(def.id, def.primary)}
      </button>
    </div>
  );
}
