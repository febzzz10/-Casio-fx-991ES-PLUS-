import { useEffect, useState } from 'react';
import { KEYBOARD_SHORTCUTS } from '../data/keymap';

export interface ReferenceItem {
  code: string;
  label: string;
  detail: string;
}

interface UtilityBarProps {
  soundEnabled: boolean;
  lightDesk: boolean;
  onCopyResult: () => void;
  onToggleSound: () => void;
  onToggleDesk: () => void;
  onLoadDemo: () => void;
  onHelpOpenChange?: (open: boolean) => void;
  constantsRef?: ReferenceItem[];
  conversionsRef?: ReferenceItem[];
}

export function UtilityBar({
  soundEnabled,
  lightDesk,
  onCopyResult,
  onToggleSound,
  onToggleDesk,
  onLoadDemo,
  onHelpOpenChange,
  constantsRef = [],
  conversionsRef = [],
}: UtilityBarProps) {
  const [openHelp, setOpenHelp] = useState(false);
  const [helpTab, setHelpTab] = useState<'keys' | 'const' | 'conv'>('keys');
  const [copied, setCopied] = useState(false);

  const setHelp = (next: boolean) => {
    setOpenHelp(next);
    onHelpOpenChange?.(next);
  };

  useEffect(() => {
    if (!openHelp) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setHelp(false);
      }
    };
    window.addEventListener('keydown', onEsc, true);
    return () => window.removeEventListener('keydown', onEsc, true);
  }, [openHelp]);

  const handleCopy = () => {
    onCopyResult();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <>
      <aside
        aria-label="Calculator utilities"
        className={`fixed top-3 right-3 z-40 flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium backdrop-blur-md border transition ${
          lightDesk
            ? 'bg-white/75 border-slate-300 text-slate-800 shadow-sm'
            : 'bg-zinc-900/75 border-white/10 text-zinc-200 shadow-lg'
        }`}
      >
        <button
          type="button"
          onClick={handleCopy}
          title="Copy current LCD result"
          className="px-2.5 py-1 rounded-full hover:bg-white/10 transition"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          onClick={onToggleSound}
          title="Toggle keypad click sound"
          aria-pressed={soundEnabled}
          className={`px-2.5 py-1 rounded-full transition ${
            soundEnabled
              ? lightDesk
                ? 'bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/25'
                : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
              : 'hover:bg-white/10'
          }`}
        >
          {soundEnabled ? 'SFX On' : 'SFX Off'}
        </button>
        <button
          type="button"
          onClick={onToggleDesk}
          title="Switch desk lighting"
          className="px-2 py-1 rounded-full hover:bg-white/10 transition"
        >
          {lightDesk ? 'Dark' : 'Light'}
        </button>
        <button
          type="button"
          onClick={onLoadDemo}
          title="Load reference integral demo ∫ cos(X) dx"
          className="px-2.5 py-1 rounded-full hover:bg-white/10 transition"
        >
          Demo
        </button>
        <button
          type="button"
          onClick={() => setHelp(!openHelp)}
          title="Keyboard shortcuts, CONST & CONV reference"
          aria-expanded={openHelp}
          className="w-6 h-6 rounded-full flex items-center justify-center font-bold hover:bg-white/10 transition"
        >
          ?
        </button>
      </aside>

      {openHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setHelp(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Reference Cover Sheet"
        >
          <div
            className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-xl bg-zinc-900 border border-white/15 text-zinc-100 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div className="text-sm font-semibold">Hard-Cover Reference Sheet</div>
              <button
                type="button"
                onClick={() => setHelp(false)}
                className="text-xs px-2 py-1 rounded bg-white/10 hover:bg-white/20"
              >
                Close
              </button>
            </div>
            <div className="flex gap-1 px-4 pt-3 pb-2 border-b border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setHelpTab('keys')}
                className={`px-3 py-1 rounded-full ${
                  helpTab === 'keys' ? 'bg-amber-500/20 text-amber-300' : 'hover:bg-white/10'
                }`}
              >
                Keyboard
              </button>
              <button
                type="button"
                onClick={() => setHelpTab('const')}
                className={`px-3 py-1 rounded-full ${
                  helpTab === 'const' ? 'bg-amber-500/20 text-amber-300' : 'hover:bg-white/10'
                }`}
              >
                CONST 01–40
              </button>
              <button
                type="button"
                onClick={() => setHelpTab('conv')}
                className={`px-3 py-1 rounded-full ${
                  helpTab === 'conv' ? 'bg-amber-500/20 text-amber-300' : 'hover:bg-white/10'
                }`}
              >
                CONV 01–40
              </button>
            </div>
            <div className="p-4 overflow-y-auto text-xs space-y-1.5 font-mono">
              {helpTab === 'keys' &&
                KEYBOARD_SHORTCUTS.map((s) => (
                  <div key={s.keys} className="flex justify-between py-1 border-b border-white/5">
                    <span className="text-amber-300 font-semibold">{s.keys}</span>
                    <span className="text-zinc-300 font-sans">{s.desc}</span>
                  </div>
                ))}
              {helpTab === 'const' &&
                (constantsRef.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                    {constantsRef.map((c) => (
                      <div key={c.code} className="flex justify-between py-0.5 border-b border-white/5">
                        <span>
                          <span className="text-amber-300">{c.code}</span> {c.label}
                        </span>
                        <span className="text-zinc-400 truncate max-w-[130px]">{c.detail}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-zinc-400 font-sans">Constants table loads in Phase 3.</div>
                ))}
              {helpTab === 'conv' &&
                (conversionsRef.length > 0 ? (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {conversionsRef.map((c) => (
                      <div key={c.code} className="flex justify-between py-0.5 border-b border-white/5">
                        <span>
                          <span className="text-amber-300">{c.code}</span> {c.label}
                        </span>
                        <span className="text-zinc-400">{c.detail}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-zinc-400 font-sans">Conversions table loads in Phase 3.</div>
                ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
