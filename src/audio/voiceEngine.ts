import { content, type VoiceNote } from '../data/content';
import { clamp } from '../lib/time';

export const PEAK_COUNT = 52;

export type VoiceEngineMode = 'unknown' | 'real' | 'demo';
export type VoiceEngineStatus = 'idle' | 'loading' | 'playing' | 'paused';

export interface TrackRuntime {
  position: number;
  duration: number;
  peaks: number[];
  mode: VoiceEngineMode;
  peaksDecoded: boolean;
}

export interface VoiceEngineSnapshot {
  activeId: string | null;
  status: VoiceEngineStatus;
  rate: number;
  all: Record<string, TrackRuntime>;
}

/* -------------------------------------------------------------------------- */
/* Deterministic fallback waveform                                             */
/* -------------------------------------------------------------------------- */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A speech-like, deterministic waveform so a placeholder note looks alive. */
export function createFallbackPeaks(seed: number, count = PEAK_COUNT): number[] {
  const random = mulberry32(Math.max(1, Math.floor(seed) * 2654435761));
  const peaks: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1);
    const phrase = 0.56 + 0.44 * Math.sin(t * Math.PI); // soft rise in the middle
    const syllables = 0.58 + 0.42 * Math.abs(Math.sin(i * 0.71 + seed * 0.13));
    const wave = 0.82 + 0.18 * Math.sin(i * 0.23 + seed);
    const grain = 0.78 + 0.22 * random();
    peaks.push(clamp(phrase * syllables * wave * grain, 0.16, 0.98));
  }
  return peaks;
}

/* -------------------------------------------------------------------------- */
/* Shared audio engine                                                         */
/* -------------------------------------------------------------------------- */

interface InternalNote {
  note: VoiceNote;
  src: string;
}

interface DemoScheduler {
  anchorPos: number;
  anchorPerf: number;
  anchorCtx: number;
  nextStep: number;
  pickup: boolean;
  timer: number;
  bus: GainNode | null;
  analyser: AnalyserNode | null;
  sources: Set<AudioScheduledSourceNode>;
}

interface MediaElementGraph {
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  analyser: AnalyserNode;
}

/** Real-time analysis chain for a playing recording: fftSize 256, smoothing 0.78. */
const REAL_ANALYSER_FFT_SIZE = 256;
const REAL_ANALYSER_SMOOTHING = 0.78;

const MELODY_DEGREES = [0, 7, 5, 3, 0, -1, 7, 10, 12, 10, 7, 5, 3, -1, 5, 7];
const STEP_SECONDS = 2.4;

function semitoneFrequency(base: number, semitones: number): number {
  return base * Math.pow(2, semitones / 12);
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as typeof window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

export class VoiceEngine {
  private notes = new Map<string, InternalNote>();
  private runtimes: Record<string, TrackRuntime> = {};
  private listeners = new Set<() => void>();
  private snapshot: VoiceEngineSnapshot = { activeId: null, status: 'idle', rate: 1, all: {} };

  private activeId: string | null = null;
  private status: VoiceEngineStatus = 'idle';
  private rate = 1;

  private ctx: AudioContext | null = null;
  private ctxUnavailable = false;
  private audio: HTMLAudioElement | null = null;
  private demo: DemoScheduler | null = null;
  private demoAnalyser: AnalyserNode | null = null;
  // One MediaElementAudioSourceNode per element, ever: createMediaElementSource
  // throws InvalidStateError if called twice on the same HTMLAudioElement.
  private mediaElementSources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
  private mediaAnalyser: AnalyserNode | null = null;
  private mediaGraph: MediaElementGraph | null = null;
  private rafId = 0;
  private lastEmittedPos = 0;
  private token = 0;

  private peaksCache = new Map<string, number[]>();
  private peaksLoading = new Set<string>();
  private peaksFailed = new Set<string>();

  constructor(notes: VoiceNote[], base: string) {
    this.registerTracks(notes, base);
  }

  registerTracks(notes: VoiceNote[], base: string): void {
    notes.forEach((note) => {
      const src = note.src || (note.file ? `${base}${note.file}` : '');
      this.notes.set(note.id, { note, src });
      const cached = src ? this.peaksCache.get(src) : undefined;
      this.runtimes[note.id] = {
        position: 0,
        duration: note.duration,
        peaks: cached ?? createFallbackPeaks(note.demoSeed, PEAK_COUNT),
        mode: 'unknown',
        peaksDecoded: Boolean(cached),
      };
    });
    this.emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): VoiceEngineSnapshot => this.snapshot;

  private emit(): void {
    this.snapshot = {
      activeId: this.activeId,
      status: this.status,
      rate: this.rate,
      all: { ...this.runtimes },
    };
    this.listeners.forEach((listener) => listener());
  }

  /* --------------------------- public controls --------------------------- */

  /** Starts, pauses or switches a note. Must be invoked from a user gesture. */
  toggle(id: string): void {
    const entry = this.notes.get(id);
    const runtime = this.runtimes[id];
    if (!entry || !runtime) return;

    // Create/resume the context inside the gesture so a missing-file fallback
    // can still play a synthesized tone on mobile browsers.
    this.ensureContext();

    if (this.activeId === id) {
      if (this.status === 'playing' || this.status === 'loading') {
        this.pauseActive();
      } else {
        this.beginPlayback(id);
      }
      return;
    }

    if (this.activeId) this.pauseActive();
    this.activeId = id;
    this.status = 'idle';
    this.lastEmittedPos = runtime.position;
    this.beginPlayback(id);
  }

  /** Seek to a position in seconds. Works for active and inactive notes. */
  seekSeconds(id: string, seconds: number): void {
    const runtime = this.runtimes[id];
    if (!runtime) return;
    const target = clamp(seconds, 0, Math.max(0, runtime.duration));

    if (id !== this.activeId) {
      if (this.activeId) this.pauseActive();
      this.activeId = id;
      this.status = 'paused';
      runtime.position = target;
      this.lastEmittedPos = target;
      this.emit();
      return;
    }

    runtime.position = target;
    this.lastEmittedPos = target;

    if (runtime.mode === 'real' && this.audio && this.audio.readyState >= 1) {
      try {
        this.audio.currentTime = target;
      } catch {
        // If the element is not seekable yet, runtime.position is applied on metadata.
      }
    } else if (this.demo) {
      this.resetDemoAnchor(target, true);
    }
    this.emit();
  }

  seekFraction(id: string, fraction: number): void {
    const runtime = this.runtimes[id];
    if (!runtime) return;
    this.seekSeconds(id, clamp(fraction, 0, 1) * runtime.duration);
  }

  /** ±10 second seek. */
  skip(id: string, deltaSeconds: number): void {
    const runtime = this.runtimes[id];
    if (!runtime) return;
    const current = id === this.activeId ? this.currentPosition(id) : runtime.position;
    this.seekSeconds(id, current + deltaSeconds);
  }

  /** Switches playback speed between 1× and 1.25×. */
  cycleRate(): void {
    this.setRate(this.rate === 1 ? 1.25 : 1);
  }

  setRate(nextRate: number): void {
    const normalized = nextRate === 1.25 ? 1.25 : 1;
    if (normalized === this.rate) return;
    const wasDemoPlaying = Boolean(this.demo) && this.status === 'playing' && this.activeId !== null;
    const pos = wasDemoPlaying && this.activeId ? this.currentPosition(this.activeId) : 0;
    this.rate = normalized;
    if (this.audio) this.audio.playbackRate = normalized;
    if (wasDemoPlaying) this.resetDemoAnchor(pos, false);
    this.emit();
  }

  /**
   * Live waveform tap. While a real recording plays this is the AnalyserNode
   * fed by the MediaElementAudioSourceNode -> unity GainNode chain; while the
   * synthesized fallback plays it is the demo bus analyser. Returns null when
   * no analysis chain is available so callers can use a gentle fallback.
   */
  getAnalyser(): AnalyserNode | null {
    if (this.status !== 'playing') return null;
    if (this.demo) {
      const analyser = this.demoAnalyser;
      return analyser && analyser.context.state !== 'closed' ? analyser : null;
    }
    const analyser = this.mediaAnalyser;
    if (!analyser || !this.audio) return null;
    const ctx = analyser.context;
    return ctx.state === 'running' ? analyser : null;
  }

  /** Backwards-compatible alias for the synthesized demo analyser only. */
  getDemoAnalyser(): AnalyserNode | null {
    if (this.status !== 'playing' || !this.demo) return null;
    const analyser = this.demoAnalyser;
    return analyser && analyser.context.state !== 'closed' ? analyser : null;
  }

  /**
   * Routes an <audio> element through analyser -> destination for the live
   * waveform. The element keeps its default same-origin loading (no crossOrigin
   * header is added). Every failure path leaves the element audible: either it
   * stays unbound and plays directly, or the bound source is wired straight to
   * the destination.
   */
  private attachMediaAnalyser(audio: HTMLAudioElement): AnalyserNode | null {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'closed') {
      this.mediaAnalyser = null;
      return null;
    }
    // Resume synchronously inside the Play gesture for iOS Safari / Android Chrome.
    if (ctx.state === 'suspended') {
      try {
        void ctx.resume().catch(() => undefined);
      } catch {
        // Resume stays pending until the next gesture; playback still proceeds.
      }
    }

    let source = this.mediaElementSources.get(audio) ?? null;
    let gain: GainNode | null = null;
    let analyser: AnalyserNode | null = null;
    try {
      if (!source) {
        source = ctx.createMediaElementSource(audio);
        this.mediaElementSources.set(audio, source);
      }
      gain = ctx.createGain();
      gain.gain.value = 1;
      analyser = ctx.createAnalyser();
      analyser.fftSize = REAL_ANALYSER_FFT_SIZE;
      analyser.smoothingTimeConstant = REAL_ANALYSER_SMOOTHING;
      source.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);
      this.mediaGraph = { source, gain, analyser };
      this.mediaAnalyser = analyser;
      return analyser;
    } catch {
      this.mediaGraph = null;
      this.mediaAnalyser = null;
      if (gain) {
        try {
          gain.disconnect();
        } catch {
          // Already disconnected.
        }
      }
      if (analyser) {
        try {
          analyser.disconnect();
        } catch {
          // Already disconnected.
        }
      }
      if (source) {
        // The element is now bound to the context; keep it audible directly.
        try {
          source.disconnect();
        } catch {
          // Already disconnected.
        }
        try {
          source.connect(ctx.destination);
        } catch {
          // Nothing else to wire; playback still runs on the element itself.
        }
      }
      return null;
    }
  }

  /* ----------------------------- playback -------------------------------- */

  private beginPlayback(id: string): void {
    const entry = this.notes.get(id);
    const runtime = this.runtimes[id];
    if (!entry || !runtime) return;

    if (runtime.position >= runtime.duration - 0.05) runtime.position = 0;

    if (runtime.mode === 'demo' || !entry.src) {
      runtime.mode = 'demo';
      runtime.duration = entry.note.duration;
      this.startDemo(id);
      return;
    }

    // Unknown or previously verified real source: try the recording first.
    this.tryReal(id, entry, runtime, runtime.position);
  }

  private tryReal(id: string, entry: InternalNote, runtime: TrackRuntime, startAt: number): void {
    this.teardownAudio();
    const token = this.token;
    const audio = new Audio();
    if ('preservesPitch' in audio) audio.preservesPitch = true;
    audio.preload = 'auto';
    audio.playbackRate = this.rate;
    this.audio = audio;
    audio.src = entry.src;
    // Attach before play so the first audible frame already flows through the
    // analyser; failures here degrade gracefully to direct playback.
    this.attachMediaAnalyser(audio);

    let settled = false;
    const isCurrent = () => token === this.token && this.audio === audio;

    const fallback = () => {
      if (settled || !isCurrent()) return;
      settled = true;
      this.fallbackToDemo(id, entry, startAt);
    };

    audio.addEventListener('loadedmetadata', () => {
      if (!isCurrent()) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        runtime.duration = audio.duration;
      }
      const resumeAt = clamp(runtime.position, 0, Math.max(0, runtime.duration - 0.05));
      if (resumeAt > 0.05) {
        try {
          audio.currentTime = resumeAt;
        } catch {
          // Some browsers only allow seeking after canplay; the 'playing' handler keeps state honest.
        }
      }
      this.emit();
    });

    audio.addEventListener('playing', () => {
      if (settled || !isCurrent()) return;
      runtime.mode = 'real';
      runtime.duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : runtime.duration;
      this.status = 'playing';
      this.lastEmittedPos = audio.currentTime;
      this.startTicker();
      this.loadPeaks(entry, runtime);
      this.emit();
    });

    audio.addEventListener('ended', () => {
      if (!isCurrent()) return;
      runtime.position = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : runtime.duration;
      runtime.mode = 'real';
      this.status = 'paused';
      this.stopTicker();
      this.teardownAudio();
      this.emit();
    });

    audio.addEventListener('error', fallback);
    this.status = 'loading';
    this.emit();

    const playAttempt = audio.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(fallback);
    }
  }

  private fallbackToDemo(id: string, entry: InternalNote, startAt: number): void {
    this.teardownAudio();
    const runtime = this.runtimes[id];
    if (!runtime || this.activeId !== id) return;
    runtime.mode = 'demo';
    runtime.duration = entry.note.duration;
    runtime.position = clamp(startAt, 0, runtime.duration);
    this.startDemo(id);
  }

  private pauseActive(): void {
    if (!this.activeId) return;
    const id = this.activeId;
    const runtime = this.runtimes[id];
    if (!runtime) return;

    if (this.demo) {
      runtime.position = clamp(this.getDemoPosition(), 0, runtime.duration);
    }
    if (this.audio && this.audio.readyState >= 1 && Number.isFinite(this.audio.currentTime)) {
      runtime.position = clamp(this.audio.currentTime, 0, runtime.duration);
    }
    if (runtime.mode !== 'real' && runtime.position >= runtime.duration - 0.05) {
      runtime.position = 0;
    }

    this.stopDemo();
    this.teardownAudio();
    this.stopTicker();
    this.status = 'paused';
    this.lastEmittedPos = runtime.position;
    this.emit();
  }

  private currentPosition(id: string): number {
    const runtime = this.runtimes[id];
    if (!runtime) return 0;
    if (id !== this.activeId) return runtime.position;
    if (this.demo && this.status === 'playing') return clamp(this.getDemoPosition(), 0, runtime.duration);
    if (this.audio && this.status === 'playing' && Number.isFinite(this.audio.currentTime)) {
      return clamp(this.audio.currentTime, 0, runtime.duration);
    }
    return runtime.position;
  }

  /* ------------------------------- ticker -------------------------------- */

  private startTicker(): void {
    this.stopTicker();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopTicker(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  private tick = (): void => {
    const id = this.activeId;
    if (!id || this.status !== 'playing') return;
    const runtime = this.runtimes[id];
    if (!runtime) return;

    let pos = this.currentPosition(id);
    if (!Number.isFinite(pos)) pos = 0;

    if (pos >= runtime.duration) {
      runtime.position = runtime.duration;
      this.lastEmittedPos = runtime.duration;
      this.stopDemo();
      this.teardownAudio();
      this.status = 'paused';
      this.stopTicker();
      this.emit();
      return;
    }

    if (Math.abs(pos - this.lastEmittedPos) >= 0.03) {
      runtime.position = pos;
      this.lastEmittedPos = pos;
      this.emit();
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private teardownAudio(): void {
    this.token += 1;
    const graph = this.mediaGraph;
    this.mediaGraph = null;
    this.mediaAnalyser = null;
    if (graph) {
      try {
        graph.analyser.disconnect();
      } catch {
        // Already disconnected.
      }
      try {
        graph.gain.disconnect();
      } catch {
        // Already disconnected.
      }
      try {
        graph.source.disconnect();
      } catch {
        // Already disconnected.
      }
    }
    const audio = this.audio;
    this.audio = null;
    if (!audio) return;
    try {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch {
      // Nothing useful to do if the element is already torn down.
    }
  }

  /* --------------------------- synthesized demo -------------------------- */

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      return this.ctx;
    }
    if (this.ctxUnavailable) return null;
    const Ctor = getAudioContextCtor();
    if (!Ctor) {
      this.ctxUnavailable = true;
      return null;
    }
    try {
      let ctx: AudioContext;
      try {
        ctx = new Ctor({ latencyHint: 'balanced' });
      } catch {
        ctx = new Ctor();
      }
      this.ctx = ctx;
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      return this.ctx;
    } catch {
      this.ctxUnavailable = true;
      this.ctx = null;
      return null;
    }
  }

  private startDemo(id: string): void {
    const entry = this.notes.get(id);
    const runtime = this.runtimes[id];
    if (!entry || !runtime) return;

    this.stopDemo();
    this.teardownAudio();
    runtime.mode = 'demo';
    runtime.duration = entry.note.duration;
    runtime.position = clamp(runtime.position, 0, Math.max(0, runtime.duration - 0.05));

    const ctx = this.ctx && this.ctx.state !== 'closed' ? this.ctx : null;
    let bus: GainNode | null = null;
    let analyser: AnalyserNode | null = null;
    if (ctx) {
      try {
        bus = ctx.createGain();
        bus.gain.value = 0.74;
        analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.82;
        bus.connect(analyser);
        analyser.connect(ctx.destination);
      } catch {
        analyser = null;
        try {
          bus?.disconnect();
        } catch {
          // The partial graph is already released.
        }
        try {
          bus = ctx.createGain();
          bus.gain.value = 0.74;
          bus.connect(ctx.destination);
        } catch {
          bus = null;
        }
      }
    }

    const nowPerf = performance.now() / 1000;
    const scheduler: DemoScheduler = {
      anchorPos: runtime.position,
      anchorPerf: nowPerf,
      anchorCtx: ctx ? ctx.currentTime : 0,
      nextStep: Math.floor(runtime.position / STEP_SECONDS) + 1,
      pickup: true,
      timer: 0,
      bus,
      analyser,
      sources: new Set(),
    };
    this.demo = scheduler;
    this.demoAnalyser = analyser;
    this.status = 'playing';
    this.lastEmittedPos = runtime.position;
    this.emit();

    this.scheduleDemo();
    scheduler.timer = window.setInterval(() => this.scheduleDemo(), 120);
    this.startTicker();
  }

  private getDemoPosition(): number {
    const scheduler = this.demo;
    const runtime = this.activeId ? this.runtimes[this.activeId] : null;
    if (!scheduler || !runtime) return 0;
    const nowPerf = performance.now() / 1000;
    return clamp(scheduler.anchorPos + (nowPerf - scheduler.anchorPerf) * this.rate, 0, runtime.duration);
  }

  private resetDemoAnchor(position: number, pickup: boolean): void {
    const scheduler = this.demo;
    const runtime = this.activeId ? this.runtimes[this.activeId] : null;
    if (!scheduler || !runtime) return;
    const ctx = this.ctx && this.ctx.state !== 'closed' ? this.ctx : null;
    scheduler.anchorPos = clamp(position, 0, runtime.duration);
    scheduler.anchorPerf = performance.now() / 1000;
    scheduler.anchorCtx = ctx ? ctx.currentTime : 0;
    scheduler.nextStep = Math.floor(scheduler.anchorPos / STEP_SECONDS) + 1;
    scheduler.pickup = pickup;
    if (pickup) this.scheduleDemo();
  }

  private scheduleDemo(): void {
    const scheduler = this.demo;
    const ctx = this.ctx;
    const id = this.activeId;
    const entry = id ? this.notes.get(id) : undefined;
    const runtime = id ? this.runtimes[id] : undefined;
    if (!scheduler || !entry || !runtime || !ctx || !scheduler.bus) return;
    if (ctx.state !== 'running') return;

    const note = entry.note;
    const nowCtx = ctx.currentTime;
    const lookahead = 0.45;

    if (scheduler.pickup) {
      const pickupAt = nowCtx + 0.04;
      const stepIndex = Math.max(0, scheduler.nextStep - 1);
      this.scheduleDemoStep(scheduler, note.demoSeed, stepIndex, pickupAt, true);
      scheduler.pickup = false;
    }

    for (let guard = 0; guard < 64; guard += 1) {
      const stepPos = scheduler.nextStep * STEP_SECONDS;
      if (stepPos >= runtime.duration - 0.15) break;
      const when = scheduler.anchorCtx + (stepPos - scheduler.anchorPos) / this.rate;
      if (when > nowCtx + lookahead) break;
      if (when >= nowCtx - 0.05) {
        this.scheduleDemoStep(scheduler, note.demoSeed, scheduler.nextStep, Math.max(when, nowCtx + 0.01), false);
      }
      scheduler.nextStep += 1;
    }
  }

  private scheduleDemoStep(
    scheduler: DemoScheduler,
    seed: number,
    stepIndex: number,
    when: number,
    isPickup: boolean,
  ): void {
    const ctx = this.ctx;
    const bus = scheduler.bus;
    if (!ctx || !bus) return;

    const rootShift = (seed % 5) - 2;
    const degree = MELODY_DEGREES[((stepIndex + seed) % MELODY_DEGREES.length + MELODY_DEGREES.length) % MELODY_DEGREES.length];

    if (degree >= 0) {
      const freq = semitoneFrequency(220, degree + rootShift);
      const gain = ctx.createGain();
      const start = Math.max(when, ctx.currentTime + 0.005);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.052, start + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.15);
      gain.connect(bus);

      const fundamental = ctx.createOscillator();
      fundamental.type = 'sine';
      fundamental.frequency.value = freq;
      fundamental.connect(gain);
      fundamental.start(start);
      fundamental.stop(start + 2.25);
      scheduler.sources.add(fundamental);
      fundamental.onended = () => scheduler.sources.delete(fundamental);

      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.value = freq * 2;
      const overtoneGain = ctx.createGain();
      overtoneGain.gain.value = 0.18;
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      overtone.start(start);
      overtone.stop(start + 1.6);
      scheduler.sources.add(overtone);
      overtone.onended = () => scheduler.sources.delete(overtone);
    }

    // A low, slow pad every four steps gives the music-box some warmth.
    if (stepIndex % 4 === 0 || isPickup) {
      const padStart = Math.max(when, ctx.currentTime + 0.005);
      const frequencies = [semitoneFrequency(110, rootShift), semitoneFrequency(110, rootShift + 7)];
      frequencies.forEach((freq, index) => {
        const gain = ctx.createGain();
        const level = index === 0 ? 0.022 : 0.013;
        gain.gain.setValueAtTime(0.0001, padStart);
        gain.gain.exponentialRampToValueAtTime(level, padStart + 1.1);
        gain.gain.setValueAtTime(level, padStart + 4.2);
        gain.gain.exponentialRampToValueAtTime(0.0001, padStart + 6.6);
        gain.connect(bus);

        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        osc.connect(gain);
        osc.start(padStart);
        osc.stop(padStart + 6.8);
        scheduler.sources.add(osc);
        osc.onended = () => scheduler.sources.delete(osc);
      });
    }
  }

  private stopDemo(): void {
    const scheduler = this.demo;
    if (!scheduler) return;
    this.demo = null;
    this.demoAnalyser = null;
    window.clearInterval(scheduler.timer);

    scheduler.sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
      try {
        source.disconnect();
      } catch {
        // Already disconnected.
      }
    });
    scheduler.sources.clear();

    const bus = scheduler.bus;
    const analyser = scheduler.analyser;
    const ctx = this.ctx;
    if (bus && ctx && ctx.state !== 'closed') {
      try {
        const now = ctx.currentTime;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(0.0001, now, 0.025);
      } catch {
        // The node may already be disconnected.
      }
      window.setTimeout(() => {
        try {
          bus.disconnect();
        } catch {
          // Already disconnected.
        }
        try {
          analyser?.disconnect();
        } catch {
          // Already disconnected.
        }
      }, 160);
    } else {
      if (bus) {
        try {
          bus.disconnect();
        } catch {
          // Already disconnected.
        }
      }
      try {
        analyser?.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  }

  /* ------------------------------ real peaks ----------------------------- */

  private loadPeaks(entry: InternalNote, runtime: TrackRuntime): void {
    const src = entry.src;
    if (!src || runtime.peaksDecoded || this.peaksLoading.has(src) || this.peaksFailed.has(src)) return;
    const ctx = this.ensureContext();
    if (!ctx) {
      this.peaksFailed.add(src);
      return;
    }
    this.peaksLoading.add(src);

    fetch(src)
      .then((response) => {
        if (!response.ok) throw new Error(`Audio fetch failed: ${response.status}`);
        return response.arrayBuffer();
      })
      .then((buffer) => this.decodePeaks(ctx, buffer))
      .then((peaks) => {
        if (peaks.length === 0) throw new Error('Empty waveform');
        this.peaksCache.set(src, peaks);
        const current = this.runtimes[entry.note.id];
        if (current && current.mode === 'real') {
          current.peaks = peaks;
          current.peaksDecoded = true;
          this.emit();
        }
      })
      .catch(() => {
        this.peaksFailed.add(src);
      })
      .finally(() => {
        this.peaksLoading.delete(src);
      });
  }

  private async decodePeaks(ctx: AudioContext, buffer: ArrayBuffer): Promise<number[]> {
    const decoded = await ctx.decodeAudioData(buffer);
    const channels = decoded.numberOfChannels;
    if (channels === 0 || decoded.length === 0) return [];
    const length = decoded.length;
    const bucketSize = Math.max(1, Math.floor(length / PEAK_COUNT));
    const values: number[] = [];
    const channelData: Float32Array[] = [];
    for (let c = 0; c < Math.min(channels, 2); c += 1) channelData.push(decoded.getChannelData(c));

    for (let i = 0; i < PEAK_COUNT; i += 1) {
      const start = Math.min(length - 1, i * bucketSize);
      const end = Math.min(length, start + bucketSize);
      let sum = 0;
      let count = 0;
      for (let c = 0; c < channelData.length; c += 1) {
        const data = channelData[c];
        for (let j = start; j < end; j += 1) {
          sum += data[j] * data[j];
          count += 1;
        }
      }
      values.push(count > 0 ? Math.sqrt(sum / count) : 0);
    }

    const max = Math.max(...values, 1e-6);
    return values.map((value) => clamp(0.12 + Math.pow(value / max, 0.7) * 0.88, 0.12, 1));
  }
}

export const voiceEngine = new VoiceEngine(content.voice.items, content.media.voicenotesBase);
