import { content } from '../data/content';
import { readMusicMuted, writeMusicMuted } from '../lib/storage';
import { soundEngine } from './soundEngine';

const BGM_LEVEL = 0.68;
const MIN_GAIN = 0.0001;

/** 3/4 at 90 BPM: 2s bars, 64s across the 32-bar arc. */
const BPM = 90;
const BEAT = 60 / BPM;
const EIGHTH = BEAT / 2;
const BAR = BEAT * 3;

const LOOKAHEAD_SECONDS = 0.15;
const SCHEDULER_INTERVAL_MS = 40;
const FORCE_STOP_DELAY_MS = 430;

const OSTINATO_PEDAL_MIDI = 76; // E5 — rings through every chord in the arc.
const OSTINATO_PEAK = 0.052;
const BELL_PEAK = 0.036;
const PAD_VOICE_PEAK = 0.023;
const BASS_GAIN_MAX = 0.062;

const PIANO_TONE_HZ = 1900;
const PAD_TONE_HZ = 750;
const PAD_MIN_HZ = 700;
const PAD_MAX_HZ = 800;
const BASS_TONE_HZ = 320;
const RUMBLE_FILTER_HZ = 40;
const RUMBLE_FILTER_Q = 0.7;

const DELAY_LEFT_SECONDS = 0.31;
const DELAY_RIGHT_SECONDS = 0.46;
const DELAY_TONE_HZ = 1400;
const DELAY_SEND_GAIN = 0.2;
const FEEDBACK_LEFT = 0.26;
const FEEDBACK_RIGHT = 0.23;
const DELAY_RETURN_GAIN = 0.85;

const NOTE_ATTACK_SECONDS = 0.015;
const NOTE_TAIL_LANDING_SECONDS = 0.02;
const NOTE_STOP_PAD_SECONDS = 0.04;
const NOTE_MAX_TAIL_SECONDS = 0.7;

const PAD_FREQ_GLIDE_SECONDS = 0.08;
const BASS_FREQ_GLIDE_SECONDS = 0.08;
const PAD_GAIN_GLIDE_SECONDS = 0.55;
const BASS_GAIN_GLIDE_SECONDS = 0.45;
const PAD_CUTOFF_GLIDE_SECONDS = 0.5;

type FadeInKind = 'gesture' | 'restore' | 'show' | 'unmute';
type FadeOutKind = 'duck' | 'mute' | 'hide';

type ChordKey = 'fmaj7' | 'g6' | 'am9' | 'em7g' | 'g' | 'em7' | 'am' | 'dm9' | 'e7sus4';

interface ChordDef {
  /** Four-voice warm pad (persistent sine/triangle oscillators glide to these). */
  pad: [number, number, number, number];
  /** Soft bass root. */
  bass: number;
  /** Three lower ostinato tones for one bar, alternating with the E5 pedal. */
  ostinato: [number, number, number];
}

const CHORDS: Record<ChordKey, ChordDef> = {
  fmaj7: { pad: [53, 57, 60, 64], bass: 41, ostinato: [69, 71, 72] }, // Fmaj7 / A4 B4 C5
  g6: { pad: [55, 59, 62, 64], bass: 43, ostinato: [74, 72, 71] }, // G6 / D5 C5 B4
  am9: { pad: [57, 60, 67, 71], bass: 45, ostinato: [69, 71, 72] }, // Am9 (A C G B over A; E5 pedal) / A4 B4 C5
  em7g: { pad: [55, 59, 62, 64], bass: 43, ostinato: [74, 72, 71] }, // Em7/G / D5 C5 B4
  g: { pad: [55, 59, 62, 67], bass: 43, ostinato: [74, 72, 71] }, // G / D5 C5 B4
  em7: { pad: [52, 55, 59, 62], bass: 40, ostinato: [67, 71, 74] }, // Em7 / G4 B4 D5
  am: { pad: [57, 60, 64, 69], bass: 45, ostinato: [72, 71, 69] }, // Am / C5 B4 A4
  dm9: { pad: [53, 57, 60, 64], bass: 38, ostinato: [69, 72, 74] }, // Dm9 (D bass + F A C E) / A4 C5 D5
  e7sus4: { pad: [52, 57, 59, 62], bass: 40, ostinato: [71, 74, 71] }, // E7sus4 / B4 D5 B4
};

/**
 * 32-bar harmonic arc in A minor / C major:
 * intimate -> rising -> cosmic bloom -> exhale back into bar 1.
 */
const BAR_PROGRESSION: ChordKey[] = [
  // Bars 1-8 — intimate: ostinato alone.
  'fmaj7', 'g6', 'am9', 'em7g', 'fmaj7', 'g', 'em7', 'am',
  // Bars 9-16 — rising: bass and warm pad enter.
  'fmaj7', 'g6', 'am9', 'em7g', 'dm9', 'e7sus4', 'am', 'g6',
  // Bars 17-24 — cosmic bloom: bell counter-melody and open pad.
  'am9', 'fmaj7', 'g6', 'em7g', 'fmaj7', 'g', 'dm9', 'e7sus4',
  // Bars 25-32 — exhale: upper shimmer and pad recede; bar 32 floats alone.
  'am', 'fmaj7', 'g6', 'em7g', 'dm9', 'e7sus4', 'am', 'g6',
];

const BAR_COUNT = BAR_PROGRESSION.length;
const LOOP_SECONDS = BAR * BAR_COUNT;

const PAD_DETUNES = [-4, 4, 3.5, -3.5];
const PAD_WEIGHTS = [1, 0.94, 0.98, 0.9];

interface MelodyNote {
  beat: number;
  midi: number;
  velocity: number;
}

/** Sparse high-register bell/piano counter-melody, keyed by 0-based bar index. */
const BELL_PHRASE: Record<number, MelodyNote[]> = {
  16: [ // bar 17 — Am9
    { beat: 0, midi: 88, velocity: 0.78 }, // E6
    { beat: 2, midi: 84, velocity: 0.64 }, // C6
  ],
  17: [ // bar 18 — Fmaj7
    { beat: 0.5, midi: 81, velocity: 0.66 }, // A5
    { beat: 2, midi: 88, velocity: 0.72 }, // E6
  ],
  18: [ // bar 19 — G6
    { beat: 0, midi: 86, velocity: 0.74 }, // D6
    { beat: 2.5, midi: 83, velocity: 0.6 }, // B5
  ],
  19: [ // bar 20 — Em7/G
    { beat: 0, midi: 83, velocity: 0.68 }, // B5
    { beat: 2, midi: 86, velocity: 0.68 }, // D6
  ],
  20: [ // bar 21 — Fmaj7
    { beat: 0, midi: 88, velocity: 0.76 }, // E6
    { beat: 2.5, midi: 84, velocity: 0.62 }, // C6
  ],
  21: [ // bar 22 — G
    { beat: 0, midi: 86, velocity: 0.7 }, // D6
    { beat: 1.5, midi: 83, velocity: 0.58 }, // B5
  ],
  22: [ // bar 23 — Dm9
    { beat: 0, midi: 81, velocity: 0.64 }, // A5
    { beat: 1.5, midi: 84, velocity: 0.64 }, // C6
    { beat: 2.5, midi: 88, velocity: 0.68 }, // E6
  ],
  23: [ // bar 24 — E7sus4
    { beat: 0.5, midi: 86, velocity: 0.68 }, // D6
    { beat: 2, midi: 83, velocity: 0.58 }, // B5
  ],
  24: [ // bar 25 — Am, first soft exhale echo
    { beat: 0, midi: 88, velocity: 0.74 }, // E6
  ],
  25: [ // bar 26 — Fmaj7, final distant shimmer
    { beat: 1, midi: 84, velocity: 0.66 }, // C6
  ],
};

type ArcSection = 'intimate' | 'rising' | 'bloom' | 'exhale';

interface ArcState {
  section: ArcSection;
  ostinatoLevel: number;
  padLevel: number;
  padCutoff: number;
  bassLevel: number;
  bellLevel: number;
}

type LoopEvent =
  | {
      kind: 'piano';
      offset: number;
      midi: number;
      velocity: number;
      decay: number;
      timbre: 'felt' | 'bell';
    }
  | { kind: 'pad'; offset: number; chordKey: ChordKey; level: number; cutoff: number }
  | { kind: 'bass'; offset: number; midi: number; level: number };

interface PersistentVoice {
  osc: OscillatorNode;
  gain: GainNode;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function humanize(seconds: number): number {
  return (Math.random() * 2 - 1) * seconds;
}

function randomCents(spread: number): number {
  return (Math.random() * 2 - 1) * spread;
}

function varyVelocity(base: number): number {
  return clamp(base * (0.9 + Math.random() * 0.18), 0.05, 1);
}

function arcForBar(barIdx: number): ArcState {
  if (barIdx < 8) {
    return {
      section: 'intimate',
      ostinatoLevel: 0.84,
      padLevel: 0,
      padCutoff: PAD_TONE_HZ,
      bassLevel: 0,
      bellLevel: 0,
    };
  }

  if (barIdx < 16) {
    const t = (barIdx - 8) / 7;
    return {
      section: 'rising',
      ostinatoLevel: 0.9 + t * 0.08,
      padLevel: 0.42 + t * 0.42,
      padCutoff: 736 + t * 18,
      bassLevel: 0.46 + t * 0.38,
      bellLevel: 0,
    };
  }

  if (barIdx < 24) {
    const t = (barIdx - 16) / 7;
    return {
      section: 'bloom',
      ostinatoLevel: 0.98 + t * 0.04,
      padLevel: 0.9 + t * 0.1,
      padCutoff: 752 + t * 38,
      bassLevel: 0.86 + t * 0.06,
      bellLevel: 1,
    };
  }

  if (barIdx === 31) {
    return {
      section: 'exhale',
      ostinatoLevel: 0.8,
      padLevel: 0,
      padCutoff: PAD_TONE_HZ,
      bassLevel: 0,
      bellLevel: 0,
    };
  }

  const t = clamp((barIdx - 24) / 6, 0, 1);
  return {
    section: 'exhale',
    ostinatoLevel: 0.96 - t * 0.14,
    padLevel: 0.84 * (1 - t * 0.75),
    padCutoff: 786 - t * 78,
    bassLevel: 0.84 * (1 - t * 0.6),
    bellLevel: barIdx === 24 ? 0.62 : barIdx === 25 ? 0.36 : 0,
  };
}

function supportsPanner(ctx: AudioContext): boolean {
  return typeof ctx.createStereoPanner === 'function';
}

/**
 * 3/4 midnight score or an optional looping file.
 * 32-bar A-minor / C-major arc: felt-piano E5 pedal ostinato, warm gliding
 * sine/triangle pad + bass, and a sparse cosmic bell counter-melody. One-shots
 * are capped at two oscillators and 0.7s tails; pad/bass are persistent voices.
 * A shared 40Hz high-pass and dual-tap 1400Hz-filtered stereo delay keep the
 * mix clean on mobile before the app's master limiter. Notes are dispatched
 * with a 150ms lookahead on a 40ms timer.
 */
export class BgmEngine {
  private ctx: AudioContext | null = null;
  private graphReady = false;

  private bgmGain: GainNode | null = null;
  private fileGain: GainNode | null = null;
  private pianoBus: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private bassBus: GainNode | null = null;

  private padVoices: PersistentVoice[] = [];
  private bassVoice: PersistentVoice | null = null;

  private started = false;
  private hidden = typeof document !== 'undefined' ? document.hidden : false;
  private playing = false;

  private readonly fileUrl: string;
  private fileAudio: HTMLAudioElement | null = null;
  private fileSource: MediaElementAudioSourceNode | null = null;
  private fileStartedOnce = false;
  private fileFailed = false;

  private muted = readMusicMuted();
  private listeners = new Set<() => void>();
  private duckSources = new Set<string>();

  private stopTimer = 0;
  private schedulerTimer = 0;
  private loopStartTime = 0;
  private loopEvents: LoopEvent[] = [];
  private loopEventIndex = 0;
  private activeSources = new Map<AudioScheduledSourceNode, () => void>();

  constructor(fileUrl = '') {
    this.fileUrl = fileUrl.trim();
  }

  isMuted = (): boolean => this.muted;

  getMutedSnapshot = (): boolean => this.muted;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /* ------------------------------ controls ------------------------------- */

  toggleMuted(): boolean {
    this.muted = !this.muted;
    writeMusicMuted(this.muted);
    this.listeners.forEach((listener) => listener());

    if (this.muted) {
      this.fadeOut('mute');
      this.requestStopAfterFade();
      return true;
    }

    this.clearStopTimer();
    if (!this.started || this.hidden) return false;
    if (!this.ensureGraph()) return false;
    this.resumeContext();
    this.startPlayback();
    this.applyPlaybackGain('unmute');
    return false;
  }

  /** Called from the app-wide pointer/touch/key unlock listeners. */
  onUserGesture(): void {
    const first = !this.started;
    this.started = true;
    if (!this.ensureGraph()) return;
    this.resumeContext();
    if (this.muted || this.hidden) return;

    if (first || !this.playing) {
      this.clearStopTimer();
      this.startPlayback();
      this.applyPlaybackGain(first ? 'gesture' : 'unmute');
    }
  }

  /** Fades out and pauses while the tab is hidden; fades back in on return. */
  setPageHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;

    if (hidden) {
      this.fadeOut('hide');
      this.requestStopAfterFade();
      return;
    }

    this.clearStopTimer();
    if (!this.started || this.muted) return;
    if (!this.ensureGraph()) return;
    this.resumeContext();
    this.startPlayback();
    this.applyPlaybackGain('show');
  }

  /** Holds the music at zero while any voice note is playing. */
  setDucking(source: string, active: boolean): void {
    const wasDucked = this.duckSources.size > 0;
    if (active) this.duckSources.add(source);
    else this.duckSources.delete(source);
    const isDucked = this.duckSources.size > 0;
    if (wasDucked === isDucked) return;

    if (isDucked) {
      this.fadeOut('duck');
      return;
    }

    if (!this.started || this.muted || this.hidden) return;
    if (!this.ensureGraph()) return;
    this.clearStopTimer();
    this.startPlayback();
    this.fadeIn('restore');
  }

  /* ------------------------------- graph --------------------------------- */

  private resumeContext(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    try {
      void ctx.resume().catch(() => undefined);
    } catch {
      // Resume can be blocked until the next gesture.
    }
  }

  /**
   * Single shared graph:
   * piano -> 1.9kHz LP -\
   * pad   -> 750Hz LP --+-> bgmBus -> 40Hz HPF -> bgmGain (0.68) -> limiter
   * bass  -> 320Hz LP --/
   * piano + pad -> dual-tap 0.31s/0.46s LP-1400Hz delay (wet 0.20) -> bgmBus
   */
  private ensureGraph(): boolean {
    const sharedCtx = soundEngine.getContext();
    const destination = soundEngine.getMusicInput();
    if (!sharedCtx || !destination) return false;
    if (this.graphReady && this.ctx === sharedCtx && this.bgmGain) return true;

    this.teardownPersistentVoices();
    this.stopPlayback();
    this.teardownFile();

    try {
      const ctx = sharedCtx;
      const bgmGain = ctx.createGain();
      bgmGain.gain.value = 0;

      const bgmBus = ctx.createGain();
      bgmBus.gain.value = 1;

      const pianoBus = ctx.createGain();
      pianoBus.gain.value = 1;
      const pianoFilter = ctx.createBiquadFilter();
      pianoFilter.type = 'lowpass';
      pianoFilter.frequency.value = PIANO_TONE_HZ;
      pianoFilter.Q.value = 0.45;
      pianoBus.connect(pianoFilter);
      pianoFilter.connect(bgmBus);

      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = PAD_TONE_HZ;
      padFilter.Q.value = 0.4;
      padFilter.connect(bgmBus);

      const bassBus = ctx.createGain();
      bassBus.gain.value = 1;
      const bassFilter = ctx.createBiquadFilter();
      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = BASS_TONE_HZ;
      bassFilter.Q.value = 0.55;
      bassBus.connect(bassFilter);
      bassFilter.connect(bgmBus);

      // Shared dual-tap stereo delay: 0.31s left, 0.46s right, LP 1400Hz,
      // feedback strictly below 0.28, wet send 0.20.
      const delaySend = ctx.createGain();
      delaySend.gain.value = DELAY_SEND_GAIN;
      pianoFilter.connect(delaySend);
      padFilter.connect(delaySend);

      const delayL = ctx.createDelay(1);
      delayL.delayTime.value = DELAY_LEFT_SECONDS;
      const delayR = ctx.createDelay(1);
      delayR.delayTime.value = DELAY_RIGHT_SECONDS;

      const delayFilterL = ctx.createBiquadFilter();
      delayFilterL.type = 'lowpass';
      delayFilterL.frequency.value = DELAY_TONE_HZ;
      delayFilterL.Q.value = 0.4;
      const delayFilterR = ctx.createBiquadFilter();
      delayFilterR.type = 'lowpass';
      delayFilterR.frequency.value = DELAY_TONE_HZ;
      delayFilterR.Q.value = 0.4;

      const feedbackL = ctx.createGain();
      feedbackL.gain.value = FEEDBACK_LEFT;
      const feedbackR = ctx.createGain();
      feedbackR.gain.value = FEEDBACK_RIGHT;

      const returnL = ctx.createGain();
      returnL.gain.value = DELAY_RETURN_GAIN;
      const returnR = ctx.createGain();
      returnR.gain.value = DELAY_RETURN_GAIN;

      delaySend.connect(delayL);
      delayL.connect(delayFilterL);
      delayFilterL.connect(feedbackL);
      feedbackL.connect(delayL);
      delayFilterL.connect(returnL);

      delaySend.connect(delayR);
      delayR.connect(delayFilterR);
      delayFilterR.connect(feedbackR);
      feedbackR.connect(delayR);
      delayFilterR.connect(returnR);

      const connectReturn = (node: AudioNode, pan: number) => {
        if (!supportsPanner(ctx)) {
          node.connect(bgmBus);
          return;
        }
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        node.connect(panner);
        panner.connect(bgmBus);
      };
      connectReturn(returnL, -0.62);
      connectReturn(returnR, 0.62);

      // Shared 40Hz high-pass before the BGM level gain and shared limiter.
      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'highpass';
      rumbleFilter.frequency.value = RUMBLE_FILTER_HZ;
      rumbleFilter.Q.value = RUMBLE_FILTER_Q;
      bgmBus.connect(rumbleFilter);
      rumbleFilter.connect(bgmGain);

      const fileGain = ctx.createGain();
      fileGain.gain.value = 0.9;
      fileGain.connect(bgmGain);
      bgmGain.connect(destination);

      this.ctx = ctx;
      this.bgmGain = bgmGain;
      this.fileGain = fileGain;
      this.pianoBus = pianoBus;
      this.padFilter = padFilter;
      this.bassBus = bassBus;
      this.graphReady = true;
      return true;
    } catch {
      this.ctx = null;
      this.bgmGain = null;
      this.fileGain = null;
      this.pianoBus = null;
      this.padFilter = null;
      this.bassBus = null;
      this.graphReady = false;
      return false;
    }
  }

  /* ------------------------------- fades --------------------------------- */

  /** Holds the current computed value, then schedules a safe ramp (or setTarget). */
  private cancelAndHold(param: AudioParam, now: number): void {
    const anchor = param.value;
    try {
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(anchor, now);
      }
    } catch {
      try {
        param.cancelScheduledValues(now);
        param.setValueAtTime(anchor, now);
      } catch {
        // The context was closed.
      }
    }
  }

  private fadeIn(kind: FadeInKind): void {
    const ctx = this.ctx;
    const gain = this.bgmGain?.gain;
    if (!ctx || !gain) return;
    const now = ctx.currentTime;
    this.cancelAndHold(gain, now);
    if (kind === 'gesture' || kind === 'show') {
      // ~2s audible fade-in (95% at three time constants).
      gain.setTargetAtTime(BGM_LEVEL, now, 0.65);
    } else if (kind === 'restore') {
      // ~1.2s return after a voice note.
      gain.setTargetAtTime(BGM_LEVEL, now, 0.4);
    } else {
      gain.setTargetAtTime(BGM_LEVEL, now, 0.45);
    }
  }

  private fadeOut(kind: FadeOutKind): void {
    const ctx = this.ctx;
    const gain = this.bgmGain?.gain;
    if (!ctx || !gain) return;
    const now = ctx.currentTime;
    this.cancelAndHold(gain, now);
    const seconds = kind === 'duck' ? 0.35 : 0.32;
    gain.linearRampToValueAtTime(0, now + seconds);
  }

  private applyPlaybackGain(firstKind: FadeInKind): void {
    if (!this.playing) return;
    if (this.duckSources.size > 0) this.fadeOut('duck');
    else this.fadeIn(firstKind);
  }

  private shouldPlay(): boolean {
    return this.started && !this.muted && !this.hidden;
  }

  private clearStopTimer(): void {
    if (this.stopTimer) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = 0;
    }
  }

  private requestStopAfterFade(): void {
    this.clearStopTimer();
    this.stopTimer = window.setTimeout(() => {
      this.stopTimer = 0;
      if (this.shouldPlay()) return;
      this.stopPlayback();
    }, FORCE_STOP_DELAY_MS);
  }

  /* ------------------------------ playback -------------------------------- */

  private startPlayback(): void {
    if (this.playing) return;
    if (!this.ensureGraph()) return;
    if (this.fileUrl && !this.fileFailed) {
      this.startFile();
      return;
    }
    this.startProcedural();
  }

  private stopPlayback(): void {
    this.playing = false;
    this.stopScheduler();
    if (this.fileAudio) {
      try {
        this.fileAudio.pause();
      } catch {
        // The element was already released.
      }
    }
  }

  private startProcedural(): void {
    const ctx = this.ctx;
    if (!ctx || !this.pianoBus || !this.padFilter || !this.bassBus) return;
    if (!this.ensurePersistentVoices(ctx)) return;

    this.stopScheduler();
    this.playing = true;
    this.loopStartTime = ctx.currentTime + 0.14;
    this.loopEvents = this.buildLoopEvents();
    this.loopEventIndex = 0;

    const now = ctx.currentTime;
    this.padFilter.frequency.cancelScheduledValues(now);
    this.padFilter.frequency.setValueAtTime(PAD_TONE_HZ, now);
    this.silencePersistentVoices(now);

    this.scheduleLoop();
    this.schedulerTimer = window.setInterval(this.scheduleLoop, SCHEDULER_INTERVAL_MS);
  }

  private stopScheduler(): void {
    if (this.schedulerTimer) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = 0;
    }
    const sources = Array.from(this.activeSources.entries());
    this.activeSources.clear();
    sources.forEach(([source, cleanup]) => {
      try {
        source.stop();
      } catch {
        // Already stopped or never started.
      }
      cleanup();
    });
    this.loopEvents = [];
    this.loopEventIndex = 0;
  }

  /* ----------------------- persistent glide voices ----------------------- */

  private ensurePersistentVoices(ctx: AudioContext): boolean {
    if (this.padVoices.length === 4 && this.bassVoice) return true;
    const padFilter = this.padFilter;
    const bassBus = this.bassBus;
    if (!padFilter || !bassBus) return false;

    this.teardownPersistentVoices();

    try {
      const startAt = ctx.currentTime + 0.02;
      const firstChord = CHORDS[BAR_PROGRESSION[0]];

      for (let i = 0; i < 4; i += 1) {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = midiToHz(firstChord.pad[i]);
        osc.detune.value = PAD_DETUNES[i];
        const gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(padFilter);
        osc.start(startAt);
        this.padVoices.push({ osc, gain });
      }

      const bassOsc = ctx.createOscillator();
      bassOsc.type = 'triangle';
      bassOsc.frequency.value = midiToHz(firstChord.bass);
      const bassGain = ctx.createGain();
      bassGain.gain.value = 0;
      bassOsc.connect(bassGain);
      bassGain.connect(bassBus);
      bassOsc.start(startAt);
      this.bassVoice = { osc: bassOsc, gain: bassGain };
      return true;
    } catch {
      this.teardownPersistentVoices();
      return false;
    }
  }

  private silencePersistentVoices(now: number): void {
    this.padVoices.forEach(({ osc, gain }) => {
      osc.frequency.cancelScheduledValues(now);
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.4);
    });
    if (this.bassVoice) {
      this.bassVoice.osc.frequency.cancelScheduledValues(now);
      this.bassVoice.gain.gain.cancelScheduledValues(now);
      this.bassVoice.gain.gain.setTargetAtTime(0, now, 0.4);
    }
  }

  private teardownPersistentVoices(): void {
    const now = this.ctx?.currentTime ?? 0;
    const voices: PersistentVoice[] = this.bassVoice
      ? [...this.padVoices, this.bassVoice]
      : [...this.padVoices];
    this.padVoices = [];
    this.bassVoice = null;

    voices.forEach(({ osc, gain }) => {
      try {
        osc.stop(now);
      } catch {
        // Already stopped.
      }
      this.disconnectAll([osc, gain]);
    });
  }

  /* ----------------------------- file override ---------------------------- */

  private startFile(): void {
    const ctx = this.ctx;
    const fileGain = this.fileGain;
    if (!ctx || !fileGain || !this.fileUrl) {
      this.startProcedural();
      return;
    }

    if (this.fileAudio && this.fileSource) {
      this.playing = true;
      this.playFileElement();
      return;
    }

    try {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.src = this.fileUrl;
      const source = ctx.createMediaElementSource(audio);
      source.connect(fileGain);
      this.fileAudio = audio;
      this.fileSource = source;
      this.playing = true;
      audio.addEventListener(
        'error',
        () => {
          if (this.fileAudio === audio) this.failFile();
        },
        { once: true },
      );
      this.playFileElement();
    } catch {
      this.failFile();
    }
  }

  private playFileElement(): void {
    const audio = this.fileAudio;
    if (!audio) return;
    const onBlocked = () => {
      if (this.fileAudio !== audio) return;
      if (!this.fileStartedOnce) {
        this.failFile();
      } else {
        // A blocked resume after backgrounding retries on the next gesture.
        this.playing = false;
      }
    };
    try {
      const attempt = audio.play();
      if (attempt && typeof attempt.then === 'function') {
        attempt
          .then(() => {
            if (this.fileAudio === audio) this.fileStartedOnce = true;
          })
          .catch(onBlocked);
      } else {
        this.fileStartedOnce = true;
      }
    } catch {
      onBlocked();
    }
  }

  private teardownFile(): void {
    const audio = this.fileAudio;
    this.fileAudio = null;
    if (audio) {
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // Nothing useful left to do with the element.
      }
    }
    try {
      this.fileSource?.disconnect();
    } catch {
      // Already disconnected.
    }
    this.fileSource = null;
    this.fileStartedOnce = false;
  }

  private failFile(): void {
    this.teardownFile();
    this.fileFailed = true;
    this.playing = false;
    if (this.shouldPlay()) this.startProcedural();
  }

  /* ------------------------------ scheduler ------------------------------- */

  /** Precompute one humanized 32-bar arc as an ordered list of events. */
  private buildLoopEvents(): LoopEvent[] {
    const events: LoopEvent[] = [];

    for (let barIdx = 0; barIdx < BAR_COUNT; barIdx += 1) {
      const chordKey = BAR_PROGRESSION[barIdx];
      const chord = CHORDS[chordKey];
      const arc = arcForBar(barIdx);
      const barStart = barIdx * BAR;

      // Flowing 8th-note ostinato: E5 pedal alternating with three moving tones.
      for (let slot = 0; slot < 6; slot += 1) {
        const isPedal = slot % 2 === 0;
        const lowerIndex = Math.floor(slot / 2);
        const midi = isPedal ? OSTINATO_PEDAL_MIDI : chord.ostinato[lowerIndex];
        const baseVelocity = isPedal ? (slot === 0 ? 0.46 : 0.43) : slot === 5 ? 0.8 : 0.76;
        const decay = clamp(
          isPedal ? 0.5 + humanize(0.04) : 0.64 + humanize(0.04),
          0.3,
          NOTE_MAX_TAIL_SECONDS,
        );
        events.push({
          kind: 'piano',
          offset: barStart + slot * EIGHTH + humanize(0.009),
          midi,
          velocity: varyVelocity(baseVelocity * arc.ostinatoLevel),
          decay,
          timbre: 'felt',
        });
      }

      // Persistent pad/bass targets are sent every bar so zero-level bars
      // (1-8 and 32) smoothly glide them silent for the loop reset.
      events.push({
        kind: 'pad',
        offset: barStart + humanize(0.006),
        chordKey,
        level: arc.padLevel,
        cutoff: arc.padCutoff,
      });
      events.push({
        kind: 'bass',
        offset: barStart + humanize(0.006),
        midi: chord.bass,
        level: arc.bassLevel,
      });
      events.push({
        kind: 'bass',
        offset: barStart + BAR * 0.62,
        midi: chord.bass,
        level: arc.bassLevel * 0.68,
      });

      if (arc.bellLevel > 0.01) {
        const phrase = BELL_PHRASE[barIdx] ?? [];
        phrase.forEach((note) => {
          const decay = clamp(0.66 + humanize(0.03), 0.4, NOTE_MAX_TAIL_SECONDS);
          events.push({
            kind: 'piano',
            offset: barStart + note.beat * BEAT + humanize(0.011),
            midi: note.midi,
            velocity: varyVelocity(note.velocity * arc.bellLevel),
            decay,
            timbre: 'bell',
          });
        });
      }
    }

    return events.sort((a, b) => a.offset - b.offset);
  }

  /**
   * Web Audio lookahead: runs every 40ms and dispatches events that start
   * inside the next 150ms of audioCtx.currentTime. The interval tick itself
   * never plays a note directly.
   */
  private scheduleLoop = (): void => {
    const ctx = this.ctx;
    if (!ctx || !this.playing || !this.shouldPlay()) return;

    const now = ctx.currentTime;
    if (this.loopStartTime + LOOP_SECONDS < now - 0.25) {
      // Recover from an unusually long gap without dumping a burst of past notes.
      this.loopStartTime = now + 0.14;
      this.loopEvents = this.buildLoopEvents();
      this.loopEventIndex = 0;
    }

    const horizon = now + LOOKAHEAD_SECONDS;
    let guard = 0;
    while (guard < 96) {
      if (this.loopEventIndex >= this.loopEvents.length) {
        const nextStart = this.loopStartTime + LOOP_SECONDS;
        if (nextStart - 0.02 > horizon) break;
        this.loopStartTime = nextStart;
        this.loopEvents = this.buildLoopEvents();
        this.loopEventIndex = 0;
      }

      const event = this.loopEvents[this.loopEventIndex];
      if (!event) break;
      const when = this.loopStartTime + event.offset;
      if (when > horizon) break;

      const startAt = Math.max(when, now + 0.005);
      if (event.kind === 'pad') {
        this.schedulePadChord(startAt, CHORDS[event.chordKey], event.level, event.cutoff);
      } else if (event.kind === 'bass') {
        this.scheduleBass(startAt, event.midi, event.level);
      } else {
        this.schedulePianoNote(startAt, event.midi, event.velocity, event.decay, event.timbre);
      }
      this.loopEventIndex += 1;
      guard += 1;
    }
  };

  /* ------------------------------ voices ---------------------------------- */

  private trackSource(source: AudioScheduledSourceNode, cleanup: () => void): void {
    this.activeSources.set(source, cleanup);
    source.addEventListener(
      'ended',
      () => {
        if (!this.activeSources.has(source)) return;
        this.activeSources.delete(source);
        cleanup();
      },
      { once: true },
    );
  }

  private disconnectAll(nodes: AudioNode[]): void {
    nodes.forEach((node) => {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    });
  }

  /** Glide the four persistent pad oscillators into the current bar's chord. */
  private schedulePadChord(start: number, chord: ChordDef, level: number, cutoff: number): void {
    const ctx = this.ctx;
    const padFilter = this.padFilter;
    if (!ctx || !padFilter || this.padVoices.length !== 4) return;

    const anchor = Math.max(start, ctx.currentTime + 0.005);
    padFilter.frequency.setTargetAtTime(
      clamp(cutoff, PAD_MIN_HZ, PAD_MAX_HZ),
      anchor,
      PAD_CUTOFF_GLIDE_SECONDS,
    );

    const levelClamped = clamp(level, 0, 1);
    this.padVoices.forEach((voice, index) => {
      voice.osc.frequency.setTargetAtTime(
        midiToHz(chord.pad[index]),
        anchor,
        PAD_FREQ_GLIDE_SECONDS,
      );
      const targetGain = PAD_VOICE_PEAK * levelClamped * PAD_WEIGHTS[index];
      voice.gain.gain.setTargetAtTime(targetGain, anchor, PAD_GAIN_GLIDE_SECONDS);
    });
  }

  /** Glide the single persistent triangle bass between roots and arc levels. */
  private scheduleBass(start: number, midi: number, level: number): void {
    const ctx = this.ctx;
    const bass = this.bassVoice;
    if (!ctx || !bass) return;

    const anchor = Math.max(start, ctx.currentTime + 0.005);
    bass.osc.frequency.setTargetAtTime(midiToHz(midi), anchor, BASS_FREQ_GLIDE_SECONDS);
    const targetGain = BASS_GAIN_MAX * clamp(level, 0, 1);
    bass.gain.gain.setTargetAtTime(targetGain, anchor, BASS_GAIN_GLIDE_SECONDS);
  }

  /**
   * Felt piano / celesta one-shot: warm triangle fundamental + quiet sine
   * octave harmonic (max two oscillators), 15ms linear attack, exponential
   * decay to 0.0001, 20ms linear landing at zero, stop +40ms, and full
   * per-note disconnect on ended. Tails are clamped to 0.7s so 8th notes
   * never stack into a voice pileup.
   */
  private schedulePianoNote(
    start: number,
    midi: number,
    velocity: number,
    decaySeconds: number,
    timbre: 'felt' | 'bell',
  ): void {
    const ctx = this.ctx;
    const bus = this.pianoBus;
    if (!ctx || !bus) return;

    const anchor = Math.max(start, ctx.currentTime + 0.005);
    const frequency = midiToHz(midi);
    const voicePeak = timbre === 'bell' ? BELL_PEAK : OSTINATO_PEAK;
    const safePeak = Math.max(MIN_GAIN, clamp(velocity, 0.02, 1) * voicePeak);
    const duration = clamp(decaySeconds, 0.3, NOTE_MAX_TAIL_SECONDS);
    const end = anchor + duration;

    const noteGain = ctx.createGain();
    noteGain.gain.value = 0;
    noteGain.gain.setValueAtTime(0, anchor);
    noteGain.gain.linearRampToValueAtTime(safePeak, anchor + NOTE_ATTACK_SECONDS);
    noteGain.gain.exponentialRampToValueAtTime(MIN_GAIN, end - NOTE_TAIL_LANDING_SECONDS);
    noteGain.gain.linearRampToValueAtTime(0, end);
    noteGain.connect(bus);

    const main = ctx.createOscillator();
    main.type = 'triangle';
    main.frequency.setValueAtTime(frequency, anchor);
    main.detune.setValueAtTime(randomCents(1.6), anchor);
    const mainLayer = ctx.createGain();
    mainLayer.gain.value = 0.82;
    main.connect(mainLayer);
    mainLayer.connect(noteGain);

    const harmonic = ctx.createOscillator();
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(frequency * 2, anchor);
    harmonic.detune.setValueAtTime(randomCents(2.2), anchor);
    const harmonicLayer = ctx.createGain();
    harmonicLayer.gain.value = 0.18;
    harmonic.connect(harmonicLayer);
    harmonicLayer.connect(noteGain);

    const stopAt = end + NOTE_STOP_PAD_SECONDS;
    main.start(anchor);
    harmonic.start(anchor);
    main.stop(stopAt);
    harmonic.stop(stopAt);

    const cleanup = () =>
      this.disconnectAll([main, harmonic, mainLayer, harmonicLayer, noteGain]);
    this.trackSource(main, cleanup);
    this.trackSource(harmonic, cleanup);
  }
}

export const bgmEngine = new BgmEngine(content.media.bgmUrl ?? '');
