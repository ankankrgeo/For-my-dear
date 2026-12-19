import { useEffect, useRef, type CSSProperties } from 'react';
import { bgmEngine } from '../audio/bgmEngine';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine } from '../audio/voiceEngine';
import { useReducedMotion } from '../hooks/useReducedMotion';

export type ChapterThresholdKind = 'memories' | 'voices' | 'letter' | 'wish';

interface ChapterMeta {
  kicker: string;
  title: string;
}

const CHAPTER_META: Record<ChapterThresholdKind, ChapterMeta> = {
  memories: { kicker: 'CHAPTER I', title: 'SIXTEEN PIECES' },
  voices: { kicker: 'CHAPTER II', title: 'SAID OUT LOUD' },
  letter: { kicker: 'CHAPTER III', title: 'SEALED IN WAX' },
  wish: { kicker: 'CHAPTER IV', title: 'FOR 2027' },
};

/** Centered trigger band + dwell keep fling-scrolling from stacking cues. */
const TRIGGER_ROOT_MARGIN = '-36% 0px -36% 0px';
const RESET_ROOT_MARGIN = '-4% 0px -4% 0px';
const DWELL_MS = 150;
const GLOBAL_COOLDOWN_MS = 2800;

/** Shared across all thresholds so a fast pass can only sound one cue. */
let lastGlobalCueAt = Number.NEGATIVE_INFINITY;

const WAVE_HEIGHTS = [9, 15, 22, 28, 22, 15, 9] as const;

function canPlayChapterAudio(): boolean {
  if (typeof document === 'undefined') return false;
  const app = document.querySelector<HTMLElement>('.app');
  if (!app) return false;
  const introPhase = app.dataset.introPhase;
  if (introPhase && introPhase !== 'done') return false;
  if (app.dataset.revealActive === 'true') return false;
  // The lightbox is portaled to body and inerting the shell does not stop observers.
  if (document.querySelector('.lightbox')) return false;
  try {
    if (voiceEngine.getSnapshot().status === 'playing') return false;
  } catch {
    // A snapshot read must never block the cue path.
  }
  if (!soundEngine.isAudible()) return false;
  const ctx = soundEngine.getContext();
  if (!ctx || ctx.state !== 'running') return false;
  return true;
}

function ThresholdMotif({ kind }: { kind: ChapterThresholdKind }) {
  switch (kind) {
    case 'memories':
      return (
        <span className="ct-viewfinder">
          <span className="ct-crop ct-crop--tl" />
          <span className="ct-crop ct-crop--tr" />
          <span className="ct-crop ct-crop--bl" />
          <span className="ct-crop ct-crop--br" />
          <span className="ct-aperture">
            <span className="ct-aperture__blade" />
          </span>
        </span>
      );
    case 'voices':
      return (
        <span className="ct-waveform">
          <span className="ct-ring ct-ring--outer" />
          <span className="ct-ring ct-ring--inner" />
          <span className="ct-thread" />
          <span className="ct-bars">
            {WAVE_HEIGHTS.map((height, index) => (
              <span
                key={index}
                className="ct-bar"
                style={{ '--ct-h': `${height}px`, '--ct-i': index } as CSSProperties}
              />
            ))}
          </span>
        </span>
      );
    case 'letter':
      return (
        <span className="ct-letter">
          <svg className="ct-quill" viewBox="0 0 190 44" preserveAspectRatio="xMidYMid meet" focusable="false">
            <path
              className="ct-quill__stroke"
              pathLength={1}
              d="M4 31 C 26 9 52 7 71 23 C 84 34 97 34 107 23 C 121 9 141 15 151 26 C 160 35 171 32 186 14"
            />
          </svg>
          <span className="ct-wax" />
        </span>
      );
    case 'wish':
      return (
        <span className="ct-wish-motif">
          <span className="ct-filament" />
          <span className="ct-star">
            <svg viewBox="0 0 32 32" focusable="false">
              <path d="M16 1.5 C 17.2 10.6 21.4 14.8 30.5 16 C 21.4 17.2 17.2 21.4 16 30.5 C 14.8 21.4 10.6 17.2 1.5 16 C 10.6 14.8 14.8 10.6 16 1.5 Z" />
            </svg>
          </span>
        </span>
      );
  }
}

interface ChapterThresholdProps {
  kind: ChapterThresholdKind;
}

/**
 * Editorial chapter threshold between major sections. The surface bridges one
 * section's palette into the next while a lightweight symbolic motif wakes as
 * the threshold crosses the viewport's center band:
 *
 *   memories — darkroom viewfinder + diamond aperture (dark → ivory)
 *   voices   — living waveform + resonance rings (ivory → espresso)
 *   letter   — traced quill flourish + oxblood wax dot (dark → dark breathing zone)
 *   wish     — ascending north star on a light filament (espresso → parchment)
 *
 * Visuals default to their settled state so nothing can ever stick hidden.
 * Only below-fold thresholds are armed; reduced motion renders them settled
 * with zero animation. Audio fires once per pass, only after a 150 ms dwell,
 * under a global 2.8 s cooldown, and never during the intro, midnight reveal,
 * lightbox, voice playback, mute, or before Web Audio is unlocked.
 */
export function ChapterThreshold({ kind }: ChapterThresholdProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();
  const meta = CHAPTER_META[kind];

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      el.classList.remove('is-armed');
      el.classList.add('is-settled');
      return () => {
        el.classList.remove('is-settled');
      };
    }

    let stopped = false;
    let inBand = false;
    let soundedOnce = false;
    let dwellTimer = 0;

    const clearDwell = () => {
      if (dwellTimer) {
        window.clearTimeout(dwellTimer);
        dwellTimer = 0;
      }
    };

    let triggerObserver: IntersectionObserver | null = null;
    let resetObserver: IntersectionObserver | null = null;

    const arm = () => {
      clearDwell();
      inBand = false;
      soundedOnce = false;
      el.classList.remove('is-lit');
      el.classList.add('is-armed');
    };

    const settle = () => {
      arm();
    };

    const light = () => {
      clearDwell();
      if (stopped || !inBand) return;
      el.classList.remove('is-armed');
      el.classList.add('is-lit');

      if (soundedOnce || reducedMotion || !canPlayChapterAudio()) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastGlobalCueAt < GLOBAL_COOLDOWN_MS) return;
      lastGlobalCueAt = now;
      soundedOnce = true;
      try {
        soundEngine.playChapterCue(kind);
        bgmEngine.triggerChapterDip();
      } catch {
        // Audio is progressive; the motif still plays visually.
      }
    };

    try {
      triggerObserver = new IntersectionObserver(
        (entries) => {
          try {
            entries.forEach((entry) => {
              if (entry.target !== el) return;
              inBand = entry.isIntersecting;
              if (inBand) {
                clearDwell();
                dwellTimer = window.setTimeout(light, DWELL_MS);
              } else {
                clearDwell();
              }
            });
          } catch {
            settle();
          }
        },
        { rootMargin: TRIGGER_ROOT_MARGIN, threshold: 0 },
      );
      resetObserver = new IntersectionObserver(
        (entries) => {
          try {
            entries.forEach((entry) => {
              if (entry.target !== el) return;
              if (!entry.isIntersecting) arm();
            });
          } catch {
            settle();
          }
        },
        { rootMargin: RESET_ROOT_MARGIN, threshold: 0 },
      );
      triggerObserver.observe(el);
      resetObserver.observe(el);
    } catch {
      el.classList.remove('is-armed');
      return () => {
        clearDwell();
        triggerObserver?.disconnect();
        resetObserver?.disconnect();
        el.classList.remove('is-armed');
      };
    }

    return () => {
      stopped = true;
      clearDwell();
      try {
        triggerObserver?.disconnect();
        resetObserver?.disconnect();
      } catch {
        // Observers may already be detached.
      }
      // Cleanup must never leave a threshold stranded hidden.
      el.classList.remove('is-armed');
    };
  }, [kind, reducedMotion]);

  return (
    <div
      ref={ref}
      className={`chapter-threshold chapter-threshold--${kind}`}
      data-chapter-threshold={kind}
      aria-label={`${meta.kicker} · ${meta.title}`}
    >
      <div className="chapter-threshold__veil" aria-hidden="true" />
      <div className="chapter-threshold__rule chapter-threshold__rule--left" aria-hidden="true" />
      <div className="chapter-threshold__rule chapter-threshold__rule--right" aria-hidden="true" />
      <div className="chapter-threshold__center">
        <div className="chapter-threshold__emblem" aria-hidden="true">
          <ThresholdMotif kind={kind} />
        </div>
        <p className="chapter-threshold__label">
          <span className="chapter-threshold__kicker">{meta.kicker}</span>
          <span className="chapter-threshold__dot" aria-hidden="true">
            ·
          </span>
          <span className="chapter-threshold__title">{meta.title}</span>
        </p>
      </div>
    </div>
  );
}
