import type { AudioCue } from '../engine/types';

export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: AudioNode;
  resume?: () => Promise<void>;
  close?: () => Promise<void>;
  createOscillator: () => {
    type: OscillatorType;
    frequency: { setValueAtTime: (value: number, startTime: number) => void };
    connect: (dest: AudioNode) => void;
    start: (when?: number) => void;
    stop: (when?: number) => void;
  };
  createGain: () => {
    gain: {
      setValueAtTime: (value: number, startTime: number) => void;
      exponentialRampToValueAtTime: (value: number, endTime: number) => void;
    };
    connect: (dest: AudioNode) => void;
  };
}

export interface AudioControllerOptions {
  initialMuted?: boolean;
  initialVolume?: number;
  createContext?: () => AudioContextLike | null;
}

export interface AudioController {
  isMuted(): boolean;
  setMuted(muted: boolean): void;
  getVolume(): number;
  setVolume(volume: number): void;
  play(cue: AudioCue): boolean;
  dispose(): void;
}

interface ToneStep {
  freq: number;
  delaySec: number;
  durationSec: number;
  type: OscillatorType;
  gainScale: number;
}

const CUE_RECIPES: Record<AudioCue, readonly ToneStep[]> = {
  click: [{ freq: 640, delaySec: 0, durationSec: 0.045, type: 'triangle', gainScale: 0.5 }],
  save_tick: [
    { freq: 520, delaySec: 0, durationSec: 0.04, type: 'sine', gainScale: 0.35 },
    { freq: 780, delaySec: 0.045, durationSec: 0.06, type: 'sine', gainScale: 0.35 },
  ],
  breaking_news: [
    { freq: 880, delaySec: 0, durationSec: 0.07, type: 'triangle', gainScale: 0.7 },
    { freq: 880, delaySec: 0.09, durationSec: 0.07, type: 'triangle', gainScale: 0.7 },
    { freq: 1175, delaySec: 0.18, durationSec: 0.14, type: 'triangle', gainScale: 0.8 },
  ],
  crisis_alert: [
    { freq: 440, delaySec: 0, durationSec: 0.14, type: 'sawtooth', gainScale: 0.65 },
    { freq: 330, delaySec: 0.16, durationSec: 0.18, type: 'sawtooth', gainScale: 0.65 },
  ],
  rumor: [
    { freq: 370, delaySec: 0, durationSec: 0.09, type: 'sine', gainScale: 0.55 },
    { freq: 311, delaySec: 0.1, durationSec: 0.12, type: 'sine', gainScale: 0.5 },
  ],
  vote_pass: [
    { freq: 523.25, delaySec: 0, durationSec: 0.09, type: 'triangle', gainScale: 0.65 },
    { freq: 659.25, delaySec: 0.09, durationSec: 0.09, type: 'triangle', gainScale: 0.65 },
    { freq: 783.99, delaySec: 0.18, durationSec: 0.16, type: 'triangle', gainScale: 0.7 },
  ],
  vote_fail: [
    { freq: 392, delaySec: 0, durationSec: 0.12, type: 'sawtooth', gainScale: 0.5 },
    { freq: 293.66, delaySec: 0.13, durationSec: 0.18, type: 'sawtooth', gainScale: 0.55 },
  ],
  censure: [
    { freq: 261.63, delaySec: 0, durationSec: 0.15, type: 'sawtooth', gainScale: 0.75 },
    { freq: 207.65, delaySec: 0.16, durationSec: 0.16, type: 'sawtooth', gainScale: 0.75 },
    { freq: 164.81, delaySec: 0.34, durationSec: 0.25, type: 'sawtooth', gainScale: 0.8 },
  ],
};

function defaultCreateContext(): AudioContextLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export function createAudioController(options?: AudioControllerOptions): AudioController {
  let muted = options?.initialMuted ?? false;
  let volume = Math.max(0, Math.min(1, options?.initialVolume ?? 0.35));
  let ctx: AudioContextLike | null = null;
  const contextFactory = options?.createContext ?? defaultCreateContext;

  const ensureContext = (): AudioContextLike | null => {
    if (!ctx) {
      ctx = contextFactory();
    }
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx.resume().catch(() => {
        // Autoplay policy may block before user gesture; fail silently
      });
    }
    return ctx;
  };

  return {
    isMuted(): boolean {
      return muted;
    },

    setMuted(nextMuted: boolean): void {
      muted = nextMuted;
    },

    getVolume(): number {
      return volume;
    },

    setVolume(nextVolume: number): void {
      if (!Number.isFinite(nextVolume)) return;
      volume = Math.max(0, Math.min(1, nextVolume));
    },

    play(cue: AudioCue): boolean {
      if (muted || volume <= 0) return false;
      const audioCtx = ensureContext();
      if (!audioCtx) return false;

      const steps = CUE_RECIPES[cue];
      if (!steps || steps.length === 0) return false;

      try {
        const baseTime = audioCtx.currentTime;
        for (const step of steps) {
          const osc = audioCtx.createOscillator();
          const gainNode = audioCtx.createGain();
          const peakGain = Math.max(0.001, volume * 0.25 * step.gainScale);
          const start = baseTime + step.delaySec;
          const end = start + step.durationSec;

          osc.type = step.type;
          osc.frequency.setValueAtTime(step.freq, start);
          gainNode.gain.setValueAtTime(peakGain, start);
          gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

          osc.connect(gainNode as unknown as AudioNode);
          gainNode.connect(audioCtx.destination);
          osc.start(start);
          osc.stop(end + 0.01);
        }
        return true;
      } catch {
        return false;
      }
    },

    dispose(): void {
      if (ctx && typeof ctx.close === 'function') {
        void ctx.close().catch(() => {});
      }
      ctx = null;
    },
  };
}

export const audioController: AudioController = createAudioController();
