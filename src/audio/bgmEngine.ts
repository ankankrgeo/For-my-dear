import { content } from '../data/content';
import { readMusicMuted, writeMusicMuted } from '../lib/storage';
import { soundEngine } from './soundEngine';

const BGM_LEVEL = 0.4;

const FORCE_STOP_DELAY_MS = 430;
const FADE_IN_GESTURE_SECONDS = 2;
const FADE_IN_SHOW_SECONDS = 2;
const FADE_IN_RESTORE_SECONDS = 1.2;
const FADE_IN_UNMUTE_SECONDS = 1.2;
const FADE_OUT_DUCK_SECONDS = 0.35;
const FADE_OUT_STOP_SECONDS = 0.32;
const FADE_OUT_REVEAL_SECONDS = 0.35;
const FADE_IN_REVEAL_SECONDS = 1.5;
const REVEAL_DUCK_RATIO = 0.15;
const REVEAL_DUCK_TIME_CONSTANT = 0.12;
const REVEAL_SWELL_TIME_CONSTANT = 0.45;
const MIN_TIME_CONSTANT = 0.02;
/** Momentary chapter dip: ~55% of the active level, soft hold, smooth return. */
const CHAPTER_DIP_RATIO = 0.55;
const CHAPTER_DIP_DOWN_SECONDS = 0.18;
const CHAPTER_DIP_HOLD_SECONDS = 0.55;
const CHAPTER_DIP_UP_SECONDS = 0.95;
const CHAPTER_DIP_DOWN_TAU = CHAPTER_DIP_DOWN_SECONDS / 3;
const CHAPTER_DIP_UP_TAU = CHAPTER_DIP_UP_SECONDS / 3;
const CHAPTER_DIP_TOTAL_MS = Math.round(
  (CHAPTER_DIP_DOWN_SECONDS + CHAPTER_DIP_HOLD_SECONDS + CHAPTER_DIP_UP_SECONDS) * 1000,
);

type FadeInKind = 'gesture' | 'restore' | 'show' | 'unmute';
type FadeOutKind = 'duck' | 'mute' | 'hide';

const FADE_IN_SECONDS: Record<FadeInKind, number> = {
  gesture: FADE_IN_GESTURE_SECONDS,
  show: FADE_IN_SHOW_SECONDS,
  restore: FADE_IN_RESTORE_SECONDS,
  unmute: FADE_IN_UNMUTE_SECONDS,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Lean looping BGM player for a bundled or overridden audio file.
 *
 * The element routes through MediaElementAudioSourceNode -> GainNode -> the
 * shared music input/master limiter when Web Audio is available. If that route
 * is restricted, the element plays directly and its volume carries the same
 * fade envelope.
 */
export class BgmEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private routed = false;

  private readonly fileUrl: string;
  private audio: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private started = false;
  private hidden = typeof document !== 'undefined' ? document.hidden : false;
  private playing = false;

  private muted = readMusicMuted();
  private listeners = new Set<() => void>();
  private duckSources = new Set<string>();
  private revealDucked = false;

  private stopTimer = 0;

  private fallbackLevel = 0;
  private fallbackRampFrame = 0;
  private fallbackRampStartAt = 0;
  private fallbackRampStartLevel = 0;
  private fallbackRampTarget = 0;
  private fallbackRampTau = MIN_TIME_CONSTANT;

  private chapterDipActive = false;
  private chapterDipTimer = 0;
  private fallbackDipFrame = 0;
  private fallbackDipStartAt = 0;
  private fallbackDipStartLevel = 0;
  private fallbackDipTargetLevel = 0;
  private fallbackDipBaseLevel = BGM_LEVEL;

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
    if (!this.startPlayback()) return false;
    this.applyPlaybackGain('unmute');
    return false;
  }

  /** Called from the app-wide pointer/touch/key unlock listeners. */
  onUserGesture(): void {
    const first = !this.started;
    this.started = true;
    if (this.muted || this.hidden) return;
    if (this.playing) {
      this.resumeContext();
      return;
    }

    this.clearStopTimer();
    if (!this.startPlayback()) return;
    this.applyPlaybackGain(first ? 'gesture' : 'unmute');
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
    if (!this.startPlayback()) return;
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
    this.clearStopTimer();
    if (!this.startPlayback()) return;
    this.applyPlaybackGain('restore');
  }

  /**
   * Holds the music down at ~13% of its active level while the midnight reveal
   * plays, then swells it back to full level over 1.5s as the velvet parts.
   * Mute and voice ducking still win: the effective target stays at zero.
   */
  setRevealDuck(active: boolean): void {
    if (this.revealDucked === active) return;
    this.revealDucked = active;

    if (!this.started || this.muted || this.hidden || this.duckSources.size > 0 || !this.playing) {
      return;
    }

    if (active) {
      this.rampLevel(
        this.revealTargetLevel(),
        FADE_OUT_REVEAL_SECONDS,
        REVEAL_DUCK_TIME_CONSTANT,
      );
      return;
    }

    this.clearStopTimer();
    this.rampLevel(
      this.revealTargetLevel(),
      FADE_IN_REVEAL_SECONDS,
      REVEAL_SWELL_TIME_CONSTANT,
    );
  }

  /**
   * Momentarily dips the music to ~55% of its active level (~180 ms in,
   * ~550 ms soft hold, ~950 ms back to 100%) while a chapter motif breathes.
   * Voice-note ducking, mute, hidden tabs and the midnight reveal always win:
   * the dip is skipped while any of those hold the stage. Uses native
   * cancelAndHoldAtTime + setTargetAtTime on the audio thread, or a matching
   * rAF envelope on the element-volume fallback.
   */
  triggerChapterDip(): void {
    if (
      !this.started ||
      this.muted ||
      this.hidden ||
      this.duckSources.size > 0 ||
      this.revealDucked ||
      !this.playing
    ) {
      return;
    }

    const base = this.revealTargetLevel();
    const dipTarget = base * CHAPTER_DIP_RATIO;
    if (this.routed && this.ctx && this.bgmGain) {
      const ctx = this.ctx;
      if (ctx.state === 'closed') return;
      const param = this.bgmGain.gain;
      const now = ctx.currentTime;
      const resumeAt = now + CHAPTER_DIP_DOWN_SECONDS + CHAPTER_DIP_HOLD_SECONDS;
      try {
        if (typeof param.cancelAndHoldAtTime === 'function') {
          param.cancelAndHoldAtTime(now);
        } else {
          const held = param.value;
          param.cancelScheduledValues(now);
          param.setValueAtTime(held, now);
        }
        param.setTargetAtTime(dipTarget, now, CHAPTER_DIP_DOWN_TAU);
        param.setTargetAtTime(base, resumeAt, CHAPTER_DIP_UP_TAU);
      } catch {
        try {
          param.cancelScheduledValues(now);
          param.setValueAtTime(param.value, now);
          param.setTargetAtTime(dipTarget, now, CHAPTER_DIP_DOWN_TAU);
          param.setTargetAtTime(base, resumeAt, CHAPTER_DIP_UP_TAU);
        } catch {
          return;
        }
      }
      this.fallbackLevel = base;
      this.scheduleChapterDipRelease();
      return;
    }

    const audio = this.audio;
    if (!audio) return;
    const startedAt = nowMs();
    const startLevel = clamp(this.getCurrentFallbackLevel(startedAt), 0, 1);
    this.clearFallbackDipFrame(false);
    this.clearChapterDipTimer();
    this.chapterDipActive = true;
    this.fallbackDipStartAt = startedAt;
    this.fallbackDipStartLevel = startLevel;
    this.fallbackDipTargetLevel = dipTarget;
    this.fallbackDipBaseLevel = base;
    this.fallbackLevel = startLevel;

    const tick = () => {
      this.fallbackDipFrame = 0;
      if (this.audio !== audio || !this.chapterDipActive) return;
      const elapsed = (nowMs() - this.fallbackDipStartAt) / 1000;
      const level = this.evaluateFallbackDip(elapsed);
      this.fallbackLevel = clamp(level, 0, 1);
      try {
        audio.volume = this.fallbackLevel;
      } catch {
        return;
      }
      if (elapsed < CHAPTER_DIP_DOWN_SECONDS + CHAPTER_DIP_HOLD_SECONDS + CHAPTER_DIP_UP_SECONDS) {
        this.fallbackDipFrame = window.requestAnimationFrame(tick);
        return;
      }
      this.chapterDipActive = false;
      this.fallbackLevel = clamp(this.fallbackDipBaseLevel, 0, 1);
      try {
        audio.volume = this.fallbackLevel;
      } catch {
        // The element was already released.
      }
    };

    this.fallbackDipFrame = window.requestAnimationFrame(tick);
    this.scheduleChapterDipRelease();
  }

  private evaluateFallbackDip(elapsedSeconds: number): number {
    const holdEnd = CHAPTER_DIP_DOWN_SECONDS + CHAPTER_DIP_HOLD_SECONDS;
    if (elapsedSeconds < holdEnd) {
      return (
        this.fallbackDipTargetLevel +
        (this.fallbackDipStartLevel - this.fallbackDipTargetLevel) * Math.exp(-elapsedSeconds / CHAPTER_DIP_DOWN_TAU)
      );
    }
    return (
      this.fallbackDipBaseLevel +
      (this.fallbackDipTargetLevel - this.fallbackDipBaseLevel) *
        Math.exp(-(elapsedSeconds - holdEnd) / CHAPTER_DIP_UP_TAU)
    );
  }

  private scheduleChapterDipRelease(): void {
    this.clearChapterDipTimer();
    this.chapterDipActive = true;
    this.chapterDipTimer = window.setTimeout(() => {
      this.chapterDipTimer = 0;
      this.chapterDipActive = false;
      this.fallbackDipFrame = 0;
    }, CHAPTER_DIP_TOTAL_MS + 40);
  }

  private clearChapterDipTimer(): void {
    if (this.chapterDipTimer) {
      window.clearTimeout(this.chapterDipTimer);
      this.chapterDipTimer = 0;
    }
  }

  private clearFallbackDipFrame(commitCurrent: boolean): void {
    if (!this.fallbackDipFrame) return;
    if (commitCurrent) {
      this.fallbackLevel = clamp(this.getCurrentFallbackLevel(nowMs()), 0, 1);
    }
    window.cancelAnimationFrame(this.fallbackDipFrame);
    this.fallbackDipFrame = 0;
  }

  private cancelChapterDip(commitCurrent: boolean): void {
    this.clearChapterDipTimer();
    this.chapterDipActive = false;
    this.clearFallbackDipFrame(commitCurrent);
  }

  /* ------------------------------- graph --------------------------------- */

  private resumeContext(): void {
    const ctx = this.ctx ?? soundEngine.getContext();
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    try {
      void ctx.resume().catch(() => undefined);
    } catch {
      // Resume can be blocked until the next gesture.
    }
  }

  /** Create or reuse the BGM gain feeding the shared music input. */
  private ensureGraph(): boolean {
    const sharedCtx = soundEngine.getContext();
    const destination = soundEngine.getMusicInput();
    if (!sharedCtx || !destination) return false;
    if (this.ctx === sharedCtx && this.bgmGain) return true;

    this.teardownAudio();
    try {
      this.bgmGain?.disconnect();
    } catch {
      // The previous graph was already released.
    }
    this.ctx = null;
    this.bgmGain = null;

    try {
      const gain = sharedCtx.createGain();
      gain.gain.value = 0;
      gain.connect(destination);
      this.ctx = sharedCtx;
      this.bgmGain = gain;
      return true;
    } catch {
      this.ctx = null;
      this.bgmGain = null;
      return false;
    }
  }

  private ensureAudio(useGraph: boolean): HTMLAudioElement | null {
    if (this.audio) return this.audio;

    try {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.setAttribute('playsinline', '');
      audio.volume = 0;
      audio.src = this.fileUrl;

      const ctx = useGraph ? this.ctx : null;
      const gain = useGraph ? this.bgmGain : null;

      if (ctx && gain) {
        let source: MediaElementAudioSourceNode | null = null;
        try {
          source = ctx.createMediaElementSource(audio);
        } catch {
          source = null;
        }

        if (source) {
          try {
            source.connect(gain);
            this.mediaSource = source;
            this.routed = true;
            audio.volume = 1;
          } catch {
            // If the shared route cannot take the element, wire it straight to
            // the context output and let audio.volume carry the fades.
            try {
              source.connect(ctx.destination);
              this.mediaSource = source;
              this.routed = false;
              audio.volume = 0;
            } catch {
              try {
                source.disconnect();
              } catch {
                // Already disconnected.
              }
              this.mediaSource = null;
              this.routed = false;
              audio.volume = 0;
            }
          }
        } else {
          this.mediaSource = null;
          this.routed = false;
          audio.volume = 0;
        }
      } else {
        this.mediaSource = null;
        this.routed = false;
        audio.volume = 0;
      }

      audio.addEventListener(
        'error',
        () => {
          if (this.audio === audio) this.playing = false;
        },
        { once: true },
      );

      this.audio = audio;
      this.fallbackLevel = 0;
      return audio;
    } catch {
      return null;
    }
  }

  private teardownAudio(): void {
    this.cancelChapterDip(false);
    this.clearFallbackRamp(false);
    this.clearStopTimer();

    const audio = this.audio;
    this.audio = null;
    this.playing = false;
    this.routed = false;
    this.fallbackLevel = 0;

    try {
      this.mediaSource?.disconnect();
    } catch {
      // Already disconnected.
    }
    this.mediaSource = null;

    if (audio) {
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // The element was already released.
      }
    }
  }

  /* ------------------------------- fades --------------------------------- */

  private revealTargetLevel(): number {
    return this.revealDucked ? BGM_LEVEL * REVEAL_DUCK_RATIO : BGM_LEVEL;
  }

  private fadeIn(kind: FadeInKind): void {
    this.rampLevel(BGM_LEVEL, FADE_IN_SECONDS[kind]);
  }

  private fadeOut(kind: FadeOutKind): void {
    const seconds = kind === 'duck' ? FADE_OUT_DUCK_SECONDS : FADE_OUT_STOP_SECONDS;
    this.rampLevel(0, seconds);
  }

  private applyPlaybackGain(kind: FadeInKind): void {
    if (!this.playing) return;
    if (this.duckSources.size > 0) {
      this.fadeOut('duck');
      return;
    }
    if (this.revealDucked) {
      this.rampLevel(
        this.revealTargetLevel(),
        FADE_OUT_REVEAL_SECONDS,
        REVEAL_DUCK_TIME_CONSTANT,
      );
      return;
    }
    this.fadeIn(kind);
  }

  private rampLevel(target: number, seconds: number, timeConstant?: number): void {
    this.cancelChapterDip(true);
    const safeTarget = clamp(target, 0, 1);
    if (this.routed && this.ctx && this.bgmGain) {
      this.rampGain(safeTarget, seconds, timeConstant);
      return;
    }
    this.rampFallback(safeTarget, seconds, timeConstant);
  }

  /**
   * Native audio-thread ramp: hold the current value, then approach the target
   * with setTargetAtTime. No stepped writes, so no zipper noise on mobile.
   */
  private rampGain(target: number, seconds: number, timeConstant?: number): void {
    const ctx = this.ctx;
    const param = this.bgmGain?.gain;
    if (!ctx || !param) return;

    this.clearFallbackRamp(false);
    this.fallbackLevel = target;

    const now = ctx.currentTime;
    const anchor = param.value;
    const tau = Math.max(MIN_TIME_CONSTANT, timeConstant ?? seconds / 4);
    try {
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(anchor, now);
      }
      param.setTargetAtTime(target, now, tau);
    } catch {
      try {
        param.cancelScheduledValues(now);
        param.setValueAtTime(anchor, now);
        param.setTargetAtTime(target, now, tau);
      } catch {
        // The context was closed.
      }
    }
  }

  private setLevelImmediate(level: number): void {
    const target = clamp(level, 0, 1);
    this.cancelChapterDip(false);
    this.clearFallbackRamp(false);
    this.fallbackLevel = target;

    if (this.routed && this.ctx && this.bgmGain) {
      const now = this.ctx.currentTime;
      try {
        this.bgmGain.gain.cancelScheduledValues(now);
        this.bgmGain.gain.setValueAtTime(target, now);
      } catch {
        // The context was closed.
      }
      return;
    }

    if (this.audio) {
      try {
        this.audio.volume = target;
      } catch {
        // The element was already released.
      }
    }
  }

  /**
   * Element-volume fallback (no Web Audio route): interpolate on rAF with the
   * same exponential approach as the native ramp, clamped hard to [0, 1].
   */
  private rampFallback(target: number, seconds: number, timeConstant?: number): void {
    const audio = this.audio;
    if (!audio) return;

    const startedAt = nowMs();
    const startLevel = clamp(this.getCurrentFallbackLevel(startedAt), 0, 1);
    this.clearFallbackRamp(false);

    const tau = Math.max(MIN_TIME_CONSTANT, timeConstant ?? seconds / 4);
    this.fallbackRampStartAt = startedAt;
    this.fallbackRampStartLevel = startLevel;
    this.fallbackRampTarget = target;
    this.fallbackRampTau = tau;
    this.fallbackLevel = startLevel;

    const tick = () => {
      this.fallbackRampFrame = 0;
      if (this.audio !== audio) {
        this.fallbackLevel = clamp(target, 0, 1);
        return;
      }
      const elapsed = (nowMs() - this.fallbackRampStartAt) / 1000;
      const level = target + (this.fallbackRampStartLevel - target) * Math.exp(-elapsed / tau);
      this.fallbackLevel = clamp(level, 0, 1);
      try {
        audio.volume = this.fallbackLevel;
      } catch {
        return;
      }
      if (elapsed < tau * 5 && Math.abs(level - target) > 0.001) {
        this.fallbackRampFrame = window.requestAnimationFrame(tick);
        return;
      }
      this.fallbackLevel = clamp(target, 0, 1);
      try {
        audio.volume = this.fallbackLevel;
      } catch {
        // The element was already released.
      }
    };

    this.fallbackRampFrame = window.requestAnimationFrame(tick);
  }

  private getCurrentFallbackLevel(now: number): number {
    if (this.fallbackDipFrame) {
      const dipElapsed = (now - this.fallbackDipStartAt) / 1000;
      return clamp(this.evaluateFallbackDip(dipElapsed), 0, 1);
    }
    if (!this.fallbackRampFrame) return this.fallbackLevel;
    const elapsed = (now - this.fallbackRampStartAt) / 1000;
    const level =
      this.fallbackRampTarget +
      (this.fallbackRampStartLevel - this.fallbackRampTarget) * Math.exp(-elapsed / this.fallbackRampTau);
    return clamp(level, 0, 1);
  }

  private clearFallbackRamp(commitCurrent: boolean): void {
    if (!this.fallbackRampFrame) return;
    if (commitCurrent) this.fallbackLevel = this.getCurrentFallbackLevel(nowMs());
    window.cancelAnimationFrame(this.fallbackRampFrame);
    this.fallbackRampFrame = 0;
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

  private startPlayback(): boolean {
    if (this.playing) {
      this.resumeContext();
      return true;
    }
    if (!this.fileUrl) return false;

    this.clearStopTimer();
    const graphReady = this.ensureGraph();
    const audio = this.ensureAudio(graphReady);
    if (!audio) return false;

    this.resumeContext();
    this.setLevelImmediate(0);
    this.playing = true;
    this.playElement(audio);
    return true;
  }

  private playElement(audio: HTMLAudioElement): void {
    try {
      const attempt = audio.play();
      if (attempt && typeof attempt.then === 'function') {
        attempt.catch(() => {
          if (this.audio !== audio) return;
          this.playing = false;
        });
      }
    } catch {
      if (this.audio === audio) this.playing = false;
    }
  }

  private stopPlayback(): void {
    this.playing = false;
    this.cancelChapterDip(false);
    this.clearStopTimer();
    if (this.audio) {
      try {
        this.audio.pause();
      } catch {
        // The element was already released.
      }
    }
    this.setLevelImmediate(0);
  }
}

export const bgmEngine = new BgmEngine(content.media.bgmUrl ?? '');
