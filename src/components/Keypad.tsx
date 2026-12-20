import {
  CONTROL_LEFT_KEYS,
  CONTROL_RIGHT_KEYS,
  DPAD_KEYS,
  MAIN_GRID_KEYS,
  SCI_GRID_KEYS,
  SCI_R1_LEFT_KEYS,
  SCI_R1_RIGHT_KEYS,
  type KeyId,
} from '../data/keymap';
import { KeyButton } from './KeyButton';
import { renderKeyCapGlyph } from './KeyGlyphs';

interface KeypadProps {
  pressedKey: KeyId | null;
  shiftArmed: boolean;
  alphaArmed: boolean;
  isBaseN: boolean;
  onPress: (id: KeyId) => void;
}

export function Keypad({ pressedKey, shiftArmed, alphaArmed, isBaseN, onPress }: KeypadProps) {
  const wrapperClass = [
    shiftArmed ? 'shift-armed' : '',
    alphaArmed ? 'alpha-armed' : '',
    isBaseN ? 'basen-active' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={wrapperClass}>
      {/* Upper Control Row + 2nd Edition 4-Button Split Metallic D-Pad + Sci Row 1 */}
      <div className="calc-controls">
        <div className="calc-ctrl-left">
          {CONTROL_LEFT_KEYS.map((def) => (
            <KeyButton
              key={def.id}
              def={def}
              isPressed={pressedKey === def.id}
              isArmed={(def.id === 'SHIFT' && shiftArmed) || (def.id === 'ALPHA' && alphaArmed)}
              onPress={onPress}
            />
          ))}
        </div>

        {/* 4 separate metallic directional pill buttons around recessed knurled hub */}
        <div className="calc-dpad-zone" role="group" aria-label="Directional navigation pad">
          <div className="calc-dpad-recess">
            <div className="calc-dpad-hub" aria-hidden="true" />
            {DPAD_KEYS.map((def) => {
              const dir = def.id.toLowerCase();
              return (
                <button
                  key={def.id}
                  type="button"
                  data-key-id={def.id}
                  aria-label={def.ariaLabel}
                  className={`dpad-btn dpad-btn--${dir} ${pressedKey === def.id ? 'is-pressed' : ''}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onPress(def.id);
                  }}
                  onClick={(e) => {
                    if (e.detail === 0) onPress(def.id);
                  }}
                >
                  {renderKeyCapGlyph(def.id, def.primary)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="calc-ctrl-right">
          {CONTROL_RIGHT_KEYS.map((def) => (
            <KeyButton key={def.id} def={def} isPressed={pressedKey === def.id} onPress={onPress} />
          ))}
        </div>

        <div className="calc-r1-left">
          {SCI_R1_LEFT_KEYS.map((def) => (
            <KeyButton key={def.id} def={def} isPressed={pressedKey === def.id} onPress={onPress} />
          ))}
        </div>

        <div className="calc-r1-right">
          {SCI_R1_RIGHT_KEYS.map((def) => (
            <KeyButton key={def.id} def={def} isPressed={pressedKey === def.id} onPress={onPress} />
          ))}
        </div>
      </div>

      {/* Scientific Keypad Rows 2–4 (3 x 6) */}
      <div className="calc-sci-grid">
        {SCI_GRID_KEYS.map((def) => (
          <KeyButton key={def.id} def={def} isPressed={pressedKey === def.id} onPress={onPress} />
        ))}
      </div>

      {/* Main Numeric & Operator Keypad Rows 5–8 (4 x 5) */}
      <div className="calc-main-grid">
        {MAIN_GRID_KEYS.map((def) => (
          <KeyButton
            key={def.id}
            def={def}
            isPressed={pressedKey === def.id}
            isMainGrid
            onPress={onPress}
          />
        ))}
      </div>
    </div>
  );
}
