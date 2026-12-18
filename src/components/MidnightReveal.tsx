import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useModal } from '../hooks/useModal';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { NEW_YEAR_TARGET } from '../lib/time';

interface MidnightRevealProps {
  /** Fired as the velvet parts, so the keepsake hero arrives with the light. */
  onLift?: () => void;
  /** Fired once the reveal has settled or been skipped; the overlay unmounts. */
  onDone: () => void;
}

/* Timeline (ms from mount). Mirrors the keyframe delays in midnight.css. */
const REVEAL_LIFT_MS = 1850;
const REVEAL_CUE_MS = 1020;
const REVEAL_TOTAL_MS = 3550;
const REVEAL_FAILSAFE_MS = 4500;
const REDUCED_LIFT_MS = 120;
const REDUCED_TOTAL_MS = 560;

/* Single-canvas motes. Everything is preallocated; no per-frame allocations. */
const MOBILE_BREAKPOINT = 768;
const MOTE_COUNT_MOBILE = 36;
const MOTE_COUNT_DESKTOP = 54;
const MOTE_SPRITE_SIZE = 32;
const MAX_FRAME_DELTA_MS = 50;
const MOTE_FADE_IN_START = 520;
const MOTE_FADE_IN_END = 1400;
const MOTE_FADE_OUT_START = 2820;
const MOTE_FADE_OUT_END = 3460;
const MOTE_STOP_MS = 3480;

interface Mote {
  baseX: number;
  x: number;
  y: number;
  size: number;
  rise: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  twinkleSpeed: number;
  alpha: number;
}

type Rgb = [number, number, number];

function parseHex(value: string, fallback: Rgb): Rgb {
  const hex = value.trim().replace('#', '');
  if (hex.length !== 6) return fallback;
  const parsed = Number.parseInt(hex, 16);
  if (Number.isNaN(parsed)) return fallback;
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
}

function smoothStep(edge0: number, edge1: number, x: number): number {
  if (x <= edge0) return 0;
  if (x >= edge1) return 1;
  const t = (x - edge0) / (edge1 - edge0);
  return t * t * (3 - 2 * t);
}

/** One 32×32 champagne-gold glow stamp, painted a single time per reveal. */
function buildMoteSprite(): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = MOTE_SPRITE_SIZE;
  sprite.height = MOTE_SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (!sctx) return sprite;

  let core: Rgb = [255, 244, 218];
  let gold: Rgb = [237, 210, 154];
  let deep: Rgb = [214, 176, 109];
  try {
    const styles = getComputedStyle(document.documentElement);
    core = parseHex(styles.getPropertyValue('--paper-50'), core);
    gold = parseHex(styles.getPropertyValue('--gold-300'), gold);
    deep = parseHex(styles.getPropertyValue('--gold-400'), deep);
  } catch {
    // Fall back to the keepsake palette if computed styles are restricted.
  }

  const half = MOTE_SPRITE_SIZE / 2;
  const gradient = sctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, `rgba(${core[0]}, ${core[1]}, ${core[2]}, 1)`);
  gradient.addColorStop(0.22, `rgba(${gold[0]}, ${gold[1]}, ${gold[2]}, 0.72)`);
  gradient.addColorStop(0.52, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0.2)`);
  gradient.addColorStop(1, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0)`);
  sctx.fillStyle = gradient;
  sctx.fillRect(0, 0, MOTE_SPRITE_SIZE, MOTE_SPRITE_SIZE);
  return sprite;
}

/**
 * "The Unsealing of 2027": a darkroom/editorial midnight reveal.
 * Act I   — obsidian velvet settles, a gold hairline draws, a warm glow blooms.
 * Act II  — 2026 dissolves into 2027 with a foil sheen and rising candlelight motes.
 * Act III — two velvet panels part over a restrained keepsake hero entrance.
 * Act IV  — motes fade, rAF stops, canvas memory releases, overlay unmounts.
 *
 * Every animated CSS property is transform or opacity. The canvas sprites are
 * capped by DPR and count, pre-rendered once, and torn down in ~3.5 s.
 */
export function MidnightReveal({ onLift, onDone }: MidnightRevealProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();
  const timers = useRef<number[]>([]);
  const finished = useRef(false);
  const lifted = useRef(false);
  const onLiftRef = useRef(onLift);
  const onDoneRef = useRef(onDone);
  onLiftRef.current = onLift;
  onDoneRef.current = onDone;

  const fromYear = String(new Date(NEW_YEAR_TARGET - 1).getFullYear());
  const toYear = content.people.year || String(new Date(NEW_YEAR_TARGET).getFullYear());
  const greeting = `${content.hero.titleLines.join(' ').replace(/[,\s]+$/, '')} · ${content.people.to}`;

  const clearTimers = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  }, []);

  const lift = useCallback(() => {
    if (lifted.current) return;
    lifted.current = true;
    onLiftRef.current?.();
  }, []);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    clearTimers();
    lift();
    onDoneRef.current();
  }, [clearTimers, lift]);

  const skip = useCallback(() => finish(), [finish]);

  // Choreography clock: lift at Act III, cue at Act II, settle by 3.55 s,
  // plus an unconditional fail-safe so the overlay can never stay stuck.
  useEffect(() => {
    finished.current = false;
    lifted.current = false;
    clearTimers();

    const liftAt = reducedMotion ? REDUCED_LIFT_MS : REVEAL_LIFT_MS;
    const totalMs = reducedMotion ? REDUCED_TOTAL_MS : REVEAL_TOTAL_MS;

    timers.current.push(window.setTimeout(lift, liftAt));

    if (!reducedMotion) {
      timers.current.push(
        window.setTimeout(() => {
          try {
            soundEngine.playMidnightReveal();
          } catch {
            // Audio is optional; the reveal stays silent if the context is locked.
          }
        }, REVEAL_CUE_MS),
      );
    }

    timers.current.push(window.setTimeout(finish, totalMs));
    timers.current.push(window.setTimeout(finish, REVEAL_FAILSAFE_MS));

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') finish();
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (document.visibilityState === 'hidden') finish();

    return () => {
      clearTimers();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reducedMotion, clearTimers, lift, finish]);

  // Zero-allocation single-canvas motes. Skipped entirely under reduced motion.
  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sprite = buildMoteSprite();
    const isMobile = vw < MOBILE_BREAKPOINT;
    const moteCount = isMobile ? MOTE_COUNT_MOBILE : MOTE_COUNT_DESKTOP;
    const centerX = vw / 2;
    const seamSpread = Math.min(vw * 0.46, 460);
    const sizeScale = isMobile ? 0.86 : 1;

    const motes: Mote[] = new Array(moteCount);
    for (let i = 0; i < moteCount; i += 1) {
      const baseX = centerX + (Math.random() + Math.random() - 1) * seamSpread;
      motes[i] = {
        baseX,
        x: baseX,
        y: vh * (0.04 + Math.random() * 1.02),
        size: (5 + Math.random() * 9) * sizeScale,
        rise: 12 + Math.random() * 26,
        sway: 6 + Math.random() * 24,
        swaySpeed: 0.35 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.8 + Math.random() * 1.5,
        alpha: 0.24 + Math.random() * 0.46,
      };
    }

    const start = performance.now();
    let lastTs = start;
    let rafId = 0;
    let running = true;

    const stopAndRelease = () => {
      if (!running) return;
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      canvas.width = 0;
      canvas.height = 0;
    };

    const draw = (ts: number) => {
      if (!running) return;
      const elapsed = ts - start;
      const dt = Math.min(Math.max(0, ts - lastTs), MAX_FRAME_DELTA_MS);
      lastTs = ts;

      if (elapsed >= MOTE_STOP_MS) {
        ctx.clearRect(0, 0, vw, vh);
        stopAndRelease();
        return;
      }

      const age = elapsed / 1000;
      const fadeIn = smoothStep(MOTE_FADE_IN_START, MOTE_FADE_IN_END, elapsed);
      const fadeOut = 1 - smoothStep(MOTE_FADE_OUT_START, MOTE_FADE_OUT_END, elapsed);
      const envelope = fadeIn * fadeOut;

      ctx.clearRect(0, 0, vw, vh);
      if (envelope > 0.002) {
        const step = dt / 1000;
        for (let i = 0; i < moteCount; i += 1) {
          const mote = motes[i];
          mote.y -= mote.rise * step;
          if (mote.y < -18) {
            mote.y = vh + 18;
            mote.baseX = centerX + (Math.random() + Math.random() - 1) * seamSpread;
          }
          mote.x = mote.baseX + Math.sin(age * mote.swaySpeed + mote.phase) * mote.sway;
          const twinkle = 0.62 + 0.38 * Math.sin(age * mote.twinkleSpeed + mote.phase);
          ctx.globalAlpha = mote.alpha * twinkle * envelope;
          const half = mote.size * 0.5;
          ctx.drawImage(sprite, mote.x - half, mote.y - half, mote.size, mote.size);
        }
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      stopAndRelease();
    };
  }, [reducedMotion]);

  // Dialog semantics: scroll lock, focus trap, Escape to skip, focus restore.
  useModal({ active: true, containerRef: overlayRef, onClose: skip });

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={overlayRef}
      className={`midnight-reveal${reducedMotion ? ' is-reduced' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${content.threshold.midnightLead} ${content.threshold.midnightName}`}
      tabIndex={-1}
      data-autofocus
      data-sound="none"
      onClick={skip}
    >
      <div className="midnight-reveal__veil" aria-hidden="true" />
      <div className="midnight-reveal__glow" aria-hidden="true" />

      <div className="midnight-reveal__curtain midnight-reveal__curtain--left" aria-hidden="true" />
      <div className="midnight-reveal__curtain midnight-reveal__curtain--right" aria-hidden="true" />

      <span className="midnight-reveal__seam" aria-hidden="true" />

      {!reducedMotion ? (
        <canvas ref={canvasRef} className="midnight-reveal__motes" aria-hidden="true" />
      ) : null}

      <div className="midnight-reveal__stage">
        <div className="midnight-reveal__year-frame" aria-hidden="true">
          <span className="midnight-reveal__year-old">{fromYear}</span>
          <span className="midnight-reveal__year-new">{toYear}</span>
          <span className="midnight-reveal__sheen" />
        </div>
        <span className="midnight-reveal__rule" aria-hidden="true" />
        <p className="midnight-reveal__label" aria-hidden="true">
          {greeting}
        </p>
        <span className="sr-only" role="status" aria-live="assertive" aria-atomic="true">
          {`${fromYear} → ${toYear}. ${content.threshold.midnightLead} ${content.threshold.midnightName} ${content.threshold.midnightSubline}`}
        </span>
      </div>

      <button
        type="button"
        className="midnight-reveal__skip"
        data-sound="none"
        onClick={(event) => {
          event.stopPropagation();
          skip();
        }}
      >
        {content.threshold.skipLabel}
      </button>
    </div>,
    document.body,
  );
}
