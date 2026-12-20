import { useEffect, useState, type ReactNode } from 'react';
import { Keypad } from './Keypad';
import type { KeyId } from '../data/keymap';

interface CalculatorChassisProps {
  lcd: ReactNode;
  pressedKey: KeyId | null;
  shiftArmed: boolean;
  alphaArmed: boolean;
  isBaseN: boolean;
  onPress: (id: KeyId) => void;
  onSolarCoverChange?: (covered: boolean) => void;
}

/** Canonical 384x804 Casio fx-991ES PLUS (2nd Edition) hardware body with responsive scaling. */
export function CalculatorChassis({
  lcd,
  pressedKey,
  shiftArmed,
  alphaArmed,
  isBaseN,
  onPress,
  onSolarCoverChange,
}: CalculatorChassisProps) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 640) {
        const wScale = Math.min(vw, 430) / 384;
        const hScale = (vh - 16) / 804;
        setScale(Math.min(wScale, hScale, 1.05));
      } else {
        setScale(Math.min((vh * 0.94) / 804, (vw * 0.94) / 384, 1.12));
      }
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  return (
    <div className="calc-scale-stage">
      <div className="calc-scaler" style={{ transform: `scale(${scale})` }}>
        <main className="calc-chassis" aria-label="Casio fx-991ES PLUS 2nd Edition Calculator">
          {/* Header & Solar Zone (106px) */}
          <header className="calc-header">
            <div className="calc-header-top">
              <div className="calc-brand">
                <div className="calc-brand-casio">CASIO</div>
                <div className="calc-brand-model">fx-991ES PLUS</div>
                <div className="calc-brand-vpam">NATURAL-V.P.A.M.</div>
              </div>
              <div
                className="calc-solar"
                aria-label="4-cell solar panel"
                role="img"
                title="Hover or hold to shade solar panel"
                onPointerEnter={() => onSolarCoverChange?.(true)}
                onPointerLeave={() => onSolarCoverChange?.(false)}
                onPointerDown={() => onSolarCoverChange?.(true)}
                onPointerUp={() => onSolarCoverChange?.(false)}
                onPointerCancel={() => onSolarCoverChange?.(false)}
              >
                <div className="calc-solar-cell" />
                <div className="calc-solar-cell" />
                <div className="calc-solar-cell" />
                <div className="calc-solar-cell" />
              </div>
            </div>
            <div className="calc-edition-row">
              <span className="calc-edition">2nd edition</span>
            </div>
          </header>

          {/* Recessed LCD Window */}
          {lcd}

          {/* Control Row + Split D-Pad + 4x6 Scientific + 4x5 Main Keypad */}
          <Keypad
            pressedKey={pressedKey}
            shiftArmed={shiftArmed}
            alphaArmed={alphaArmed}
            isBaseN={isBaseN}
            onPress={onPress}
          />
        </main>
      </div>
    </div>
  );
}
