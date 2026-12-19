import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { haptic, soundEngine } from '../audio/soundEngine';
import { content, type Memory } from '../data/content';
import { useModal } from '../hooks/useModal';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useResilientImage } from '../hooks/useResilientImage';
import { formatLongDate, pad2 } from '../lib/time';
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon } from './icons';
import { MemoryArtwork, getMemorySrc } from './MemoryArtwork';

export interface OriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type LightboxPhase = 'closed' | 'opening' | 'open' | 'closing';

const SLIDE_MS = 360;
const SLIDE_FALLBACK_MS = 420;
const CAPTION_OUT_MS = 110;
const CAPTION_SWAP_GAP_MS = 20;
const CAPTION_IN_MS = 220;
const CAPTION_CLEANUP_MS = 40;
const OPEN_TRANSITION_MS = 420;
const OPEN_REDUCED_MS = 170;
const CLOSE_UNMOUNT_MS = 260;
const CLOSE_REDUCED_UNMOUNT_MS = 170;
const DRAG_AXIS_LOCK_PX = 8;
const SWIPE_DISTANCE_RATIO = 0.22;
const SWIPE_VELOCITY_PX_PER_MS = 0.35;
const MAX_DRAG_RATIO = 1.05;
const SLIDE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function mod(value: number, divisor: number): number {
  if (divisor <= 0) return 0;
  return ((value % divisor) + divisor) % divisor;
}

function aspectRatioValue(aspect: string): number {
  const [w, h] = aspect.split('/').map((part) => Number.parseFloat(part.trim()));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 1;
  return w / h;
}

/**
 * Backlit ambilight aura: a blurred, slightly saturated duplicate of the photo
 * sits at z-index 0 inside the isolated frame behind the z-index 1 print mat.
 * The ambientColors gradient covers the brief load window; the photo aura
 * crossfades in above it and the wrapper itself never fades out.
 */
function LightboxAura({ memory }: { memory: Memory }) {
  const src = getMemorySrc(memory);
  const { imgRef, frameRef, currentSrc, attempt, loaded, failed, onLoad, onError } = useResilientImage(src, 0);

  return (
    <div ref={frameRef} className={`lightbox__aura${loaded ? ' is-photo' : ''}`} aria-hidden="true">
      <span className="lightbox__aura-fallback" />
      {!failed && currentSrc ? (
        <img
          key={attempt}
          ref={imgRef}
          className={`lightbox__aura-photo${loaded ? ' is-loaded' : ''}`}
          src={currentSrc}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          draggable={false}
          onLoad={onLoad}
          onError={onError}
        />
      ) : null}
    </div>
  );
}

interface LightboxSlideProps {
  memory: Memory;
  slot: -1 | 0 | 1;
}

/**
 * One of three always-mounted slides (prev / current / next). The real .webp
 * is eager and skips the collage's 500ms fallback hold, so neighbours are
 * decoded and painted before any swipe or arrow tap begins.
 */
function LightboxSlide({ memory, slot }: LightboxSlideProps) {
  const ambient = memory.ambientColors ?? ['#572c28', '#654327'];
  const ratio = aspectRatioValue(memory.aspect);

  return (
    <div
      className="lightbox__slide"
      data-slot={slot}
      style={{ transform: `translate3d(${slot * 100}%, 0, 0)` }}
      aria-hidden={slot === 0 ? undefined : true}
    >
      <div
        className="lightbox__frame"
        style={
          {
            '--art-ratio': ratio,
            '--amb-1': ambient[0],
            '--amb-2': ambient[1],
          } as CSSProperties
        }
      >
        <LightboxAura memory={memory} />
        <div className="lightbox__mat">
          <MemoryArtwork memory={memory} eager holdFallbackMs={0} />
        </div>
      </div>
    </div>
  );
}

interface MemoryLightboxProps {
  items: Memory[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  originRect?: OriginRect | null;
}

interface SlidePart {
  slide: HTMLElement | null;
  frame: HTMLElement | null;
  aura: HTMLElement | null;
}

interface SlideParts {
  minus: SlidePart;
  zero: SlidePart;
  plus: SlidePart;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  startTime: number;
  prevX: number;
  prevTime: number;
  lastMoveTime: number;
  axis: 'x' | 'y' | null;
  width: number;
  reduced: boolean;
  captured: boolean;
  parts: SlideParts | null;
}

function readSlideParts(track: HTMLElement): SlideParts {
  const partFor = (slot: -1 | 0 | 1): SlidePart => {
    const slide = track.querySelector<HTMLElement>(`.lightbox__slide[data-slot="${slot}"]`);
    return {
      slide,
      frame: slide?.querySelector<HTMLElement>('.lightbox__frame') ?? null,
      aura: slide?.querySelector<HTMLElement>('.lightbox__aura') ?? null,
    };
  };
  return { minus: partFor(-1), zero: partFor(0), plus: partFor(1) };
}

/**
 * Fullscreen memory viewer rebuilt around one coordinated state machine
 * ('opening' | 'open' | 'closing' before parent unmount) and a fixed-geometry
 * 3-slide hardware track. Every photo shares one locked stage box, so the
 * caption and controls never bounce between portrait and landscape frames.
 * Drag gestures write directly to the compositor via rAF (zero React renders
 * per pixel); commits animate a single track transform, then reset in one
 * paint frame. Caption motion is a single-slot 2-beat dissolve + rise.
 */
export function MemoryLightbox({ items, index, onIndexChange, onClose }: MemoryLightboxProps) {
  const count = items.length;
  const safeInitial = count > 0 ? mod(index, count) : 0;

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const captionRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [phase, setPhase] = useState<LightboxPhase>('opening');
  const phaseRef = useRef<LightboxPhase>('opening');
  const [currentIndex, setCurrentIndex] = useState(safeInitial);
  const currentIndexRef = useRef(safeInitial);
  const [captionIndex, setCaptionIndex] = useState(safeInitial);

  const openTimerRef = useRef(0);
  const closeTimerRef = useRef(0);
  const slideTimerRef = useRef(0);
  const snapTimerRef = useRef(0);
  const captionOutTimerRef = useRef(0);
  const captionInTimerRef = useRef(0);
  const captionCleanupTimerRef = useRef(0);
  const dragRafRef = useRef(0);
  const dragStateRef = useRef<DragState | null>(null);

  const animatingRef = useRef(false);
  const pendingTargetRef = useRef<number | null>(null);
  const slideStartedAtRef = useRef(0);

  const transitionPhase = useCallback((next: LightboxPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearCaptionTimers = useCallback(() => {
    if (captionOutTimerRef.current) {
      window.clearTimeout(captionOutTimerRef.current);
      captionOutTimerRef.current = 0;
    }
    if (captionInTimerRef.current) {
      window.clearTimeout(captionInTimerRef.current);
      captionInTimerRef.current = 0;
    }
    if (captionCleanupTimerRef.current) {
      window.clearTimeout(captionCleanupTimerRef.current);
      captionCleanupTimerRef.current = 0;
    }
  }, []);

  const clearSlideTimers = useCallback(() => {
    if (slideTimerRef.current) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = 0;
    }
    if (snapTimerRef.current) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = 0;
    }
  }, []);

  const resetSlidePolish = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    track.querySelectorAll<HTMLElement>('.lightbox__slide').forEach((slide) => {
      slide.style.transition = '';
      slide.style.opacity = '';
    });
    track.querySelectorAll<HTMLElement>('.lightbox__frame').forEach((frame) => {
      frame.style.transition = '';
      frame.style.transform = '';
      frame.style.opacity = '';
    });
    track.querySelectorAll<HTMLElement>('.lightbox__aura').forEach((aura) => {
      aura.style.transition = '';
      aura.style.opacity = '';
    });
  }, []);

  const resetTrackInstant = useCallback(() => {
    const track = trackRef.current;
    if (track) {
      track.style.transition = 'none';
      track.style.transform = 'translate3d(0, 0, 0)';
    }
    resetSlidePolish();
  }, [resetSlidePolish]);

  const commitIndex = useCallback(
    (nextIndex: number) => {
      if (count <= 0) return;
      const safe = mod(nextIndex, count);
      currentIndexRef.current = safe;
      flushSync(() => {
        setCurrentIndex(safe);
        onIndexChange(safe);
      });
    },
    [count, onIndexChange],
  );

  const applyPolish = useCallback(
    (parts: SlideParts, dir: 1 | -1, progress: number, withTransition: boolean) => {
      const p = clamp(progress, 0, 1);
      const current = parts.zero;
      const incoming = dir === 1 ? parts.plus : parts.minus;
      const idle = dir === 1 ? parts.minus : parts.plus;
      const frameTransition = withTransition
        ? `transform ${SLIDE_MS}ms ${SLIDE_EASE}, opacity ${SLIDE_MS}ms ${SLIDE_EASE}`
        : 'none';
      const auraTransition = withTransition ? `opacity ${SLIDE_MS}ms ${SLIDE_EASE}` : 'none';
      const slideTransition = withTransition ? 'opacity 140ms ease-out' : 'none';

      const setSlide = (slide: HTMLElement | null, opacity: number) => {
        if (!slide) return;
        slide.style.transition = slideTransition;
        slide.style.opacity = String(opacity);
      };
      const setFrame = (frame: HTMLElement | null, scale: number, opacity: number) => {
        if (!frame) return;
        frame.style.transition = frameTransition;
        frame.style.transform = `translate3d(0, 0, 0) scale3d(${scale}, ${scale}, 1)`;
        frame.style.opacity = String(opacity);
      };
      const setAura = (aura: HTMLElement | null, opacity: number) => {
        if (!aura) return;
        aura.style.transition = auraTransition;
        aura.style.opacity = String(opacity);
      };

      // Adjacent slides stay invisible at rest so the full-viewport aura never
      // needs a hard stage clip; they fade in as they travel into the frame.
      setSlide(current.slide, 1);
      setSlide(incoming.slide, clamp(p * 3, 0, 1));
      setSlide(idle.slide, 0);
      setFrame(current.frame, 1 - 0.05 * p, 1 - 0.35 * p);
      setFrame(incoming.frame, 0.95 + 0.05 * p, 0.65 + 0.35 * p);
      setFrame(idle.frame, 0.95, 0.65);
      setAura(current.aura, 1 - 0.45 * p);
      setAura(incoming.aura, 0.5 + 0.5 * p);
      setAura(idle.aura, 0.5);
    },
    [],
  );

  const getSlideParts = useCallback((track: HTMLElement): SlideParts => readSlideParts(track), []);

  const getStageWidth = useCallback((): number => {
    const width = stageRef.current?.getBoundingClientRect().width ?? 0;
    if (width > 0) return width;
    const fallback = trackRef.current?.getBoundingClientRect().width ?? 0;
    return fallback > 0 ? fallback : 1;
  }, []);

  const animateCaptionTo = useCallback(
    (targetIndex: number, dir: 1 | -1) => {
      if (count <= 0) return;
      const safeTarget = mod(targetIndex, count);
      clearCaptionTimers();
      const el = captionRef.current;
      if (reducedMotionRef.current || !el) {
        setCaptionIndex(safeTarget);
        return;
      }

      // Beat 1: soft dissolve with slight directional drift out.
      el.style.transition = `opacity ${CAPTION_OUT_MS}ms ease, transform ${CAPTION_OUT_MS}ms ease`;
      el.style.opacity = '0';
      el.style.transform = `translate3d(${dir * -10}px, 0, 0)`;

      captionOutTimerRef.current = window.setTimeout(() => {
        captionOutTimerRef.current = 0;
        setCaptionIndex(safeTarget);

        captionInTimerRef.current = window.setTimeout(() => {
          captionInTimerRef.current = 0;
          const cur = captionRef.current;
          if (!cur) return;
          if (reducedMotionRef.current) {
            cur.style.transition = '';
            cur.style.transform = '';
            cur.style.opacity = '';
            return;
          }
          // Beat 2: swap while hidden, then rise/drift in with silky easing.
          cur.style.transition = 'none';
          cur.style.transform = `translate3d(${dir * 10}px, 0, 0)`;
          cur.style.opacity = '0';
          void cur.offsetWidth;
          cur.style.transition = `opacity ${CAPTION_IN_MS}ms ${SLIDE_EASE}, transform ${CAPTION_IN_MS}ms ${SLIDE_EASE}`;
          cur.style.transform = 'translate3d(0, 0, 0)';
          cur.style.opacity = '1';

          captionCleanupTimerRef.current = window.setTimeout(() => {
            captionCleanupTimerRef.current = 0;
            const finalEl = captionRef.current;
            if (!finalEl) return;
            finalEl.style.transition = '';
            finalEl.style.transform = '';
            finalEl.style.opacity = '';
          }, CAPTION_IN_MS + CAPTION_CLEANUP_MS);
        }, CAPTION_SWAP_GAP_MS);
      }, CAPTION_OUT_MS);
    },
    [clearCaptionTimers, count],
  );

  const finalizeCancel = useCallback(() => {
    if (!animatingRef.current) return;
    clearSlideTimers();
    animatingRef.current = false;
    pendingTargetRef.current = null;
    resetTrackInstant();
  }, [clearSlideTimers, resetTrackInstant]);

  const finalizePending = useCallback(() => {
    if (!animatingRef.current) return;
    const pending = pendingTargetRef.current;
    if (pending == null) return;
    clearSlideTimers();
    animatingRef.current = false;
    pendingTargetRef.current = null;
    commitIndex(pending);
    resetTrackInstant();
  }, [clearSlideTimers, commitIndex, resetTrackInstant]);

  const finalizePendingRef = useRef(finalizePending);
  finalizePendingRef.current = finalizePending;
  const finalizeCancelRef = useRef(finalizeCancel);
  finalizeCancelRef.current = finalizeCancel;

  const snapInFlight = useCallback(() => {
    clearSlideTimers();
    if (!animatingRef.current) return;
    const pending = pendingTargetRef.current;
    animatingRef.current = false;
    pendingTargetRef.current = null;
    if (pending != null) commitIndex(pending);
    resetTrackInstant();
  }, [clearSlideTimers, commitIndex, resetTrackInstant]);

  const abortDrag = useCallback(
    (resetVisual = true) => {
      const drag = dragStateRef.current;
      dragStateRef.current = null;
      if (dragRafRef.current) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
      if (drag && drag.captured && stageRef.current) {
        try {
          stageRef.current.releasePointerCapture(drag.pointerId);
        } catch {
          // The pointer was already released.
        }
      }
      if (resetVisual) resetTrackInstant();
    },
    [resetTrackInstant],
  );

  const startSlideTransition = useCallback(
    (targetIndex: number, dir: 1 | -1) => {
      const track = trackRef.current;
      if (!track) return;
      const width = getStageWidth();
      const parts = getSlideParts(track);

      // Lock the drag-polish start frame, then release the single track glide.
      applyPolish(parts, dir, 0, false);
      track.style.transition = 'none';
      track.style.transform = 'translate3d(0, 0, 0)';
      void track.offsetWidth;
      animatingRef.current = true;
      pendingTargetRef.current = targetIndex;
      slideStartedAtRef.current = performance.now();
      track.style.transition = `transform ${SLIDE_MS}ms ${SLIDE_EASE}`;
      track.style.transform = `translate3d(${-dir * width}px, 0, 0)`;
      applyPolish(parts, dir, 1, true);

      clearSlideTimers();
      slideTimerRef.current = window.setTimeout(() => {
        slideTimerRef.current = 0;
        if (animatingRef.current && pendingTargetRef.current != null) finalizePending();
      }, SLIDE_FALLBACK_MS);
    },
    [applyPolish, clearSlideTimers, finalizePending, getSlideParts, getStageWidth],
  );

  const navigate = useCallback(
    (delta: 1 | -1) => {
      if (phaseRef.current === 'closing' || phaseRef.current === 'closed' || count <= 1) return;
      if (dragStateRef.current) abortDrag(false);
      snapInFlight();
      const base = currentIndexRef.current;
      const target = mod(base + delta, count);
      const dir: 1 | -1 = delta > 0 ? 1 : -1;
      if (reducedMotionRef.current) {
        commitIndex(target);
        setCaptionIndex(target);
        resetTrackInstant();
        soundEngine.playLightboxSlide(dir === 1 ? 'next' : 'prev');
        haptic(3);
        return;
      }
      animateCaptionTo(target, dir);
      startSlideTransition(target, dir);
      soundEngine.playLightboxSlide(dir === 1 ? 'next' : 'prev');
      haptic(3);
    },
    [abortDrag, animateCaptionTo, commitIndex, count, resetTrackInstant, snapInFlight, startSlideTransition],
  );

  const commitDrag = useCallback(
    (dir: 1 | -1) => {
      const track = trackRef.current;
      if (!track) return;
      const width = getStageWidth();
      const target = mod(currentIndexRef.current + dir, count);
      const parts = getSlideParts(track);
      animatingRef.current = true;
      pendingTargetRef.current = target;
      slideStartedAtRef.current = performance.now();
      animateCaptionTo(target, dir);
      track.style.transition = `transform ${SLIDE_MS}ms ${SLIDE_EASE}`;
      track.style.transform = `translate3d(${-dir * width}px, 0, 0)`;
      applyPolish(parts, dir, 1, true);
      clearSlideTimers();
      slideTimerRef.current = window.setTimeout(() => {
        slideTimerRef.current = 0;
        if (animatingRef.current && pendingTargetRef.current != null) finalizePending();
      }, SLIDE_FALLBACK_MS);
      soundEngine.playLightboxSlide(dir === 1 ? 'next' : 'prev');
      haptic(3);
    },
    [animateCaptionTo, applyPolish, clearSlideTimers, count, finalizePending, getSlideParts, getStageWidth],
  );

  const snapBack = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const parts = getSlideParts(track);
    animatingRef.current = true;
    pendingTargetRef.current = null;
    slideStartedAtRef.current = performance.now();
    track.style.transition = 'none';
    void track.offsetWidth;
    track.style.transition = `transform ${SLIDE_MS}ms ${SLIDE_EASE}`;
    track.style.transform = 'translate3d(0, 0, 0)';
    applyPolish(parts, 1, 0, true);
    clearSlideTimers();
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = 0;
      finalizeCancel();
    }, SLIDE_FALLBACK_MS);
  }, [applyPolish, clearSlideTimers, finalizeCancel, getSlideParts]);

  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const requestClose = useCallback(() => {
    if (phaseRef.current === 'closing' || phaseRef.current === 'closed') return;
    soundEngine.playLightboxClose();
    haptic(5);
    abortDrag(false);
    clearCaptionTimers();
    clearSlideTimers();
    animatingRef.current = false;
    const pending = pendingTargetRef.current;
    pendingTargetRef.current = null;
    if (pending != null) {
      setCaptionIndex(pending);
      commitIndex(pending);
    }
    resetTrackInstant();
    const captionEl = captionRef.current;
    if (captionEl) {
      captionEl.style.transition = '';
      captionEl.style.transform = '';
      captionEl.style.opacity = '';
    }
    transitionPhase('closing');
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(
      () => {
        closeTimerRef.current = 0;
        transitionPhase('closed');
        onCloseRef.current();
      },
      reducedMotionRef.current ? CLOSE_REDUCED_UNMOUNT_MS : CLOSE_UNMOUNT_MS,
    );
  }, [abortDrag, clearCaptionTimers, clearSlideTimers, commitIndex, resetTrackInstant, transitionPhase]);

  // Mark the page shell inert while the viewer is mounted (portal lives in body).
  // Declared before useModal so it is cleaned up first; the trigger can then take focus back.
  useEffect(() => {
    const shell = document.getElementById('site-shell');
    if (shell) shell.inert = true;
    return () => {
      if (shell) shell.inert = false;
    };
  }, []);

  useModal({ active: true, containerRef: dialogRef, onClose: requestClose, initialFocusSelector: '[data-autofocus]' });

  // Opening micro-cue + master timer teardown on unmount.
  useEffect(() => {
    soundEngine.playLightboxOpen();
    return () => {
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (slideTimerRef.current) window.clearTimeout(slideTimerRef.current);
      if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
      if (captionOutTimerRef.current) window.clearTimeout(captionOutTimerRef.current);
      if (captionInTimerRef.current) window.clearTimeout(captionInTimerRef.current);
      if (captionCleanupTimerRef.current) window.clearTimeout(captionCleanupTimerRef.current);
      if (dragRafRef.current) window.cancelAnimationFrame(dragRafRef.current);
      dragStateRef.current = null;
    };
  }, []);

  // Opening state settles once the entrance choreography has landed.
  useEffect(() => {
    if (phase !== 'opening') return;
    const ms = reducedMotion ? OPEN_REDUCED_MS : OPEN_TRANSITION_MS;
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = 0;
      if (phaseRef.current === 'opening') transitionPhase('open');
    }, ms);
    return () => {
      if (openTimerRef.current) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = 0;
      }
    };
  }, [phase, reducedMotion, transitionPhase]);

  // Track transitionend commits the slide; fallback timers guard rapid taps.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onEnd = (event: TransitionEvent) => {
      if (event.target !== track || event.propertyName !== 'transform') return;
      if (!animatingRef.current) return;
      // Ignore any stale transitionend queued by a snapped-away animation.
      if (performance.now() - slideStartedAtRef.current < SLIDE_MS - 100) return;
      if (pendingTargetRef.current != null) finalizePendingRef.current();
      else finalizeCancelRef.current();
    };
    track.addEventListener('transitionend', onEnd);
    return () => track.removeEventListener('transitionend', onEnd);
  }, []);

  // Arrow keys move between memories; Escape is handled by useModal.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        navigateRef.current(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        navigateRef.current(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Axis-locked 1:1 finger tracking on the fixed stage. Live drag writes go
  // straight to the DOM inside rAF (no React state per touch pixel).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || count <= 1) return;

    const isInteractive = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest('button, a, input, textarea, [role="button"]'));

    const paintDragFrame = (state: DragState) => {
      const track = trackRef.current;
      if (!track) return;
      const dx = clamp(state.lastX - state.startX, -state.width * MAX_DRAG_RATIO, state.width * MAX_DRAG_RATIO);
      track.style.transition = 'none';
      track.style.transform = `translate3d(${dx}px, 0, 0)`;
      if (state.parts) {
        const dir: 1 | -1 = dx <= 0 ? 1 : -1;
        applyPolish(state.parts, dir, Math.min(1, Math.abs(dx) / state.width), false);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (phaseRef.current === 'closing' || phaseRef.current === 'closed') return;
      if (isInteractive(event.target)) return;
      if (dragStateRef.current) abortDrag(false);
      snapInFlight();
      if (phaseRef.current === 'opening') transitionPhase('open');

      const width = getStageWidth();
      const reduced = reducedMotionRef.current;
      const track = trackRef.current;
      const parts = !reduced && track ? getSlideParts(track) : null;
      if (parts && track) {
        applyPolish(parts, 1, 0, false);
        track.style.transition = 'none';
        track.style.transform = 'translate3d(0, 0, 0)';
      }
      dragStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        startTime: performance.now(),
        prevX: event.clientX,
        prevTime: performance.now(),
        lastMoveTime: performance.now(),
        axis: null,
        width,
        reduced,
        captured: false,
        parts,
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const now = performance.now();
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      if (!state.axis) {
        if (Math.abs(dx) < DRAG_AXIS_LOCK_PX && Math.abs(dy) < DRAG_AXIS_LOCK_PX) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.1) {
          state.axis = 'x';
          try {
            stage.setPointerCapture(event.pointerId);
            state.captured = true;
          } catch {
            // Pointer capture is progressive enhancement.
          }
        } else {
          state.axis = 'y';
          return;
        }
      }
      if (state.axis !== 'x') return;
      if (event.cancelable) event.preventDefault();
      state.prevX = state.lastX;
      state.prevTime = state.lastMoveTime;
      state.lastX = event.clientX;
      state.lastY = event.clientY;
      state.lastMoveTime = now;
      if (state.reduced) return;
      if (!dragRafRef.current) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = 0;
          const current = dragStateRef.current;
          if (!current) return;
          paintDragFrame(current);
        });
      }
    };

    const finishPointer = (event: PointerEvent, cancelled: boolean) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      dragStateRef.current = null;
      if (dragRafRef.current) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
      if (state.captured) {
        try {
          stage.releasePointerCapture(event.pointerId);
        } catch {
          // Already released.
        }
      }
      if (state.axis !== 'x') return;

      if (cancelled) {
        if (state.reduced) resetTrackInstant();
        else snapBack();
        return;
      }

      const width = state.width || 1;
      const dx = clamp(state.lastX - state.startX, -width * MAX_DRAG_RATIO, width * MAX_DRAG_RATIO);
      const now = performance.now();
      const dt = now - state.prevTime;
      const recentVelocity = dt > 0 && dt < 140 ? Math.abs(state.lastX - state.prevX) / dt : 0;
      const elapsed = Math.max(1, now - state.startTime);
      const overallVelocity = Math.abs(dx) / elapsed;
      const velocity = Math.max(recentVelocity, overallVelocity);
      const passed =
        Math.abs(dx) > width * SWIPE_DISTANCE_RATIO ||
        (Math.abs(dx) > 12 && velocity > SWIPE_VELOCITY_PX_PER_MS);

      if (!passed) {
        if (state.reduced) {
          resetTrackInstant();
          return;
        }
        const track = trackRef.current;
        if (track && state.parts) {
          track.style.transition = 'none';
          track.style.transform = `translate3d(${dx}px, 0, 0)`;
          applyPolish(state.parts, dx <= 0 ? 1 : -1, Math.min(1, Math.abs(dx) / width), false);
          void track.offsetWidth;
        }
        snapBack();
        return;
      }

      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      if (state.reduced) {
        navigate(dir);
        return;
      }
      const track = trackRef.current;
      if (track && state.parts) {
        track.style.transition = 'none';
        track.style.transform = `translate3d(${dx}px, 0, 0)`;
        applyPolish(state.parts, dir, Math.min(1, Math.abs(dx) / width), false);
        void track.offsetWidth;
      }
      commitDrag(dir);
    };

    const onPointerUp = (event: PointerEvent) => finishPointer(event, false);
    const onPointerCancel = (event: PointerEvent) => finishPointer(event, true);

    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove, { passive: false });
    stage.addEventListener('pointerup', onPointerUp);
    stage.addEventListener('pointercancel', onPointerCancel);
    return () => {
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerup', onPointerUp);
      stage.removeEventListener('pointercancel', onPointerCancel);
      if (dragRafRef.current) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
    };
  }, [
    abortDrag,
    applyPolish,
    commitDrag,
    count,
    getSlideParts,
    getStageWidth,
    navigate,
    resetTrackInstant,
    snapBack,
    snapInFlight,
    transitionPhase,
  ]);

  if (phase === 'closed' || count === 0) return null;

  const memory = items[currentIndex] ?? items[0];
  const captionMemory = items[captionIndex] ?? memory;
  if (!memory || !captionMemory) return null;

  const prevIndex = count > 1 ? mod(currentIndex - 1, count) : currentIndex;
  const nextIndex = count > 1 ? mod(currentIndex + 1, count) : currentIndex;
  const slides: Array<{ slot: -1 | 0 | 1; memory: Memory }> = [];
  if (count > 1) slides.push({ slot: -1, memory: items[prevIndex] ?? memory });
  slides.push({ slot: 0, memory });
  if (count > 1) slides.push({ slot: 1, memory: items[nextIndex] ?? memory });

  const hasStamp = Boolean(captionMemory.date || captionMemory.chapter);
  const rootClass = `lightbox${phase === 'closing' ? ' is-closing' : ''}${phase === 'opening' ? ' is-opening' : ''}`;

  return createPortal(
    <div
      ref={dialogRef}
      className={rootClass}
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      tabIndex={-1}
    >
      <div className="lightbox__backdrop" aria-hidden="true" onClick={requestClose} />

      <div className="lightbox__top">
        <p className="lightbox__counter" aria-hidden="true">
          <span>{pad2(currentIndex + 1)}</span>
          <span className="lightbox__counter-sep">/</span>
          <span>{pad2(count)}</span>
        </p>
        <button
          type="button"
          className="icon-button icon-button--dark lightbox__close"
          onClick={requestClose}
          aria-label={content.ui.lightboxClose}
          data-autofocus
          data-sound="none"
        >
          <CloseIcon size={22} />
        </button>
      </div>

      <div className="lightbox__viewer">
        <div className="lightbox__photo-area">
          <div className="lightbox__stage" ref={stageRef}>
            <div className="lightbox__track" ref={trackRef}>
              {count > 1 ? (
                slides.map(({ slot, memory: slideMemory }) => (
                  <LightboxSlide
                    key={count > 2 ? slideMemory.id : `${slideMemory.id}:${slot}`}
                    memory={slideMemory}
                    slot={slot}
                  />
                ))
              ) : (
                <LightboxSlide key={memory.id} memory={memory} slot={0} />
              )}
            </div>
          </div>
        </div>

        <div className="lightbox__meta">
          <div className="lightbox__caption-swap" ref={captionRef}>
            {hasStamp ? (
              <p className="lightbox__stamp">
                {captionMemory.date ? <time dateTime={captionMemory.date}>{formatLongDate(captionMemory.date)}</time> : null}
                {captionMemory.chapter ? (
                  <span className={`lightbox__chapter${captionMemory.date ? '' : ' lightbox__chapter--solo'}`}>
                    {captionMemory.chapter}
                  </span>
                ) : null}
              </p>
            ) : null}
            <h2 id="lightbox-title" className="lightbox__title">
              {captionMemory.title}
            </h2>
            <p className="lightbox__caption">{captionMemory.caption}</p>
            {captionMemory.marginNote ? <p className="lightbox__margin-note">{captionMemory.marginNote}</p> : null}
            <span className="lightbox__rule" aria-hidden="true" />
            <p className="lightbox__hint lightbox__hint--desktop">{content.ui.lightboxHint}</p>
            <p className="lightbox__hint lightbox__hint--touch">{content.ui.lightboxSwipeHint}</p>
          </div>
        </div>
      </div>

      <div className="lightbox__navs">
        <button
          type="button"
          className="lightbox__nav lightbox__nav--prev"
          onClick={() => navigate(-1)}
          aria-label={content.ui.lightboxPrev}
          disabled={count <= 1}
          data-sound="none"
        >
          <ArrowLeftIcon size={22} />
        </button>
        <button
          type="button"
          className="lightbox__nav lightbox__nav--next"
          onClick={() => navigate(1)}
          aria-label={content.ui.lightboxNext}
          disabled={count <= 1}
          data-sound="none"
        >
          <ArrowRightIcon size={22} />
        </button>
      </div>

      <p className="sr-only" aria-live="polite">
        {`${content.ui.memoryWord} ${currentIndex + 1} ${content.ui.memoryOf} ${count}: ${memory.title}`}
      </p>
    </div>,
    document.body,
  );
}
