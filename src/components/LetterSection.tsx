import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { bgmEngine } from '../audio/bgmEngine';
import { haptic, soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { HeartSealIcon } from './icons';
import { LetterArticle } from './LetterArticle';

type LetterPhase = 'closed' | 'unsealing' | 'opened' | 'tucking' | 'resealing';

/** Full unseal: seal press (0–0.7s) → flap/pocket (0.5–1.4s) → unfold (1.25–2.38s). */
const UNSEAL_TOTAL_MS = 2380;
const UNSEAL_REDUCED_MS = 340;
const UNSEAL_FAILSAFE_MS = 3400;
const SHEET_UP_DELAY_MS = 560;
const LETTER_DUCK_RELEASE_MS = 1550;

/**
 * True reverse "Refold, Tuck & Reseal" (~1.75s total, ~420ms reduced):
 *   Act I   0.00–0.45s fold the letter down + eased scroll to the #letter stage
 *   Act II  0.42–0.87s mount the open envelope, slide the ivory letterhead into
 *                      the pocket   (reduced: 140ms crossfade)
 *   Act III 0.86–1.32s swing the 3D flap shut (mount + 440ms delay)
 *   Act IV  1.32–1.75s press the wax seal, halo + glint, reveal CTA and hint
 */
const TUCK_SCROLL_MS = 380;
const TUCK_RESEAL_AT_MS = 420;
const TUCK_FLAP_DELAY_MS = 440;
const TUCK_END_MS = 1750;
const TUCK_FAILSAFE_MS = 2800;
const TUCK_REDUCED_FOLD_MS = 140;
const TUCK_REDUCED_RESEAL_MS = 200;
const TUCK_REDUCED_HOLD_MS = 80;

interface SealMote {
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  size: number;
  delay: number;
  dur: number;
  peak: number;
  wax?: boolean;
}

/** 14 pure-CSS dust motes released from the cracked wax seal. */
const SEAL_MOTES: readonly SealMote[] = [
  { ox: -10, oy: -12, dx: -26, dy: -30, size: 5, delay: 60, dur: 760, peak: 0.85 },
  { ox: 12, oy: -10, dx: 30, dy: -24, size: 4, delay: 90, dur: 720, peak: 0.8 },
  { ox: -18, oy: 2, dx: -40, dy: -10, size: 4, delay: 120, dur: 800, peak: 0.75, wax: true },
  { ox: 18, oy: 4, dx: 42, dy: -8, size: 5, delay: 70, dur: 840, peak: 0.82 },
  { ox: -6, oy: 16, dx: -30, dy: 22, size: 3, delay: 150, dur: 700, peak: 0.7 },
  { ox: 8, oy: 17, dx: 34, dy: 20, size: 4, delay: 110, dur: 760, peak: 0.78, wax: true },
  { ox: -2, oy: -18, dx: -10, dy: -44, size: 3, delay: 40, dur: 880, peak: 0.82 },
  { ox: 4, oy: -16, dx: 18, dy: -40, size: 4, delay: 170, dur: 780, peak: 0.7 },
  { ox: -22, oy: -4, dx: -48, dy: -20, size: 3, delay: 130, dur: 860, peak: 0.72 },
  { ox: 22, oy: -2, dx: 46, dy: -18, size: 3, delay: 100, dur: 820, peak: 0.76, wax: true },
  { ox: -12, oy: 10, dx: -28, dy: 26, size: 5, delay: 180, dur: 720, peak: 0.65 },
  { ox: 12, oy: 10, dx: 30, dy: 24, size: 3, delay: 140, dur: 740, peak: 0.7 },
  { ox: 0, oy: 0, dx: -16, dy: -34, size: 4, delay: 85, dur: 900, peak: 0.78 },
  { ox: -4, oy: 2, dx: 22, dy: -36, size: 3, delay: 190, dur: 680, peak: 0.68, wax: true },
];

function readScrollY(): number {
  return window.scrollY || window.pageYOffset || 0;
}

function readScrollOffset(): number {
  try {
    const raw = window.getComputedStyle(document.documentElement).scrollPaddingTop;
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed)) return parsed;
  } catch {
    // Fall through to a sensible header offset.
  }
  return 96;
}

function scrollToInstant(y: number): void {
  const html = document.documentElement;
  const previous = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  try {
    window.scrollTo(0, y);
  } catch {
    // Scroll positioning is best-effort.
  }
  html.style.scrollBehavior = previous;
}

/**
 * "The Candlelit Wax-Break & Letterpress Unfold" plus its true reverse
 * "Refold, Tuck & Reseal". Every animated property is compositor-only
 * (transform/opacity plus one SVG stroke-dashoffset on the opening crack);
 * will-change is scoped strictly to active phases and removed in idle states.
 * Tuck-back pins the section height, scrolls the viewport to the #letter stage,
 * then physically slides the letterhead into the open envelope, folds the 3D
 * flap shut and presses the wax seal home before restoring the closed state.
 */
export function LetterSection() {
  const [phase, setPhase] = useState<LetterPhase>('closed');
  const [sheetUp, setSheetUp] = useState(false);
  const [flapFront, setFlapFront] = useState(false);
  const reducedMotion = useReducedMotion();

  const phaseRef = useRef<LetterPhase>('closed');
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const sectionRef = useRef<HTMLElement | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const timersRef = useRef<Set<number>>(new Set());
  const scrollRafRef = useRef(0);
  const scrollBehaviorRef = useRef<string | null>(null);
  const pinPrevMinHeightRef = useRef<string | null>(null);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const cancelScroll = useCallback(() => {
    if (scrollRafRef.current) {
      window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = 0;
    }
    if (scrollBehaviorRef.current !== null) {
      document.documentElement.style.scrollBehavior = scrollBehaviorRef.current;
      scrollBehaviorRef.current = null;
    }
  }, []);

  const releasePin = useCallback(() => {
    const section = sectionRef.current;
    if (!section || pinPrevMinHeightRef.current === null) return;
    section.style.minHeight = pinPrevMinHeightRef.current;
    pinPrevMinHeightRef.current = null;
  }, []);

  const releaseLetterDuck = useCallback(() => {
    try {
      bgmEngine.triggerLetterDuck(false);
    } catch {
      // BGM cleanup is best-effort.
    }
  }, []);

  const finishUnseal = useCallback(() => {
    clearTimers();
    setSheetUp(false);
    releaseLetterDuck();
    if (phaseRef.current === 'unsealing') {
      phaseRef.current = 'opened';
      setPhase('opened');
    }
  }, [clearTimers, releaseLetterDuck]);

  const finalizeTuck = useCallback(() => {
    clearTimers();
    cancelScroll();
    releasePin();
    releaseLetterDuck();
    setFlapFront(false);
    const current = phaseRef.current;
    if (current === 'tucking' || current === 'resealing') {
      phaseRef.current = 'closed';
      setPhase('closed');
    }
  }, [cancelScroll, clearTimers, releaseLetterDuck, releasePin]);

  const openLetter = useCallback(() => {
    if (phaseRef.current !== 'closed') return;
    clearTimers();
    cancelScroll();
    const reduced = reducedRef.current;

    phaseRef.current = 'unsealing';
    setPhase('unsealing');
    setSheetUp(false);
    setFlapFront(false);
    try {
      soundEngine.playLetterUnseal();
    } catch {
      // Audio is optional; the ritual still plays silently.
    }
    haptic(6);
    try {
      bgmEngine.triggerLetterDuck(true);
    } catch {
      // BGM cleanup is best-effort.
    }

    if (reduced) {
      schedule(() => finishUnseal(), UNSEAL_REDUCED_MS);
    } else {
      schedule(() => {
        if (phaseRef.current === 'unsealing') setSheetUp(true);
      }, SHEET_UP_DELAY_MS);
      schedule(() => releaseLetterDuck(), LETTER_DUCK_RELEASE_MS);
      schedule(() => finishUnseal(), UNSEAL_TOTAL_MS);
    }

    // Hard fail-safe: the readable letter can never stay half-open.
    schedule(() => {
      if (phaseRef.current === 'unsealing') finishUnseal();
    }, UNSEAL_FAILSAFE_MS);
  }, [cancelScroll, clearTimers, finishUnseal, releaseLetterDuck, schedule]);

  const performTuck = useCallback(() => {
    const reduced = reducedRef.current;
    clearTimers();
    cancelScroll();
    releaseLetterDuck();

    // Anti-whiplash height lock: the Wish section below cannot slide up into
    // the viewport while the letter folds away and the scroll runs.
    const section = sectionRef.current;
    if (section && pinPrevMinHeightRef.current === null) {
      pinPrevMinHeightRef.current = section.style.minHeight;
      section.style.minHeight = `${Math.ceil(section.getBoundingClientRect().height)}px`;
    }

    try {
      soundEngine.playLetterTuck(reduced ? 'reduced' : 'full');
    } catch {
      // Audio is optional.
    }
    haptic(5);

    let targetY = readScrollY();
    if (section) {
      const rect = section.getBoundingClientRect();
      targetY = Math.max(0, rect.top + readScrollY() - readScrollOffset());
    }

    phaseRef.current = 'tucking';
    setPhase('tucking');
    setSheetUp(false);
    setFlapFront(false);

    if (reduced || Math.abs(targetY - readScrollY()) < 2) {
      scrollToInstant(targetY);
    } else {
      const html = document.documentElement;
      const startY = readScrollY();
      const delta = targetY - startY;
      const t0 = performance.now();
      scrollBehaviorRef.current = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      const tick = (now: number) => {
        scrollRafRef.current = 0;
        const progress = Math.min(1, (now - t0) / TUCK_SCROLL_MS);
        const eased = progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2;
        try {
          window.scrollTo(0, startY + delta * eased);
        } catch {
          // Scroll positioning is best-effort.
        }
        if (progress < 1) {
          scrollRafRef.current = window.requestAnimationFrame(tick);
          return;
        }
        if (scrollBehaviorRef.current !== null) {
          html.style.scrollBehavior = scrollBehaviorRef.current;
          scrollBehaviorRef.current = null;
        }
      };
      scrollRafRef.current = window.requestAnimationFrame(tick);
    }

    const reseal = () => {
      if (phaseRef.current !== 'tucking' && phaseRef.current !== 'resealing') return;
      phaseRef.current = 'resealing';
      setPhase('resealing');
    };
    const finish = () => finalizeTuck();

    if (reduced) {
      schedule(reseal, TUCK_REDUCED_FOLD_MS);
      schedule(finish, TUCK_REDUCED_FOLD_MS + TUCK_REDUCED_RESEAL_MS + TUCK_REDUCED_HOLD_MS);
    } else {
      schedule(reseal, TUCK_RESEAL_AT_MS);
      // Once the letterhead is in the pocket, move the flap back in front and
      // begin its 460ms close exactly as the CSS animation delay elapses.
      schedule(
        () => {
          if (phaseRef.current === 'resealing') setFlapFront(true);
        },
        TUCK_RESEAL_AT_MS + TUCK_FLAP_DELAY_MS,
      );
      schedule(finish, TUCK_END_MS);
    }

    // Fail-safe: the closed envelope can never stay half-tucked.
    schedule(() => {
      const current = phaseRef.current;
      if (current === 'tucking' || current === 'resealing') finalizeTuck();
    }, TUCK_FAILSAFE_MS);
  }, [cancelScroll, clearTimers, finalizeTuck, releaseLetterDuck, schedule]);

  const tuckAway = useCallback(() => {
    const current = phaseRef.current;
    if (current !== 'opened' && current !== 'unsealing') return;
    performTuck();
  }, [performTuck]);

  // The instant the open envelope mounts in the stage, move focus to its
  // trigger so the next step is obvious (and preserved after the seal lands).
  useLayoutEffect(() => {
    if (phase !== 'resealing') return;
    const trigger = triggerRef.current;
    if (!trigger) return;
    try {
      trigger.focus({ preventScroll: true });
    } catch {
      // Focus is best-effort.
    }
  }, [phase]);

  // Once the letter has settled, move focus into it and gently align its top
  // only if it is sitting outside the comfortable reading band.
  useEffect(() => {
    if (phase !== 'opened') return;
    const article = articleRef.current;
    if (!article) return;
    try {
      article.focus({ preventScroll: true });
    } catch {
      // Focus is best-effort.
    }
    const viewportH = window.innerHeight || document.documentElement.clientHeight || 800;
    const offset = readScrollOffset();
    const rect = article.getBoundingClientRect();
    const comfortTop = offset + 6;
    const comfortMax = Math.max(comfortTop + 36, Math.min(viewportH * 0.34, comfortTop + 190));
    if (rect.top < comfortTop || rect.top > comfortMax) {
      const target = Math.max(0, rect.top + readScrollY() - comfortTop - 6);
      const behavior: ScrollBehavior = reducedRef.current ? 'auto' : 'smooth';
      try {
        window.scrollTo({ top: target, behavior });
      } catch {
        window.scrollTo(0, target);
      }
    }
  }, [phase]);

  // Visibility hide always releases the music dip and resolves any half-state.
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      releaseLetterDuck();
      const current = phaseRef.current;
      if (current === 'unsealing') finishUnseal();
      else if (current === 'tucking' || current === 'resealing') finalizeTuck();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [finalizeTuck, finishUnseal, releaseLetterDuck]);

  // Unmount cleanup: no lingering timers, scroll rAF, pinned height or duck.
  useEffect(
    () => () => {
      clearTimers();
      cancelScroll();
      releasePin();
      releaseLetterDuck();
    },
    [cancelScroll, clearTimers, releaseLetterDuck, releasePin],
  );

  const { letter } = content;
  const sealMonogram = `${content.people.from.slice(0, 1)} · ${content.people.to.slice(0, 1)}`;
  const previewStamp = letter.letterStamp.replace(/\s*—\s*/g, ' · ').toUpperCase();
  const isOpening = phase === 'unsealing';
  const isResealing = phase === 'resealing';
  const showEnvelope = phase === 'closed' || isOpening || isResealing;
  const showLetter = isOpening || phase === 'opened' || phase === 'tucking';
  const envelopeLabel = isOpening ? letter.envelopeOpening : letter.envelopeAction;
  const envelopeSceneClass = [
    'envelope-scene',
    isOpening ? 'is-opening' : '',
    sheetUp ? 'is-sheet-up' : '',
    isResealing ? 'is-resealing' : '',
    isResealing && flapFront ? 'is-flap-front' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const triggerDisabled = isOpening || isResealing;

  return (
    <section
      ref={sectionRef}
      id="letter"
      className="letter-section"
      aria-labelledby="letter-title"
      tabIndex={-1}
      data-sound-section
    >
      <div className="container letter-section__inner">
        <header className="letter-section__header" data-reveal>
          <h2 id="letter-title" className="section-title letter-section__title">
            <span>{letter.titleLead}</span> <em>{letter.titleAccent}</em>
          </h2>
          <p className="letter-section__intro">{letter.intro}</p>
        </header>

        <div className="letter-section__stage" data-letter-phase={phase}>
          <span className="letter-section__aura" aria-hidden="true" />

          {showEnvelope ? (
            <div className={envelopeSceneClass} data-reveal>
              <button
                ref={triggerRef}
                type="button"
                className="envelope-trigger"
                onClick={openLetter}
                disabled={isOpening}
                aria-disabled={triggerDisabled || undefined}
                aria-label={envelopeLabel}
                data-sound="none"
              >
                <span className="envelope" aria-hidden="true">
                  <span className="envelope__shadow" />
                  <span className="envelope__back" />

                  <span className="envelope__preview">
                    <span className="envelope__preview-kicker">{previewStamp}</span>
                    <span className="envelope__preview-crest">{sealMonogram}</span>
                    <span className="envelope__preview-rule" />
                  </span>

                  <span className="envelope__front" />
                  <span className="envelope__lines">
                    <svg viewBox="0 0 460 302" preserveAspectRatio="none" focusable="false">
                      <path d="M2 56 L230 190 L458 56" />
                      <path d="M2 294 L168 176 M458 294 L292 176" />
                    </svg>
                  </span>

                  <span className="envelope__flap">
                    <span className="envelope__flap-face envelope__flap-face--outer" />
                    <span className="envelope__flap-face envelope__flap-face--inner" />
                  </span>

                  <span className="envelope__to">{letter.envelopeTo}</span>
                  <span className="envelope__from">{letter.envelopeFrom}</span>

                  <span className="envelope__seal-pulse" />
                  <span className="envelope__seal-reseal-halo" />
                  <span className="envelope__seal">
                    <span className="envelope__seal-wax">
                      <span className="envelope__seal-inner">
                        <span className="envelope__seal-ring" />
                        <span className="envelope__seal-text">{sealMonogram}</span>
                        <svg className="envelope__seal-crack" viewBox="0 0 64 64" focusable="false">
                          <path
                            pathLength={1}
                            d="M32 2 L35.5 14.5 L30 23 L37 33.5 L31.5 43 L35 54 L33 62"
                          />
                        </svg>
                        <span className="envelope__seal-glint" />
                      </span>
                    </span>
                  </span>

                  <span className="envelope__motes">
                    {SEAL_MOTES.map((mote, index) => (
                      <span
                        key={index}
                        className={`envelope__mote${mote.wax ? ' envelope__mote--wax' : ''}`}
                        style={
                          {
                            '--ox': `${mote.ox}px`,
                            '--oy': `${mote.oy}px`,
                            '--dx': `${mote.dx}px`,
                            '--dy': `${mote.dy}px`,
                            '--size': `${mote.size}px`,
                            '--delay': `${mote.delay}ms`,
                            '--dur': `${mote.dur}ms`,
                            '--peak': `${mote.peak}`,
                          } as CSSProperties
                        }
                      />
                    ))}
                  </span>
                </span>

                <span className="envelope-trigger__cta">
                  <HeartSealIcon size={18} />
                  <span>{envelopeLabel}</span>
                </span>
              </button>
              <p className="envelope-scene__hint">{letter.envelopeHint}</p>
            </div>
          ) : null}

          {showLetter ? <LetterArticle articleRef={articleRef} onTuckAway={tuckAway} /> : null}
        </div>
      </div>
    </section>
  );
}
