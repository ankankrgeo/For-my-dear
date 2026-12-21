import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { bgmEngine } from '../audio/bgmEngine';
import { soundEngine } from '../audio/soundEngine';
import { useReducedMotion } from '../hooks/useReducedMotion';

export type ChapterId = 'memories' | 'voices' | 'letter' | 'wish';

export interface ChapterMeta {
  kicker: string;
  title: string;
  subtitle: string;
  sectionId: string;
  enterMs: number;
  exitMs: number;
}

/* Beat 1 (draw) + Beat 2 (poised stay). Beat 3 exitMs closes the interlude. */
const ENTER_DRAW_MS = 650;
const POISED_HOLD_MS = 1500;
const STAY_END_MS = ENTER_DRAW_MS + POISED_HOLD_MS;

export const CHAPTER_META: Record<ChapterId, ChapterMeta> = {
  memories: {
    kicker: 'CHAPTER I',
    title: 'Nineteen Pieces',
    subtitle: 'Our year, in pieces.',
    sectionId: 'memories',
    enterMs: STAY_END_MS,
    exitMs: 420,
  },
  voices: {
    kicker: 'CHAPTER II',
    title: 'Said Out Loud',
    subtitle: 'Put your headphones on.',
    sectionId: 'voice-notes',
    enterMs: STAY_END_MS,
    exitMs: 420,
  },
  letter: {
    kicker: 'CHAPTER III',
    title: 'Sealed in Wax',
    subtitle: 'What I couldn’t say fast enough.',
    sectionId: 'letter',
    enterMs: STAY_END_MS,
    exitMs: 420,
  },
  wish: {
    kicker: 'CHAPTER IV',
    title: 'A Wish for 2027',
    subtitle: 'Before you close the album.',
    sectionId: 'wish',
    enterMs: STAY_END_MS,
    exitMs: 440,
  },
};

const CHAPTER_ORDER: readonly ChapterId[] = ['memories', 'voices', 'letter', 'wish'];

const SETTLE_MS = 90;
const FAILSAFE_MS = 4200;
const SKIP_MS = 200;
const EXIT_GRACE_MS = 20;
const POSITION_DELAY_MS = 180;
const FOCUS_DELAY_MS = 430;

/* Real section-bounds entry thresholds (fractions of viewport height). */
const ENTRY_RATIO = 0.68;
const SETTLE_ENTRY_RATIO = 0.72;
const EXIT_RATIO = 0.25;
const BYPASS_RATIO = 0.1;
const INITIAL_PASSED_RATIO = 0.2;
/** Above this instantaneous scroll speed, defer entry until scroll settles. */
const FAST_SCROLL_PX_PER_SEC = 2200;
const FRAME_FALLBACK_MS = 16;

const JUMP_EVENT = 'keepsake:chapter-jump';
const SCROLL_LOCK_CLASS = 'chapter-scroll-lock';

let rootScrollLocked = false;
let rootScrollAnchor = 0;

function readScrollY(): number {
  if (typeof window === 'undefined') return 0;
  return window.scrollY || window.pageYOffset || 0;
}

/**
 * Locks the document scroller while a fullscreen chapter sheet owns the stage.
 * The class-based lock outranks transient inline overflow from other overlays
 * (ContentsSheet), and the anchor lets unlock restore the exact position with
 * zero scroll jump if the browser shifted scroll while overflow was clipped.
 */
function lockRootScroll(): void {
  if (typeof document === 'undefined' || rootScrollLocked) return;
  rootScrollLocked = true;
  rootScrollAnchor = readScrollY();
  document.documentElement.classList.add(SCROLL_LOCK_CLASS);
}

function syncRootScrollAnchor(): void {
  if (!rootScrollLocked) return;
  rootScrollAnchor = readScrollY();
}

function unlockRootScroll(): void {
  if (typeof document === 'undefined' || !rootScrollLocked) return;
  rootScrollLocked = false;
  const html = document.documentElement;
  const current = readScrollY();
  if (Math.abs(current - rootScrollAnchor) > 1) {
    const previous = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    try {
      window.scrollTo(0, rootScrollAnchor);
    } catch {
      // Unlocking still proceeds if restoration is restricted.
    }
    html.style.scrollBehavior = previous;
  }
  html.classList.remove(SCROLL_LOCK_CLASS);
}

interface ChapterJumpDetail {
  chapter: ChapterId;
  sectionId?: string;
  handled: boolean;
}

/**
 * Session-memory record of chapters already experienced. Deliberately not
 * persisted: a refresh lets the four sequences play fresh, while scrolling
 * up and down during one visit never repeats a fullscreen takeover.
 */
const playedChapters = new Set<ChapterId>();

/**
 * Lets the Contents drawer request a cinematic scene cut: the controller
 * plays the requested chapter at once and scrolls the real page behind the
 * opaque veil. Returns true when the interlude took ownership of the jump.
 */
export function requestChapterJump(chapter: ChapterId, sectionId?: string): boolean {
  if (typeof window === 'undefined') return false;
  const detail: ChapterJumpDetail = { chapter, sectionId, handled: false };
  try {
    window.dispatchEvent(new CustomEvent<ChapterJumpDetail>(JUMP_EVENT, { detail }));
  } catch {
    return false;
  }
  return detail.handled;
}

/**
 * Subtle static bridge between adjacent surfaces. Under reduced motion the
 * bridge opens into a calm, fully legible chapter heading in the flow; with
 * full motion it stays a quiet 48–72px gradient seam and the fullscreen
 * interlude carries the chapter identity instead.
 */
export function ChapterBridge({ chapter }: { chapter: ChapterId }) {
  const meta = CHAPTER_META[chapter];
  return (
    <div className={`chapter-bridge chapter-bridge--${chapter}`} data-chapter-bridge={chapter}>
      <div className="chapter-bridge__static">
        <p className="chapter-bridge__kicker">{meta.kicker}</p>
        <p className="chapter-bridge__title">{meta.title}</p>
        <p className="chapter-bridge__quote">{meta.subtitle}</p>
      </div>
    </div>
  );
}

const VOICE_BAR_HEIGHTS = [14, 28, 44, 62, 78, 94, 78, 62, 44, 28, 14] as const;

interface WishMote {
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  drift: number;
}

const WISH_MOTES: readonly WishMote[] = [
  { x: 12, y: 24, size: 4, delay: 60, duration: 2000, drift: -14 },
  { x: 22, y: 62, size: 3, delay: 160, duration: 1800, drift: 10 },
  { x: 30, y: 18, size: 2, delay: 100, duration: 2300, drift: -8 },
  { x: 38, y: 76, size: 4, delay: 220, duration: 2100, drift: 12 },
  { x: 46, y: 30, size: 2, delay: 80, duration: 2200, drift: -12 },
  { x: 54, y: 16, size: 3, delay: 180, duration: 1900, drift: 9 },
  { x: 62, y: 70, size: 3, delay: 130, duration: 2100, drift: -10 },
  { x: 70, y: 26, size: 4, delay: 260, duration: 2100, drift: 14 },
  { x: 78, y: 56, size: 2, delay: 95, duration: 2200, drift: -9 },
  { x: 86, y: 20, size: 3, delay: 210, duration: 1900, drift: 8 },
  { x: 17, y: 44, size: 2, delay: 150, duration: 2000, drift: 11 },
  { x: 27, y: 84, size: 3, delay: 300, duration: 1800, drift: -7 },
  { x: 43, y: 54, size: 2, delay: 120, duration: 2200, drift: 10 },
  { x: 59, y: 40, size: 2, delay: 240, duration: 1900, drift: -11 },
  { x: 73, y: 82, size: 3, delay: 70, duration: 2200, drift: 12 },
  { x: 90, y: 68, size: 2, delay: 170, duration: 1900, drift: -8 },
];

function MemoriesMotif() {
  return (
    <div className="ci-motif ci-motif--memories" aria-hidden="true">
      <span className="ci-exposure" />
      <span className="ci-crop ci-crop--tl" />
      <span className="ci-crop ci-crop--tr" />
      <span className="ci-crop ci-crop--bl" />
      <span className="ci-crop ci-crop--br" />
      <span className="ci-reticle">
        <span className="ci-reticle__ring" />
        <span className="ci-reticle__ring ci-reticle__ring--inner" />
        <span className="ci-reticle__cross ci-reticle__cross--h" />
        <span className="ci-reticle__cross ci-reticle__cross--v" />
        <span className="ci-reticle__blade" />
      </span>
    </div>
  );
}

function VoicesMotif() {
  return (
    <div className="ci-motif ci-motif--voices" aria-hidden="true">
      <span className="ci-ripple ci-ripple--1" />
      <span className="ci-ripple ci-ripple--2" />
      <span className="ci-ripple ci-ripple--3" />
      <span className="ci-voice-horizon" />
      <span className="ci-waveform">
        {VOICE_BAR_HEIGHTS.map((height, index) => (
          <span
            key={index}
            className="ci-waveform__bar"
            style={{ '--ci-i': index, '--ci-h': `${height}px` } as CSSProperties}
          />
        ))}
      </span>
    </div>
  );
}

function LetterMotif() {
  return (
    <div className="ci-motif ci-motif--letter" aria-hidden="true">
      <svg className="ci-flourish" viewBox="0 0 1000 150" preserveAspectRatio="xMidYMid meet" focusable="false">
        <path
          className="ci-flourish__path"
          pathLength={1}
          d="M18 104 C 118 30 236 18 322 68 C 390 108 462 118 544 82 C 622 48 708 24 792 60 C 858 88 920 96 982 44"
        />
        <path
          className="ci-flourish__path ci-flourish__path--fine"
          pathLength={1}
          d="M96 128 C 178 82 250 96 318 122 C 386 100 468 92 552 112 C 642 86 742 88 836 116 C 884 108 924 92 958 74"
        />
      </svg>
      <span className="ci-wax-wrap">
        <span className="ci-wax-halo" />
        <span className="ci-wax-seal">
          <span className="ci-wax-ring" />
          <span className="ci-wax-initials">A · R</span>
        </span>
      </span>
    </div>
  );
}

function WishMotif() {
  return (
    <div className="ci-motif ci-motif--wish" aria-hidden="true">
      <span className="ci-motes">
        {WISH_MOTES.map((mote, index) => (
          <span
            key={index}
            className="ci-mote"
            style={
              {
                '--ci-x': `${mote.x}%`,
                '--ci-y': `${mote.y}%`,
                '--ci-size': `${mote.size}px`,
                '--ci-delay': `${mote.delay}ms`,
                '--ci-duration': `${mote.duration}ms`,
                '--ci-drift': `${mote.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </span>
      <span className="ci-filament" />
      <span className="ci-star-wrap">
        <span className="ci-star">
          <svg viewBox="0 0 64 64" focusable="false">
            <path d="M32 1.5 C 34.3 23.3 40.7 29.7 62.5 32 C 40.7 34.3 34.3 40.7 32 62.5 C 29.7 40.7 23.3 34.3 1.5 32 C 23.3 29.7 29.7 23.3 32 1.5 Z" />
          </svg>
        </span>
      </span>
    </div>
  );
}

function InterludeMotif({ chapter }: { chapter: ChapterId }) {
  switch (chapter) {
    case 'memories':
      return <MemoriesMotif />;
    case 'voices':
      return <VoicesMotif />;
    case 'letter':
      return <LetterMotif />;
    case 'wish':
      return <WishMotif />;
  }
}

interface ActiveInterlude {
  chapter: ChapterId;
  phase: 'in' | 'out';
  skipping: boolean;
  id: number;
}

interface ChapterInterludeProps {
  /** False while sealed, during SiteIntro, or during MidnightReveal. */
  enabled: boolean;
}

/**
 * Fullscreen symbolic chapter interludes layered above the keepsake and below
 * SiteIntro / MidnightReveal. Triggers watch the real chapter <section> boxes:
 * normal downward scroll fires as soon as a header crosses 68% of the viewport,
 * fast flings settle after 90ms onto the unplayed section that owns the screen,
 * and an in-memory Set keeps every chapter to once per session. Each interlude
 * runs a 650ms draw, a 1500ms poised stay with subtle stage drift, then a
 * 420–440ms exit; the BGM duck releases as the exit starts. Every active
 * interlude locks root scrolling, owns a 4.2s fail-safe teardown, and releases
 * the BGM duck unconditionally on skip, finish, hide, or unmount.
 */
export function ChapterInterlude({ enabled }: ChapterInterludeProps) {
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState<ActiveInterlude | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const activeRef = useRef<ActiveInterlude | null>(null);
  const enabledRef = useRef(enabled);
  const reducedRef = useRef(reducedMotion);
  enabledRef.current = enabled;
  reducedRef.current = reducedMotion;

  const seqRef = useRef(0);
  const enterTimerRef = useRef(0);
  const exitTimerRef = useRef(0);
  const failsafeTimerRef = useRef(0);
  const settleTimerRef = useRef(0);
  const scrollRafRef = useRef(0);
  const positionTimerRef = useRef(0);
  const focusTimerRef = useRef(0);
  const pendingSectionRef = useRef<string | null>(null);
  const positionAppliedRef = useRef(false);

  const clearExitTimers = useCallback(() => {
    if (enterTimerRef.current) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = 0;
    }
    if (exitTimerRef.current) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = 0;
    }
    if (failsafeTimerRef.current) {
      window.clearTimeout(failsafeTimerRef.current);
      failsafeTimerRef.current = 0;
    }
    if (positionTimerRef.current) {
      window.clearTimeout(positionTimerRef.current);
      positionTimerRef.current = 0;
    }
  }, []);

  const commitPendingPosition = useCallback(() => {
    const sectionId = pendingSectionRef.current;
    if (!sectionId || positionAppliedRef.current) return;
    positionAppliedRef.current = true;
    const el = document.getElementById(sectionId);
    if (!el) return;
    let offset = 0;
    try {
      const raw = window.getComputedStyle(document.documentElement).scrollPaddingTop;
      const parsed = Number.parseFloat(raw);
      if (Number.isFinite(parsed)) offset = parsed;
    } catch {
      offset = 0;
    }
    const top = Math.max(0, el.getBoundingClientRect().top + readScrollY() - offset);
    const html = document.documentElement;
    const previous = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    try {
      window.scrollTo(0, top);
    } catch {
      // The interlude still plays even if scroll positioning is restricted.
    }
    html.style.scrollBehavior = previous;
    syncRootScrollAnchor();
  }, []);

  const applyPendingFocus = useCallback(() => {
    const sectionId = pendingSectionRef.current;
    if (!sectionId) return;
    const el = document.getElementById(sectionId);
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      // Focus is best-effort for programmatic jumps.
    }
  }, []);

  const finish = useCallback(
    (releaseCue = false) => {
      clearExitTimers();
      if (pendingSectionRef.current && !positionAppliedRef.current) {
        commitPendingPosition();
      }
      const hadActive = activeRef.current !== null;
      if (releaseCue) {
        try {
          soundEngine.stopChapterCue();
        } catch {
          // Audio cleanup is best-effort.
        }
      }
      if (hadActive) {
        try {
          bgmEngine.triggerChapterDuck(false);
        } catch {
          // BGM cleanup is best-effort.
        }
      }
      activeRef.current = null;
      setActive(null);
      unlockRootScroll();
    },
    [clearExitTimers, commitPendingPosition],
  );

  const beginExit = useCallback(
    (id: number, skipping: boolean) => {
      const current = activeRef.current;
      if (!current || current.id !== id) return;
      if (enterTimerRef.current) {
        window.clearTimeout(enterTimerRef.current);
        enterTimerRef.current = 0;
      }
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = 0;
      }
      if (skipping) {
        commitPendingPosition();
        applyPendingFocus();
        try {
          soundEngine.stopChapterCue();
        } catch {
          // Audio cleanup is best-effort.
        }
      }
      const next: ActiveInterlude = {
        ...current,
        phase: 'out',
        skipping: current.skipping || skipping,
      };
      activeRef.current = next;
      setActive(next);
      try {
        bgmEngine.triggerChapterDuck(false);
      } catch {
        // BGM cleanup is best-effort.
      }
      const meta = CHAPTER_META[current.chapter];
      const exitMs = skipping ? SKIP_MS : meta.exitMs;
      exitTimerRef.current = window.setTimeout(
        () => {
          exitTimerRef.current = 0;
          const latest = activeRef.current;
          if (!latest || latest.id !== id) return;
          finish(false);
        },
        exitMs + EXIT_GRACE_MS,
      );
    },
    [applyPendingFocus, commitPendingPosition, finish],
  );

  const playChapter = useCallback(
    (chapter: ChapterId, options: { targetSectionId?: string } = {}): boolean => {
      if (!enabledRef.current || reducedRef.current) return false;
      if (typeof document === 'undefined' || document.hidden) return false;
      if (document.querySelector('.lightbox')) return false;

      if (activeRef.current) {
        clearExitTimers();
        try {
          bgmEngine.triggerChapterDuck(false);
          soundEngine.stopChapterCue();
        } catch {
          // Audio cleanup is best-effort.
        }
      }

      // Freeze the page behind the veil before the browser paints the sheet so
      // leftover mobile momentum cannot slide the section header away.
      lockRootScroll();
      playedChapters.add(chapter);
      const meta = CHAPTER_META[chapter];
      const id = seqRef.current + 1;
      seqRef.current = id;
      const next: ActiveInterlude = { chapter, phase: 'in', skipping: false, id };
      activeRef.current = next;
      setActive(next);

      try {
        soundEngine.playChapterCue(chapter);
      } catch {
        // Visual interlude still plays if audio is locked.
      }
      try {
        bgmEngine.triggerChapterDuck(true);
      } catch {
        // Visual interlude still plays if audio is locked.
      }

      enterTimerRef.current = window.setTimeout(() => {
        enterTimerRef.current = 0;
        beginExit(id, false);
      }, meta.enterMs);

      failsafeTimerRef.current = window.setTimeout(() => {
        failsafeTimerRef.current = 0;
        const latest = activeRef.current;
        if (latest && latest.id === id) finish(true);
      }, FAILSAFE_MS);

      if (options.targetSectionId) {
        pendingSectionRef.current = options.targetSectionId;
        positionAppliedRef.current = false;
        positionTimerRef.current = window.setTimeout(() => {
          positionTimerRef.current = 0;
          commitPendingPosition();
        }, POSITION_DELAY_MS);
        if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = 0;
          applyPendingFocus();
          pendingSectionRef.current = null;
          positionAppliedRef.current = false;
        }, FOCUS_DELAY_MS);
      } else {
        pendingSectionRef.current = null;
        positionAppliedRef.current = false;
        if (focusTimerRef.current) {
          window.clearTimeout(focusTimerRef.current);
          focusTimerRef.current = 0;
        }
      }

      return true;
    },
    [applyPendingFocus, beginExit, clearExitTimers, commitPendingPosition, finish],
  );

  const skip = useCallback(() => {
    const current = activeRef.current;
    if (!current) return;
    if (current.phase === 'out' && current.skipping) return;
    beginExit(current.id, true);
  }, [beginExit]);

  // If the host disables the layer (sealed, intro, reveal, reduced motion),
  // tear down any live interlude and restore the audio state right away.
  useEffect(() => {
    if ((!enabled || reducedMotion) && activeRef.current) {
      finish(true);
    }
  }, [enabled, reducedMotion, finish]);

  // Unmount cleanup: never leave the BGM ducked or a cue ringing.
  useEffect(
    () => () => {
      clearExitTimers();
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = 0;
      }
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = 0;
      }
      if (focusTimerRef.current) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = 0;
      }
      pendingSectionRef.current = null;
      unlockRootScroll();
      try {
        bgmEngine.triggerChapterDuck(false);
        soundEngine.stopChapterCue();
      } catch {
        // Audio cleanup is best-effort.
      }
    },
    [clearExitTimers],
  );

  // Contents-drawer jumps + visibility cleanup.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onJump = (event: Event) => {
      const detail = (event as CustomEvent<ChapterJumpDetail>).detail;
      if (!detail || detail.handled) return;
      if (!(detail.chapter in CHAPTER_META)) return;
      const handled = playChapter(detail.chapter, { targetSectionId: detail.sectionId });
      if (handled) detail.handled = true;
    };
    const onVisibility = () => {
      if (!document.hidden) return;
      const current = activeRef.current;
      if (current) {
        commitPendingPosition();
        finish(true);
      }
    };
    window.addEventListener(JUMP_EVENT, onJump);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener(JUMP_EVENT, onJump);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [commitPendingPosition, finish, playChapter]);

  // Global skip / scroll-key guard while an interlude is covering the page.
  useEffect(() => {
    if (typeof window === 'undefined' || !enabled || reducedMotion) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!activeRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        skip();
        return;
      }
      if (
        event.key === ' ' ||
        event.key === 'Enter' ||
        event.key === 'Tab' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' ||
        event.key === 'PageDown' ||
        event.key === 'PageUp' ||
        event.key === 'Home' ||
        event.key === 'End'
      ) {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [enabled, reducedMotion, skip]);

  // Block wheel / touch scroll from reaching the page behind the veil.
  useEffect(() => {
    if (!active) return;
    const el = overlayRef.current;
    if (!el) return;
    const prevent = (event: Event) => {
      if (event.cancelable) event.preventDefault();
    };
    el.addEventListener('wheel', prevent, { passive: false });
    el.addEventListener('touchmove', prevent, { passive: false });
    return () => {
      el.removeEventListener('wheel', prevent);
      el.removeEventListener('touchmove', prevent);
    };
  }, [active]);

  // Full-section geometry entry engine: watches the real <section> boxes,
  // fires immediately on normal downward scrolling, and settles fast flings
  // onto whichever unplayed section owns the viewport.
  useEffect(() => {
    if (typeof window === 'undefined' || !enabled || reducedMotion) return;

    interface SectionBox {
      chapter: ChapterId;
      rect: DOMRect;
    }

    const readViewportHeight = () =>
      window.innerHeight || document.documentElement.clientHeight || 800;

    const readSectionBoxes = (): SectionBox[] | null => {
      const boxes: SectionBox[] = [];
      for (const chapter of CHAPTER_ORDER) {
        const section = document.getElementById(CHAPTER_META[chapter].sectionId);
        if (!section) return null;
        boxes.push({ chapter, rect: section.getBoundingClientRect() });
      }
      return boxes;
    };

    let lastY = readScrollY();
    let lastT = 0;
    let direction: 'down' | 'up' | null = null;
    let initialMarkDone = false;
    let disposed = false;

    const markBypassed = (boxes: SectionBox[], vh: number) => {
      for (const box of boxes) {
        if (box.rect.bottom < vh * BYPASS_RATIO) playedChapters.add(box.chapter);
      }
    };

    /**
     * Mid-page reload safety: mark only chapters completely above the viewport,
     * and only once every real Opened section exists with non-zero height.
     * Never runs for the sealed layout, inside SiteIntro, or before layout settles.
     */
    const tryInitialMark = (): boolean => {
      if (initialMarkDone) return true;
      if (readScrollY() <= 120) {
        initialMarkDone = true;
        return true;
      }
      const boxes = readSectionBoxes();
      if (!boxes) return false;
      if (boxes.some((box) => box.rect.height <= 0)) return false;
      const vh = readViewportHeight();
      if (document.documentElement.scrollHeight <= vh * 2) return false;
      for (const box of boxes) {
        if (box.rect.bottom < vh * INITIAL_PASSED_RATIO) {
          playedChapters.add(box.chapter);
        }
      }
      initialMarkDone = true;
      return true;
    };

    const canEvaluate = (): boolean => {
      if (!enabledRef.current || reducedRef.current) return false;
      if (document.hidden || activeRef.current) return false;
      if (document.querySelector('.lightbox')) return false;
      return true;
    };

    const evaluateChapterEntry = (settled: boolean) => {
      if (!canEvaluate()) return;
      tryInitialMark();
      const boxes = readSectionBoxes();
      if (!boxes) return;
      const vh = readViewportHeight();
      markBypassed(boxes, vh);

      if (settled) {
        let landedIndex = -1;
        for (let index = boxes.length - 1; index >= 0; index -= 1) {
          const box = boxes[index];
          if (playedChapters.has(box.chapter) || box.rect.height <= 0) continue;
          if (box.rect.top <= vh * SETTLE_ENTRY_RATIO && box.rect.bottom >= vh * EXIT_RATIO) {
            landedIndex = index;
            break;
          }
        }
        if (landedIndex < 0) return;
        // Earlier chapters passed during the fling stay skipped; only the
        // chapter she actually landed on can play, never a back-to-back queue.
        for (let index = 0; index < landedIndex; index += 1) {
          playedChapters.add(boxes[index].chapter);
        }
        playChapter(boxes[landedIndex].chapter);
        return;
      }

      for (let index = 0; index < boxes.length; index += 1) {
        const box = boxes[index];
        if (playedChapters.has(box.chapter) || box.rect.height <= 0) continue;
        if (box.rect.top <= vh * ENTRY_RATIO && box.rect.bottom >= vh * EXIT_RATIO) {
          for (let earlier = 0; earlier < index; earlier += 1) {
            playedChapters.add(boxes[earlier].chapter);
          }
          playChapter(box.chapter);
          return;
        }
      }
    };

    const evaluateScroll = () => {
      const now = performance.now();
      const y = readScrollY();
      const rawDt = lastT > 0 ? now - lastT : FRAME_FALLBACK_MS;
      const dt = rawDt > 140 || rawDt <= 0 ? FRAME_FALLBACK_MS : rawDt;
      const dy = y - lastY;
      const velocity = Math.abs(dy) / (dt / 1000);

      if (dy > 1) direction = 'down';
      else if (dy < -1) direction = 'up';

      lastY = y;
      lastT = now;

      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = 0;
      }
      if (!canEvaluate()) return;
      tryInitialMark();

      if (direction === 'down') {
        // Normal browsing fires the moment the section header crosses 68% vh.
        if (velocity <= FAST_SCROLL_PX_PER_SEC) {
          evaluateChapterEntry(false);
          if (activeRef.current) return;
        }
        // Fast flings wait for the scroll to settle, then land once on the
        // unplayed section that actually owns the viewport.
        settleTimerRef.current = window.setTimeout(() => {
          settleTimerRef.current = 0;
          if (disposed || direction !== 'down') return;
          evaluateChapterEntry(true);
        }, SETTLE_MS);
        return;
      }

      if (direction === 'up') {
        const boxes = readSectionBoxes();
        if (boxes) markBypassed(boxes, readViewportHeight());
      }
    };

    const onScroll = () => {
      if (disposed || scrollRafRef.current) return;
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = 0;
        if (disposed) return;
        evaluateScroll();
      });
    };

    const onLayoutReady = () => {
      if (!disposed) tryInitialMark();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('load', onLayoutReady);
    window.addEventListener('resize', onLayoutReady);
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(onLayoutReady).catch(() => undefined);
    }

    // Let Opened layout paint before the mid-page reload check reads heights.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (!disposed) tryInitialMark();
      });
    });

    return () => {
      disposed = true;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('load', onLayoutReady);
      window.removeEventListener('resize', onLayoutReady);
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = 0;
      }
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = 0;
      }
    };
  }, [enabled, playChapter, reducedMotion]);

  const overlay =
    active && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={overlayRef}
            className={`chapter-interlude chapter-interlude--${active.chapter}`}
            data-chapter={active.chapter}
            data-phase={active.phase}
            data-skipping={active.skipping ? 'true' : undefined}
            onClick={skip}
            role="presentation"
            aria-hidden="true"
          >
            <div className="ci-sheet" aria-hidden="true">
              {active.chapter === 'wish' ? (
                <>
                  <span className="ci-horizon-sweep" />
                  <span className="ci-dawn" />
                </>
              ) : null}
              {active.chapter === 'letter' ? <span className="ci-letter-vignette" /> : null}
            </div>

            <div className="ci-stage" aria-hidden="true">
              <InterludeMotif chapter={active.chapter} />

              <div className="ci-lockup">
                <p className="ci-kicker">
                  <span className="ci-mask">
                    <span className="ci-kicker__inner">{CHAPTER_META[active.chapter].kicker}</span>
                  </span>
                </p>
                <h2 className="ci-title">
                  <span className="ci-mask">
                    <span className="ci-title__inner">{CHAPTER_META[active.chapter].title}</span>
                  </span>
                </h2>
                <p className="ci-sub">
                  <span className="ci-mask">
                    <span className="ci-sub__inner">{CHAPTER_META[active.chapter].subtitle}</span>
                  </span>
                </p>
              </div>

              <p className="ci-hint">Tap to continue</p>
            </div>
          </div>,
          document.body,
        )
      : null;

  return overlay;
}
