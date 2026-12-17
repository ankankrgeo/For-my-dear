import { content } from '../data/content';
import { readMusicMuted, writeMusicMuted } from '../lib/storage';
import { soundEngine } from './soundEngine';

const BGM_LEVEL = 0.86;
const MIN_GAIN = 0.0001;
const RELEASE_TAIL = 0.02;
const BPM = 70;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const LOOKAHEAD_SECONDS = 0.1;
const SCHEDULER_INTERVAL_MS = 25;
const FORCE_STOP_DELAY_MS = 430;
const BGM_TONE_HZ = 1360;
const DELAY_TONE_HZ = 1800;
const PIANO_VOICE_PEAK = 0.095;
const PAD_VOICE_PEAK = 0.048;
const DELAY_SEND_GAIN = 0.26;
const FEEDBACK_LEFT = 0.32;
const FEEDBACK_RIGHT = 0.3;
const DELAY_RETURN_GAIN = 0.5;

type FadeInKind = 'gesture' | 'restore' | 'show' | 'unmute';
type FadeOutKind = 'duck' | 'mute' | 'hide';

interface Chord {
  /** Pad voices in MIDI note numbers, from low to high. */
  pad: number[];
  /** Soft left-hand electric-piano root and fifth. */
  left: [number, number];
}

interface MelodyNote {
  beat: number;
  midi: number;
  velocity: number;
  decay: number;
}

type LoopEvent =
  | { kind: 'pad'; offset: number; chordIndex: number }
  | { kind: 'piano'; offset: number; midi: number; velocity: number; decay: number };

const CHORDS: Chord[] = [
  { pad: [53, 57, 60, 64], left: [53, 60] }, // Fmaj7
  { pad: [50, 53, 57, 60, 64], left: [50, 57] }, // Dm9
  { pad: [46, 53, 57, 62], left: [46, 53] }, // Bbmaj7
  { pad: [48, 55, 57, 62, 64], left: [48, 55] }, // C6/9
];

/** Fmaj7 - Dm9 - Bbmaj7 - C6/9, then a second pass with a more open melody. */
const BAR_CHORDS = [0, 1, 2, 3, 0, 1, 2, 3];
const BAR_COUNT = BAR_CHORDS.length;
const LOOP_SECONDS = BAR * BAR_COUNT;

const MELODY: MelodyNote[][] = [
  [
    { beat: 0, midi: 69, velocity: 0.78, decay: 2.4 }, // A4
    { beat: 1.5, midi: 72, velocity: 0.6, decay: 1.9 }, // C5
    { beat: 2.5, midi: 76, velocity: 0.66, decay: 2.2 }, // E5
  ],
  [
    { beat: 0, midi: 74, velocity: 0.74, decay: 2.2 }, // D5
    { beat: 1.5, midi: 77, velocity: 0.58, decay: 1.8 }, // F5
    { beat: 2.75, midi: 76, velocity: 0.56, decay: 2.0 }, // E5
  ],
  [
    { beat: 0, midi: 74, velocity: 0.7, decay: 2.2 }, // D5
    { beat: 1.25, midi: 72, velocity: 0.56, decay: 1.8 }, // C5
    { beat: 2.5, midi: 69, velocity: 0.64, decay: 2.3 }, // A4
  ],
  [
    { beat: 0, midi: 76, velocity: 0.72, decay: 2.1 }, // E5
    { beat: 1.5, midi: 74, velocity: 0.58, decay: 1.9 }, // D5
    { beat: 2.75, midi: 67, velocity: 0.6, decay: 2.2 }, // G4
  ],
  [
    { beat: 0, midi: 77, velocity: 0.76, decay: 2.5 }, // F5
    { beat: 1.25, midi: 72, velocity: 0.6, decay: 2.0 }, // C5
    { beat: 2.5, midi: 69, velocity: 0.66, decay: 2.2 }, // A4
    { beat: 3.5, midi: 72, velocity: 0.5, decay: 1.6 }, // C5 pickup
  ],
  [
    { beat: 0, midi: 74, velocity: 0.7, decay: 2.2 }, // D5
    { beat: 1, midi: 76, velocity: 0.56, decay: 1.8 }, // E5
    { beat: 2, midi: 77, velocity: 0.6, decay: 1.9 }, // F5
    { beat: 3.25, midi: 69, velocity: 0.5, decay: 1.7 }, // A4
  ],
  [
    { beat: 0, midi: 70, velocity: 0.7, decay: 2.2 }, // Bb4
    { beat: 1.5, midi: 74, velocity: 0.58, decay: 2.0 }, // D5
    { beat: 2.5, midi: 77, velocity: 0.64, decay: 2.1 }, // F5
  ],
  [
    { beat: 0, midi: 76, velocity: 0.68, decay: 2.0 }, // E5
    { beat: 1.5, midi: 74, velocity: 0.56, decay: 1.8 }, // D5
    { beat: 2.25, midi: 72, velocity: 0.6, decay: 2.0 }, // C5
    { beat: 3.25, midi: 67, velocity: 0.48, decay: 1.8 }, // G4
  ],
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function humanize(seconds: number): number {
  return (Math.random() * 2 - 1) * seconds;
}

function varyVelocity(base: number): number {
  return clamp(base * (0.9 + Math.random() * 0.18), 0.05, 1);
}

function randomDetune(): number {
  const cents = 3 + Math.random() * 2;
  return Math.random() < 0.5 ? -cents : cents;
}

function supportsPanner(ctx: AudioContext): boolean {
  return typeof ctx.createStereoPanner === 'function';
}

/**
 * Slow, warm midnight score or an optional looping file, synthesized and
 * routed through one shared filter + ambience bus into the shared limiter.
 * The audio graph is only built after the first user gesture; notes are
 * dispatched by a 25ms lookahead scheduler with a 100ms horizon so main-thread
 * UI work never lands on the audio clock.
 */
export class BgmEngine {
  private ctx: AudioContext | null = null;
  private graphReady = false;

  private bgmGain: GainNode | null = null;
  private fileGain: GainNode | null = null;
  private pianoBus: GainNode | null = null;
  private padSum: GainNode | null = null;
  private padLeftBus: GainNode | null = null;
  private padRightBus: GainNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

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
   * Single shared BGM bus:
   * voices -> bgmBus -> toneFilter -> bgmGain -> shared master/limiter
   *                     \-> delay send -> filtered ping-pong ambience -> bgmGain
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

      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.frequency.value = BGM_TONE_HZ;
      toneFilter.Q.value = 0.5;

      const pianoBus = ctx.createGain();
      pianoBus.gain.value = 1;
      pianoBus.connect(bgmBus);

      const padSum = ctx.createGain();
      padSum.gain.value = 1;
      const padLeftBus = ctx.createGain();
      const padRightBus = ctx.createGain();
      if (supportsPanner(ctx)) {
        const panL = ctx.createStereoPanner();
        panL.pan.value = -0.28;
        const panR = ctx.createStereoPanner();
        panR.pan.value = 0.28;
        padLeftBus.connect(panL);
        panL.connect(padSum);
        padRightBus.connect(panR);
        panR.connect(padSum);
      } else {
        padLeftBus.connect(padSum);
        padRightBus.connect(padSum);
      }
      padSum.connect(bgmBus);

      // Shared band-pass for the quiet air layer, so no filter is built per bar.
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.value = 1050;
      airFilter.Q.value = 0.45;
      airFilter.connect(padSum);

      bgmBus.connect(toneFilter);
      toneFilter.connect(bgmGain);

      // Shared ping-pong room tail; each feedback leg is low-passed and <= 0.35.
      const delaySend = ctx.createGain();
      delaySend.gain.value = DELAY_SEND_GAIN;
      toneFilter.connect(delaySend);

      const delayL = ctx.createDelay(1);
      delayL.delayTime.value = 0.31;
      const delayR = ctx.createDelay(1);
      delayR.delayTime.value = 0.43;

      const feedbackFilterL = ctx.createBiquadFilter();
      feedbackFilterL.type = 'lowpass';
      feedbackFilterL.frequency.value = DELAY_TONE_HZ;
      feedbackFilterL.Q.value = 0.4;
      const feedbackFilterR = ctx.createBiquadFilter();
      feedbackFilterR.type = 'lowpass';
      feedbackFilterR.frequency.value = DELAY_TONE_HZ;
      feedbackFilterR.Q.value = 0.4;

      const feedbackL = ctx.createGain();
      feedbackL.gain.value = FEEDBACK_LEFT;
      const feedbackR = ctx.createGain();
      feedbackR.gain.value = FEEDBACK_RIGHT;

      const returnL = ctx.createGain();
      returnL.gain.value = DELAY_RETURN_GAIN;
      const returnR = ctx.createGain();
      returnR.gain.value = DELAY_RETURN_GAIN;

      delaySend.connect(delayL);
      delayL.connect(returnL);
      delayL.connect(feedbackFilterL);
      feedbackFilterL.connect(feedbackL);
      feedbackL.connect(delayR);
      delayR.connect(returnR);
      delayR.connect(feedbackFilterR);
      feedbackFilterR.connect(feedbackR);
      feedbackR.connect(delayL);

      const connectReturn = (node: AudioNode, pan: number) => {
        if (!supportsPanner(ctx)) {
          node.connect(bgmGain);
          return;
        }
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        node.connect(panner);
        panner.connect(bgmGain);
      };
      connectReturn(returnL, -0.55);
      connectReturn(returnR, 0.55);

      const fileGain = ctx.createGain();
      fileGain.gain.value = 0.9;
      fileGain.connect(bgmGain);
      bgmGain.connect(destination);

      this.ctx = ctx;
      this.bgmGain = bgmGain;
      this.fileGain = fileGain;
      this.pianoBus = pianoBus;
      this.padSum = padSum;
      this.padLeftBus = padLeftBus;
      this.padRightBus = padRightBus;
      this.airFilter = airFilter;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.graphReady = true;
      return true;
    } catch {
      this.ctx = null;
      this.bgmGain = null;
      this.airFilter = null;
      this.graphReady = false;
      return false;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 5));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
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
    if (!ctx || !this.pianoBus || !this.padLeftBus) return;
    this.stopScheduler();
    this.playing = true;
    this.loopStartTime = ctx.currentTime + 0.14;
    this.loopEvents = this.buildLoopEvents();
    this.loopEventIndex = 0;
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

  /** Precompute one humanized 8-bar loop as an ordered list of note events. */
  private buildLoopEvents(): LoopEvent[] {
    const events: LoopEvent[] = [];
    BAR_CHORDS.forEach((chordIndex, barIdx) => {
      const barStart = barIdx * BAR;
      events.push({ kind: 'pad', offset: barStart, chordIndex });
      const chord = CHORDS[chordIndex];
      if (!chord) return;

      chord.left.forEach((midi, index) => {
        const beat = index === 0 ? 0 : 2;
        events.push({
          kind: 'piano',
          offset: barStart + beat * BEAT + humanize(0.018),
          midi,
          velocity: varyVelocity(index === 0 ? 0.52 : 0.44),
          decay: 2.9 + humanize(0.15),
        });
      });

      const melody = MELODY[barIdx] ?? [];
      melody.forEach((note) => {
        events.push({
          kind: 'piano',
          offset: barStart + note.beat * BEAT + humanize(0.016),
          midi: note.midi,
          velocity: varyVelocity(note.velocity),
          decay: note.decay + humanize(0.18),
        });
      });
    });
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
        const chord = CHORDS[event.chordIndex];
        if (chord) this.schedulePadChord(startAt, chord);
      } else {
        this.schedulePianoNote(startAt, event.midi, event.velocity, event.decay);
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

  private schedulePadChord(barStart: number, chord: Chord): void {
    const ctx = this.ctx;
    if (!ctx || !this.padLeftBus || !this.padRightBus || !this.padSum) return;

    const minStart = ctx.currentTime + 0.005;
    // Keep the chord sum consistent as pad polyphony varies between 4 and 5 notes.
    const basePeak = chord.pad.length >= 5 ? PAD_VOICE_PEAK : PAD_VOICE_PEAK * 1.14;

    chord.pad.forEach((midi, index) => {
      const start = Math.max(minStart, barStart + index * 0.075 + humanize(0.012));
      const attack = 1.15 + humanize(0.12);
      const hold = Math.max(0.6, BAR - 0.15 - attack);
      const release = 2.5 + humanize(0.25);
      const peak = basePeak * (0.9 + Math.random() * 0.2) * (index === 0 ? 1.05 : 1);
      this.schedulePadVoice(start, midiToHz(midi), peak, attack, hold, release, index % 2 === 0);
    });

    // A quiet band of air under each chord.
    this.scheduleAir(barStart + 0.05, BAR + 1.4, 0.012 + Math.random() * 0.003);
  }

  private schedulePadVoice(
    start: number,
    frequency: number,
    peak: number,
    attack: number,
    hold: number,
    release: number,
    left: boolean,
  ): void {
    const ctx = this.ctx;
    const bus = left ? this.padLeftBus : this.padRightBus;
    if (!ctx || !bus) return;

    const voiceGain = ctx.createGain();
    voiceGain.gain.value = 0;
    const attackEnd = start + attack;
    const releaseStart = attackEnd + hold;
    const end = releaseStart + release;
    const tailStart = end - RELEASE_TAIL;
    const safePeak = Math.max(MIN_GAIN, peak);

    voiceGain.gain.cancelScheduledValues(start);
    voiceGain.gain.setValueAtTime(MIN_GAIN, start);
    voiceGain.gain.exponentialRampToValueAtTime(safePeak, attackEnd);
    voiceGain.gain.setValueAtTime(safePeak, releaseStart);
    voiceGain.gain.exponentialRampToValueAtTime(MIN_GAIN, tailStart);
    voiceGain.gain.linearRampToValueAtTime(0, end);
    voiceGain.connect(bus);

    const triangleLayer = ctx.createGain();
    triangleLayer.gain.value = 0.55;
    triangleLayer.connect(voiceGain);
    const sineLayer = ctx.createGain();
    sineLayer.gain.value = 0.45;
    sineLayer.connect(voiceGain);

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.setValueAtTime(frequency, start);
    oscA.detune.setValueAtTime(randomDetune() * 0.8 - 0.5, start);
    oscA.connect(triangleLayer);

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(frequency, start);
    oscB.detune.setValueAtTime(randomDetune() * 0.8 + 0.5, start);
    oscB.connect(sineLayer);

    const stopAt = end + 0.03;
    oscA.start(start);
    oscB.start(start);
    oscA.stop(stopAt);
    oscB.stop(stopAt);

    const cleanup = () => this.disconnectAll([oscA, oscB, triangleLayer, sineLayer, voiceGain]);
    this.trackSource(oscA, cleanup);
    this.trackSource(oscB, cleanup);
  }

  private scheduleAir(start: number, duration: number, peak: number): void {
    const ctx = this.ctx;
    const airFilter = this.airFilter;
    if (!ctx || !airFilter || !this.noiseBuffer) return;

    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const gain = ctx.createGain();
    gain.gain.value = 0;

    const attack = 1.1;
    const hold = Math.max(0.3, duration - attack - 1.5);
    const release = 1.5;
    const end = start + attack + hold + release;
    const tailStart = end - RELEASE_TAIL;
    const safePeak = Math.max(MIN_GAIN, peak);

    gain.gain.cancelScheduledValues(start);
    gain.gain.setValueAtTime(MIN_GAIN, start);
    gain.gain.exponentialRampToValueAtTime(safePeak, start + attack);
    gain.gain.setValueAtTime(safePeak, start + attack + hold);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, tailStart);
    gain.gain.linearRampToValueAtTime(0, end);

    source.connect(gain);
    gain.connect(airFilter);
    source.start(start);
    source.stop(end + 0.03);
    this.trackSource(source, () => this.disconnectAll([source, gain]));
  }

  /** Felt electric-piano voice: triangle + sine detuned, shared filter, natural decay. */
  private schedulePianoNote(start: number, midi: number, velocity: number, decaySeconds: number): void {
    const ctx = this.ctx;
    const bus = this.pianoBus;
    if (!ctx || !bus) return;

    const frequency = midiToHz(midi);
    const peak = Math.max(MIN_GAIN, velocity * PIANO_VOICE_PEAK);
    // >= 45ms attack keeps zero-crossing starts clean while retaining a felt attack.
    const attack = 0.05 + Math.random() * 0.012;
    const end = start + Math.max(1.0, decaySeconds);
    const tailStart = end - RELEASE_TAIL;
    const midDecay = start + attack + 0.4;

    const noteGain = ctx.createGain();
    noteGain.gain.value = 0;
    noteGain.gain.cancelScheduledValues(start);
    noteGain.gain.setValueAtTime(MIN_GAIN, start);
    noteGain.gain.exponentialRampToValueAtTime(peak, start + attack);
    noteGain.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, peak * 0.28), midDecay);
    noteGain.gain.exponentialRampToValueAtTime(MIN_GAIN, tailStart);
    noteGain.gain.linearRampToValueAtTime(0, end);
    noteGain.connect(bus);

    const triangle = ctx.createOscillator();
    triangle.type = 'triangle';
    triangle.frequency.setValueAtTime(frequency, start);
    triangle.detune.setValueAtTime(randomDetune(), start);
    const triangleGain = ctx.createGain();
    triangleGain.gain.value = 0.55;
    triangle.connect(triangleGain);
    triangleGain.connect(noteGain);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(frequency, start);
    sine.detune.setValueAtTime(randomDetune(), start);
    const sineGain = ctx.createGain();
    sineGain.gain.value = 0.45;
    sine.connect(sineGain);
    sineGain.connect(noteGain);

    // A short, quiet octave sparkle for that soft electric-piano tine.
    const tine = ctx.createOscillator();
    tine.type = 'sine';
    tine.frequency.setValueAtTime(frequency * 2, start);
    const tineGain = ctx.createGain();
    tineGain.gain.value = 0;
    const tinePeak = Math.max(MIN_GAIN, peak * 0.14);
    const tineEnd = start + attack + 0.8;
    const tineTail = tineEnd - RELEASE_TAIL;
    tineGain.gain.cancelScheduledValues(start);
    tineGain.gain.setValueAtTime(MIN_GAIN, start);
    tineGain.gain.exponentialRampToValueAtTime(tinePeak, start + attack);
    tineGain.gain.exponentialRampToValueAtTime(MIN_GAIN, tineTail);
    tineGain.gain.linearRampToValueAtTime(0, tineEnd);
    tine.connect(tineGain);
    tineGain.connect(bus);

    const stopAt = end + 0.03;
    const tineStopAt = tineEnd + 0.03;
    triangle.start(start);
    sine.start(start);
    tine.start(start);
    triangle.stop(stopAt);
    sine.stop(stopAt);
    tine.stop(tineStopAt);

    const cleanup = () =>
      this.disconnectAll([triangle, sine, tine, triangleGain, sineGain, tineGain, noteGain]);
    this.trackSource(triangle, cleanup);
    this.trackSource(sine, cleanup);
    this.trackSource(tine, cleanup);
  }
}

export const bgmEngine = new BgmEngine(content.media.bgmUrl ?? '');
