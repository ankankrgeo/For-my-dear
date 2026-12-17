import { content } from '../data/content';
import { readMusicMuted, writeMusicMuted } from '../lib/storage';
import { soundEngine } from './soundEngine';

const BGM_LEVEL = 0.74;
const MIN_GAIN = 0.0001;
const BPM = 70;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const LOOKAHEAD = 0.85;
const SCHEDULE_INTERVAL_MS = 150;
const FORCE_STOP_DELAY_MS = 430;
const BGM_TONE_HZ = 1360;
const DELAY_TONE_HZ = 1320;
const PIANO_PEAK = 0.2;
const PAD_VOICE_PEAK = 0.044;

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

const CHORDS: Chord[] = [
  { pad: [53, 57, 60, 64], left: [53, 60] }, // Fmaj7
  { pad: [50, 53, 57, 60, 64], left: [50, 57] }, // Dm9
  { pad: [46, 53, 57, 62], left: [46, 53] }, // Bbmaj7
  { pad: [48, 55, 57, 62, 64], left: [48, 55] }, // C6/9
];

/** Fmaj7 - Dm9 - Bbmaj7 - C6/9, then a second pass with a more open melody. */
const BAR_CHORDS = [0, 1, 2, 3, 0, 1, 2, 3];
const BAR_COUNT = BAR_CHORDS.length;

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
 * routed through the shared soft limiter. The audio graph is only built after
 * the first user gesture; all state changes are smooth gain fades.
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
  private nextBarTime = 0;
  private barIndex = 0;
  private activeSources = new Set<AudioScheduledSourceNode>();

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

      const musicTone = ctx.createBiquadFilter();
      musicTone.type = 'lowpass';
      musicTone.frequency.value = BGM_TONE_HZ;
      musicTone.Q.value = 0.5;

      const pianoBus = ctx.createGain();
      pianoBus.gain.value = 0.9;

      const padSum = ctx.createGain();
      padSum.gain.value = 0.92;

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

      pianoBus.connect(musicTone);
      padSum.connect(musicTone);
      musicTone.connect(bgmGain);

      // Soft ping-pong room tail: piano feeds it directly, pad sends a whisper.
      const delaySend = ctx.createGain();
      delaySend.gain.value = 0.28;
      const padDelaySend = ctx.createGain();
      padDelaySend.gain.value = 0.12;
      const delayTone = ctx.createBiquadFilter();
      delayTone.type = 'lowpass';
      delayTone.frequency.value = DELAY_TONE_HZ;
      delayTone.Q.value = 0.5;

      const delayL = ctx.createDelay(1);
      delayL.delayTime.value = 0.31;
      const delayR = ctx.createDelay(1);
      delayR.delayTime.value = 0.43;
      const feedbackL = ctx.createGain();
      feedbackL.gain.value = 0.32;
      const feedbackR = ctx.createGain();
      feedbackR.gain.value = 0.27;
      const returnL = ctx.createGain();
      returnL.gain.value = 0.5;
      const returnR = ctx.createGain();
      returnR.gain.value = 0.5;

      pianoBus.connect(delaySend);
      padSum.connect(padDelaySend);
      padDelaySend.connect(delaySend);
      delaySend.connect(delayTone);
      delayTone.connect(delayL);
      delayL.connect(feedbackL);
      feedbackL.connect(delayR);
      delayR.connect(feedbackR);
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
      delayL.connect(returnL);
      connectReturn(returnL, -0.55);
      delayR.connect(returnR);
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
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.graphReady = true;
      return true;
    } catch {
      this.ctx = null;
      this.bgmGain = null;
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

  private cancelAndHold(param: AudioParam, now: number): void {
    try {
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
      }
    } catch {
      try {
        param.cancelScheduledValues(now);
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
    this.barIndex = 0;
    this.nextBarTime = ctx.currentTime + 0.12;
    this.scheduleLoop();
    this.schedulerTimer = window.setInterval(this.scheduleLoop, SCHEDULE_INTERVAL_MS);
  }

  private stopScheduler(): void {
    if (this.schedulerTimer) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = 0;
    }
    const sources = Array.from(this.activeSources);
    this.activeSources.clear();
    sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // Already stopped or never started.
      }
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

  private scheduleLoop = (): void => {
    const ctx = this.ctx;
    if (!ctx || !this.playing || !this.shouldPlay()) return;
    const now = ctx.currentTime;
    if (this.nextBarTime < now - 0.25) this.nextBarTime = now + 0.12;

    let guard = 0;
    while (this.nextBarTime < now + LOOKAHEAD && guard < 4) {
      this.scheduleBar(this.barIndex, this.nextBarTime);
      this.nextBarTime += BAR;
      this.barIndex = (this.barIndex + 1) % BAR_COUNT;
      guard += 1;
    }
  };

  private scheduleBar(barIdx: number, barStart: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.pianoBus || !this.padLeftBus || !this.padRightBus) return;
    const chordIndex = BAR_CHORDS[barIdx] ?? 0;
    const chord = CHORDS[chordIndex];
    if (!chord) return;

    const minStart = ctx.currentTime + 0.01;

    // Breathing pad chord: staggered voices, long attack and release.
    chord.pad.forEach((midi, index) => {
      const start = Math.max(minStart, barStart + index * 0.075 + humanize(0.012));
      const attack = 1.15 + humanize(0.12);
      const hold = Math.max(0.6, BAR - 0.15 - attack);
      const release = 2.5 + humanize(0.25);
      const peak = PAD_VOICE_PEAK * (0.9 + Math.random() * 0.2) * (index === 0 ? 1.1 : 1);
      this.schedulePadVoice(start, midiToHz(midi), peak, attack, hold, release, index % 2 === 0);
    });

    // A quiet band of air under each chord.
    this.scheduleAir(barStart + 0.05, BAR + 1.4, 0.014 + Math.random() * 0.004);

    // Left-hand felt piano: root, then fifth.
    chord.left.forEach((midi, index) => {
      const beat = index === 0 ? 0 : 2;
      const start = Math.max(minStart, barStart + beat * BEAT + humanize(0.018));
      const velocity = varyVelocity(index === 0 ? 0.44 : 0.38);
      this.schedulePianoNote(start, midi, velocity, 2.9 + humanize(0.15));
    });

    // Sparse upper melody with human timing and touch.
    const melody = MELODY[barIdx] ?? [];
    melody.forEach((note) => {
      const start = Math.max(minStart, barStart + note.beat * BEAT + humanize(0.016));
      const velocity = varyVelocity(note.velocity);
      this.schedulePianoNote(start, note.midi, velocity, note.decay + humanize(0.18));
    });
  }

  private trackSource(source: AudioScheduledSourceNode, cleanup: () => void): void {
    this.activeSources.add(source);
    source.addEventListener(
      'ended',
      () => {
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

    const gain = ctx.createGain();
    gain.gain.value = 0;
    const attackEnd = start + attack;
    const releaseStart = attackEnd + hold;
    const end = releaseStart + release;
    gain.gain.setValueAtTime(MIN_GAIN, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, peak), attackEnd);
    gain.gain.setValueAtTime(Math.max(MIN_GAIN, peak), releaseStart);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, end);
    gain.gain.setValueAtTime(0, end + 0.01);
    gain.connect(bus);

    const stopAt = end + 0.05;
    const cleanup = () => this.disconnectAll([oscA, oscB, gain]);

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.setValueAtTime(frequency, start);
    oscA.detune.setValueAtTime(randomDetune() * 0.8 - 0.5, start);
    oscA.connect(gain);

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(frequency, start);
    oscB.detune.setValueAtTime(randomDetune() * 0.8 + 0.5, start);
    oscB.connect(gain);

    oscA.start(start);
    oscB.start(start);
    oscA.stop(stopAt);
    oscB.stop(stopAt);
    this.trackSource(oscA, cleanup);
    this.trackSource(oscB, cleanup);
  }

  private scheduleAir(start: number, duration: number, peak: number): void {
    const ctx = this.ctx;
    const bus = this.padSum;
    if (!ctx || !bus || !this.noiseBuffer) return;

    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1050;
    filter.Q.value = 0.45;
    const gain = ctx.createGain();
    gain.gain.value = 0;

    const attack = 1.1;
    const hold = Math.max(0.3, duration - attack - 1.5);
    const release = 1.5;
    const end = start + attack + hold + release;
    gain.gain.setValueAtTime(MIN_GAIN, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, peak), start + attack);
    gain.gain.setValueAtTime(Math.max(MIN_GAIN, peak), start + attack + hold);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, end);
    gain.gain.setValueAtTime(0, end + 0.01);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    source.start(start);
    source.stop(end + 0.05);
    this.trackSource(source, () => this.disconnectAll([source, filter, gain]));
  }

  /** Felt electric-piano voice: triangle + sine detuned, warm filter, natural decay. */
  private schedulePianoNote(start: number, midi: number, velocity: number, decaySeconds: number): void {
    const ctx = this.ctx;
    const bus = this.pianoBus;
    if (!ctx || !bus) return;

    const frequency = midiToHz(midi);
    const peak = Math.max(0.0005, velocity * PIANO_PEAK);
    const attack = 0.036 + Math.random() * 0.02;
    const end = start + Math.max(1.0, decaySeconds);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = clamp(1100 + (midi - 55) * 22, 1100, 1480);
    filter.Q.value = 0.55;

    const noteGain = ctx.createGain();
    noteGain.gain.value = 0;
    noteGain.gain.setValueAtTime(MIN_GAIN, start);
    noteGain.gain.exponentialRampToValueAtTime(peak, start + attack);
    noteGain.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, peak * 0.28), start + attack + 0.4);
    noteGain.gain.exponentialRampToValueAtTime(MIN_GAIN, end);
    noteGain.gain.setValueAtTime(0, end + 0.02);
    filter.connect(noteGain);
    noteGain.connect(bus);

    const triangle = ctx.createOscillator();
    triangle.type = 'triangle';
    triangle.frequency.setValueAtTime(frequency, start);
    triangle.detune.setValueAtTime(randomDetune(), start);
    const triangleGain = ctx.createGain();
    triangleGain.gain.value = 0.55;
    triangle.connect(triangleGain);
    triangleGain.connect(filter);

    const sine = ctx.createOscillator();
    sine.type = 'sine';
    sine.frequency.setValueAtTime(frequency, start);
    sine.detune.setValueAtTime(randomDetune(), start);
    const sineGain = ctx.createGain();
    sineGain.gain.value = 0.45;
    sine.connect(sineGain);
    sineGain.connect(filter);

    // A short, quiet octave sparkle for that soft electric-piano tine.
    const tine = ctx.createOscillator();
    tine.type = 'sine';
    tine.frequency.setValueAtTime(frequency * 2, start);
    const tineGain = ctx.createGain();
    tineGain.gain.value = 0;
    const tinePeak = Math.max(MIN_GAIN, peak * 0.11);
    const tineEnd = start + attack + 0.8;
    tineGain.gain.setValueAtTime(MIN_GAIN, start);
    tineGain.gain.exponentialRampToValueAtTime(tinePeak, start + attack);
    tineGain.gain.exponentialRampToValueAtTime(MIN_GAIN, tineEnd);
    tineGain.gain.setValueAtTime(0, tineEnd + 0.02);
    tine.connect(tineGain);
    tineGain.connect(filter);

    const stopAt = end + 0.06;
    triangle.start(start);
    sine.start(start);
    tine.start(start);
    triangle.stop(stopAt);
    sine.stop(stopAt);
    tine.stop(tineEnd + 0.08);

    const cleanup = () =>
      this.disconnectAll([triangle, sine, tine, triangleGain, sineGain, tineGain, filter, noteGain]);
    this.trackSource(triangle, cleanup);
    this.trackSource(sine, cleanup);
    this.trackSource(tine, cleanup);
  }
}

export const bgmEngine = new BgmEngine(content.media.bgmUrl ?? '');
