import { readSoundMuted, writeSoundMuted } from '../lib/storage';

export type SoundName =
  | 'tap'
  | 'touch'
  | 'hover'
  | 'open'
  | 'close'
  | 'sectionEnter'
  | 'scrollDetent'
  | 'celebrate'
  | 'midnightReveal';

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
const TAP_TOUCH_GAP_MS = 45;
const SCROLL_DETENT_GAP_MS = 45;
const GENERAL_GAP_MS = 30;
const AMBIENT_SOUNDS: ReadonlySet<SoundName> = new Set(['hover', 'sectionEnter', 'scrollDetent']);

/** Shared warm filter and micro-delay for the melodic tap/touch voices. */
const WARM_LOWPASS_HZ = 2000;
const WARM_LOWPASS_Q = 0.45;
const MICRO_DELAY_LEFT_SECONDS = 0.11;
const MICRO_DELAY_RIGHT_SECONDS = 0.165;
const MICRO_DELAY_TONE_HZ = 1800;
const MICRO_DELAY_WET = 0.18;
const MICRO_DELAY_FEEDBACK_LEFT = 0.2;
const MICRO_DELAY_FEEDBACK_RIGHT = 0.18;

/** A-minor pentatonic pools: tap cycles A4/C5/E5; touch climbs E5–E6. */
const TAP_NOTES = [440, 523.25, 659.25] as const;
const TOUCH_NOTES = [659.25, 783.99, 880, 1046.5, 1174.66, 1318.51] as const;

const TAP_ATTACK_SECONDS = 0.019;
const TAP_DECAY_SECONDS = 0.26;
const TAP_PEAK = 0.34;
const TAP_HARMONIC_RATIO = 2;
const TAP_HARMONIC_LEVEL = 0.18;

const TOUCH_ATTACK_SECONDS = 0.026;
const TOUCH_DECAY_SECONDS = 0.4;
const TOUCH_PEAK = 0.27;
const TOUCH_HARMONIC_RATIO = 1.5;
const TOUCH_HARMONIC_LEVEL = 0.12;

const HOVER_FREQUENCY = 659.25;
const HOVER_ATTACK_SECONDS = 0.018;
const HOVER_DECAY_SECONDS = 0.12;
const HOVER_PEAK = 0.028;
const HOVER_LOWPASS_HZ = 1200;

const DETENT_FREQUENCY = 440;
const DETENT_ATTACK_SECONDS = 0.018;
const DETENT_DECAY_SECONDS = 0.12;
const DETENT_PEAK = 0.055;
const DETENT_LOWPASS_HZ = 1100;

const NOTE_TAIL_FADE_SECONDS = 0.025;
const NOTE_STOP_PAD_SECONDS = 0.04;

/** Conservative upper bounds for each patch, used to release a concurrency slot. */
const PATCH_DURATIONS: Record<SoundName, number> = {
  tap: 0.33,
  touch: 0.48,
  hover: 0.2,
  open: 1.35,
  close: 0.8,
  sectionEnter: 2.2,
  scrollDetent: 0.2,
  celebrate: 3.3,
  midnightReveal: 3.3,
};

/**
 * The midnight reveal is a three-beat A-minor acoustic arc:
 *   Beat 1 (0.05s) — hush and seal pad: A2 + E3 through a low-pass.
 *   Beat 2 (0.95s) — A-minor 9th glass-celesta arpeggio, staggered 140 ms.
 *   Beat 3 (2.35s) — velvet-parting noise breeze + one warm resolving chime.
 */
const MIDNIGHT_SEAL_DELAY = 0.05;
const MIDNIGHT_SEAL_NOTES = [
  { frequency: 110, attack: 0.25, decay: 1.45, peak: 0.07, filterHz: 420 },
  { frequency: 164.81, attack: 0.25, decay: 1.35, peak: 0.045, filterHz: 520 },
] as const;

const MIDNIGHT_ARP_DELAY = 0.95;
const MIDNIGHT_ARP_STAGGER = 0.14;
const MIDNIGHT_REVEAL_NOTES = [
  { frequency: 440, attack: 0.044, decay: 1.5, peak: 0.06, harmonicLevel: 0.1 },
  { frequency: 659.25, attack: 0.04, decay: 1.42, peak: 0.048, harmonicLevel: 0.09 },
  { frequency: 987.77, attack: 0.038, decay: 1.32, peak: 0.038, harmonicLevel: 0.08 },
  { frequency: 1046.5, attack: 0.034, decay: 1.24, peak: 0.03, harmonicLevel: 0.07 },
  { frequency: 1318.51, attack: 0.032, decay: 1.16, peak: 0.024, harmonicLevel: 0.06 },
] as const;
const MIDNIGHT_REVEAL_HARMONIC_RATIO = 2;

const MIDNIGHT_PART_DELAY = 2.35;
const MIDNIGHT_BREEZE_START_HZ = 640;
const MIDNIGHT_BREEZE_END_HZ = 1060;
const MIDNIGHT_BREEZE_PEAK = 0.024;
const MIDNIGHT_CHIME_FREQUENCY = 1318.51;
const MIDNIGHT_CHIME_ATTACK = 0.14;
const MIDNIGHT_CHIME_DECAY = 0.62;
const MIDNIGHT_CHIME_PEAK = 0.032;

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

interface HarmonicNoteSpec {
  frequency: number;
  attack: number;
  /** Exponential decay from peak to the final 25 ms linear landing. */
  decay: number;
  peak: number;
  harmonicRatio?: number;
  harmonicLevel?: number;
  filterHz?: number;
  filterQ?: number;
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
  private warmFilter: BiquadFilterNode | null = null;
  private musicInput: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unavailable = false;

  private muted = readSoundMuted();
  private duckSources = new Set<string>();
  private listeners = new Set<() => void>();
  private lastHoverAt = Number.NEGATIVE_INFINITY;
  private lastPlayedAt = new Map<SoundName, number>();
  private activePatches = 0;
  private tapStep = 0;
  private touchStep = 0;

  isMuted = (): boolean => this.muted;

  /** Three-beat A-minor reveal arc (hush pad → celesta arpeggio → parting breeze/chime). */
  playMidnightReveal = (): void => {
    try {
      this.play('midnightReveal');
    } catch {
      // Audio is optional; the ceremony stays silent if the context is locked.
    }
  };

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
        case 'midnightReveal':
          this.playMidnightRevealPatch(ctx, bus, start);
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

      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.value = WARM_LOWPASS_HZ;
      warmFilter.Q.value = WARM_LOWPASS_Q;

      // Tap/touch sing through one warm low-pass, then a shared stereo
      // micro-delay (110 ms left / 165 ms right, filtered 1.8 kHz).
      const melodicBus = ctx.createGain();
      melodicBus.gain.value = 1;
      warmFilter.connect(melodicBus);
      melodicBus.connect(sfxBus);

      const delaySend = ctx.createGain();
      delaySend.gain.value = MICRO_DELAY_WET;
      melodicBus.connect(delaySend);

      const wireMicroDelay = (delaySeconds: number, feedback: number, pan: number): void => {
        const delay = ctx.createDelay(0.5);
        delay.delayTime.value = delaySeconds;
        const tone = ctx.createBiquadFilter();
        tone.type = 'lowpass';
        tone.frequency.value = MICRO_DELAY_TONE_HZ;
        tone.Q.value = 0.45;
        const feedbackGain = ctx.createGain();
        feedbackGain.gain.value = feedback;

        delaySend.connect(delay);
        delay.connect(tone);
        tone.connect(feedbackGain);
        feedbackGain.connect(delay);

        if (typeof ctx.createStereoPanner === 'function') {
          try {
            const panner = ctx.createStereoPanner();
            panner.pan.value = pan;
            tone.connect(panner);
            panner.connect(sfxBus);
            return;
          } catch {
            // Fall back to a centred return below.
          }
        }
        tone.connect(sfxBus);
      };
      wireMicroDelay(MICRO_DELAY_LEFT_SECONDS, MICRO_DELAY_FEEDBACK_LEFT, -0.55);
      wireMicroDelay(MICRO_DELAY_RIGHT_SECONDS, MICRO_DELAY_FEEDBACK_RIGHT, 0.55);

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
      this.warmFilter = warmFilter;
      this.musicInput = musicInput;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      return true;
    } catch {
      this.unavailable = true;
      this.ctx = null;
      this.sfxLevel = null;
      this.duckGain = null;
      this.sfxBus = null;
      this.warmFilter = null;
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

  /**
   * Velvety harmonic one-shot: linear 0→peak attack, graceful exponential
   * decay to -80 dB, then a 25 ms linear landing to exact zero. Sources stop
   * 40 ms after the envelope and every per-note node disconnects on ended.
   */
  private harmonicNote(
    ctx: AudioContext,
    destination: AudioNode,
    start: number,
    spec: HarmonicNoteSpec,
  ): void {
    const noteGain = ctx.createGain();
    noteGain.gain.value = 0;

    const envelopeEnd = start + spec.attack + spec.decay;
    noteGain.gain.setValueAtTime(0, start);
    noteGain.gain.linearRampToValueAtTime(spec.peak, start + spec.attack);
    noteGain.gain.exponentialRampToValueAtTime(MIN_GAIN, envelopeEnd - NOTE_TAIL_FADE_SECONDS);
    noteGain.gain.linearRampToValueAtTime(0, envelopeEnd);

    const stopAt = envelopeEnd + NOTE_STOP_PAD_SECONDS;
    const nodes: AudioNode[] = [noteGain];
    let pending = 0;
    let cleaned = false;

    const cleanup = () => {
      cleaned = true;
      nodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {
          // Already disconnected.
        }
      });
    };
    const onEnded = () => {
      pending -= 1;
      if (pending > 0 || cleaned) return;
      cleanup();
    };

    const addVoice = (frequency: number, level: number): void => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, start);
      const layer = ctx.createGain();
      layer.gain.value = level;
      osc.connect(layer);
      layer.connect(noteGain);
      osc.addEventListener('ended', onEnded, { once: true });
      osc.start(start);
      osc.stop(stopAt);
      pending += 1;
      nodes.push(osc, layer);
    };

    addVoice(spec.frequency, 1);
    if (spec.harmonicRatio && spec.harmonicLevel) {
      addVoice(spec.frequency * spec.harmonicRatio, spec.harmonicLevel);
    }

    let terminal: AudioNode = noteGain;
    if (spec.filterHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(spec.filterHz, start);
      filter.Q.value = spec.filterQ ?? 0.45;
      noteGain.connect(filter);
      nodes.push(filter);
      terminal = filter;
    }
    terminal.connect(destination);
  }

  /** Silky glass-celesta chime cycling gently through A4, C5, E5. */
  private playTap(ctx: AudioContext, bus: AudioNode, t: number): void {
    const frequency = TAP_NOTES[this.tapStep % TAP_NOTES.length];
    this.tapStep = (this.tapStep + 1) % TAP_NOTES.length;
    this.harmonicNote(ctx, this.warmFilter ?? bus, t, {
      frequency,
      attack: TAP_ATTACK_SECONDS,
      decay: TAP_DECAY_SECONDS,
      peak: TAP_PEAK,
      harmonicRatio: TAP_HARMONIC_RATIO,
      harmonicLevel: TAP_HARMONIC_LEVEL,
    });
  }

  /** Weightless stardust note stepping through the upper A-minor pentatonic. */
  private playTouch(ctx: AudioContext, bus: AudioNode, t: number): void {
    const frequency = TOUCH_NOTES[this.touchStep % TOUCH_NOTES.length];
    this.touchStep = (this.touchStep + 1) % TOUCH_NOTES.length;
    this.harmonicNote(ctx, this.warmFilter ?? bus, t, {
      frequency,
      attack: TOUCH_ATTACK_SECONDS,
      decay: TOUCH_DECAY_SECONDS,
      peak: TOUCH_PEAK,
      harmonicRatio: TOUCH_HARMONIC_RATIO,
      harmonicLevel: TOUCH_HARMONIC_LEVEL,
    });
  }

  /** Barely-there low-passed sine whisper; the caller checks pointer + throttle. */
  private playHover(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.harmonicNote(ctx, bus, t, {
      frequency: HOVER_FREQUENCY,
      attack: HOVER_ATTACK_SECONDS,
      decay: HOVER_DECAY_SECONDS,
      peak: HOVER_PEAK,
      filterHz: HOVER_LOWPASS_HZ,
    });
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

  /** Velvety low-passed whisper when stepping between gallery items. */
  private playScrollDetent(ctx: AudioContext, bus: AudioNode, t: number): void {
    this.harmonicNote(ctx, bus, t, {
      frequency: DETENT_FREQUENCY,
      attack: DETENT_ATTACK_SECONDS,
      decay: DETENT_DECAY_SECONDS,
      peak: DETENT_PEAK,
      filterHz: DETENT_LOWPASS_HZ,
    });
  }

  /**
   * Multi-beat midnight ceremony in A minor, sitting in the BGM duck pocket.
   * Every voice uses zero-anchored envelopes, a 25 ms linear landing to exact
   * zero, per-note ended cleanup, and the shared warm filter / micro-delay.
   */
  private playMidnightRevealPatch(ctx: AudioContext, bus: AudioNode, t: number): void {
    const destination = this.warmFilter ?? bus;

    // Beat 1 — Hush & Seal: dark, rounded A2/E3 pad swelling in behind a low-pass.
    MIDNIGHT_SEAL_NOTES.forEach((pad) => {
      this.harmonicNote(ctx, bus, t + MIDNIGHT_SEAL_DELAY, {
        frequency: pad.frequency,
        attack: pad.attack,
        decay: pad.decay,
        peak: pad.peak,
        filterHz: pad.filterHz,
        filterQ: 0.6,
      });
    });

    // Beat 2 — 2027 Ignition: spaced A-minor 9th glass-celesta arpeggio.
    MIDNIGHT_REVEAL_NOTES.forEach((note, index) => {
      this.harmonicNote(ctx, destination, t + MIDNIGHT_ARP_DELAY + index * MIDNIGHT_ARP_STAGGER, {
        frequency: note.frequency,
        attack: note.attack,
        decay: note.decay,
        peak: note.peak,
        harmonicRatio: MIDNIGHT_REVEAL_HARMONIC_RATIO,
        harmonicLevel: note.harmonicLevel,
      });
    });

    // Beat 3 — The Parting: a soft band-passed breeze and one resolving chime.
    this.noise(ctx, bus, t + MIDNIGHT_PART_DELAY, {
      filter: 'bandpass',
      frequency: MIDNIGHT_BREEZE_START_HZ,
      endFrequency: MIDNIGHT_BREEZE_END_HZ,
      q: 0.55,
      attack: 0.38,
      hold: 0.08,
      release: 0.5,
      peak: MIDNIGHT_BREEZE_PEAK,
    });
    this.harmonicNote(ctx, destination, t + MIDNIGHT_PART_DELAY + 0.04, {
      frequency: MIDNIGHT_CHIME_FREQUENCY,
      attack: MIDNIGHT_CHIME_ATTACK,
      decay: MIDNIGHT_CHIME_DECAY,
      peak: MIDNIGHT_CHIME_PEAK,
      harmonicRatio: 2,
      harmonicLevel: 0.05,
    });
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
