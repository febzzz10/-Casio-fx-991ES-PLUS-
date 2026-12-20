export interface StatusIndicators {
  shift: boolean;
  alpha: boolean;
  memory: boolean;
  sto: boolean;
  rcl: boolean;
  stat: boolean;
  cmplx: boolean;
  mat: boolean;
  vct: boolean;
  angleUnit: 'D' | 'R' | 'G';
  fix: boolean;
  sci: boolean;
  math: boolean;
  canScrollUp: boolean;
  canScrollDown: boolean;
  disp: boolean;
  baseLabel?: 'Dec' | 'Hex' | 'Bin' | 'Oct';
}

interface StatusBarProps {
  status: StatusIndicators;
}

export function StatusBar({ status }: StatusBarProps) {
  return (
    <div className="lcd-status-bar" aria-hidden="true">
      <div className="lcd-status-group">
        <span className={`lcd-ann lcd-ann--box ${status.shift ? 'is-on' : ''}`}>S</span>
        <span className={`lcd-ann lcd-ann--box ${status.alpha ? 'is-on' : ''}`}>A</span>
        <span className={`lcd-ann ${status.memory ? 'is-on' : ''}`}>M</span>
        <span className={`lcd-ann ${status.sto ? 'is-on' : ''}`}>STO</span>
        <span className={`lcd-ann ${status.rcl ? 'is-on' : ''}`}>RCL</span>
        <span className={`lcd-ann ${status.stat ? 'is-on' : ''}`}>STAT</span>
        <span className={`lcd-ann ${status.cmplx ? 'is-on' : ''}`}>CMPLX</span>
        <span className={`lcd-ann ${status.mat ? 'is-on' : ''}`}>MAT</span>
        <span className={`lcd-ann ${status.vct ? 'is-on' : ''}`}>VCT</span>
      </div>
      <div className="lcd-status-group">
        {status.baseLabel && (
          <span className="lcd-ann is-on" style={{ marginRight: 2 }}>
            {status.baseLabel}
          </span>
        )}
        <span className="lcd-ann lcd-ann--box is-on">{status.angleUnit}</span>
        <span className={`lcd-ann ${status.fix ? 'is-on' : ''}`}>FIX</span>
        <span className={`lcd-ann ${status.sci ? 'is-on' : ''}`}>SCI</span>
        <span className={`lcd-ann lcd-ann--math ${status.math ? 'is-on' : ''}`}>Math</span>
        <span className={`lcd-ann lcd-ann--arrow ${status.canScrollDown ? 'is-on' : ''}`}>▼</span>
        <span className={`lcd-ann lcd-ann--arrow ${status.canScrollUp ? 'is-on' : ''}`}>▲</span>
        <span className={`lcd-ann ${status.disp ? 'is-on' : ''}`}>Disp</span>
      </div>
    </div>
  );
}
