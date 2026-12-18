import { useCallback, useEffect, useRef, useState } from 'react';
import { bgmEngine } from '../audio/bgmEngine';
import { soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useModal } from '../hooks/useModal';
import { useReducedMotion } from '../hooks/useReducedMotion';

export type SiteIntroPhase = 'active' | 'revealing' | 'done';

interface SiteIntroProps {
  /** Which underlying keepsake view is waiting behind the veil. */
  mode: 'sealed' | 'opened';
  /** Fired when the veil begins lifting (quick = tapped/skipped fast-forward). */
  onReveal: (quick?: boolean) => void;
  /** Fired once the overlay has finished and should unmount. */
  onDone: () => void;
}

/* Timeline (ms from mount). Mirrors the keyframe delays in intro.css. */
const REVEAL_MS = 1850;
const TOTAL_MS = 3050;
const FAILSAFE_MS = 4200;
const REDUCED_MS = 350;
const SKIP_MS = 360;
const FONT_WAIT_MS = 250;

/* Delayed-start, single-sprite stardust canvas. */
const MOBILE_BREAKPOINT = 768;
const MOTE_COUNT_MOBILE = 24;
const MOTE_COUNT_DESKTOP = 38;
const SPRITE_SIZE = 32;
const CANVAS_START_DELAY_MS = 130;
const MAX_FRAME_DELTA_MS = 50;
const MOTE_FADE_IN_START = 360;
const MOTE_FADE_IN_END = 1350;
const MOTE_FADE_OUT_START = 2760;
const MOTE_FADE_OUT_END = 3030;
const MOTE_STOP_MS = 3040;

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

function readPalette(): { core: Rgb; gold: Rgb; deep: Rgb } {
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

/** One 32×32 soft champagne-gold bokeh stamp, painted once per opening. */
function buildBokehSprite(core: Rgb, gold: Rgb, deep: Rgb): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (!sctx) return sprite;

  const half = SPRITE_SIZE / 2;
  const gradient = sctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, `rgba(${core[0]}, ${core[1]}, ${core[2]}, 0.82)`);
  gradient.addColorStop(0.3, `rgba(${gold[0]}, ${gold[1]}, ${gold[2]}, 0.44)`);
  gradient.addColorStop(0.62, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0.13)`);
  gradient.addColorStop(1, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0)`);
  sctx.fillStyle = gradient;
  sctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  return sprite;
}

/**
 * "Archival Vellum & Wax Awakening" — the site opening overture.
 *
 * Phase 0 — an opaque matte-obsidian veil mounts immediately; photo preload
 *           and a 250 ms-capped font race settle behind it.
 * Phase 1 — candlelight breath, four corner registration marks + perimeter
 *           hairlines, and a self-tracing gold-ink A · R wax-seal crest.
 * Phase 2 — crest lifts 14px to a watermark poise; context-aware kicker and
 *           masked serif dedication rise, rules open, stardust drifts up.
 * Phase 3 — the whole vellum layer (with a 24vh gradient skirt) lifts straight
 *           up off the page while the origin hero/threshold settles in.
 * Phase 4 — sparse motes carry across the revealed hero, fade to zero, the
 *           canvas buffer releases, and the overlay unmounts completely.
 *
 * Unlike MidnightReveal, the veil lifts vertically; horizontal curtains and
 * the 2026 → 2027 roll remain exclusive to the midnight ceremony.
 */
export function SiteIntro({ mode, onReveal, onDone }: SiteIntroProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();
  const timers = useRef<number[]>([]);
  const finished = useRef(false);
  const phaseRef = useRef<SiteIntroPhase>('active');
  const onRevealRef = useRef(onReveal);
  const onDoneRef = useRef(onDone);
  onRevealRef.current = onReveal;
  onDoneRef.current = onDone;
  const [fontsReady, setFontsReady] = useState(false);

  const fromInitial = content.people.from.trim().charAt(0).toUpperCase() || 'A';
  const toInitial = content.people.to.trim().charAt(0).toUpperCase() || 'R';
  const monogram = `${fromInitial} · ${toInitial}`;
  const recipient = content.people.to;
  const year = content.people.year || '2027';
  const kicker = mode === 'opened' ? `FOR ${recipient.toUpperCase()} · ${year}` : `KEPT FOR ${recipient.toUpperCase()}`;
  const dialogLabel =
    mode === 'opened'
      ? `${kicker}. A Keepsake for the New Year.`
      : `${kicker}. Until midnight arrives.`;

  const clearTimers = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  }, []);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    clearTimers();
    phaseRef.current = 'done';
    onDoneRef.current();
  }, [clearTimers]);

  const unlockAudioFromGesture = useCallback(() => {
    try {
      soundEngine.unlock();
    } catch {
      // Audio is progressive; the opening still continues.
    }
    try {
      bgmEngine.onUserGesture();
    } catch {
      // Playback unlocks on the next gesture if this one is restricted.
    }
  }, []);

  const beginSkip = useCallback(() => {
    if (reducedMotion) {
      finish();
      return;
    }
    if (phaseRef.current !== 'active') return;
    phaseRef.current = 'revealing';
    clearTimers();
    onRevealRef.current(true);
    timers.current.push(window.setTimeout(finish, SKIP_MS));
    timers.current.push(window.setTimeout(finish, FAILSAFE_MS));
  }, [reducedMotion, clearTimers, finish]);

  const handleTap = useCallback(() => {
    unlockAudioFromGesture();
    beginSkip();
  }, [unlockAudioFromGesture, beginSkip]);

  // Font race: serif glyphs should be crisp on the first dedication frame, but
  // a slow connection can never hold the ceremony past 250 ms.
  useEffect(() => {
    let cancelled = false;
    const markReady = () => {
      if (!cancelled) setFontsReady(true);
    };
    try {
      if (typeof document !== 'undefined' && 'fonts' in document) {
        const ready = document.fonts.ready;
        if (ready && typeof ready.then === 'function') {
          ready.then(markReady, markReady);
        } else {
          markReady();
        }
      } else {
        markReady();
      }
    } catch {
      markReady();
    }
    const timer = window.setTimeout(markReady, FONT_WAIT_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Master timeline. Reduced motion runs a single serene 350 ms fade.
  useEffect(() => {
    finished.current = false;
    phaseRef.current = 'active';
    clearTimers();

    if (reducedMotion) {
      timers.current.push(window.setTimeout(finish, REDUCED_MS));
    } else {
      timers.current.push(
        window.setTimeout(() => {
          if (phaseRef.current !== 'active') return;
          phaseRef.current = 'revealing';
          onRevealRef.current(false);
        }, REVEAL_MS),
      );
      timers.current.push(window.setTimeout(finish, TOTAL_MS));
    }
    timers.current.push(window.setTimeout(finish, FAILSAFE_MS));

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') finish();
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (document.visibilityState === 'hidden') finish();

    return () => {
      clearTimers();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reducedMotion, clearTimers, finish]);

  // Delayed-start, allocation-free stardust. Skipped entirely under reduced motion.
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
    const sprite = buildBokehSprite(palette.core, palette.gold, palette.deep);

    const isMobile = vw < MOBILE_BREAKPOINT;
    const moteCount = isMobile ? MOTE_COUNT_MOBILE : MOTE_COUNT_DESKTOP;
    const sizeScale = isMobile ? 0.8 : 1;

    const motes: Mote[] = new Array(moteCount);
    for (let i = 0; i < moteCount; i += 1) {
      const baseX = vw * (0.03 + Math.random() * 0.94);
      const y = vh * (0.08 + Math.random() * 1.02);
      motes[i] = {
        baseX,
        x: baseX,
        y,
        size: (10 + Math.random() * 13) * sizeScale,
        rise: 7 + Math.random() * 11,
        sway: 8 + Math.random() * 18,
        swaySpeed: 0.28 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.45 + Math.random() * 0.9,
        alpha: 0.14 + Math.random() * 0.24,
      };
    }

    const mountTime = performance.now();
    let delayTimer = 0;
    let rafA = 0;
    let rafB = 0;
    let rafId = 0;
    let lastTs = mountTime;
    let running = true;

    const stopAndRelease = () => {
      if (!running) return;
      running = false;
      if (delayTimer) {
        window.clearTimeout(delayTimer);
        delayTimer = 0;
      }
      if (rafA) {
        cancelAnimationFrame(rafA);
        rafA = 0;
      }
      if (rafB) {
        cancelAnimationFrame(rafB);
        rafB = 0;
      }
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
      const elapsed = ts - mountTime;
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

      ctx.clearRect(0, 0, vw, vh);
      if (envelope > 0.002) {
        for (let i = 0; i < moteCount; i += 1) {
          const mote = motes[i];
          mote.y -= mote.rise * step;
          if (mote.y < -20) {
            mote.y = vh + 20;
            mote.baseX = vw * (0.03 + Math.random() * 0.94);
          }
          mote.x = mote.baseX + Math.sin(age * mote.swaySpeed + mote.phase) * mote.sway;
          const twinkle = 0.62 + 0.38 * Math.sin(age * mote.twinkleSpeed + mote.phase);
          const half = mote.size * 0.5;
          ctx.globalAlpha = mote.alpha * twinkle * envelope;
          ctx.drawImage(sprite, mote.x - half, mote.y - half, mote.size, mote.size);
        }
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(draw);
    };

    delayTimer = window.setTimeout(() => {
      delayTimer = 0;
      if (!running) return;
      rafA = requestAnimationFrame(() => {
        rafA = 0;
        if (!running) return;
        rafB = requestAnimationFrame((ts) => {
          rafB = 0;
          if (!running) return;
          lastTs = ts;
          draw(ts);
        });
      });
    }, CANVAS_START_DELAY_MS);

    return () => {
      stopAndRelease();
    };
  }, [reducedMotion]);

  // Scroll lock, focus containment, Escape to skip, and clean focus restore.
  useModal({ active: true, containerRef: overlayRef, onClose: handleTap });

  return (
    <div
      ref={overlayRef}
      className={`site-intro${reducedMotion ? ' is-reduced' : ''}${fontsReady ? ' is-fonts-ready' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={dialogLabel}
      tabIndex={-1}
      data-autofocus
      data-sound="none"
      onClick={handleTap}
    >
      <div className="site-intro__veil" aria-hidden="true">
        <div className="site-intro__candle" />
        <div className="site-intro__frame">
          <span className="site-intro__line site-intro__line--top" />
          <span className="site-intro__line site-intro__line--right" />
          <span className="site-intro__line site-intro__line--bottom" />
          <span className="site-intro__line site-intro__line--left" />
          <span className="site-intro__corner site-intro__corner--tl">
            <span className="site-intro__corner-h" />
            <span className="site-intro__corner-v" />
          </span>
          <span className="site-intro__corner site-intro__corner--tr">
            <span className="site-intro__corner-h" />
            <span className="site-intro__corner-v" />
          </span>
          <span className="site-intro__corner site-intro__corner--br">
            <span className="site-intro__corner-h" />
            <span className="site-intro__corner-v" />
          </span>
          <span className="site-intro__corner site-intro__corner--bl">
            <span className="site-intro__corner-h" />
            <span className="site-intro__corner-v" />
          </span>
        </div>

        <div className="site-intro__content">
          <div className="site-intro__crest">
            <span className="site-intro__crest-pulse" />
            <svg className="site-intro__crest-svg" viewBox="0 0 160 160" aria-hidden="true" focusable="false">
              <circle
                className="site-intro__crest-ring"
                cx="80"
                cy="80"
                r="62"
                pathLength="100"
              />
              <circle
                className="site-intro__crest-ring site-intro__crest-ring--inner"
                cx="80"
                cy="80"
                r="53"
                pathLength="100"
              />
              <g className="site-intro__crest-ticks">
                <line x1="80" y1="7" x2="80" y2="16" />
                <line x1="80" y1="144" x2="80" y2="153" />
                <line x1="7" y1="80" x2="16" y2="80" />
                <line x1="144" y1="80" x2="153" y2="80" />
                <line x1="80" y1="10" x2="80" y2="15" transform="rotate(45 80 80)" />
                <line x1="80" y1="145" x2="80" y2="150" transform="rotate(45 80 80)" />
                <line x1="80" y1="10" x2="80" y2="15" transform="rotate(135 80 80)" />
                <line x1="80" y1="145" x2="80" y2="150" transform="rotate(135 80 80)" />
              </g>
              <text
                className="site-intro__crest-mono"
                x="80"
                y="81"
                textAnchor="middle"
                dominantBaseline="central"
              >
                {monogram}
              </text>
            </svg>
          </div>

          <div className="site-intro__dedication">
            <p className="site-intro__kicker">
              <span className="site-intro__mask">
                <span className="site-intro__slot">{kicker}</span>
              </span>
            </p>

            {mode === 'opened' ? (
              <h2 className="site-intro__title">
                <span className="site-intro__mask">
                  <span className="site-intro__slot site-intro__slot--title">
                    A Keepsake for the <em className="site-intro__gold">New Year</em>
                  </span>
                </span>
              </h2>
            ) : (
              <p className="site-intro__subtitle">
                <span className="site-intro__mask">
                  <span className="site-intro__slot site-intro__slot--subtitle">
                    Until midnight arrives…
                  </span>
                </span>
              </p>
            )}

            <div className="site-intro__flourish">
              <span className="site-intro__rule site-intro__rule--left" />
              <span className="site-intro__dot" />
              <span className="site-intro__rule site-intro__rule--right" />
            </div>
          </div>
        </div>
      </div>

      {!reducedMotion ? (
        <canvas ref={canvasRef} className="site-intro__motes" aria-hidden="true" />
      ) : null}

      <div className="site-intro__hint" aria-hidden="true">
        Tap anywhere to skip · Esc
      </div>
      <button
        type="button"
        className="site-intro__skip"
        data-sound="none"
        onClick={(event) => {
          event.stopPropagation();
          handleTap();
        }}
      >
        Skip
      </button>
    </div>
  );
}
