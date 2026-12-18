import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { bgmEngine } from '../audio/bgmEngine';
import { soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useModal } from '../hooks/useModal';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { NEW_YEAR_TARGET } from '../lib/time';

interface MidnightRevealProps {
  /** Fired once the dark backdrop is fully opaque; the underlying page swaps to Opened behind it. */
  onSeal?: () => void;
  /** Fired as the velvet parts, so the keepsake hero arrives with the light. */
  onLift?: () => void;
  /** Fired once the reveal has settled or been skipped; the overlay unmounts. */
  onDone: () => void;
}

/* Timeline (ms from mount). Mirrors the keyframe delays in midnight.css. */
const REVEAL_SEAL_MS = 350;
const REVEAL_LIFT_MS = 2350;
const REVEAL_TOTAL_MS = 4250;
const REVEAL_FAILSAFE_MS = 5500;
const REDUCED_LIFT_MS = 120;
const REDUCED_TOTAL_MS = 560;

/* Single-canvas motes: two pre-rendered sprites, no per-frame allocations. */
const MOBILE_BREAKPOINT = 768;
const MOTE_COUNT_MOBILE = 48;
const MOTE_COUNT_DESKTOP = 70;
const BOKEH_SHARE = 0.58;
const BOKEH_SPRITE_SIZE = 32;
const GLINT_SPRITE_SIZE = 24;
const MAX_FRAME_DELTA_MS = 50;
const MOTE_FADE_IN_START = 260;
const MOTE_FADE_IN_END = 1500;
const MOTE_BLOOM_START = 1550;
const MOTE_BLOOM_END = 2450;
const MOTE_FADE_OUT_START = 3700;
const MOTE_FADE_OUT_END = 4200;
const MOTE_STOP_MS = 4210;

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
  layer: 0 | 1;
  dirX: number;
  dirY: number;
  bloomDistance: number;
}

interface Palette {
  core: [number, number, number];
  gold: [number, number, number];
  deep: [number, number, number];
}

type Rgb = [number, number, number];

function parseHex(value: string, fallback: Rgb): Rgb {
  const hex = value.trim().replace('#', '');
  if (hex.length !== 6) return fallback;
  const parsed = Number.parseInt(hex, 16);
  if (Number.isNaN(parsed)) return fallback;
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
}

function readPalette(): Palette {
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
  return { core, gold, deep };
}

function smoothStep(edge0: number, edge1: number, x: number): number {
  if (x <= edge0) return 0;
  if (x >= edge1) return 1;
  const t = (x - edge0) / (edge1 - edge0);
  return t * t * (3 - 2 * t);
}

/** 32×32 soft warm champagne bokeh orb, painted once per reveal. */
function buildBokehSprite(palette: Palette): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = BOKEH_SPRITE_SIZE;
  sprite.height = BOKEH_SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (!sctx) return sprite;

  const half = BOKEH_SPRITE_SIZE / 2;
  const { core, gold, deep } = palette;
  const gradient = sctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, `rgba(${core[0]}, ${core[1]}, ${core[2]}, 0.82)`);
  gradient.addColorStop(0.28, `rgba(${gold[0]}, ${gold[1]}, ${gold[2]}, 0.46)`);
  gradient.addColorStop(0.58, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0.14)`);
  gradient.addColorStop(1, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0)`);
  sctx.fillStyle = gradient;
  sctx.fillRect(0, 0, BOKEH_SPRITE_SIZE, BOKEH_SPRITE_SIZE);
  return sprite;
}

/** 24×24 delicate 4-point warm gold glint star, painted once per reveal. */
function buildGlintSprite(palette: Palette): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = GLINT_SPRITE_SIZE;
  sprite.height = GLINT_SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (!sctx) return sprite;

  const half = GLINT_SPRITE_SIZE / 2;
  const { core, gold, deep } = palette;
  const gradient = sctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, `rgba(${core[0]}, ${core[1]}, ${core[2]}, 1)`);
  gradient.addColorStop(0.24, `rgba(${gold[0]}, ${gold[1]}, ${gold[2]}, 0.86)`);
  gradient.addColorStop(0.58, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0.22)`);
  gradient.addColorStop(1, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0)`);

  sctx.fillStyle = gradient;
  sctx.beginPath();
  const outer = half * 0.96;
  const inner = half * 0.12;
  for (let i = 0; i < 8; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 4;
    const radius = i % 2 === 0 ? outer : inner;
    const px = half + Math.cos(angle) * radius;
    const py = half + Math.sin(angle) * radius;
    if (i === 0) sctx.moveTo(px, py);
    else sctx.lineTo(px, py);
  }
  sctx.closePath();
  sctx.fill();

  sctx.fillStyle = `rgba(${core[0]}, ${core[1]}, ${core[2]}, 0.9)`;
  sctx.beginPath();
  sctx.arc(half, half, half * 0.16, 0, Math.PI * 2);
  sctx.fill();
  return sprite;
}

/**
 * "The Unsealing of 2027": a darkroom/editorial midnight reveal.
 * Act I   — obsidian velvet veils the viewport (opacity 0→1 in 320 ms), the
 *           page flips to Opened behind it, and an A · R monogram ring glows
 *           inside a candlelit halo as twin split hairlines draw outward.
 * Act II  — the ring fully clears, 2026 settles in, and the final digit rolls
 *           6 → 7 inside a masked 1ch odometer slot while the lockup blooms
 *           into an in-glyph liquid-gold foil sweep; rules open and stardust
 *           blooms gently.
 * Act III — BGM swells back, Skip fades out, velvet panels part over golden
 *           light spill and the keepsake hero settles in.
 * Act IV  — the last motes drift and the canvas fades to zero, then teardown.
 *
 * Every animated CSS property is transform or opacity (plus in-glyph foil
 * background-position). Canvas sprites are pre-rendered once, DPR-capped, and
 * the rAF loop is allocation-free.
 */
export function MidnightReveal({ onSeal, onLift, onDone }: MidnightRevealProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();
  const timers = useRef<number[]>([]);
  const finished = useRef(false);
  const lifted = useRef(false);
  const sealed = useRef(false);
  const onSealRef = useRef(onSeal);
  const onLiftRef = useRef(onLift);
  const onDoneRef = useRef(onDone);
  onSealRef.current = onSeal;
  onLiftRef.current = onLift;
  onDoneRef.current = onDone;

  const fromYear = String(new Date(NEW_YEAR_TARGET - 1).getFullYear());
  const toYear = content.people.year || String(new Date(NEW_YEAR_TARGET).getFullYear());
  // The odometer keeps the shared prefix stationary and rolls only the final
  // digit, so "202" can never shift horizontally when the slot swaps 6 → 7.
  const yearPrefix = toYear.slice(0, -1);
  const fromYearDigit = fromYear.slice(-1);
  const toYearDigit = toYear.slice(-1);
  const greeting = `${content.hero.titleLines.join(' ').replace(/[,\s]+$/, '')} · ${content.people.to}`;
  const dateLine = content.hero.dateStamp;
  const fromInitial = content.people.from.trim().charAt(0).toUpperCase() || 'A';
  const toInitial = content.people.to.trim().charAt(0).toUpperCase() || 'R';
  const monogram = `${fromInitial} · ${toInitial}`;

  const clearTimers = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  }, []);

  const seal = useCallback(() => {
    if (sealed.current) return;
    sealed.current = true;
    onSealRef.current?.();
  }, []);

  const lift = useCallback(() => {
    if (lifted.current) return;
    lifted.current = true;
    onLiftRef.current?.();
  }, []);

  const releaseRevealDuck = useCallback(() => {
    try {
      bgmEngine.setRevealDuck(false);
    } catch {
      // Ducking release is best-effort and must never block teardown.
    }
  }, []);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    clearTimers();
    releaseRevealDuck();
    try {
      soundEngine.stopMidnightReveal();
    } catch {
      // The reveal voices may already have ended naturally.
    }
    seal();
    lift();
    onDoneRef.current();
  }, [clearTimers, releaseRevealDuck, seal, lift]);

  const skip = useCallback(() => finish(), [finish]);

  // Choreography clock: seal behind the opaque veil at 350 ms, BGM duck release
  // + hero lift at Act III (2.35 s), settle at 4.25 s, unconditional 5.5 s
  // fail-safe, and a guaranteed duck release on skip, hidden tabs, or unmount.
  useEffect(() => {
    finished.current = false;
    lifted.current = false;
    sealed.current = false;
    clearTimers();

    const totalMs = reducedMotion ? REDUCED_TOTAL_MS : REVEAL_TOTAL_MS;
    const liftAt = reducedMotion ? REDUCED_LIFT_MS : REVEAL_LIFT_MS;

    if (reducedMotion) {
      seal();
    } else {
      timers.current.push(window.setTimeout(seal, REVEAL_SEAL_MS));
      try {
        bgmEngine.setRevealDuck(true);
      } catch {
        // Music ducking is optional; the ceremony still runs.
      }
      try {
        soundEngine.playMidnightReveal();
      } catch {
        // Audio is optional; the reveal stays silent if the context is locked.
      }
    }

    timers.current.push(window.setTimeout(lift, liftAt));

    if (!reducedMotion) {
      timers.current.push(window.setTimeout(releaseRevealDuck, REVEAL_LIFT_MS));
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
      releaseRevealDuck();
      try {
        soundEngine.stopMidnightReveal();
      } catch {
        // Best-effort cleanup; the patch fades itself out on ended.
      }
    };
  }, [reducedMotion, clearTimers, releaseRevealDuck, seal, lift, finish]);

  // Zero-allocation single-canvas stardust. Skipped entirely under reduced motion.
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

    const palette = readPalette();
    const bokehSprite = buildBokehSprite(palette);
    const glintSprite = buildGlintSprite(palette);

    const isMobile = vw < MOBILE_BREAKPOINT;
    const moteCount = isMobile ? MOTE_COUNT_MOBILE : MOTE_COUNT_DESKTOP;
    const bokehCount = Math.round(moteCount * BOKEH_SHARE);
    const centerX = vw / 2;
    const centerY = vh / 2;
    const spreadX = vw * 0.56;
    const sizeScale = isMobile ? 0.78 : 1;
    const bloomScale = isMobile ? 0.72 : 1;

    const motes: Mote[] = new Array(moteCount);
    for (let i = 0; i < moteCount; i += 1) {
      const layer: 0 | 1 = i < bokehCount ? 0 : 1;
      const baseX = centerX + (Math.random() + Math.random() - 1) * spreadX;
      const y = vh * (0.03 + Math.random() * 1.04);
      const size =
        layer === 0 ? (12 + Math.random() * 13) * sizeScale : (7 + Math.random() * 8) * sizeScale;
      const dx = (baseX - centerX) / Math.max(1, vw);
      const dy = (y - centerY) / Math.max(1, vh);
      const len = Math.hypot(dx, dy) || 1;
      const jitter = (Math.random() - 0.5) * 0.35;
      motes[i] = {
        baseX,
        x: baseX,
        y,
        size,
        rise: layer === 0 ? 9 + Math.random() * 12 : 16 + Math.random() * 20,
        sway: layer === 0 ? 10 + Math.random() * 22 : 8 + Math.random() * 18,
        swaySpeed: 0.3 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: layer === 0 ? 0.4 + Math.random() * 0.7 : 1.1 + Math.random() * 1.5,
        alpha: layer === 0 ? 0.14 + Math.random() * 0.18 : 0.34 + Math.random() * 0.34,
        layer,
        dirX: dx / len + jitter,
        dirY: dy / len - jitter * 0.5,
        bloomDistance:
          (layer === 0 ? 16 + Math.random() * 34 : 22 + Math.random() * 46) * bloomScale,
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
      if (document.visibilityState === 'hidden') {
        stopAndRelease();
        return;
      }
      const elapsed = ts - start;
      const dt = Math.min(Math.max(0, ts - lastTs), MAX_FRAME_DELTA_MS);
      lastTs = ts;

      if (elapsed >= MOTE_STOP_MS) {
        ctx.clearRect(0, 0, vw, vh);
        stopAndRelease();
        return;
      }

      const age = elapsed / 1000;
      const step = dt / 1000;
      const fadeIn = smoothStep(MOTE_FADE_IN_START, MOTE_FADE_IN_END, elapsed);
      const fadeOut = 1 - smoothStep(MOTE_FADE_OUT_START, MOTE_FADE_OUT_END, elapsed);
      const envelope = fadeIn * fadeOut;
      const bloom = smoothStep(MOTE_BLOOM_START, MOTE_BLOOM_END, elapsed);

      ctx.clearRect(0, 0, vw, vh);
      if (envelope > 0.002) {
        for (let i = 0; i < moteCount; i += 1) {
          const mote = motes[i];
          mote.y -= mote.rise * (1 + bloom * 0.35) * step;
          if (mote.y < -24) {
            mote.y = vh + 24;
            mote.baseX = centerX + (Math.random() + Math.random() - 1) * spreadX;
          }
          mote.x = mote.baseX + Math.sin(age * mote.swaySpeed + mote.phase) * mote.sway;
          const driftX = mote.dirX * mote.bloomDistance * bloom;
          const driftY = mote.dirY * mote.bloomDistance * bloom;
          const twinkle = 0.6 + 0.4 * Math.sin(age * mote.twinkleSpeed + mote.phase);
          const size = mote.size * (1 + bloom * (mote.layer === 1 ? 0.16 : 0.1));
          const sprite = mote.layer === 1 ? glintSprite : bokehSprite;
          const half = size * 0.5;
          ctx.globalAlpha = mote.alpha * twinkle * envelope;
          ctx.drawImage(sprite, mote.x + driftX - half, mote.y + driftY - half, size, size);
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

      <div className="midnight-reveal__curtain midnight-reveal__curtain--left" aria-hidden="true" />
      <div className="midnight-reveal__curtain midnight-reveal__curtain--right" aria-hidden="true" />

      <div className="midnight-reveal__backdrop" aria-hidden="true" />

      <div className="midnight-reveal__glow" aria-hidden="true" />
      <div className="midnight-reveal__spill" aria-hidden="true" />

      <span className="midnight-reveal__meridian midnight-reveal__meridian--top" aria-hidden="true" />
      <span className="midnight-reveal__meridian midnight-reveal__meridian--bottom" aria-hidden="true" />

      {!reducedMotion ? (
        <canvas ref={canvasRef} className="midnight-reveal__motes" aria-hidden="true" />
      ) : null}

      <div className="midnight-reveal__emblem" aria-hidden="true">
        <span className="midnight-reveal__emblem-ring">
          <span className="midnight-reveal__emblem-mono">{monogram}</span>
        </span>
      </div>

      <div className="midnight-reveal__stage">
        <div className="midnight-reveal__year-frame" aria-hidden="true">
          <span className="midnight-reveal__year">
            <span className="midnight-reveal__year-prefix" data-text={yearPrefix}>
              {yearPrefix}
            </span>
            <span className="midnight-reveal__year-slot">
              <span
                className="midnight-reveal__year-digit midnight-reveal__year-digit--six"
                data-text={fromYearDigit}
              >
                {fromYearDigit}
              </span>
              <span
                className="midnight-reveal__year-digit midnight-reveal__year-digit--seven"
                data-text={toYearDigit}
              >
                {toYearDigit}
              </span>
            </span>
          </span>
        </div>
        <span className="midnight-reveal__rule" aria-hidden="true" />
        <p className="midnight-reveal__label" aria-hidden="true">
          {greeting}
        </p>
        <p className="midnight-reveal__date" aria-hidden="true">
          {dateLine}
        </p>
        <span className="midnight-reveal__rule midnight-reveal__rule--lower" aria-hidden="true" />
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
