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

export type ChapterCue = 'memories' | 'voices' | 'letter' | 'wish';

export type LightboxSlideDirection = 'next' | 'prev';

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
/** Patch slots. At the cap a new patch is dropped, never stolen mid-sound. */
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
 * The midnight reveal is a three-beat, pure-sine arc capped at four concurrent
 * voices (one pad + three staggered chimes; the pad has decayed by the time the
 * shimmer lands). No noise buffers, no filter sweeps, no harmonic layers:
 * every voice is a single oscillator, and the whole patch is scaled once by
 * MIDNIGHT_PATCH_GAIN so it stays well under the shared limiter.
 *
 *   Beat 1 (0.12s) — one warm low-passed A3 hush pad.
 *   Beat 2 (0.95s) — A4 / E5 / C6 glass chimes, staggered 170 ms, into the
 *                    existing stereo micro-delay.
 *   Beat 3 (2.30s) — one resolving E6 shimmer as the velvet parts.
 */
const MIDNIGHT_PATCH_GAIN = 0.28;
const MIDNIGHT_SEAL_DELAY = 0.12;
const MIDNIGHT_SEAL_NOTE = {
  frequency: 220,
  attack: 0.18,
  decay: 1.15,
  peak: 0.78,
  filterHz: 760,
} as const;

const MIDNIGHT_ARP_DELAY = 0.95;
const MIDNIGHT_ARP_STAGGER = 0.17;
const MIDNIGHT_ARP_NOTES = [
  { frequency: 440, attack: 0.05, decay: 0.92, peak: 0.72 },
  { frequency: 659.25, attack: 0.05, decay: 0.86, peak: 0.6 },
  { frequency: 1046.5, attack: 0.05, decay: 0.8, peak: 0.5 },
] as const;

const MIDNIGHT_PART_DELAY = 2.3;
const MIDNIGHT_SHIMMER = {
  frequency: 1318.5,
  attack: 0.055,
  decay: 0.72,
  peak: 0.4,
  filterHz: 2600,
} as const;
const MIDNIGHT_TAIL_SECONDS = 0.04;
const MIDNIGHT_STOP_PAD_SECONDS = 0.05;
const MIDNIGHT_SOFT_STOP_SECONDS = 0.018;

/**
 * Fullscreen chapter interlude cues: pure-sine editorial phrases, one shared
 * patch gain per cue, at most four concurrent voices, pure sine oscillators
 * only (zero noise buffers), zero-anchored envelopes with a 38 ms linear
 * landing to exact zero and a 40 ms stop pad. Every node disconnects on ended.
 * Cues are gated by the running context, mute/voice duck, the voice cap, and a
 * short gap; an eviction fades any still-sounding chapter voice over 18 ms
 * instead of cutting a sounding node.
 */
const CHAPTER_CUE_GAP_MS = 450;
const CHAPTER_TAIL_FADE_SECONDS = 0.038;
const CHAPTER_STOP_PAD_SECONDS = 0.04;
const CHAPTER_EVICT_FADE_SECONDS = 0.018;
const CHAPTER_CUE_DURATIONS: Record<ChapterCue, number> = {
  memories: 2.3,
  voices: 2.6,
  letter: 2.1,
  wish: 1.9,
};

interface ChapterVoice {
  osc: OscillatorNode;
  gain: GainNode;
  filter: BiquadFilterNode | null;
}

const LIGHTBOX_SLIDE_GAP_MS = 45;
const LIGHTBOX_OPEN_DURATION = 0.95;
const LIGHTBOX_CLOSE_DURATION = 0.7;
const LIGHTBOX_SLIDE_DURATION = 0.55;

/**
 * Letter ritual cues: pure sine oscillators only (zero noise buffers), at most
 * four concurrent voices, conservative gain, zero-anchored envelopes with the
 * existing 38 ms linear landing and 40 ms stop pad, and per-voice cleanup on
 * ended. `playLetterUnseal` runs wax release (pop + low A3 breath) at 0.0s and
 * an A-minor 9th glass-harp swell from 0.55s staggered 115 ms into the warm
 * filter + stereo micro-delay; the breath has ended before the fourth shimmer
 * note starts, so the cue never exceeds four sounding voices.
 */
const LETTER_UNSEAL_DURATION = 2.0;
const LETTER_TUCK_FULL_DURATION = 1.95;
const LETTER_TUCK_REDUCED_DURATION = 0.8;
const LETTER_UNSEAL_SHIMMER_DELAY = 0.55;
const LETTER_UNSEAL_STAGGER = 0.115;
const LETTER_UNSEAL_NOTES = [
  { frequency: 440, attack: 0.045, decay: 1.12, peak: 0.085 },
  { frequency: 523.25, attack: 0.045, decay: 1.02, peak: 0.072 },
  { frequency: 659.25, attack: 0.045, decay: 0.93, peak: 0.06 },
  { frequency: 987.77, attack: 0.045, decay: 0.82, peak: 0.046 },
] as const;

/**
 * Analog tape transport cues: two pure-sine layers each, routed straight to
 * the SFX bus (no delay tail) so each detent click stays under ~60 ms. Every
 * envelope anchors at zero, lands linearly on exact zero over 38 ms, stops
 * 40 ms later, and disconnects on ended.
 */
const TAPE_PLAY_DURATION = 0.12;
const TAPE_STOP_DURATION = 0.12;
const TAPE_PLAY_VOICES = [
  { frequency: 220, attack: 0.003, decay: 0.055, peak: 0.034, filterHz: 1100 },
  { frequency: 587.33, attack: 0.002, decay: 0.05, peak: 0.015, filterHz: 2400 },
] as const;
const TAPE_STOP_VOICES = [
  { frequency: 164.81, attack: 0.003, decay: 0.062, peak: 0.036, filterHz: 900 },
  { frequency: 392, attack: 0.002, decay: 0.05, peak: 0.014, filterHz: 1800 },
] as const;

/**
 * Locked-seal refusal thud: one pure low sine gliding 110 → 75 Hz, zero-anchored
 * attack, a 38 ms linear landing on exact zero, then stop 40 ms later. Single
 * voice, direct to the SFX bus, cleaned up on ended.
 */
const LOCKED_THUD_START_HZ = 110;
const LOCKED_THUD_END_HZ = 75;
const LOCKED_THUD_DURATION_SECONDS = 0.22;
const LOCKED_THUD_ATTACK_SECONDS = 0.014;
const LOCKED_THUD_PEAK = 0.34;
const LOCKED_THUD_TAIL_FADE_SECONDS = 0.038;
const LOCKED_THUD_STOP_PAD_SECONDS = 0.04;
const LOCKED_THUD_GAP_MS = 45;

/**
 * Wish sky-lantern launch: A-minor/add9 celestial swell (A4 → E5 → A5 → B5)
 * staggered across ignition and star-lock into the shared warm filter and
 * stereo micro-delay. Pure sine, four voices max, zero-anchored envelopes.
 */
const WISH_LAUNCH_DURATION = 3.45;
const WISH_LAUNCH_NOTES = [
  { offset: 0, frequency: 440, attack: 0.05, decay: 0.95, peak: 0.062 },
  { offset: 0.16, frequency: 659.25, attack: 0.045, decay: 0.88, peak: 0.05 },
  { offset: 0.32, frequency: 880, attack: 0.045, decay: 0.82, peak: 0.04 },
  { offset: 2.38, frequency: 987.77, attack: 0.05, decay: 0.82, peak: 0.038 },
] as const;

/** Timed to the reverse ritual: fold (0.0s), sheet tuck (0.42s), flap (0.86s), seal (1.32s). */
const LETTER_TUCK_FULL_NOTES = [
  { offset: 0, frequency: 659.25, attack: 0.028, decay: 0.26, peak: 0.04 },
  { offset: 0.2, frequency: 523.25, attack: 0.028, decay: 0.28, peak: 0.042 },
  { offset: 0.44, frequency: 440, attack: 0.032, decay: 0.32, peak: 0.046 },
  { offset: 0.74, frequency: 392, attack: 0.034, decay: 0.34, peak: 0.04 },
] as const;
const LETTER_TUCK_REDUCED_NOTES = [
  { offset: 0, frequency: 659.25, attack: 0.028, decay: 0.22, peak: 0.038 },
  { offset: 0.07, frequency: 523.25, attack: 0.028, decay: 0.24, peak: 0.04 },
  { offset: 0.14, frequency: 440, attack: 0.03, decay: 0.26, peak: 0.042 },
] as const;

export type LetterTuckTiming = 'full' | 'reduced';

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

interface RevealVoice {
  osc: OscillatorNode;
  gain: GainNode;
  filter: BiquadFilterNode | null;
  patch: GainNode;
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
  private revealVoices = new Set<RevealVoice>();
  private revealPatch: GainNode | null = null;
  private chapterVoices = new Set<ChapterVoice>();
  private tapStep = 0;
  private touchStep = 0;
  private lastChapterCueAt = Number.NEGATIVE_INFINITY;
  private lastLightboxSlideAt = Number.NEGATIVE_INFINITY;
  private lastLightboxOpenAt = Number.NEGATIVE_INFINITY;
  private lastLightboxCloseAt = Number.NEGATIVE_INFINITY;
  private lastLockedThudAt = Number.NEGATIVE_INFINITY;
  private microVoiceCounts = new WeakMap<GainNode, number>();

  isMuted = (): boolean => this.muted;

  /** One hushed symbolic phrase per editorial chapter threshold. */
  playChapterCue = (kind: ChapterCue): void => {
    try {
      if (this.muted || this.duckSources.size > 0) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;

      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowMs - this.lastChapterCueAt < CHAPTER_CUE_GAP_MS) return;
      if (!this.reservePatch(CHAPTER_CUE_DURATIONS[kind])) return;
      this.lastChapterCueAt = nowMs;

      // Fade any still-sounding chapter voice instead of cutting it dry.
      this.stopChapterCue();
      const start = ctx.currentTime + 0.01;
      switch (kind) {
        case 'memories':
          this.playMemoriesCue(ctx, bus, start);
          break;
        case 'voices':
          this.playVoicesCue(ctx, bus, start);
          break;
        case 'letter':
          this.playLetterCue(ctx, bus, start);
          break;
        case 'wish':
          this.playWishCue(ctx, bus, start);
          break;
      }
    } catch {
      // A chapter cue is optional; stay silent if the context is interrupted.
    }
  };

  /** Whisper-soft print-lift note when the lightbox opens. */
  playLightboxOpen = (): void => {
    try {
      if (!this.canPlayMicro()) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowMs - this.lastLightboxOpenAt < 60) return;
      if (!this.reservePatch(LIGHTBOX_OPEN_DURATION)) return;
      this.lastLightboxOpenAt = nowMs;
      const patch = this.createMicroPatch(ctx, bus);
      const t = ctx.currentTime + 0.008;
      this.microVoice(ctx, patch, t, { frequency: 440, attack: 0.022, decay: 0.34, peak: 0.058 });
      this.microVoice(ctx, patch, t + 0.055, { frequency: 659.25, attack: 0.024, decay: 0.3, peak: 0.044 });
    } catch {
      // Optional micro-SFX.
    }
  };

  /** Soft settling note when the lightbox closes. */
  playLightboxClose = (): void => {
    try {
      if (!this.canPlayMicro()) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowMs - this.lastLightboxCloseAt < 60) return;
      if (!this.reservePatch(LIGHTBOX_CLOSE_DURATION)) return;
      this.lastLightboxCloseAt = nowMs;
      const patch = this.createMicroPatch(ctx, bus);
      const t = ctx.currentTime + 0.008;
      this.microVoice(ctx, patch, t, { frequency: 659.25, attack: 0.018, decay: 0.24, peak: 0.046 });
      this.microVoice(ctx, patch, t + 0.035, { frequency: 493.88, attack: 0.02, decay: 0.22, peak: 0.038 });
    } catch {
      // Optional micro-SFX.
    }
  };

  /** Subtle directional glide note: next rises to E5, prev settles on B4. */
  playLightboxSlide = (direction: LightboxSlideDirection): void => {
    try {
      if (!this.canPlayMicro()) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowMs - this.lastLightboxSlideAt < LIGHTBOX_SLIDE_GAP_MS) return;
      if (!this.reservePatch(LIGHTBOX_SLIDE_DURATION)) return;
      this.lastLightboxSlideAt = nowMs;
      const patch = this.createMicroPatch(ctx, bus);
      const t = ctx.currentTime + 0.006;
      const isNext = direction === 'next';
      this.microVoice(ctx, patch, t, {
        frequency: isNext ? 659.25 : 493.88,
        attack: 0.014,
        decay: isNext ? 0.2 : 0.22,
        peak: isNext ? 0.044 : 0.04,
      });
    } catch {
      // Optional micro-SFX.
    }
  };

  /**
   * Letter unseal: a delicate muted pop and warm A3 breath as the wax gives,
   * then an intimate A-minor 9th glass-harp swell (A4 → C5 → E5 → B5) through
   * the shared warm filter and stereo micro-delay. Pure sine, max four voices.
   */
  playLetterUnseal = (): void => {
    try {
      if (!this.canPlayMicro()) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;
      if (!this.reservePatch(LETTER_UNSEAL_DURATION)) return;

      // Fade any still-sounding tracked voice instead of cutting it dry.
      this.stopChapterCue();
      const patch = this.createMicroPatch(ctx, bus, true);
      const t = ctx.currentTime + 0.01;

      // Wax release at 0.0s: tonal pop + warm low A3 breath (ends before 0.55s).
      this.microVoice(ctx, patch, t, { frequency: 392, attack: 0.004, decay: 0.075, peak: 0.05, filterHz: 1800 });
      this.microVoice(ctx, patch, t, { frequency: 220, attack: 0.025, decay: 0.43, peak: 0.12, filterHz: 700 });

      // Paper unfold shimmer from 0.55s: hushed A-minor 9th swell, 115ms stagger.
      const shimmerAt = t + LETTER_UNSEAL_SHIMMER_DELAY;
      LETTER_UNSEAL_NOTES.forEach((note, index) => {
        this.microVoice(ctx, patch, shimmerAt + index * LETTER_UNSEAL_STAGGER, note);
      });
    } catch {
      // Optional ritual cue.
    }
  };

  /**
   * Letter tuck-back: pure-sine descending paper-tuck notes (E5 → C5 → A4 → G4)
   * timed to the fold, sheet slide and 3D flap close, then a whisper-gentle low
   * resonant A3/E4 seal settle as the wax presses home at ~1.32s. Max two
   * overlapping voices, conservative gain, zero-anchored with exact-zero tails.
   */
  playLetterTuck = (timing: LetterTuckTiming = 'full'): void => {
    try {
      if (!this.canPlayMicro()) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;
      const reduced = timing === 'reduced';
      if (!this.reservePatch(reduced ? LETTER_TUCK_REDUCED_DURATION : LETTER_TUCK_FULL_DURATION)) return;

      this.stopChapterCue();
      const patch = this.createMicroPatch(ctx, bus, true);
      const t = ctx.currentTime + 0.01;

      if (reduced) {
        LETTER_TUCK_REDUCED_NOTES.forEach((note) => {
          this.microVoice(ctx, patch, t + note.offset, {
            frequency: note.frequency,
            attack: note.attack,
            decay: note.decay,
            peak: note.peak,
          });
        });
        this.microVoice(ctx, patch, t + 0.14, {
          frequency: 220,
          attack: 0.035,
          decay: 0.36,
          peak: 0.05,
          filterHz: 650,
        });
        return;
      }

      LETTER_TUCK_FULL_NOTES.forEach((note) => {
        this.microVoice(ctx, patch, t + note.offset, {
          frequency: note.frequency,
          attack: note.attack,
          decay: note.decay,
          peak: note.peak,
        });
      });

      // Act IV wax settle at 1.32s: low resonant A3 + quiet E4 fifth.
      this.microVoice(ctx, patch, t + 1.32, {
        frequency: 220,
        attack: 0.035,
        decay: 0.48,
        peak: 0.058,
        filterHz: 640,
      });
      this.microVoice(ctx, patch, t + 1.34, {
        frequency: 329.63,
        attack: 0.032,
        decay: 0.44,
        peak: 0.032,
        filterHz: 900,
      });
    } catch {
      // Optional ritual cue.
    }
  };

  /**
   * Locked wax-seal refusal: one muffled pure sine thud falling 110 → 75 Hz.
   * Zero-anchored attack, exponential body, 38 ms linear landing on exact zero,
   * stop 40 ms after the envelope, disconnect on ended. At most one voice.
   */
  playLockedThud = (): void => {
    try {
      if (this.muted || this.duckSources.size > 0) return;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowMs - this.lastLockedThudAt < LOCKED_THUD_GAP_MS) return;
      if (!this.ensureGraph()) return;

      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state === 'closed') return;
      if (!this.reservePatch(LOCKED_THUD_DURATION_SECONDS + LOCKED_THUD_STOP_PAD_SECONDS)) return;
      this.lastLockedThudAt = nowMs;

      if (ctx.state !== 'running') {
        try {
          void ctx.resume().catch(() => undefined);
        } catch {
          // The context may resume before the short thud ends.
        }
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';

      const start = ctx.currentTime + 0.008;
      const attackEnd = start + LOCKED_THUD_ATTACK_SECONDS;
      const end = start + LOCKED_THUD_DURATION_SECONDS;
      const tailStart = end - LOCKED_THUD_TAIL_FADE_SECONDS;

      osc.frequency.setValueAtTime(LOCKED_THUD_START_HZ, start);
      osc.frequency.exponentialRampToValueAtTime(LOCKED_THUD_END_HZ, tailStart);

      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(LOCKED_THUD_PEAK, attackEnd);
      gain.gain.exponentialRampToValueAtTime(MIN_GAIN, tailStart);
      gain.gain.linearRampToValueAtTime(0, end);

      osc.connect(gain);
      gain.connect(bus);

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Already disconnected.
        }
      };
      osc.onended = cleanup;

      osc.start(start);
      osc.stop(end + LOCKED_THUD_STOP_PAD_SECONDS);
    } catch {
      // Optional tactile cue.
    }
  };

  /**
   * Whisper-soft tape transport detent for starting a voice card. Pure sine
   * only, two voices, conservative gain, direct to the SFX bus.
   */
  playTapePlay = (): void => {
    try {
      if (!this.canPlayMicro()) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;
      if (!this.reservePatch(TAPE_PLAY_DURATION)) return;
      const patch = this.createMicroPatch(ctx, bus, false);
      const t = ctx.currentTime + 0.006;
      TAPE_PLAY_VOICES.forEach((voice) => {
        this.microVoice(ctx, patch, t, voice);
      });
    } catch {
      // Optional tactile cue.
    }
  };

  /** Soft tape brake detent for pausing a voice card. Pure sine, two voices. */
  playTapeStop = (): void => {
    try {
      if (!this.canPlayMicro()) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;
      if (!this.reservePatch(TAPE_STOP_DURATION)) return;
      const patch = this.createMicroPatch(ctx, bus, false);
      const t = ctx.currentTime + 0.006;
      TAPE_STOP_VOICES.forEach((voice) => {
        this.microVoice(ctx, patch, t, voice);
      });
    } catch {
      // Optional tactile cue.
    }
  };

  /**
   * Wish launch: quiet ascending A-minor/add9 chimes (A4 → E5 → A5 → B5)
   * staggered across ignition and star-lock into the shared warm filter and
   * stereo micro-delay. Pure sine only, max four voices.
   */
  playWishLaunch = (): void => {
    try {
      if (!this.canPlayMicro()) return;
      const ctx = this.ctx;
      const bus = this.sfxBus;
      if (!ctx || !bus || ctx.state !== 'running') return;
      if (!this.reservePatch(WISH_LAUNCH_DURATION)) return;
      this.stopChapterCue();
      const patch = this.createMicroPatch(ctx, bus, true);
      const t = ctx.currentTime + 0.01;
      WISH_LAUNCH_NOTES.forEach((note) => {
        this.microVoice(ctx, patch, t + note.offset, {
          frequency: note.frequency,
          attack: note.attack,
          decay: note.decay,
          peak: note.peak,
        });
      });
    } catch {
      // Optional ritual cue.
    }
  };

  /**
   * Gently fades out any cuing chapter voice (interlude skip, unmount, hide).
   * Each sounding oscillator ramps linearly to exact zero over 18 ms before it
   * stops; node cleanup still rides on the regular onended handler.
   */
  stopChapterCue = (): void => {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed' || this.chapterVoices.size === 0) return;
    const now = ctx.currentTime;
    this.chapterVoices.forEach((voice) => {
      const { osc, gain } = voice;
      try {
        if (typeof gain.gain.cancelAndHoldAtTime === 'function') {
          gain.gain.cancelAndHoldAtTime(now);
        } else {
          const current = gain.gain.value;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(current, now);
        }
        gain.gain.linearRampToValueAtTime(0, now + CHAPTER_EVICT_FADE_SECONDS);
        osc.stop(now + CHAPTER_EVICT_FADE_SECONDS + 0.002);
      } catch {
        // The voice already ended or the context closed underneath it.
      }
    });
    this.chapterVoices.clear();
  };

  private canPlayMicro(): boolean {
    return !this.muted && this.duckSources.size === 0 && this.activePatches < MAX_CONCURRENT_SFX;
  }

  private reservePatch(durationSeconds: number): boolean {
    if (this.activePatches >= MAX_CONCURRENT_SFX) return false;
    this.activePatches += 1;
    window.setTimeout(() => {
      this.activePatches = Math.max(0, this.activePatches - 1);
    }, Math.max(0.08, durationSeconds) * 1000);
    return true;
  }

  private createMicroPatch(ctx: AudioContext, bus: AudioNode, warm = true): GainNode {
    const patch = ctx.createGain();
    patch.gain.value = 1;
    patch.connect(warm ? (this.warmFilter ?? bus) : bus);
    this.microVoiceCounts.set(patch, 0);
    return patch;
  }

  private retainPatch(patch: GainNode): void {
    this.microVoiceCounts.set(patch, (this.microVoiceCounts.get(patch) ?? 0) + 1);
  }

  private releasePatch(patch: GainNode): void {
    const remaining = (this.microVoiceCounts.get(patch) ?? 1) - 1;
    if (remaining > 0) {
      this.microVoiceCounts.set(patch, remaining);
      return;
    }
    this.microVoiceCounts.delete(patch);
    try {
      patch.disconnect();
    } catch {
      // Already disconnected.
    }
  }

  /**
   * One pure-sine motif voice: zero-anchored attack, exponential body, a 38 ms
   * linear landing on exact zero, stop 40 ms later, cleanup on ended.
   */
  private microVoice(
    ctx: AudioContext,
    patch: GainNode,
    start: number,
    spec: { frequency: number; attack: number; decay: number; peak: number; filterHz?: number },
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(spec.frequency, start);

    const end = start + spec.attack + spec.decay;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(spec.peak, start + spec.attack);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, end - CHAPTER_TAIL_FADE_SECONDS);
    gain.gain.linearRampToValueAtTime(0, end);

    let terminal: AudioNode = gain;
    let filter: BiquadFilterNode | null = null;
    if (spec.filterHz) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(spec.filterHz, start);
      filter.Q.value = 0.45;
      gain.connect(filter);
      terminal = filter;
    }

    osc.connect(gain);
    terminal.connect(patch);
    this.retainPatch(patch);

    const voice: ChapterVoice = { osc, gain, filter };
    this.chapterVoices.add(voice);

    osc.onended = () => {
      this.chapterVoices.delete(voice);
      try {
        osc.disconnect();
        gain.disconnect();
        filter?.disconnect();
      } catch {
        // Already disconnected.
      }
      this.releasePatch(patch);
    };

    osc.start(start);
    osc.stop(end + CHAPTER_STOP_PAD_SECONDS);
  }

  /** CHAPTER I — darkroom open-fifth bloom (A4 + E5) with a 12 ms A5 shutter tick. */
  private playMemoriesCue(ctx: AudioContext, bus: AudioNode, t: number): void {
    const patch = this.createMicroPatch(ctx, bus, true);
    this.microVoice(ctx, patch, t + 0.012, { frequency: 880, attack: 0.004, decay: 0.05, peak: 0.05 });
    this.microVoice(ctx, patch, t + 0.03, { frequency: 440, attack: 0.07, decay: 1.12, peak: 0.14, filterHz: 1900 });
    this.microVoice(ctx, patch, t + 0.075, { frequency: 659.25, attack: 0.07, decay: 1.02, peak: 0.098, filterHz: 2100 });
  }

  /** CHAPTER II — E3 room tone + B4/E5, velvety 140 ms attack, warm low-pass rolloff. */
  private playVoicesCue(ctx: AudioContext, bus: AudioNode, t: number): void {
    const patch = this.createMicroPatch(ctx, bus, false);
    this.microVoice(ctx, patch, t, { frequency: 164.81, attack: 0.14, decay: 1.22, peak: 0.16, filterHz: 700 });
    this.microVoice(ctx, patch, t + 0.022, { frequency: 493.88, attack: 0.14, decay: 1.12, peak: 0.1, filterHz: 1500 });
    this.microVoice(ctx, patch, t + 0.044, { frequency: 659.25, attack: 0.14, decay: 1.02, peak: 0.07, filterHz: 1900 });
  }

  /** CHAPTER III — reverent A-minor glass-harp arpeggio A4 → C5 → E5, staggered 135 ms. */
  private playLetterCue(ctx: AudioContext, bus: AudioNode, t: number): void {
    const patch = this.createMicroPatch(ctx, bus, true);
    this.microVoice(ctx, patch, t, { frequency: 440, attack: 0.022, decay: 0.92, peak: 0.14 });
    this.microVoice(ctx, patch, t + 0.135, { frequency: 523.25, attack: 0.022, decay: 0.86, peak: 0.12 });
    this.microVoice(ctx, patch, t + 0.27, { frequency: 659.25, attack: 0.022, decay: 0.8, peak: 0.098 });
  }

  /** CHAPTER IV — airy ascending E5 → A5 → B5 → E6 shimmer, staggered 115 ms, very light. */
  private playWishCue(ctx: AudioContext, bus: AudioNode, t: number): void {
    const patch = this.createMicroPatch(ctx, bus, true);
    this.microVoice(ctx, patch, t, { frequency: 659.25, attack: 0.018, decay: 0.68, peak: 0.074 });
    this.microVoice(ctx, patch, t + 0.115, { frequency: 880, attack: 0.018, decay: 0.64, peak: 0.062 });
    this.microVoice(ctx, patch, t + 0.23, { frequency: 987.77, attack: 0.018, decay: 0.58, peak: 0.05 });
    this.microVoice(ctx, patch, t + 0.345, { frequency: 1318.51, attack: 0.018, decay: 0.52, peak: 0.036 });
  }

  /** Three-beat pure-sine reveal arc (hush pad → glass chimes → resolving shimmer). */
  playMidnightReveal = (): void => {
    try {
      this.play('midnightReveal');
    } catch {
      // Audio is optional; the ceremony stays silent if the context is locked.
    }
  };

  /**
   * Soft-stops any reveal voice still sounding (skip, unmount, hidden tab).
   * Every voice fades linearly to zero over 18 ms before its oscillator stops;
   * no sounding node is ever cut off.
   */
  stopMidnightReveal = (): void => {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed' || this.revealVoices.size === 0) return;
    const now = ctx.currentTime;
    this.revealVoices.forEach((voice) => {
      const { osc, gain } = voice;
      try {
        if (typeof gain.gain.cancelAndHoldAtTime === 'function') {
          gain.gain.cancelAndHoldAtTime(now);
        } else {
          const current = gain.gain.value;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(current, now);
        }
        gain.gain.linearRampToValueAtTime(0, now + MIDNIGHT_SOFT_STOP_SECONDS);
        osc.stop(now + MIDNIGHT_SOFT_STOP_SECONDS + 0.002);
      } catch {
        // The voice already ended or the context closed underneath it.
      }
    });
    this.revealVoices.clear();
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

  /**
   * One pure-sine reveal voice: zero-anchored attack, exponential body, exact
   * 40 ms linear landing to zero, stop 50 ms later, disconnect on ended.
   * Tracked so a skip can fade it out instead of cutting a sounding node.
   */
  private midnightVoice(
    ctx: AudioContext,
    patch: GainNode,
    start: number,
    spec: {
      frequency: number;
      attack: number;
      decay: number;
      peak: number;
      filterHz?: number;
    },
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(spec.frequency, start);

    const decayEnd = start + spec.attack + spec.decay;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(spec.peak, start + spec.attack);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, decayEnd - MIDNIGHT_TAIL_SECONDS);
    gain.gain.linearRampToValueAtTime(0, decayEnd);

    let terminal: AudioNode = gain;
    let filter: BiquadFilterNode | null = null;
    if (spec.filterHz) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(spec.filterHz, start);
      filter.Q.value = 0.5;
      gain.connect(filter);
      terminal = filter;
    }

    osc.connect(gain);
    terminal.connect(patch);

    const voice: RevealVoice = { osc, gain, filter, patch };
    this.revealVoices.add(voice);
    osc.onended = () => {
      this.revealVoices.delete(voice);
      try {
        osc.disconnect();
        gain.disconnect();
        filter?.disconnect();
      } catch {
        // Already disconnected.
      }
      let patchStillUsed = false;
      this.revealVoices.forEach((other) => {
        if (other.patch === patch) patchStillUsed = true;
      });
      if (!patchStillUsed) {
        try {
          patch.disconnect();
        } catch {
          // Already disconnected.
        }
        if (this.revealPatch === patch) this.revealPatch = null;
      }
    };

    osc.start(start);
    osc.stop(decayEnd + MIDNIGHT_STOP_PAD_SECONDS);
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
   * Three-beat midnight ceremony in A minor, sitting in the BGM duck pocket.
   * Pure sine only, one shared patch gain, at most four concurrent voices.
   * Every envelope anchors at zero, lands linearly on exact zero over 40 ms,
   * stops 50 ms later, and disconnects on ended.
   */
  private playMidnightRevealPatch(ctx: AudioContext, bus: AudioNode, t: number): void {
    const destination = this.warmFilter ?? bus;

    // A still-sounding previous patch is faded, never disconnected mid-wave.
    this.stopMidnightReveal();

    const patch = ctx.createGain();
    patch.gain.value = MIDNIGHT_PATCH_GAIN;
    patch.connect(destination);
    this.revealPatch = patch;

    // Beat 1 — Hush & Seal: one warm low-passed A3 pad, 120 ms behind the tap.
    this.midnightVoice(ctx, patch, t + MIDNIGHT_SEAL_DELAY, MIDNIGHT_SEAL_NOTE);

    // Beat 2 — 2027 Ignition: three spaced glass chimes into the micro-delay.
    MIDNIGHT_ARP_NOTES.forEach((note, index) => {
      this.midnightVoice(ctx, patch, t + MIDNIGHT_ARP_DELAY + index * MIDNIGHT_ARP_STAGGER, note);
    });

    // Beat 3 — The Parting: one resolving E6 shimmer.
    this.midnightVoice(ctx, patch, t + MIDNIGHT_PART_DELAY, MIDNIGHT_SHIMMER);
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
