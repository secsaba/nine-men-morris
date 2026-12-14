export type SoundEffect = 'place' | 'slide' | 'fly' | 'capture' | 'mill' | 'win' | 'loss' | 'draw';

export const SOUND_STORAGE_KEY = 'nine-men-morris:sound-muted';

export interface SoundPlayer {
  play(effect: SoundEffect, delaySec?: number): void;
  isMuted(): boolean;
  setMuted(muted: boolean): void;
  unlock(): void;
  dispose(): void;
}

export interface SoundPlayerOptions {
  readonly initialMuted?: boolean;
  readonly createContext?: () => AudioContext | null;
}

type AudioContextConstructor = new () => AudioContext;

interface WindowWithWebkitAudio extends Window {
  readonly webkitAudioContext?: AudioContextConstructor;
}

export function resolveInitialMuted(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return false;
    }
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      window.localStorage.setItem(SOUND_STORAGE_KEY, String(muted));
    }
  } catch {
    // Ignore storage quota or security errors
  }
}

export function createNoopSoundPlayer(initialMuted = false): SoundPlayer {
  let muted = initialMuted;
  return {
    play(): void {
      // No-op
    },
    isMuted(): boolean {
      return muted;
    },
    setMuted(nextMuted: boolean): void {
      muted = nextMuted;
    },
    unlock(): void {
      // No-op
    },
    dispose(): void {
      // No-op
    },
  };
}

function defaultCreateAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    const audioWindow = window as WindowWithWebkitAudio;
    const Ctor = window.AudioContext ?? audioWindow.webkitAudioContext;
    if (typeof Ctor !== 'function') {
      return null;
    }
    return new Ctor();
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  destination: AudioNode,
  options: {
    readonly type: OscillatorType;
    readonly startTime: number;
    readonly duration: number;
    readonly startFreq: number;
    readonly endFreq?: number;
    readonly peakGain: number;
    readonly attackSec?: number;
  },
): void {
  const { type, startTime, duration, startFreq, endFreq, peakGain, attackSec = 0.008 } = options;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, startTime);
  if (endFreq !== undefined && endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
  }

  const peakTime = startTime + Math.min(attackSec, duration * 0.4);
  const stopTime = startTime + duration;
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, peakTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  osc.connect(gain);
  gain.connect(destination);
  osc.start(startTime);
  osc.stop(stopTime + 0.005);
}

function scheduleNoiseBurst(
  ctx: AudioContext,
  destination: AudioNode,
  options: {
    readonly startTime: number;
    readonly duration: number;
    readonly filterType: BiquadFilterType;
    readonly frequency: number;
    readonly q: number;
    readonly peakGain: number;
  },
): void {
  const { startTime, duration, filterType, frequency, q, peakGain } = options;
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    // Deterministic-envelope white noise transient
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(frequency, startTime);
  filter.Q.setValueAtTime(q, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(peakGain, startTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(startTime);
  source.stop(startTime + duration + 0.005);
}

function scheduleArpeggio(
  ctx: AudioContext,
  destination: AudioNode,
  options: {
    readonly notes: readonly number[];
    readonly startTime: number;
    readonly stepSec: number;
    readonly duration: number;
    readonly finalDuration?: number;
    readonly finalType?: OscillatorType;
    readonly peakGain: number;
    readonly attackSec: number;
  },
): void {
  const {
    notes,
    startTime,
    stepSec,
    duration,
    finalDuration = duration,
    finalType = 'sine',
    peakGain,
    attackSec,
  } = options;
  const lastIndex = notes.length - 1;
  notes.forEach((freq, idx) => {
    const isLast = idx === lastIndex;
    scheduleTone(ctx, destination, {
      type: isLast ? finalType : 'sine',
      startTime: startTime + idx * stepSec,
      duration: isLast ? finalDuration : duration,
      startFreq: freq,
      peakGain,
      attackSec,
    });
  });
}

function synthesizeEffect(
  ctx: AudioContext,
  destination: AudioNode,
  effect: SoundEffect,
  startTime: number,
): void {
  switch (effect) {
    case 'place': {
      // Crisp warm stone click
      scheduleNoiseBurst(ctx, destination, {
        startTime,
        duration: 0.028,
        filterType: 'bandpass',
        frequency: 1850,
        q: 1.8,
        peakGain: 0.16,
      });
      scheduleTone(ctx, destination, {
        type: 'triangle',
        startTime,
        duration: 0.065,
        startFreq: 270,
        endFreq: 115,
        peakGain: 0.18,
        attackSec: 0.004,
      });
      return;
    }

    case 'slide': {
      // Softer stone slide & settle click
      scheduleNoiseBurst(ctx, destination, {
        startTime,
        duration: 0.048,
        filterType: 'bandpass',
        frequency: 1150,
        q: 1.4,
        peakGain: 0.11,
      });
      scheduleTone(ctx, destination, {
        type: 'triangle',
        startTime: startTime + 0.015,
        duration: 0.07,
        startFreq: 215,
        endFreq: 120,
        peakGain: 0.14,
        attackSec: 0.006,
      });
      return;
    }

    case 'fly': {
      // Airy lift-and-settle swoosh + soft landing tap
      scheduleTone(ctx, destination, {
        type: 'sine',
        startTime,
        duration: 0.11,
        startFreq: 310,
        endFreq: 560,
        peakGain: 0.09,
        attackSec: 0.02,
      });
      scheduleNoiseBurst(ctx, destination, {
        startTime: startTime + 0.095,
        duration: 0.03,
        filterType: 'bandpass',
        frequency: 1650,
        q: 1.6,
        peakGain: 0.13,
      });
      scheduleTone(ctx, destination, {
        type: 'triangle',
        startTime: startTime + 0.095,
        duration: 0.065,
        startFreq: 250,
        endFreq: 120,
        peakGain: 0.15,
        attackSec: 0.005,
      });
      return;
    }

    case 'capture': {
      // Resonant low thud
      scheduleTone(ctx, destination, {
        type: 'triangle',
        startTime,
        duration: 0.15,
        startFreq: 185,
        endFreq: 56,
        peakGain: 0.22,
        attackSec: 0.005,
      });
      scheduleNoiseBurst(ctx, destination, {
        startTime,
        duration: 0.045,
        filterType: 'lowpass',
        frequency: 520,
        q: 1.0,
        peakGain: 0.15,
      });
      return;
    }

    case 'mill': {
      // Warm ascending 3-note chime (C5, E5, G5)
      scheduleArpeggio(ctx, destination, {
        notes: [523.25, 659.25, 783.99],
        startTime,
        stepSec: 0.055,
        duration: 0.22,
        peakGain: 0.14,
        attackSec: 0.01,
      });
      return;
    }

    case 'win': {
      // Brief uplifting major cadence (C5, E5, G5, C6)
      scheduleArpeggio(ctx, destination, {
        notes: [523.25, 659.25, 783.99, 1046.5],
        startTime,
        stepSec: 0.075,
        duration: 0.18,
        finalDuration: 0.3,
        finalType: 'triangle',
        peakGain: 0.15,
        attackSec: 0.012,
      });
      return;
    }

    case 'loss': {
      // Gentle descending cadence (G4, E4, C4)
      scheduleArpeggio(ctx, destination, {
        notes: [392.0, 329.63, 261.63],
        startTime,
        stepSec: 0.095,
        duration: 0.18,
        finalDuration: 0.28,
        peakGain: 0.14,
        attackSec: 0.012,
      });
      return;
    }

    case 'draw': {
      // Neutral resolved two-note cadence (D4, A4)
      scheduleArpeggio(ctx, destination, {
        notes: [293.66, 440.0],
        startTime,
        stepSec: 0.08,
        duration: 0.24,
        peakGain: 0.13,
        attackSec: 0.012,
      });
      return;
    }
  }
}

const MASTER_GAIN_ATTENUATION = 0.65;

export function createSoundPlayer(options: SoundPlayerOptions = {}): SoundPlayer {
  const contextFactory = options.createContext ?? defaultCreateAudioContext;
  let muted = options.initialMuted ?? false;
  let audioCtx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let failedInit = false;

  function ensureContext(): { readonly ctx: AudioContext; readonly output: AudioNode } | null {
    if (audioCtx !== null && masterGain !== null) {
      return { ctx: audioCtx, output: masterGain };
    }
    if (failedInit) {
      return null;
    }
    try {
      const ctx = contextFactory();
      if (ctx === null) {
        failedInit = true;
        return null;
      }
      const gain = ctx.createGain();
      gain.gain.value = MASTER_GAIN_ATTENUATION;
      gain.connect(ctx.destination);
      audioCtx = ctx;
      masterGain = gain;
      return { ctx, output: gain };
    } catch {
      failedInit = true;
      return null;
    }
  }

  function runSynthesize(
    ctx: AudioContext,
    output: AudioNode,
    effect: SoundEffect,
    delaySec: number,
  ): void {
    try {
      const safeDelay = Math.max(0, delaySec);
      synthesizeEffect(ctx, output, effect, ctx.currentTime + safeDelay);
    } catch {
      // Never allow audio synthesis errors to interrupt gameplay
    }
  }

  function resumeSuspended(ctx: AudioContext, onRunning?: () => void): void {
    if (ctx.state !== 'suspended' || typeof ctx.resume !== 'function') {
      return;
    }
    try {
      const pending = ctx.resume();
      if (!pending || typeof pending.then !== 'function') {
        return;
      }
      pending
        .then(() => {
          if (onRunning && !muted && audioCtx === ctx && ctx.state === 'running') {
            onRunning();
          }
        })
        .catch(() => {
          // Ignore autoplay policy rejections
        });
    } catch {
      // Ignore Web Audio resume errors
    }
  }

  return {
    play(effect: SoundEffect, delaySec = 0): void {
      if (muted) {
        return;
      }
      const rig = ensureContext();
      if (rig === null) {
        return;
      }
      const { ctx, output } = rig;
      if (ctx.state === 'running') {
        runSynthesize(ctx, output, effect, delaySec);
        return;
      }
      resumeSuspended(ctx, () => runSynthesize(ctx, output, effect, delaySec));
    },

    isMuted(): boolean {
      return muted;
    },

    setMuted(nextMuted: boolean): void {
      muted = nextMuted;
    },

    unlock(): void {
      if (muted) {
        return;
      }
      const rig = ensureContext();
      if (rig !== null) {
        resumeSuspended(rig.ctx);
      }
    },

    dispose(): void {
      const ctx = audioCtx;
      audioCtx = null;
      masterGain = null;
      if (ctx !== null && typeof ctx.close === 'function') {
        try {
          const result = ctx.close();
          if (result && typeof result.catch === 'function') {
            result.catch(() => {
              // Ignore AudioContext close errors
            });
          }
        } catch {
          // Ignore AudioContext close errors
        }
      }
    },
  };
}
