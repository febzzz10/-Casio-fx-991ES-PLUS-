import type { ReactNode } from 'react';
import { StatusBar, type StatusIndicators } from './StatusBar';

interface LcdScreenProps {
  status: StatusIndicators;
  contrast: number; // 0..16, default 8
  isPoweredOff: boolean;
  isPoweringOff: boolean;
  solarCovered?: boolean;
  spokenText: string;
  children: ReactNode;
}

export function LcdScreen({
  status,
  contrast,
  isPoweredOff,
  isPoweringOff,
  solarCovered = false,
  spokenText,
  children,
}: LcdScreenProps) {
  // Map 0..16 contrast smoothly to 0.72..1.45 contrast and 1.07..0.90 brightness
  const norm = Math.max(0, Math.min(16, contrast)) / 16;
  const cssContrast = ((0.72 + norm * 0.73) * (solarCovered ? 0.58 : 1)).toFixed(2);
  const cssBrightness = ((1.07 - norm * 0.17) * (solarCovered ? 0.94 : 1)).toFixed(2);

  return (
    <div className="lcd-bezel">
      <div
        className={`lcd-glass ${solarCovered ? 'lcd-glass--dimmed' : ''}`}
        style={{ filter: `contrast(${cssContrast}) brightness(${cssBrightness})` }}
        role="region"
        aria-label="Calculator LCD display"
        aria-live="polite"
      >
        <span className="sr-only">{spokenText}</span>
        {isPoweredOff ? null : isPoweringOff ? (
          <div className="lcd-off-splash">CASIO</div>
        ) : (
          <>
            <StatusBar status={status} />
            <div className="lcd-body">{children}</div>
          </>
        )}
      </div>
    </div>
  );
}
