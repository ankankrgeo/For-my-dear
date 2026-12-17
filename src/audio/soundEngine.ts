import { readSoundMuted, writeSoundMuted } from '../lib/storage';

export type SoundName =
  | 'tap'
  | 'touch'
  | 'hover'
  | 'open'
  | 'close'
  | 'sectionEnter'
  | 'scrollDetent'
  | 'celebrate';

export type SoundPointerType = 'mouse' | 'touch' | 'pen' | 'keyboard' | 'unknown';

export interface PlaySoundOptions {
  /** Used to keep hover strictly on fine mouse pointers. */
  pointerType?: SoundPointerType;
}

const SFX_LEVEL = 0.78;
const MASTER_LEVEL = 0.82;
const MIN_GAIN = 0.0001;
const RELEASE_TAIL = 0.018;
const PITCH_VARIATION = 0.04;
const HOVER_THROTTLE_MS = 140;
const MAX_CONCURRENT_SFX = 6;
const TAP_TOUCH_GAP_MS = 40;
const SCROLL_DETENT_GAP_MS = 45;
const GENERAL_GAP_MS = 30;
const AMBIENT_SOUNDS: ReadonlySet<SoundName> = new Set(['hover', 'sectionEnter', 'scrollDetent']);

/** Conservative upper bounds for each patch, used to release a concurrency slot. */
const PATCH_DURATIONS: Record<SoundName, number> = {
  tap: 0.3,
  touch: 0.36,
  hover: 0.22,
  open: 1.35,
  close: 0.8,
  sectionEnter: 2.2,
  scrollDetent: 0.32,
  celebrate: 3.3,
};

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as typeof window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Light tactile tick for touch-capable devices. Silently no-ops elsewhere. */
export function haptic(pattern: number | number[] = 8): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    navigator.vibrate(pattern);
  } catch {
    // Vibration is optional and can be blocked by browser or OS settings.
  }
}

interface ToneSpec {
  type?: OscillatorType;
  frequency: number;
  endFrequency?: number;
  attack: number;
  hold?: number;
  release: number;
  peak: number;
}

interface NoiseSpec {
  filter: BiquadFilterType;
  frequency: number;
  endFrequency?: number;
  q?: number;
  attack: number;
  hold?: number;
  release: number;
  peak: number;
}

/**
 * Procedural UI soundscape. Everything is synthesized from sine/triangle
 * oscillators and short filtered noise bursts — no files, no dependencies.
 * The context is only ever created from inside a user gesture.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxLevel: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicInput: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unavailable = false;

  private muted = readSoundMuted();
  private duckSources = new Set<string>();
  private listeners = new Set<() => void>();
  private lastHoverAt = Number.NEGATIVE_INFINITY;
  private lastPlayedAt = new Map<SoundName, number>();
  private activePatches = 0;

  isMuted = (): boolean => this.muted;

  /** True when UI SFX would actually be heard (unmuted and not ducked by a voice note). */
  isAudible = (): boolean => !this.muted && this.duckSources.size === 0;

  getMutedSnapshot = (): boolean => this.muted;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Safe to call from any gesture listener; never throws when autoplay is blocked. */
  unlock(): void {
    if (!this.ensureGraph()) return;
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== 'running') {
      try {
        void ctx.resume().catch(() => undefined);
      } catch {
        // A blocked resume simply waits for the next gesture.
      }
    }
  }

  /** Shared context for companion engines such as background music. */
  getContext = (): AudioContext | null => {
    const ctx = this.ctx;
    return ctx && ctx.state !== 'closed' ? ctx : null;
  };

  /** Shared soft-limiter input; both SFX and music meet the compressor here. */
  getMusicInput = (): AudioNode | null => this.musicInput;

  toggleMuted(): boolean {
    this.muted = !this.muted;
    writeSoundMuted(this.muted);
    this.applyMixLevels();
    this.listeners.forEach((listener) => listener());
    return this.muted;
  }

  /** Voices and any DOM audio can hold the SFX bus at zero while they play. */
  setDucking(source: string, active: boolean): void {
    if (active) this.duckSources.add(source);
    else this.duckSources.delete(source);
    this.applyMixLevels();
  }

  play(name: SoundName, options: PlaySoundOptions = {}): void {
    if (this.muted || this.duckSources.size > 0) return;

    const pointerType = options.pointerType ?? 'unknown';
    if (name === 'hover' && pointerType !== 'mouse') return;

    if (AMBIENT_SOUNDS.has(name) && prefersReducedMotion()) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (name === 'hover') {
      if (nowMs - this.lastHoverAt < HOVER_THROTTLE_MS) return;
    }
    const minGap =
      name === 'hover'
        ? HOVER_THROTTLE_MS
        : name === 'tap' || name === 'touch'
          ? TAP_TOUCH_GAP_MS
          : name === 'scrollDetent'
            ? SCROLL_DETENT_GAP_MS
            : GENERAL_GAP_MS;
    if (nowMs - (this.lastPlayedAt.get(name) ?? Number.NEGATIVE_INFINITY) < minGap) return;
    if (this.activePatches >= MAX_CONCURRENT_SFX) return;

    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || ctx.state === 'closed') return;

    this.lastPlayedAt.set(name, nowMs);
    if (name === 'hover') this.lastHoverAt = nowMs;
    this.activePatches += 1;
    window.setTimeout(() => {
      this.activePatches = Math.max(0, this.activePatches - 1);
    }, PATCH_DURATIONS[name] * 1000);

    if (ctx.state !== 'running') {
      try {
        void ctx.resume().catch(() => undefined);
      } catch {
        // Keep scheduling; the context may resume before the short patch ends.
      }
    }

    const start = ctx.currentTime + 0.008;
    try {
      switch (name) {
        case 'tap':
          this.playTap(ctx, bus, start);
          break;
        case 'touch':
          this.playTouch(ctx, bus, start);
          break;
        case 'hover':
          this.playHover(ctx, bus, start);
          break;
        case 'open':
          this.playOpen(ctx, bus, start);
          break;
        case 'close':
          this.playClose(ctx, bus, start);
          break;
        case 'sectionEnter':
          this.playSectionEnter(ctx, bus, start);
          break;
        case 'scrollDetent':
          this.playScrollDetent(ctx, bus, start);
          break;
        case 'celebrate':
          this.playCelebrate(ctx, bus, start);
          break;
      }
    } catch {
      // The audio graph can be interrupted while a tab is suspended; stay silent for this tick.
    }
  }

  /* ------------------------------ graph ---------------------------------- */

  private ensureGraph(): boolean {
    if (this.ctx && this.ctx.state !== 'closed') return true;
    if (this.unavailable) return false;

    const Ctor = getAudioContextCtor();
    if (!Ctor) {
      this.unavailable = true;
      return false;
    }

    try {
      let ctx: AudioContext;
      try {
        ctx = new Ctor({ latencyHint: 'balanced' });
      } catch {
        ctx = new Ctor();
      }

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 1;

      const sfxLevel = ctx.createGain();
      sfxLevel.gain.value = this.muted ? 0 : SFX_LEVEL;

      const duckGain = ctx.createGain();
      duckGain.gain.value = this.duckSources.size > 0 ? 0 : 1;

      const mixBus = ctx.createGain();
      mixBus.gain.value = 1;

      const masterGain = ctx.createGain();
      masterGain.gain.value = MASTER_LEVEL;

      // Transparent safety limiter shared by SFX and BGM.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.knee.value = 12;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.15;

      const musicInput = ctx.createGain();
      musicInput.gain.value = 1;

      sfxBus.connect(sfxLevel);
      sfxLevel.connect(duckGain);
      duckGain.connect(mixBus);
      musicInput.connect(mixBus);
      mixBus.connect(masterGain);
      masterGain.connect(limiter);
      limiter.connect(ctx.destination);

      this.ctx = ctx;
      this.sfxLevel = sfxLevel;
      this.duckGain = duckGain;
      this.sfxBus = sfxBus;
      this.musicInput = musicInput;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      return true;
    } catch {
      this.unavailable = true;
      this.ctx = null;
      this.sfxLevel = null;
      this.duckGain = null;
      this.sfxBus = null;
      this.musicInput = null;
      this.noiseBuffer = null;
      return false;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private applyMixLevels(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    if (this.sfxLevel) this.rampParam(this.sfxLevel.gain, this.muted ? 0 : SFX_LEVEL, this.muted ? 0.04 : 0.014);
    if (this.duckGain) {
      const target = this.duckSources.size > 0 ? 0 : 1;
      this.rampParam(this.duckGain.gain, target, target === 0 ? 0.035 : 0.14);
    }
  }

  private rampParam(param: AudioParam, target: number, seconds: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const anchor = param.value;
    const schedule = () => {
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(anchor, now);
      }
      param.linearRampToValueAtTime(target, now + seconds);
    };
    try {
      schedule();
    } catch {
      try {
        const current = param.value;
        param.cancelScheduledValues(now);
        param.setValueAtTime(current, now);
        param.linearRampToValueAtTime(target, now + seconds);
      } catch {
        try {
          param.value = target;
        } catch {
          // The context was closed between scheduling and assignment.
        }
      }
    }
  }

  /* --------------------------- voice helpers ----------------------------- */

  private vary(frequency: number): number {
    return frequency * (1 + (Math.random() * 2 - 1) * PITCH_VARIATION);
  }

  /**
   * Click-free envelope: anchor at -80 dB, >=10ms smooth attack, expressive
   * decay, then a linear landing to exact zero. Sources stop 30ms later.
   */
  private applyEnvelope(
    param: AudioParam,
    start: number,
    attack: number,
    hold: number,
    release: number,
    peak: number,
  ): number {
    const safePeak = Math.max(MIN_GAIN, peak);
    const attackTime = Math.max(0.01, attack);
    const holdTime = Math.max(0, hold);
    const releaseTime = Math.max(0.03, release);
    const attackEnd = start + attackTime;
    const releaseStart = attackEnd + holdTime;
    const end = releaseStart + releaseTime;
    const tailStart = end - RELEASE_TAIL;

    param.cancelScheduledValues(start);
    param.setValueAtTime(MIN_GAIN, start);
    param.exponentialRampToValueAtTime(safePeak, attackEnd);
    if (holdTime > 0) param.setValueAtTime(safePeak, releaseStart);
    param.exponentialRampToValueAtTime(MIN_GAIN, tailStart);
    param.linearRampToValueAtTime(0, end);
    return end + 0.03;
  }

  private tone(ctx: AudioContext, bus: AudioNode, start: number, spec: ToneSpec): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.type ?? 'sine';
    gain.gain.value = 0;

    const frequency = Math.max(20, this.vary(spec.frequency));
    osc.frequency.setValueAtTime(frequency, start);
    if (spec.endFrequency) {
      const end = Math.max(20, this.vary(spec.endFrequency));
      const glideEnd = start + Math.max(0.03, Math.max(0.01, spec.attack) + (spec.hold ?? 0) + Math.max(0.03, spec.release));
      osc.frequency.exponentialRampToValueAtTime(end, glideEnd);
    }

    const stopAt = this.applyEnvelope(gain.gain, start, spec.attack, spec.hold ?? 0, spec.release, spec.peak);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(start);
    osc.stop(stopAt);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  private noise(ctx: AudioContext, bus: AudioNode, start: number, spec: NoiseSpec): void {
    if (!this.noiseBuffer) return;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = spec.filter;
    filter.Q.value = spec.q ?? 0.7;
    const frequency = Math.max(40, spec.frequency);
    filter.frequency.setValueAtTime(frequency, start);
    if (spec.endFrequency) {
      const end = Math.max(40, spec.endFrequency);
      filter.frequency.exponentialRampToValueAtTime(
        end,
        start + Math.max(0.03, Math.max(0.01, spec.attack) + (spec.hold ?? 0) + Math.max(0.03, spec.release)),
      );
    }

    const gain = ctx.createGain();
    gain.gain.value = 0;
    const stopAt = this.applyEnvelope(gain.gain, start, spec.attack, spec.hold ?? 0, spec.release, spec.peak);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    source.start(start);
    source.stop(stopAt);
    source.onended = () => {
      try {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  /* ------------------------------ patches -------------------------------- */

  /** Short, warm wood/glass tick that carries on small phone speakers. */
  private playTap(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.tone(ctx, bus, t, { type: 'triangle', frequency: 560, endFrequency: 500, attack: 0.003, hold: 0.008, release: 0.07, peak: 0.36 });
    this.tone(ctx, bus, t, { type: 'sine', frequency: 1560, endFrequency: 1320, attack: 0.002, release: 0.03, peak: 0.085 });
    this.noise(ctx, bus, t, { filter: 'lowpass', frequency: 1500, q: 0.8, attack: 0.002, release: 0.04, peak: 0.135 });
  }

  /** Soft airy percussive tick for photos and touch cards. */
  private playTouch(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.tone(ctx, bus, t, { type: 'sine', frequency: 350, endFrequency: 300, attack: 0.004, hold: 0.012, release: 0.095, peak: 0.4 });
    this.tone(ctx, bus, t, { type: 'triangle', frequency: 720, endFrequency: 650, attack: 0.003, release: 0.05, peak: 0.09 });
    this.noise(ctx, bus, t, { filter: 'bandpass', frequency: 1800, endFrequency: 1400, q: 0.75, attack: 0.003, release: 0.08, peak: 0.15 });
  }

  /** Barely-there micro tick; the caller throttles and checks pointer type. */
  private playHover(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.tone(ctx, bus, t, { type: 'sine', frequency: 1000, endFrequency: 940, attack: 0.002, release: 0.02, peak: 0.036 });
    this.noise(ctx, bus, t, { filter: 'lowpass', frequency: 2400, q: 0.6, attack: 0.001, release: 0.014, peak: 0.018 });
  }

  /** Warm rising G-major chime with a soft airy swell. */
  private playOpen(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.noise(ctx, bus, t, { filter: 'bandpass', frequency: 520, endFrequency: 2400, q: 0.7, attack: 0.08, hold: 0.02, release: 0.24, peak: 0.05 });
    this.tone(ctx, bus, t, { type: 'sine', frequency: 392, attack: 0.06, hold: 0.05, release: 0.5, peak: 0.13 });
    this.tone(ctx, bus, t + 0.09, { type: 'sine', frequency: 587.33, attack: 0.06, hold: 0.04, release: 0.5, peak: 0.105 });
    this.tone(ctx, bus, t + 0.18, { type: 'sine', frequency: 783.99, attack: 0.05, hold: 0.03, release: 0.55, peak: 0.078 });
    this.tone(ctx, bus, t, { type: 'triangle', frequency: 196, attack: 0.14, hold: 0.08, release: 0.65, peak: 0.042 });
  }

  /** Soft muted downward thud. */
  private playClose(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.tone(ctx, bus, t, { type: 'sine', frequency: 250, endFrequency: 120, attack: 0.008, hold: 0.02, release: 0.2, peak: 0.24 });
    this.tone(ctx, bus, t + 0.02, { type: 'triangle', frequency: 180, endFrequency: 95, attack: 0.012, hold: 0.01, release: 0.22, peak: 0.125 });
    this.noise(ctx, bus, t, { filter: 'lowpass', frequency: 600, endFrequency: 220, q: 0.5, attack: 0.006, release: 0.11, peak: 0.08 });
  }

  /** Slow, warm C-major swell when a chapter crosses the reading line. */
  private playSectionEnter(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.noise(ctx, bus, t, { filter: 'bandpass', frequency: 900, endFrequency: 1400, q: 0.6, attack: 0.3, hold: 0.05, release: 0.7, peak: 0.026 });
    this.tone(ctx, bus, t, { type: 'sine', frequency: 130.81, attack: 0.32, hold: 0.1, release: 1.0, peak: 0.06 });
    this.tone(ctx, bus, t, { type: 'sine', frequency: 261.63, attack: 0.22, hold: 0.12, release: 0.85, peak: 0.11 });
    this.tone(ctx, bus, t + 0.03, { type: 'sine', frequency: 329.63, attack: 0.26, hold: 0.1, release: 0.8, peak: 0.088 });
    this.tone(ctx, bus, t + 0.06, { type: 'sine', frequency: 392, attack: 0.3, hold: 0.08, release: 0.85, peak: 0.07 });
    this.tone(ctx, bus, t + 0.12, { type: 'sine', frequency: 523.25, attack: 0.36, hold: 0, release: 0.75, peak: 0.045 });
  }

  /** Faint mechanical detent when stepping between gallery items, lifted for phone speakers. */
  private playScrollDetent(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.tone(ctx, bus, t, { type: 'sine', frequency: 170, endFrequency: 140, attack: 0.004, hold: 0.008, release: 0.06, peak: 0.24 });
    this.tone(ctx, bus, t, { type: 'triangle', frequency: 850, endFrequency: 700, attack: 0.002, release: 0.03, peak: 0.07 });
    this.noise(ctx, bus, t, { filter: 'bandpass', frequency: 1800, q: 1.1, attack: 0.002, release: 0.03, peak: 0.075 });
  }

  /** Warm shimmering arpeggio for a sealed wish or the midnight lift. */
  private playCelebrate(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.noise(ctx, bus, t, { filter: 'bandpass', frequency: 3200, endFrequency: 5200, q: 0.7, attack: 0.2, hold: 0.1, release: 0.8, peak: 0.02 });
    this.tone(ctx, bus, t, { type: 'sine', frequency: 261.63, attack: 0.2, hold: 0.25, release: 1.2, peak: 0.065 });
    this.tone(ctx, bus, t + 0.04, { type: 'sine', frequency: 392, attack: 0.24, hold: 0.2, release: 1.15, peak: 0.048 });

    const arpeggio = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
    arpeggio.forEach((frequency, index) => {
      this.tone(ctx, bus, t + index * 0.075, {
        type: 'sine',
        frequency,
        attack: 0.02,
        hold: 0.02,
        release: 0.9 + (index % 2) * 0.25,
        peak: Math.max(0.032, 0.082 - index * 0.008),
      });
    });

    this.tone(ctx, bus, t + 0.42, { type: 'sine', frequency: 1567.98, attack: 0.012, release: 0.5, peak: 0.024 });
    this.tone(ctx, bus, t + 0.58, { type: 'sine', frequency: 2093, attack: 0.012, release: 0.48, peak: 0.018 });
    this.tone(ctx, bus, t + 0.72, { type: 'sine', frequency: 2637.02, attack: 0.012, release: 0.42, peak: 0.013 });
  }
}

export const soundEngine = new SoundEngine();
