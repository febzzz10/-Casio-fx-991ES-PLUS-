import type { KeyId } from '../data/keymap';

export type KeyClickProfile = 'primary' | 'main' | 'secondary';

const PRIMARY_KEYS = new Set<KeyId>(['EQUALS', 'AC', 'DEL']);
const MAIN_KEYS = new Set<KeyId>([
  'N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9',
  'DOT', 'ADD', 'SUB', 'MUL', 'DIV', 'ANS', 'EXP10',
]);

interface ProfileSpec {
  oscType: OscillatorType;
  bodyStartHz: number;
  bodyEndHz: number;
  bodyDecaySec: number;
  bodyPeak: number;
  noiseFreqHz: number;
  noiseQ: number;
  noiseDecaySec: number;
  noisePeak: number;
}

const PROFILE_SPECS: Record<KeyClickProfile, ProfileSpec> = {
  primary: {
    oscType: 'triangle',
    bodyStartHz: 300,
    bodyEndHz: 105,
    bodyDecaySec: 0.022,
    bodyPeak: 0.26,
    noiseFreqHz: 1950,
    noiseQ: 1.5,
    noiseDecaySec: 0.018,
    noisePeak: 0.32,
  },
  main: {
    oscType: 'triangle',
    bodyStartHz: 350,
    bodyEndHz: 125,
    bodyDecaySec: 0.021,
    bodyPeak: 0.20,
    noiseFreqHz: 2450,
    noiseQ: 1.65,
    noiseDecaySec: 0.016,
    noisePeak: 0.26,
  },
  secondary: {
    oscType: 'sine',
    bodyStartHz: 430,
    bodyEndHz: 155,
    bodyDecaySec: 0.020,
    bodyPeak: 0.15,
    noiseFreqHz: 3050,
    noiseQ: 1.8,
    noiseDecaySec: 0.014,
    noisePeak: 0.20,
  },
};

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let noiseBufferCtx: AudioContext | null = null;

export function getKeyClickProfile(id: KeyId): KeyClickProfile {
  if (PRIMARY_KEYS.has(id)) return 'primary';
  if (MAIN_KEYS.has(id)) return 'main';
  return 'secondary';
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (audioCtx && audioCtx.state === 'closed') {
    audioCtx = null;
    noiseBuffer = null;
    noiseBufferCtx = null;
  }
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBufferCtx === ctx) return noiseBuffer;
  const durationSec = 0.028;
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  noiseBufferCtx = ctx;
  return buffer;
}

export function unlockAudio(): AudioContext | null {
  try {
    const ctx = getAudioContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

export function resetAudioForTests(): void {
  audioCtx = null;
  noiseBuffer = null;
  noiseBufferCtx = null;
}

function triggerKeyClick(ctx: AudioContext, profile: KeyClickProfile): void {
  if (ctx.state === 'closed') return;
  const spec = PROFILE_SPECS[profile];
  const jitter = 1 + (Math.random() - 0.5) * 0.06;
  const now = ctx.currentTime;

  // Matte-plastic keycap snap (cached 28ms white noise → bandpass → short decay)
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(spec.noiseFreqHz * jitter, now);
  filter.Q.setValueAtTime(spec.noiseQ, now);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.linearRampToValueAtTime(spec.noisePeak, now + 0.001);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.001 + spec.noiseDecaySec);

  noiseSrc.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noiseSrc.onended = () => {
    try {
      noiseSrc.disconnect();
      filter.disconnect();
      noiseGain.disconnect();
    } catch {
      // Ignore disconnect errors in mocks/closed contexts
    }
  };
  noiseSrc.start(now);
  noiseSrc.stop(now + 0.028);

  // Elastomer rubber-dome thump (downward pitch sweep + anti-pop envelope)
  const osc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  osc.type = spec.oscType;
  osc.frequency.setValueAtTime(spec.bodyStartHz * jitter, now);
  osc.frequency.exponentialRampToValueAtTime(spec.bodyEndHz * jitter, now + spec.bodyDecaySec);

  bodyGain.gain.setValueAtTime(0.0001, now);
  bodyGain.gain.linearRampToValueAtTime(spec.bodyPeak, now + 0.001);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.001 + spec.bodyDecaySec);

  osc.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  osc.onended = () => {
    try {
      osc.disconnect();
      bodyGain.disconnect();
    } catch {
      // Ignore disconnect errors in mocks/closed contexts
    }
  };
  osc.start(now);
  osc.stop(now + spec.bodyDecaySec + 0.004);
}

/** Synthesizes a crisp physical Casio elastomer-dome keycap click via Web Audio API. */
export function playKeyClick(enabled: boolean, variant: KeyClickProfile | boolean = 'main'): void {
  if (!enabled) return;
  try {
    const profile: KeyClickProfile =
      typeof variant === 'boolean' ? (variant ? 'primary' : 'secondary') : variant;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          triggerKeyClick(ctx, profile);
        })
        .catch(() => {});
      return;
    }
    triggerKeyClick(ctx, profile);
  } catch {
    // Ignore audio errors in restricted environments
  }
}
