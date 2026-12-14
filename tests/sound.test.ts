// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createNoopSoundPlayer,
  createSoundPlayer,
  resolveInitialMuted,
  saveMuted,
  SOUND_STORAGE_KEY,
  type SoundEffect,
} from '../src/ui/sound';

interface RecordedParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
}

function createFakeParam(initial = 0): RecordedParam {
  return {
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

interface FakeAudioRig {
  ctx: AudioContext;
  oscillators: Array<{
    type: OscillatorType;
    frequency: RecordedParam;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }>;
  gains: Array<{
    gain: RecordedParam;
    connect: ReturnType<typeof vi.fn>;
  }>;
  filters: Array<{
    type: BiquadFilterType;
    frequency: RecordedParam;
    Q: RecordedParam;
    connect: ReturnType<typeof vi.fn>;
  }>;
  bufferSources: Array<{
    buffer: AudioBuffer | null;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }>;
  resume: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  setState: (next: AudioContextState) => void;
}

function createFakeAudioContext(
  initialState: AudioContextState = 'running',
  resumeImpl?: (setState: (next: AudioContextState) => void) => Promise<void>,
): FakeAudioRig {
  const oscillators: FakeAudioRig['oscillators'] = [];
  const gains: FakeAudioRig['gains'] = [];
  const filters: FakeAudioRig['filters'] = [];
  const bufferSources: FakeAudioRig['bufferSources'] = [];
  let currentState: AudioContextState = initialState;
  const setState = (next: AudioContextState): void => {
    currentState = next;
  };
  const resume = vi.fn(() => {
    if (resumeImpl) {
      return resumeImpl(setState);
    }
    currentState = 'running';
    return Promise.resolve();
  });
  const close = vi.fn(() => {
    currentState = 'closed';
    return Promise.resolve();
  });

  const ctx = {
    currentTime: 10,
    get state(): AudioContextState {
      return currentState;
    },
    sampleRate: 44100,
    destination: {} as AudioDestinationNode,
    resume,
    close,
    createOscillator: vi.fn(() => {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: createFakeParam(440),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    }),
    createGain: vi.fn(() => {
      const gainNode = {
        gain: createFakeParam(1),
        connect: vi.fn(),
      };
      gains.push(gainNode);
      return gainNode;
    }),
    createBiquadFilter: vi.fn(() => {
      const filter = {
        type: 'lowpass' as BiquadFilterType,
        frequency: createFakeParam(1000),
        Q: createFakeParam(1),
        connect: vi.fn(),
      };
      filters.push(filter);
      return filter;
    }),
    createBuffer: vi.fn((_channels: number, length: number) => {
      const data = new Float32Array(length);
      return {
        getChannelData: () => data,
      } as unknown as AudioBuffer;
    }),
    createBufferSource: vi.fn(() => {
      const source = {
        buffer: null as AudioBuffer | null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      bufferSources.push(source);
      return source;
    }),
  } as unknown as AudioContext;

  return { ctx, oscillators, gains, filters, bufferSources, resume, close, setState };
}

describe('sound persistence utilities', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the nine-men-morris:sound-muted storage key and defaults to unmuted', () => {
    expect(SOUND_STORAGE_KEY).toBe('nine-men-morris:sound-muted');
    expect(resolveInitialMuted()).toBe(false);
  });

  it('reads stored true/false values and falls back to false for invalid values', () => {
    window.localStorage.setItem(SOUND_STORAGE_KEY, 'true');
    expect(resolveInitialMuted()).toBe(true);

    window.localStorage.setItem(SOUND_STORAGE_KEY, 'false');
    expect(resolveInitialMuted()).toBe(false);

    window.localStorage.setItem(SOUND_STORAGE_KEY, 'invalid');
    expect(resolveInitialMuted()).toBe(false);
  });

  it('persists mute state via saveMuted', () => {
    saveMuted(true);
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('true');

    saveMuted(false);
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('false');
  });

  it('handles throwing localStorage gracefully in resolveInitialMuted and saveMuted', () => {
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(() => resolveInitialMuted()).not.toThrow();
    expect(resolveInitialMuted()).toBe(false);
    expect(() => saveMuted(true)).not.toThrow();
  });

  it('handles throwing window.localStorage getter gracefully', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });

    try {
      expect(resolveInitialMuted()).toBe(false);
      expect(() => saveMuted(true)).not.toThrow();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor);
      }
    }
  });
});

describe('createSoundPlayer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes AudioContext lazily and never constructs it while muted', () => {
    const rig = createFakeAudioContext();
    const createContext = vi.fn(() => rig.ctx);

    const player = createSoundPlayer({ initialMuted: true, createContext });
    expect(createContext).not.toHaveBeenCalled();
    expect(player.isMuted()).toBe(true);

    player.play('place');
    player.unlock();
    expect(createContext).not.toHaveBeenCalled();

    player.setMuted(false);
    expect(player.isMuted()).toBe(false);
    expect(createContext).not.toHaveBeenCalled();

    player.play('place');
    expect(createContext).toHaveBeenCalledTimes(1);

    // Subsequent plays reuse the same AudioContext
    player.play('slide');
    expect(createContext).toHaveBeenCalledTimes(1);
  });

  it('drops queued cues without scheduling nodes when resume() is rejected on a suspended context', async () => {
    const rig = createFakeAudioContext('suspended', () => Promise.reject(new Error('Autoplay')));
    const player = createSoundPlayer({
      initialMuted: false,
      createContext: () => rig.ctx,
    });

    expect(() => player.play('place')).not.toThrow();
    expect(rig.resume).toHaveBeenCalledTimes(1);

    // Flush microtasks to verify no unhandled rejection escapes and zero sound nodes were queued
    await Promise.resolve();
    await Promise.resolve();
    expect(rig.oscillators).toHaveLength(0);
    expect(rig.bufferSources).toHaveLength(0);
  });

  it('plays once suspended context resumes to running and closes context on dispose()', async () => {
    const rig = createFakeAudioContext('suspended');
    const player = createSoundPlayer({
      initialMuted: false,
      createContext: () => rig.ctx,
    });

    player.play('place');
    // Not scheduled synchronously before resume resolves
    expect(rig.oscillators).toHaveLength(0);

    await Promise.resolve();
    expect(rig.oscillators.length + rig.bufferSources.length).toBeGreaterThan(0);

    player.dispose();
    expect(rig.close).toHaveBeenCalledTimes(1);
    expect(() => player.dispose()).not.toThrow();
  });

  it('unlocks and resumes a suspended AudioContext when unmuted', () => {
    const rig = createFakeAudioContext('suspended');
    const createContext = vi.fn(() => rig.ctx);
    const player = createSoundPlayer({ initialMuted: false, createContext });

    player.unlock();
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(rig.resume).toHaveBeenCalledTimes(1);
  });

  it('synthesizes all 8 sound cues with tasteful gain (<= 0.25) and delaySec scheduling', () => {
    const effects: readonly SoundEffect[] = [
      'place',
      'slide',
      'fly',
      'capture',
      'mill',
      'win',
      'loss',
      'draw',
    ];

    for (const effect of effects) {
      const rig = createFakeAudioContext('running');
      const player = createSoundPlayer({
        initialMuted: false,
        createContext: () => rig.ctx,
      });

      const delaySec = 0.08;
      player.play(effect, delaySec);

      const totalSources = rig.oscillators.length + rig.bufferSources.length;
      expect(totalSources, `expected audio nodes for ${effect}`).toBeGreaterThan(0);

      for (const osc of rig.oscillators) {
        expect(osc.start).toHaveBeenCalled();
        expect(osc.stop).toHaveBeenCalled();
        const startTime = osc.start.mock.calls[0]?.[0] as number;
        const stopTime = osc.stop.mock.calls[0]?.[0] as number;
        expect(startTime).toBeGreaterThanOrEqual(rig.ctx.currentTime + delaySec - 1e-6);
        expect(stopTime).toBeGreaterThan(startTime);
      }

      for (const src of rig.bufferSources) {
        expect(src.start).toHaveBeenCalled();
        expect(src.stop).toHaveBeenCalled();
        const startTime = src.start.mock.calls[0]?.[0] as number;
        const stopTime = src.stop.mock.calls[0]?.[0] as number;
        expect(startTime).toBeGreaterThanOrEqual(rig.ctx.currentTime + delaySec - 1e-6);
        expect(stopTime).toBeGreaterThan(startTime);
      }

      for (const gainNode of rig.gains) {
        for (const call of gainNode.gain.setValueAtTime.mock.calls) {
          expect(call[0] as number).toBeLessThanOrEqual(0.25);
        }
        for (const call of gainNode.gain.linearRampToValueAtTime.mock.calls) {
          expect(call[0] as number).toBeLessThanOrEqual(0.25);
        }
        for (const call of gainNode.gain.exponentialRampToValueAtTime.mock.calls) {
          expect(call[0] as number).toBeLessThanOrEqual(0.25);
        }
      }
    }
  });

  it('degrades silently when AudioContext is unavailable or factory throws', () => {
    const nullPlayer = createSoundPlayer({ createContext: () => null });
    expect(() => nullPlayer.play('mill')).not.toThrow();
    expect(() => nullPlayer.unlock()).not.toThrow();

    const throwingPlayer = createSoundPlayer({
      createContext: () => {
        throw new Error('NotAllowedError');
      },
    });
    expect(() => throwingPlayer.play('capture')).not.toThrow();
    expect(() => throwingPlayer.unlock()).not.toThrow();

    // Default factory in happy-dom (no Web Audio) should also never throw
    const defaultPlayer = createSoundPlayer();
    expect(() => defaultPlayer.play('place')).not.toThrow();
  });

  it('provides a safe createNoopSoundPlayer tracking mute state', () => {
    const noop = createNoopSoundPlayer(true);
    expect(noop.isMuted()).toBe(true);
    noop.setMuted(false);
    expect(noop.isMuted()).toBe(false);
    expect(() => noop.play('win', 0.1)).not.toThrow();
    expect(() => noop.unlock()).not.toThrow();
    expect(() => noop.dispose()).not.toThrow();
  });
});
