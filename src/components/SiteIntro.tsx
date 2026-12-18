import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { bgmEngine } from '../audio/bgmEngine';
import { soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useModal } from '../hooks/useModal';
import { useReducedMotion } from '../hooks/useReducedMotion';

export type SiteIntroPhase = 'active' | 'revealing' | 'done';

interface SiteIntroProps {
  /** Which underlying keepsake view is waiting behind the cover. */
  mode: 'sealed' | 'opened';
  /** Fired when the cover begins lifting (quick = tapped/skipped fast-forward). */
  onReveal: (quick?: boolean) => void;
  /** Fired once the overlay has finished and should unmount. */
  onDone: () => void;
}

/* Timeline (ms from mount). Mirrors keyframe delays in intro.css. */
const REVEAL_MS = 2150;
const TOTAL_MS = 3500;
const FAILSAFE_MS = 4800;
const REDUCED_MS = 350;
const SKIP_MS = 350;
const FONT_WAIT_MS = 250;

/* Delayed-start, two-sprite stardust canvas. */
const MOBILE_BREAKPOINT = 768;
const MOTE_COUNT_MOBILE = 30;
const MOTE_COUNT_DESKTOP = 48;
const GLINT_SHARE = 0.36;
const BOKEH_SPRITE_SIZE = 32;
const GLINT_SPRITE_SIZE = 20;
const CANVAS_START_DELAY_MS = 115;
const MAX_FRAME_DELTA_MS = 50;
const MOTE_FADE_IN_START = 240;
const MOTE_FADE_IN_END = 1250;
const CLASP_BEAT_START = 600;
const CLASP_BEAT_END = 1180;
const MOTE_FADE_OUT_START = 3200;
const MOTE_FADE_OUT_END = 3480;
const MOTE_STOP_MS = 3490;

/* Organic scalloped wax-seal silhouette (160×160 viewBox). */
const WAX_BLOB_PATH =
  'M80 9 C90 8 99 13 105 21 C114 21 122 28 125 37 C134 41 139 50 138 59 ' +
  'C146 65 149 75 146 84 C151 92 150 102 144 109 C143 119 136 126 127 129 ' +
  'C122 138 112 143 102 142 C95 149 84 151 76 147 C67 151 57 149 50 142 ' +
  'C40 143 31 137 27 128 C18 124 13 115 14 106 C8 99 6 89 10 81 ' +
  'C5 73 6 63 13 57 C13 47 19 39 28 35 C32 26 41 21 50 21 ' +
  'C56 13 65 9 73 10 C75 9 78 9 80 9 Z';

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
  clasp: boolean;
  dirX: number;
  dirY: number;
  nudge: number;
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

/** 32×32 soft champagne-gold bokeh orb, painted once per opening. */
function buildBokehSprite(core: Rgb, gold: Rgb, deep: Rgb): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = BOKEH_SPRITE_SIZE;
  sprite.height = BOKEH_SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (!sctx) return sprite;

  const half = BOKEH_SPRITE_SIZE / 2;
  const gradient = sctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, `rgba(${core[0]}, ${core[1]}, ${core[2]}, 0.82)`);
  gradient.addColorStop(0.3, `rgba(${gold[0]}, ${gold[1]}, ${gold[2]}, 0.44)`);
  gradient.addColorStop(0.62, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0.13)`);
  gradient.addColorStop(1, `rgba(${deep[0]}, ${deep[1]}, ${deep[2]}, 0)`);
  sctx.fillStyle = gradient;
  sctx.fillRect(0, 0, BOKEH_SPRITE_SIZE, BOKEH_SPRITE_SIZE);
  return sprite;
}

/** 20×20 crisp 4-point warm gold glint star, painted once per opening. */
function buildGlintSprite(core: Rgb, gold: Rgb, deep: Rgb): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = GLINT_SPRITE_SIZE;
  sprite.height = GLINT_SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (!sctx) return sprite;

  const half = GLINT_SPRITE_SIZE / 2;
  const gradient = sctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, `rgba(${core[0]}, ${core[1]}, ${core[2]}, 1)`);
  gradient.addColorStop(0.24, `rgba(${gold[0]}, ${gold[1]}, ${gold[2]}, 0.88)`);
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
 * "The Unclasped Folio & Candlelight Sweep" — the keepsake opening overture.
 *
 * Phase 0 — an instant-opaque archival cover: warm espresso matte, static
 *           grain, breathing candlelight pool and an engraved bookplate with
 *           double-mitered corner ornaments; fonts race a 250 ms cap.
 * Phase 1 — a taut antique-gold silk ribbon is pinned by a tactile oxblood
 *           A · R wax seal. A diagonal glint sweeps it; at 0.6 s a golden pulse
 *           blooms, the seal lifts away, the ribbon halves unspool outward and
 *           central stardust motes receive an outward buoyancy nudge.
 * Phase 2 — magazine-scale serif dedication rises word-by-word inside masked
 *           baselines (with an in-glyph gold sheen on the Opened variant) while
 *           the lockup micro-drifts and bokeh + glint sprites drift upward.
 * Phase 3 — the dedication lifts away and the whole folio (with a pre-baked
 *           obsidian → gold horizon hairline → amber wash skirt) sweeps upward
 *           off the viewport as the real header/headline/photo plate/body
 *           awaken beneath it. Scoped strictly to [data-intro-phase="revealing"].
 * Phase 4 — stardust lingers over the live hero for ~280 ms, fades to zero,
 *           the canvas buffer releases, scroll/focus restore, and it unmounts.
 *
 * Compositor-only: transform / opacity / one text-clipped background-position.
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
  const dateLine = content.hero.dateStamp;
  const kicker =
    mode === 'opened' ? `FOR ${recipient.toUpperCase()} · ${dateLine}` : `KEPT FOR ${recipient.toUpperCase()}`;
  const headlineWords = mode === 'opened' ? ['A', 'keepsake', 'for', '2027.'] : ['Until', 'midnight', 'arrives.'];
  const headlineText = mode === 'opened' ? 'A keepsake for 2027.' : 'Until midnight arrives.';
  const whisper = mode === 'sealed' ? 'One memory is already waiting.' : '';
  const dialogLabel =
    mode === 'opened'
      ? `${kicker}. ${headlineText}`
      : `${kicker}. ${headlineText} ${whisper}`;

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

  // Font race: crisp serif glyphs on the first dedication frame; never wait past 250 ms.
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

  // Delayed-start, allocation-free two-sprite stardust. Skipped under reduced motion.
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
    const bokehSprite = buildBokehSprite(palette.core, palette.gold, palette.deep);
    const glintSprite = buildGlintSprite(palette.core, palette.gold, palette.deep);

    const isMobile = vw < MOBILE_BREAKPOINT;
    const moteCount = isMobile ? MOTE_COUNT_MOBILE : MOTE_COUNT_DESKTOP;
    const glintCount = Math.round(moteCount * GLINT_SHARE);
    const claspCount = isMobile ? 10 : 12;
    const centerX = vw / 2;
    const centerY = vh / 2;
    const sizeScale = isMobile ? 0.8 : 1;
    const nudgeScale = isMobile ? 0.72 : 1;

    const motes: Mote[] = new Array(moteCount);
    for (let i = 0; i < moteCount; i += 1) {
      const layer: 0 | 1 = i < glintCount ? 1 : 0;
      const clasp = i < claspCount;
      let baseX: number;
      let y: number;
      if (clasp) {
        baseX = centerX + (Math.random() - 0.5) * (isMobile ? 56 : 82);
        y = centerY + (Math.random() - 0.5) * (isMobile ? 26 : 36);
      } else {
        baseX = vw * (0.03 + Math.random() * 0.94);
        y = vh * (0.06 + Math.random() * 1.02);
      }
      const dx = baseX - centerX;
      const dy = y - centerY;
      const len = Math.hypot(dx, dy) || 1;
      const jitter = (Math.random() - 0.5) * 0.4;
      motes[i] = {
        baseX,
        x: baseX,
        y,
        size: layer === 1 ? (6 + Math.random() * 6) * sizeScale : (11 + Math.random() * 13) * sizeScale,
        rise: layer === 1 ? 15 + Math.random() * 16 : 8 + Math.random() * 11,
        sway: layer === 1 ? 7 + Math.random() * 14 : 9 + Math.random() * 17,
        swaySpeed: 0.3 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: layer === 1 ? 1.1 + Math.random() * 1.4 : 0.4 + Math.random() * 0.7,
        alpha: layer === 1 ? 0.34 + Math.random() * 0.32 : 0.15 + Math.random() * 0.2,
        layer,
        clasp,
        dirX: dx / len + jitter,
        dirY: dy / len - jitter * 0.5,
        nudge: clasp ? (26 + Math.random() * 52) * nudgeScale : 0,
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
      const claspNudge = smoothStep(CLASP_BEAT_START, CLASP_BEAT_END, elapsed);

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
          const nudgeX = mote.clasp ? mote.dirX * mote.nudge * claspNudge : 0;
          const nudgeY = mote.clasp ? mote.dirY * mote.nudge * claspNudge : 0;
          const twinkle = 0.6 + 0.4 * Math.sin(age * mote.twinkleSpeed + mote.phase);
          const half = mote.size * 0.5;
          const sprite = mote.layer === 1 ? glintSprite : bokehSprite;
          ctx.globalAlpha = mote.alpha * twinkle * envelope;
          ctx.drawImage(sprite, mote.x + nudgeX - half, mote.y + nudgeY - half, mote.size, mote.size);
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
      <div className="site-intro__folio" aria-hidden="true">
        <div className="site-intro__grain" />
        <div className="site-intro__pool" />

        <div className="site-intro__bookplate">
          <span className="site-intro__corner site-intro__corner--tl">
            <svg className="site-intro__ornament" viewBox="0 0 34 34" focusable="false">
              <path d="M1 25 V7 L7 1 H25" />
              <path d="M5 20 V10 L10 5 H20" />
              <path className="site-intro__ornament-diamond" d="M11 13.4 L13.4 11 L15.8 13.4 L13.4 15.8 Z" />
            </svg>
          </span>
          <span className="site-intro__corner site-intro__corner--tr">
            <svg className="site-intro__ornament" viewBox="0 0 34 34" focusable="false">
              <path d="M1 25 V7 L7 1 H25" />
              <path d="M5 20 V10 L10 5 H20" />
              <path className="site-intro__ornament-diamond" d="M11 13.4 L13.4 11 L15.8 13.4 L13.4 15.8 Z" />
            </svg>
          </span>
          <span className="site-intro__corner site-intro__corner--br">
            <svg className="site-intro__ornament" viewBox="0 0 34 34" focusable="false">
              <path d="M1 25 V7 L7 1 H25" />
              <path d="M5 20 V10 L10 5 H20" />
              <path className="site-intro__ornament-diamond" d="M11 13.4 L13.4 11 L15.8 13.4 L13.4 15.8 Z" />
            </svg>
          </span>
          <span className="site-intro__corner site-intro__corner--bl">
            <svg className="site-intro__ornament" viewBox="0 0 34 34" focusable="false">
              <path d="M1 25 V7 L7 1 H25" />
              <path d="M5 20 V10 L10 5 H20" />
              <path className="site-intro__ornament-diamond" d="M11 13.4 L13.4 11 L15.8 13.4 L13.4 15.8 Z" />
            </svg>
          </span>
        </div>

        <div className="site-intro__clasp">
          <span className="site-intro__ribbon site-intro__ribbon--left">
            <span className="site-intro__ribbon-trim site-intro__ribbon-trim--top" />
            <span className="site-intro__ribbon-band" />
            <span className="site-intro__ribbon-trim site-intro__ribbon-trim--bottom" />
          </span>
          <span className="site-intro__ribbon site-intro__ribbon--right">
            <span className="site-intro__ribbon-trim site-intro__ribbon-trim--top" />
            <span className="site-intro__ribbon-band" />
            <span className="site-intro__ribbon-trim site-intro__ribbon-trim--bottom" />
          </span>

          <span className="site-intro__pulse-anchor">
            <span className="site-intro__seal-pulse" />
          </span>

          <span className="site-intro__seal-anchor">
            <span className="site-intro__seal">
              <span className="site-intro__seal-shadow" />
              <svg className="site-intro__wax-svg" viewBox="0 0 160 160" focusable="false">
                <defs>
                  <radialGradient id="si-wax" cx="34%" cy="28%" r="78%">
                    <stop offset="0%" stopColor="#e07a5c" />
                    <stop offset="28%" stopColor="#c0563c" />
                    <stop offset="56%" stopColor="#a03f29" />
                    <stop offset="82%" stopColor="#7e2f1e" />
                    <stop offset="100%" stopColor="#5f2014" />
                  </radialGradient>
                  <radialGradient id="si-wax-sheen" cx="30%" cy="24%" r="62%">
                    <stop offset="0%" stopColor="rgba(255,226,208,0.36)" />
                    <stop offset="55%" stopColor="rgba(255,226,208,0.05)" />
                    <stop offset="100%" stopColor="rgba(255,226,208,0)" />
                  </radialGradient>
                  <linearGradient id="si-wax-gold" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#fff6e2" />
                    <stop offset="52%" stopColor="#edd29a" />
                    <stop offset="100%" stopColor="#c29a58" />
                  </linearGradient>
                </defs>
                <path className="site-intro__wax-blob" d={WAX_BLOB_PATH} fill="url(#si-wax)" />
                <path className="site-intro__wax-sheen" d={WAX_BLOB_PATH} fill="url(#si-wax-sheen)" />
                <path className="site-intro__wax-rim" d={WAX_BLOB_PATH} />
                <circle cx="80" cy="80" r="53" fill="none" stroke="rgba(56,16,8,0.56)" strokeWidth="2.2" />
                <circle cx="80" cy="81.6" r="52.4" fill="none" stroke="rgba(255,226,208,0.16)" strokeWidth="1" />
                <circle cx="80" cy="80" r="44" fill="none" stroke="rgba(56,16,8,0.28)" strokeWidth="1" />
                <text
                  className="site-intro__wax-mono-shadow"
                  x="80"
                  y="84.5"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {monogram}
                </text>
                <text
                  className="site-intro__wax-mono"
                  x="80"
                  y="83"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {monogram}
                </text>
              </svg>
              <span className="site-intro__seal-glint-clip">
                <span className="site-intro__seal-glint" />
              </span>
            </span>
          </span>
        </div>

        <div className="site-intro__dedication">
          <p className="site-intro__kicker">
            <span className="site-intro__kicker-mask">
              <span className="site-intro__kicker-slot">{kicker}</span>
            </span>
          </p>

          <h2
            className={`site-intro__headline${mode === 'opened' ? ' site-intro__headline--gold' : ''}`}
            aria-label={headlineText}
          >
            {headlineWords.map((word, index) => (
              <span className="site-intro__word-mask" key={`${word}-${index}`}>
                <span
                  className="site-intro__word"
                  style={{ '--word-i': index } as CSSProperties}
                >
                  {word}
                </span>
              </span>
            ))}
          </h2>

          {mode === 'sealed' ? (
            <p className="site-intro__whisper">
              <span className="site-intro__whisper-mask">
                <span className="site-intro__whisper-slot">{whisper}</span>
              </span>
            </p>
          ) : null}
        </div>
      </div>

      {!reducedMotion ? (
        <canvas ref={canvasRef} className="site-intro__motes" aria-hidden="true" />
      ) : null}

      <div className="site-intro__hint" aria-hidden="true">
        Tap anywhere
      </div>
    </div>
  );
}
