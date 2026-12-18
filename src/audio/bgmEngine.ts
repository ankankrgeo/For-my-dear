import { content } from '../data/content';
import { readMusicMuted, writeMusicMuted } from '../lib/storage';
import { soundEngine } from './soundEngine';

const BGM_LEVEL = 0.84;
const MIN_GAIN = 0.0001;
const RELEASE_TAIL = 0.02;

/** 3/4 at 90 BPM: 2s bars, 64s across the 32-bar arc. */
const BPM = 90;
const BEAT = 60 / BPM;
const EIGHTH = BEAT / 2;
const BAR = BEAT * 3;

const LOOKAHEAD_SECONDS = 0.1;
const SCHEDULER_INTERVAL_MS = 25;
const FORCE_STOP_DELAY_MS = 430;

const OSTINATO_PEDAL_MIDI = 76; // E5 — rings through every chord in the arc.
const PIANO_VOICE_PEAK = 0.072;
const BELL_VOICE_PEAK = 0.06;
const PAD_VOICE_PEAK = 0.024;
const BASS_VOICE_PEAK = 0.082;

const PIANO_TONE_HZ = 1900;
const PAD_BASE_HZ = 680;
const PAD_BLOOM_HZ = 790;
const PAD_MIN_HZ = 640;
const PAD_MAX_HZ = 800;
const BASS_TONE_HZ = 340;

const AMBIENCE_SEND = 0.25;
const HALL_SECONDS = 1.8;
const HALL_LOWPASS_HZ = 2300;

type FadeInKind = 'gesture' | 'restore' | 'show' | 'unmute';
type FadeOutKind = 'duck' | 'mute' | 'hide';

type ChordKey = 'fmaj7' | 'g6' | 'am9' | 'em7g' | 'g' | 'em7' | 'am' | 'dm9' | 'e7sus4';

interface ChordDef {
  /** Warm organ/string pad voices in MIDI note numbers, low to high. */
  pad: number[];
  /** Soft bass root. */
  bass: number;
  /** Three lower ostinato tones for one bar, alternating with the E5 pedal. */
  ostinato: [number, number, number];
}

const CHORDS: Record<ChordKey, ChordDef> = {
  fmaj7: { pad: [53, 57, 60, 64], bass: 41, ostinato: [69, 71, 72] }, // Fmaj7 / A4 B4 C5
  g6: { pad: [55, 59, 62, 64], bass: 43, ostinato: [74, 72, 71] }, // G6 / D5 C5 B4
  am9: { pad: [57, 60, 64, 67, 71], bass: 45, ostinato: [69, 71, 72] }, // Am9 / A4 B4 C5
  em7g: { pad: [55, 59, 62, 64], bass: 43, ostinato: [74, 72, 71] }, // Em7/G / D5 C5 B4
  g: { pad: [55, 59, 62, 67], bass: 43, ostinato: [74, 72, 71] }, // G / D5 C5 B4
  em7: { pad: [52, 55, 59, 62], bass: 40, ostinato: [67, 71, 74] }, // Em7 / G4 B4 D5
  am: { pad: [57, 60, 64, 69], bass: 45, ostinato: [72, 71, 69] }, // Am / C5 B4 A4
  dm9: { pad: [50, 53, 57, 60, 64], bass: 38, ostinato: [69, 72, 74] }, // Dm9 / A4 C5 D5
  e7sus4: { pad: [52, 57, 59, 62, 64], bass: 40, ostinato: [71, 74, 71] }, // E7sus4 / B4 D5 B4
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

interface MelodyNote {
  beat: number;
  midi: number;
  velocity: number;
  decay: number;
}

/** Sparse high-register bell/piano counter-melody, keyed by 0-based bar index. */
const BELL_PHRASE: Record<number, MelodyNote[]> = {
  16: [ // bar 17 — Am9
    { beat: 0, midi: 88, velocity: 0.78, decay: 2.8 }, // E6
    { beat: 2, midi: 84, velocity: 0.64, decay: 2.4 }, // C6
  ],
  17: [ // bar 18 — Fmaj7
    { beat: 0.5, midi: 81, velocity: 0.66, decay: 2.5 }, // A5
    { beat: 2, midi: 88, velocity: 0.72, decay: 2.8 }, // E6
  ],
  18: [ // bar 19 — G6
    { beat: 0, midi: 86, velocity: 0.74, decay: 2.6 }, // D6
    { beat: 2.5, midi: 83, velocity: 0.6, decay: 2.5 }, // B5
  ],
  19: [ // bar 20 — Em7/G
    { beat: 0, midi: 83, velocity: 0.68, decay: 2.5 }, // B5
    { beat: 2, midi: 86, velocity: 0.68, decay: 2.6 }, // D6
  ],
  20: [ // bar 21 — Fmaj7
    { beat: 0, midi: 88, velocity: 0.76, decay: 2.9 }, // E6
    { beat: 2.5, midi: 84, velocity: 0.62, decay: 2.5 }, // C6
  ],
  21: [ // bar 22 — G
    { beat: 0, midi: 86, velocity: 0.7, decay: 2.6 }, // D6
    { beat: 1.5, midi: 83, velocity: 0.58, decay: 2.4 }, // B5
  ],
  22: [ // bar 23 — Dm9
    { beat: 0, midi: 81, velocity: 0.64, decay: 2.5 }, // A5
    { beat: 1.5, midi: 84, velocity: 0.64, decay: 2.5 }, // C6
    { beat: 2.5, midi: 88, velocity: 0.68, decay: 2.8 }, // E6
  ],
  23: [ // bar 24 — E7sus4
    { beat: 0.5, midi: 86, velocity: 0.68, decay: 3.0 }, // D6
    { beat: 2, midi: 83, velocity: 0.58, decay: 2.8 }, // B5
  ],
  24: [ // bar 25 — Am, first soft exhale echo
    { beat: 0, midi: 88, velocity: 0.74, decay: 2.8 }, // E6
  ],
  25: [ // bar 26 — Fmaj7, final distant shimmer
    { beat: 1, midi: 84, velocity: 0.66, decay: 2.6 }, // C6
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
  | { kind: 'bass'; offset: number; midi: number; level: number; decay: number };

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
      padCutoff: PAD_BASE_HZ,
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
      padCutoff: PAD_BASE_HZ + t * 36,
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
      padCutoff: PAD_BLOOM_HZ - 40 + t * 40,
      bassLevel: 0.86 + t * 0.06,
      bellLevel: 1,
    };
  }

  if (barIdx === 31) {
    return {
      section: 'exhale',
      ostinatoLevel: 0.8,
      padLevel: 0,
      padCutoff: PAD_BASE_HZ,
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
 * 32-bar A-minor / C-major arc: felt-piano E5 pedal ostinato, warm organ/string
 * pad, deep bass pulse, and a sparse cosmic bell counter-melody. Everything
 * shares one filter per voice family plus a single pre-generated convolution
 * hall and feeds the app's master limiter. Notes are dispatched by a 25ms
 * lookahead scheduler with a 100ms horizon so UI work never lands on the clock.
 */
export class BgmEngine {
  private ctx: AudioContext | null = null;
  private graphReady = false;

  private bgmGain: GainNode | null = null;
  private fileGain: GainNode | null = null;
  private pianoBus: GainNode | null = null;
  private padLeftBus: GainNode | null = null;
  private padRightBus: GainNode | null = null;
  private bassBus: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;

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
   * piano -> piano filter (1.9kHz) -\
   * pad   -> pad filter (0.68-0.8kHz) -> bgmBus -> bgmGain -> shared limiter
   * bass  -> bass filter (340Hz) -----/
   * piano + pad filters -> shared convolution hall (25% send) -> bgmGain
   */
  private ensureGraph(): boolean {
    const sharedCtx = soundEngine.getContext();
    const destination = soundEngine.getMusicInput();
    if (!sharedCtx || !destination) return false;
    if (this.graphReady && this.ctx === sharedCtx && this.bgmGain) return true;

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

      const padSum = ctx.createGain();
      padSum.gain.value = 1;
      const padLeftBus = ctx.createGain();
      const padRightBus = ctx.createGain();
      if (supportsPanner(ctx)) {
        const panL = ctx.createStereoPanner();
        panL.pan.value = -0.26;
        const panR = ctx.createStereoPanner();
        panR.pan.value = 0.26;
        padLeftBus.connect(panL);
        panL.connect(padSum);
        padRightBus.connect(panR);
        panR.connect(padSum);
      } else {
        padLeftBus.connect(padSum);
        padRightBus.connect(padSum);
      }
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = PAD_BASE_HZ;
      padFilter.Q.value = 0.35;
      padSum.connect(padFilter);
      padFilter.connect(bgmBus);

      const bassBus = ctx.createGain();
      bassBus.gain.value = 1;
      const bassFilter = ctx.createBiquadFilter();
      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = BASS_TONE_HZ;
      bassFilter.Q.value = 0.55;
      bassBus.connect(bassFilter);
      bassFilter.connect(bgmBus);

      // One shared hall reverb built from a pre-generated, low-passed stereo IR.
      const ambienceSend = ctx.createGain();
      ambienceSend.gain.value = AMBIENCE_SEND;
      pianoFilter.connect(ambienceSend);
      padFilter.connect(ambienceSend);
      const convolver = ctx.createConvolver();
      convolver.normalize = true;
      convolver.buffer = this.createHallImpulse(ctx);
      ambienceSend.connect(convolver);
      const ambienceReturn = ctx.createGain();
      ambienceReturn.gain.value = 1;
      convolver.connect(ambienceReturn);
      ambienceReturn.connect(bgmGain);

      bgmBus.connect(bgmGain);

      const fileGain = ctx.createGain();
      fileGain.gain.value = 0.9;
      fileGain.connect(bgmGain);
      bgmGain.connect(destination);

      this.ctx = ctx;
      this.bgmGain = bgmGain;
      this.fileGain = fileGain;
      this.pianoBus = pianoBus;
      this.padLeftBus = padLeftBus;
      this.padRightBus = padRightBus;
      this.bassBus = bassBus;
      this.padFilter = padFilter;
      this.graphReady = true;
      return true;
    } catch {
      this.ctx = null;
      this.bgmGain = null;
      this.fileGain = null;
      this.pianoBus = null;
      this.padLeftBus = null;
      this.padRightBus = null;
      this.bassBus = null;
      this.padFilter = null;
      this.graphReady = false;
      return false;
    }
  }

  private createHallImpulse(ctx: AudioContext): AudioBuffer {
    const rate = Math.max(1, ctx.sampleRate);
    const length = Math.max(1, Math.floor(rate * HALL_SECONDS));
    const impulse = ctx.createBuffer(2, length, rate);
    const lowpassCoeff = 1 - Math.exp((-2 * Math.PI * HALL_LOWPASS_HZ) / rate);

    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      let smooth = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / rate;
        const white = Math.random() * 2 - 1;
        smooth += lowpassCoeff * (white - smooth);
        const decay = Math.exp((-6.2 * t) / HALL_SECONDS);
        const fadeIn = Math.min(1, t / 0.016);
        const fadeOut = Math.max(0, Math.min(1, (HALL_SECONDS - t) / 0.09));
        data[i] = smooth * decay * fadeIn * fadeOut;
      }
    }
    return impulse;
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
    if (!ctx || !this.pianoBus || !this.padLeftBus || !this.bassBus || !this.padFilter) return;
    this.stopScheduler();
    this.playing = true;
    this.loopStartTime = ctx.currentTime + 0.14;
    this.loopEvents = this.buildLoopEvents();
    this.loopEventIndex = 0;

    const now = ctx.currentTime;
    this.padFilter.frequency.cancelScheduledValues(now);
    this.padFilter.frequency.setValueAtTime(PAD_BASE_HZ, now);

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

  /** Precompute one humanized 32-bar arc as an ordered list of note events. */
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
        events.push({
          kind: 'piano',
          offset: barStart + slot * EIGHTH + humanize(0.009),
          midi,
          velocity: varyVelocity(baseVelocity * arc.ostinatoLevel),
          decay: isPedal ? 1.15 + humanize(0.12) : 2.0 + humanize(0.22),
          timbre: 'felt',
        });
      }

      if (arc.padLevel > 0.01) {
        events.push({
          kind: 'pad',
          offset: barStart + humanize(0.006),
          chordKey,
          level: arc.padLevel,
          cutoff: arc.padCutoff,
        });
      }

      if (arc.bassLevel > 0.01) {
        events.push({
          kind: 'bass',
          offset: barStart + humanize(0.006),
          midi: chord.bass,
          level: arc.bassLevel,
          decay: 1.74 + humanize(0.08),
        });
      }

      if (arc.bellLevel > 0.01) {
        const phrase = BELL_PHRASE[barIdx] ?? [];
        phrase.forEach((note) => {
          events.push({
            kind: 'piano',
            offset: barStart + note.beat * BEAT + humanize(0.011),
            midi: note.midi,
            velocity: varyVelocity(note.velocity * arc.bellLevel),
            decay: note.decay + humanize(0.16),
            timbre: 'bell',
          });
        });
      }
    }

    return events.sort((a, b) => a.offset - b.offset);
  }

  /**
   * Classic Web Audio lookahead: runs every 25ms, only dispatches events that
   * start inside the next 100ms of audioCtx.currentTime. The interval tick
   * itself never plays a note directly.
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
        this.scheduleBassNote(startAt, event.midi, event.level, event.decay);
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

  private schedulePadChord(barStart: number, chord: ChordDef, level: number, cutoff: number): void {
    const ctx = this.ctx;
    const padFilter = this.padFilter;
    if (!ctx || !padFilter || !this.padLeftBus || !this.padRightBus) return;

    const minStart = ctx.currentTime + 0.005;
    const anchor = Math.max(barStart, minStart);
    const targetCutoff = clamp(cutoff, PAD_MIN_HZ, PAD_MAX_HZ);
    padFilter.frequency.setTargetAtTime(targetCutoff, anchor, 1.0);

    const levelClamped = clamp(level, 0, 1);
    const basePeak = chord.pad.length >= 5 ? PAD_VOICE_PEAK * 0.9 : PAD_VOICE_PEAK * 1.12;

    chord.pad.forEach((midi, index) => {
      const start = Math.max(minStart, anchor + index * 0.055 + humanize(0.014));
      const attack = 0.92 + humanize(0.1);
      const release = 1.65 + humanize(0.16);
      const releaseAnchor = anchor + BAR - 0.12 + humanize(0.025);
      const releaseStart = Math.max(start + attack + 0.2, releaseAnchor);
      const peak = basePeak * levelClamped * (0.9 + Math.random() * 0.18) * (index === 0 ? 1.05 : 1);
      const left = index % 2 === 0;
      this.schedulePadVoice(start, midiToHz(midi), peak, attack, releaseStart, release, left);
    });
  }

  private schedulePadVoice(
    start: number,
    frequency: number,
    peak: number,
    attack: number,
    releaseStart: number,
    release: number,
    left: boolean,
  ): void {
    const ctx = this.ctx;
    const bus = left ? this.padLeftBus : this.padRightBus;
    if (!ctx || !bus) return;

    const attackEnd = start + attack;
    const end = releaseStart + release;
    const tailStart = end - RELEASE_TAIL;
    const safePeak = Math.max(MIN_GAIN, peak);

    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0;
    voiceGain.gain.cancelScheduledValues(start);
    voiceGain.gain.setValueAtTime(MIN_GAIN, start);
    voiceGain.gain.exponentialRampToValueAtTime(safePeak, attackEnd);
    voiceGain.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, safePeak * 0.82), releaseStart);
    voiceGain.gain.exponentialRampToValueAtTime(MIN_GAIN, tailStart);
    voiceGain.gain.linearRampToValueAtTime(0, end);
    voiceGain.connect(bus);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(frequency, start);
    sine.detune.setValueAtTime(-3.5 + randomCents(1.5), start);
    const sineLayer = ctx.createGain();
    sineLayer.gain.value = 0.46;
    sine.connect(sineLayer);
    sineLayer.connect(voiceGain);

    const triangle = ctx.createOscillator();
    triangle.type = 'triangle';
    triangle.frequency.setValueAtTime(frequency, start);
    triangle.detune.setValueAtTime(3.5 + randomCents(1.5), start);
    const triangleLayer = ctx.createGain();
    triangleLayer.gain.value = 0.38;
    triangle.connect(triangleLayer);
    triangleLayer.connect(voiceGain);

    // A quiet saw passes through the shared <=800Hz pad filter for warm body.
    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(frequency, start);
    saw.detune.setValueAtTime(randomCents(2.5), start);
    const sawLayer = ctx.createGain();
    sawLayer.gain.value = 0.12;
    saw.connect(sawLayer);
    sawLayer.connect(voiceGain);

    const stopAt = end + 0.03;
    sine.start(start);
    triangle.start(start);
    saw.start(start);
    sine.stop(stopAt);
    triangle.stop(stopAt);
    saw.stop(stopAt);

    const cleanup = () =>
      this.disconnectAll([sine, triangle, saw, sineLayer, triangleLayer, sawLayer, voiceGain]);
    this.trackSource(sine, cleanup);
    this.trackSource(triangle, cleanup);
    this.trackSource(saw, cleanup);
  }

  private scheduleBassNote(start: number, midi: number, level: number, decaySeconds: number): void {
    const ctx = this.ctx;
    const bus = this.bassBus;
    if (!ctx || !bus) return;

    const anchor = Math.max(start, ctx.currentTime + 0.005);
    const attack = 0.07 + Math.random() * 0.016;
    const end = anchor + Math.max(0.85, decaySeconds);
    const tailStart = end - RELEASE_TAIL;
    const mid = anchor + Math.max(attack + 0.25, (end - anchor) * 0.55);
    const safePeak = Math.max(
      MIN_GAIN,
      BASS_VOICE_PEAK * clamp(level, 0, 1) * (0.92 + Math.random() * 0.14),
    );

    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0;
    voiceGain.gain.cancelScheduledValues(anchor);
    voiceGain.gain.setValueAtTime(MIN_GAIN, anchor);
    voiceGain.gain.exponentialRampToValueAtTime(safePeak, anchor + attack);
    voiceGain.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, safePeak * 0.6), mid);
    voiceGain.gain.exponentialRampToValueAtTime(MIN_GAIN, tailStart);
    voiceGain.gain.linearRampToValueAtTime(0, end);
    voiceGain.connect(bus);

    const frequency = midiToHz(midi);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(frequency, anchor);
    const sineLayer = ctx.createGain();
    sineLayer.gain.value = 0.55;
    sine.connect(sineLayer);
    sineLayer.connect(voiceGain);

    const triangle = ctx.createOscillator();
    triangle.type = 'triangle';
    triangle.frequency.setValueAtTime(frequency, anchor);
    triangle.detune.setValueAtTime(1.5 + randomCents(1.5), anchor);
    const triangleLayer = ctx.createGain();
    triangleLayer.gain.value = 0.45;
    triangle.connect(triangleLayer);
    triangleLayer.connect(voiceGain);

    const stopAt = end + 0.03;
    sine.start(anchor);
    triangle.start(anchor);
    sine.stop(stopAt);
    triangle.stop(stopAt);

    const cleanup = () => this.disconnectAll([sine, triangle, sineLayer, triangleLayer, voiceGain]);
    this.trackSource(sine, cleanup);
    this.trackSource(triangle, cleanup);
  }

  /**
   * Warm felt piano / celesta voice: fundamental sine + soft triangle through
   * the shared 1.9kHz filter, plus a short octave transient on the attack.
   * Crisp 10–14ms attack, gentle two-stage exponential decay, 20ms linear
   * landing at 0, and source.stop(end + 30ms) for click-free one-shots.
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
    const voicePeak = timbre === 'bell' ? BELL_VOICE_PEAK : PIANO_VOICE_PEAK;
    const safePeak = Math.max(MIN_GAIN, clamp(velocity, 0.02, 1) * voicePeak);

    const attack = 0.010 + Math.random() * 0.004;
    const attackEnd = anchor + attack;
    const end = anchor + Math.max(0.75, decaySeconds);
    const tailStart = end - RELEASE_TAIL;
    const settleEnd = Math.min(
      tailStart - 0.05,
      attackEnd + Math.min(0.44, Math.max(0.18, decaySeconds * 0.26)),
    );

    const noteGain = ctx.createGain();
    noteGain.gain.value = 0;
    noteGain.gain.cancelScheduledValues(anchor);
    noteGain.gain.setValueAtTime(MIN_GAIN, anchor);
    noteGain.gain.exponentialRampToValueAtTime(safePeak, attackEnd);
    noteGain.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, safePeak * 0.3), settleEnd);
    noteGain.gain.exponentialRampToValueAtTime(MIN_GAIN, tailStart);
    noteGain.gain.linearRampToValueAtTime(0, end);
    noteGain.connect(bus);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(frequency, anchor);
    sine.detune.setValueAtTime(randomCents(1.2), anchor);
    const sineLayer = ctx.createGain();
    sineLayer.gain.value = 0.62;
    sine.connect(sineLayer);
    sineLayer.connect(noteGain);

    const triangle = ctx.createOscillator();
    triangle.type = 'triangle';
    triangle.frequency.setValueAtTime(frequency, anchor);
    triangle.detune.setValueAtTime(randomCents(1.8), anchor);
    const triangleLayer = ctx.createGain();
    triangleLayer.gain.value = 0.38;
    triangle.connect(triangleLayer);
    triangleLayer.connect(noteGain);

    // Brief octave harmonic on the attack — mostly felt on ostinato, a touch
    // clearer on the high bell counter-melody.
    const tine = ctx.createOscillator();
    tine.type = 'sine';
    tine.frequency.setValueAtTime(frequency * 2, anchor);
    tine.detune.setValueAtTime(randomCents(2.5), anchor);
    const tineGain = ctx.createGain();
    const tineEnd = attackEnd + (timbre === 'bell' ? 0.24 : 0.16);
    const tineTail = tineEnd - RELEASE_TAIL;
    const tinePeak = Math.max(MIN_GAIN, safePeak * (timbre === 'bell' ? 0.22 : 0.16));
    tineGain.gain.value = 0;
    tineGain.gain.setValueAtTime(MIN_GAIN, anchor);
    tineGain.gain.exponentialRampToValueAtTime(tinePeak, attackEnd);
    tineGain.gain.exponentialRampToValueAtTime(MIN_GAIN, tineTail);
    tineGain.gain.linearRampToValueAtTime(0, tineEnd);
    tine.connect(tineGain);
    tineGain.connect(bus);

    const stopAt = end + 0.03;
    const tineStopAt = tineEnd + 0.03;
    sine.start(anchor);
    triangle.start(anchor);
    tine.start(anchor);
    sine.stop(stopAt);
    triangle.stop(stopAt);
    tine.stop(tineStopAt);

    const mainCleanup = () =>
      this.disconnectAll([sine, triangle, sineLayer, triangleLayer, noteGain]);
    this.trackSource(sine, mainCleanup);
    this.trackSource(triangle, mainCleanup);
    this.trackSource(tine, () => this.disconnectAll([tine, tineGain]));
  }
}

export const bgmEngine = new BgmEngine(content.media.bgmUrl ?? '');
