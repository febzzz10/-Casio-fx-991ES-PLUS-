import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import {
  getKeyClickProfile,
  playKeyClick,
  resetAudioForTests,
} from '../utils/sound';

interface MockAudioInstance {
  state: AudioContextState;
  currentTime: number;
  sampleRate: number;
  destination: object;
  resume: ReturnType<typeof vi.fn>;
  createBuffer: ReturnType<typeof vi.fn>;
  createBufferSource: ReturnType<typeof vi.fn>;
  createBiquadFilter: ReturnType<typeof vi.fn>;
  createOscillator: ReturnType<typeof vi.fn>;
  createGain: ReturnType<typeof vi.fn>;
  bufferSources: Array<{
    buffer: AudioBuffer | null;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }>;
  oscillators: Array<{
    type: OscillatorType;
    frequency: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> };
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }>;
  filters: Array<{
    type: BiquadFilterType;
    frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
    Q: { setValueAtTime: ReturnType<typeof vi.fn> };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }>;
}

let mockInstances: MockAudioInstance[] = [];
let nextInitialState: AudioContextState = 'running';

class MockAudioContext {
  state: AudioContextState;
  currentTime = 1.0;
  sampleRate = 48000;
  destination = {};
  bufferSources: MockAudioInstance['bufferSources'] = [];
  oscillators: MockAudioInstance['oscillators'] = [];
  filters: MockAudioInstance['filters'] = [];

  resume = vi.fn(async () => {
    this.state = 'running';
  });

  createBuffer = vi.fn((channels: number, length: number) => {
    const channelData = new Float32Array(length);
    return {
      numberOfChannels: channels,
      length,
      getChannelData: () => channelData,
    } as unknown as AudioBuffer;
  });

  createBufferSource = vi.fn(() => {
    const node = {
      buffer: null as AudioBuffer | null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null as (() => void) | null,
    };
    this.bufferSources.push(node);
    return node;
  });

  createBiquadFilter = vi.fn(() => {
    const node = {
      type: 'lowpass' as BiquadFilterType,
      frequency: { setValueAtTime: vi.fn() },
      Q: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    this.filters.push(node);
    return node;
  });

  createOscillator = vi.fn(() => {
    const node = {
      type: 'sine' as OscillatorType,
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null as (() => void) | null,
    };
    this.oscillators.push(node);
    return node;
  });

  createGain = vi.fn(() => ({
    gain: {
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
    disconnect: vi.fn(),
  }));

  constructor() {
    this.state = nextInitialState;
    mockInstances.push(this as unknown as MockAudioInstance);
  }
}

describe('Web Audio SFX Synthesizer & App Integration', () => {
  const origAudioContext = window.AudioContext;

  beforeEach(() => {
    mockInstances = [];
    nextInitialState = 'running';
    resetAudioForTests();
    window.localStorage.clear();
    Object.defineProperty(window, 'AudioContext', {
      value: MockAudioContext,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    resetAudioForTests();
    Object.defineProperty(window, 'AudioContext', {
      value: origAudioContext,
      configurable: true,
      writable: true,
    });
  });

  it('getKeyClickProfile classifies primary, main, and secondary keys accurately', () => {
    expect(getKeyClickProfile('EQUALS')).toBe('primary');
    expect(getKeyClickProfile('AC')).toBe('primary');
    expect(getKeyClickProfile('DEL')).toBe('primary');

    expect(getKeyClickProfile('N7')).toBe('main');
    expect(getKeyClickProfile('DOT')).toBe('main');
    expect(getKeyClickProfile('ADD')).toBe('main');
    expect(getKeyClickProfile('ANS')).toBe('main');
    expect(getKeyClickProfile('EXP10')).toBe('main');

    expect(getKeyClickProfile('SHIFT')).toBe('secondary');
    expect(getKeyClickProfile('SIN')).toBe('secondary');
    expect(getKeyClickProfile('UP')).toBe('secondary');
  });

  it('playKeyClick(false) does not create or trigger an AudioContext', () => {
    playKeyClick(false, 'primary');
    expect(mockInstances).toHaveLength(0);
  });

  it('playKeyClick synthesizes layered noise + bandpass + oscillator thump and caches noise buffer', () => {
    playKeyClick(true, 'primary');
    playKeyClick(true, 'main');
    playKeyClick(true, 'secondary');

    expect(mockInstances).toHaveLength(1);
    const ctx = mockInstances[0];
    expect(ctx.createBuffer).toHaveBeenCalledTimes(1);
    expect(ctx.bufferSources).toHaveLength(3);
    expect(ctx.filters).toHaveLength(3);
    expect(ctx.oscillators).toHaveLength(3);
    expect(ctx.filters[0].type).toBe('bandpass');
    expect(ctx.oscillators[0].type).toBe('triangle');
    expect(ctx.oscillators[1].type).toBe('triangle');
    expect(ctx.oscillators[2].type).toBe('sine');
    // Verify clean node teardown on onended
    ctx.bufferSources[0].onended?.();
    expect(ctx.bufferSources[0].disconnect).toHaveBeenCalledTimes(1);
    ctx.oscillators[0].onended?.();
    expect(ctx.oscillators[0].disconnect).toHaveBeenCalledTimes(1);
  });

  it('awaits resume() on suspended AudioContext instead of dropping the first click', async () => {
    nextInitialState = 'suspended';
    playKeyClick(true, 'main');

    expect(mockInstances).toHaveLength(1);
    const ctx = mockInstances[0];
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    // Flush resume promise microtask
    await Promise.resolve();
    await Promise.resolve();
    expect(ctx.bufferSources).toHaveLength(1);
    expect(ctx.oscillators).toHaveLength(1);
  });

  it('discards a closed AudioContext and creates a fresh one on the next click', () => {
    playKeyClick(true, 'main');
    expect(mockInstances).toHaveLength(1);
    mockInstances[0].state = 'closed';

    playKeyClick(true, 'primary');
    expect(mockInstances).toHaveLength(2);
    expect(mockInstances[1].bufferSources).toHaveLength(1);
    expect(mockInstances[1].createBuffer).toHaveBeenCalledTimes(1);
  });

  it('toggling SFX On unlocks audio, plays confirmation click, persists, and plays on physical X key', () => {
    nextInitialState = 'running';
    render(<App />);
    const btn = screen.getByRole('button', { name: 'SFX Off' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(btn);
    expect(screen.getByRole('button', { name: 'SFX On' })).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem('casio_fx991es_plus_sfx')).toBe('1');
    expect(mockInstances).toHaveLength(1);
    expect(mockInstances[0].bufferSources).toHaveLength(1);

    // Physical 'x' key must also play SFX
    fireEvent.keyDown(window, { key: 'x' });
    expect(mockInstances[0].bufferSources).toHaveLength(2);
    expect(mockInstances[0].oscillators[1].type).toBe('sine');
  });
});
