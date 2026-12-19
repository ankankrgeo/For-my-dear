import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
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

const DRAG_AXIS_LOCK_PX = 10;
const DRAG_DISMISS_PX = 52;
const DRAG_FLICK_PX = 18;
const DRAG_FLICK_VELOCITY = 0.35;
const SPRING_BACK_MS = 290;
const OPEN_LIFT_MS = 480;
const SLIDE_GHOST_MS = 420;
const SLIDE_GHOST_REDUCED_MS = 170;
const CLOSE_MS = 275;
const CLOSE_REDUCED_MS = 150;
const DRAG_ROTATE_DEG_PER_PX = 0.016;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Backlit ambilight aura: a blurred, slightly saturated duplicate of the photo
 * sits behind the mounted print so every edge glows with that side's colors.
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
          draggable={false}
          onLoad={onLoad}
          onError={onError}
        />
      ) : null}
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

interface OutgoingSlide {
  key: number;
  memory: Memory;
  direction: 'next' | 'prev';
}

interface SlideBodyProps {
  memory: Memory;
  ghost?: boolean;
  className: string;
}

function aspectRatioValue(aspect: string): number {
  const [w, h] = aspect.split('/').map((part) => Number.parseFloat(part.trim()));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 1;
  return w / h;
}

function SlideBody({ memory, ghost = false, className }: SlideBodyProps) {
  const ambient = memory.ambientColors ?? ['#572c28', '#654327'];
  const hasStamp = Boolean(memory.date || memory.chapter);

  return (
    <div
      className={className}
      style={{ '--art-ratio': aspectRatioValue(memory.aspect) } as CSSProperties}
      aria-hidden={ghost ? true : undefined}
    >
      <figure className="lightbox__figure">
        <div className="lightbox__stack">
          <div
            className="lightbox__frame"
            data-lightbox-frame={ghost ? undefined : ''}
            style={{ '--amb-1': ambient[0], '--amb-2': ambient[1] } as CSSProperties}
          >
            <LightboxAura memory={memory} />
            <div className="lightbox__mat">
              <MemoryArtwork memory={memory} eager />
            </div>
          </div>
          {memory.marginNote ? <figcaption className="lightbox__margin-note">{memory.marginNote}</figcaption> : null}
        </div>
      </figure>

      <div className="lightbox__meta">
        {hasStamp ? (
          <p className="lightbox__stamp">
            {memory.date ? <time dateTime={memory.date}>{formatLongDate(memory.date)}</time> : null}
            {memory.chapter ? (
              <span className={`lightbox__chapter${memory.date ? '' : ' lightbox__chapter--solo'}`}>
                {memory.chapter}
              </span>
            ) : null}
          </p>
        ) : null}
        {ghost ? (
          <p className="lightbox__title">{memory.title}</p>
        ) : (
          <h2 id="lightbox-title" className="lightbox__title">
            {memory.title}
          </h2>
        )}
        <p className="lightbox__caption">{memory.caption}</p>
        <span className="lightbox__rule" aria-hidden="true" />
        <p className="lightbox__hint lightbox__hint--desktop">{content.ui.lightboxHint}</p>
        <p className="lightbox__hint lightbox__hint--touch">{content.ui.lightboxSwipeHint}</p>
      </div>
    </div>
  );
}

/**
 * Full-screen memory viewer: tactile print-lift open, settling close, live
 * thumb-follow swipe, and directional depth-parallax print exchange. Native
 * feeling on both inputs: arrow keys and visible buttons on desktop, drag /
 * swipe on touch, Escape or backdrop to close.
 */
export function MemoryLightbox({ items, index, onIndexChange, onClose, originRect = null }: MemoryLightboxProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [closing, setClosing] = useState(false);
  const [opening, setOpening] = useState(true);
  const [direction, setDirection] = useState<'next' | 'prev' | 'none'>('none');
  const [outgoing, setOutgoing] = useState<OutgoingSlide | null>(null);
  const closingRef = useRef(false);
  const closeTimer = useRef(0);
  const openingTimer = useRef(0);
  const outgoingTimer = useRef(0);
  const springTimer = useRef(0);
  const outgoingSeq = useRef(0);
  const reducedMotion = useReducedMotion();

  const memory = items[index] ?? items[0];
  const count = items.length;

  const getCurrentFrame = useCallback(
    () => dialogRef.current?.querySelector<HTMLElement>('[data-lightbox-frame]') ?? null,
    [],
  );
  const getCurrentAura = useCallback(
    () =>
      dialogRef.current?.querySelector<HTMLElement>(
        '.lightbox__body:not(.lightbox__body--ghost) .lightbox__aura',
      ) ?? null,
    [],
  );
  const getCurrentMeta = useCallback(
    () =>
      dialogRef.current?.querySelector<HTMLElement>(
        '.lightbox__body:not(.lightbox__body--ghost) .lightbox__meta',
      ) ?? null,
    [],
  );

  /**
   * Clears drag transforms immediately or springs the print back to center.
   * Inline transitions are always removed on a timer so no stale style lingers.
   */
  const clearDrag = useCallback(
    (spring: boolean) => {
      window.clearTimeout(springTimer.current);
      springTimer.current = 0;
      const frame = getCurrentFrame();
      const aura = getCurrentAura();
      const meta = getCurrentMeta();

      if (spring && !reducedMotion) {
        if (frame) {
          frame.style.transition = `transform ${SPRING_BACK_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
          frame.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
        }
        if (aura) {
          aura.style.transition = `opacity ${SPRING_BACK_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
          aura.style.opacity = '';
        }
        if (meta) {
          meta.style.transition = `transform ${SPRING_BACK_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
          meta.style.transform = 'translate3d(0, 0, 0)';
        }
        springTimer.current = window.setTimeout(() => {
          springTimer.current = 0;
          const f = getCurrentFrame();
          const a = getCurrentAura();
          const m = getCurrentMeta();
          if (f) {
            f.style.transition = '';
            f.style.transform = '';
          }
          if (a) {
            a.style.transition = '';
            a.style.opacity = '';
          }
          if (m) {
            m.style.transition = '';
            m.style.transform = '';
          }
        }, SPRING_BACK_MS + 40);
        return;
      }

      if (frame) {
        frame.style.transition = '';
        frame.style.transform = '';
      }
      if (aura) {
        aura.style.transition = '';
        aura.style.opacity = '';
      }
      if (meta) {
        meta.style.transition = '';
        meta.style.transform = '';
      }
    },
    [getCurrentAura, getCurrentFrame, getCurrentMeta, reducedMotion],
  );

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    soundEngine.playLightboxClose();
    haptic(5);
    window.clearTimeout(openingTimer.current);
    openingTimer.current = 0;
    window.clearTimeout(outgoingTimer.current);
    outgoingTimer.current = 0;
    setOutgoing(null);
    setOpening(false);
    clearDrag(false);
    setClosing(true);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(
      () => {
        closeTimer.current = 0;
        onClose();
      },
      reducedMotion ? CLOSE_REDUCED_MS : CLOSE_MS,
    );
  }, [clearDrag, onClose, reducedMotion]);

  const go = useCallback(
    (delta: number) => {
      if (closingRef.current || count <= 1) return;
      const dir: 'next' | 'prev' = delta > 0 ? 'next' : 'prev';
      const nextIndex = (index + delta + count) % count;
      const seq = outgoingSeq.current + 1;
      outgoingSeq.current = seq;

      clearDrag(false);
      window.clearTimeout(openingTimer.current);
      openingTimer.current = 0;
      window.clearTimeout(outgoingTimer.current);
      setOpening(false);
      setOutgoing({ key: seq, memory, direction: dir });
      setDirection(dir);
      soundEngine.playLightboxSlide(dir);
      haptic(3);
      onIndexChange(nextIndex);

      outgoingTimer.current = window.setTimeout(
        () => {
          outgoingTimer.current = 0;
          setOutgoing((prev) => (prev && prev.key === seq ? null : prev));
          // Dropping the directional class releases the finished fill-mode
          // animation so inline drag transforms can drive the plate again.
          setDirection('none');
        },
        reducedMotion ? SLIDE_GHOST_REDUCED_MS : SLIDE_GHOST_MS,
      );
    },
    [clearDrag, count, index, memory, onIndexChange, reducedMotion],
  );

  const goRef = useRef(go);
  goRef.current = go;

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

  // Opening micro-cue + full teardown of timers.
  useEffect(() => {
    soundEngine.playLightboxOpen();
    return () => {
      window.clearTimeout(closeTimer.current);
      window.clearTimeout(openingTimer.current);
      window.clearTimeout(outgoingTimer.current);
      window.clearTimeout(springTimer.current);
    };
  }, []);

  // FLIP-inspired print lift: measure the landed plate, derive the bounded
  // delta from the clicked collage card, and hand it to the compositor.
  useLayoutEffect(() => {
    if (reducedMotion) {
      setOpening(false);
      return;
    }
    const frame = getCurrentFrame();
    if (!frame) return;

    let dx = 0;
    let dy = 10;
    let sx = 0.965;
    let sy = 0.965;
    let rot = 0;

    try {
      const finalRect = frame.getBoundingClientRect();
      if (
        originRect &&
        originRect.width > 0 &&
        originRect.height > 0 &&
        finalRect.width > 0 &&
        finalRect.height > 0
      ) {
        const viewportW = window.innerWidth || 1;
        const viewportH = window.innerHeight || 1;
        const rawDx =
          originRect.left + originRect.width / 2 - (finalRect.left + finalRect.width / 2);
        const rawDy =
          originRect.top + originRect.height / 2 - (finalRect.top + finalRect.height / 2);
        const boundX = Math.min(viewportW * 0.3, 260);
        const boundY = Math.min(viewportH * 0.32, 300);
        dx = clamp(rawDx, -boundX, boundX);
        dy = clamp(rawDy, -boundY, boundY);
        sx = clamp(originRect.width / finalRect.width, 0.74, 1.06);
        sy = clamp(originRect.height / finalRect.height, 0.74, 1.06);
        rot = dx > 8 ? 1.5 : dx < -8 ? -1.5 : 0.9;
      }
    } catch {
      // Fall back to the gentle centered lift below.
    }

    frame.style.setProperty('--lift-x', `${dx}px`);
    frame.style.setProperty('--lift-y', `${dy}px`);
    frame.style.setProperty('--lift-sx', String(sx));
    frame.style.setProperty('--lift-sy', String(sy));
    frame.style.setProperty('--lift-rot', `${rot}deg`);

    window.clearTimeout(openingTimer.current);
    openingTimer.current = window.setTimeout(() => {
      openingTimer.current = 0;
      setOpening(false);
    }, OPEN_LIFT_MS);
  }, [getCurrentFrame, originRect, reducedMotion]);

  // Arrow keys move between memories; Escape is handled by useModal.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go]);

  // Live thumb-follow drag with axis locking; springs back under threshold and
  // hands a clean directional pass to go() when released past the threshold.
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    let gesture: {
      startX: number;
      startY: number;
      startTime: number;
      axis: 'x' | 'y' | null;
      animated: boolean;
    } | null = null;

    const isInteractive = (event: TouchEvent) => {
      const target = event.target as Element | null;
      return Boolean(
        target &&
          typeof target.closest === 'function' &&
          target.closest('button, a, input, textarea, [role="button"]'),
      );
    };

    const releaseOpeningClasses = () => {
      window.clearTimeout(openingTimer.current);
      openingTimer.current = 0;
      window.clearTimeout(outgoingTimer.current);
      outgoingTimer.current = 0;
      const body = dialogRef.current?.querySelector<HTMLElement>(
        '.lightbox__body:not(.lightbox__body--ghost)',
      );
      if (body) {
        body.classList.remove('lightbox__swap--open', 'lightbox__swap--next', 'lightbox__swap--prev');
      }
      setOutgoing(null);
      setOpening(false);
      setDirection('none');
    };

    const onTouchStart = (event: TouchEvent) => {
      if (closingRef.current || event.touches.length !== 1 || isInteractive(event)) {
        gesture = null;
        return;
      }
      const touch = event.touches[0];
      if (!touch) return;
      if (!reducedMotion) {
        // A fresh grab cancels any in-flight spring and takes control immediately.
        window.clearTimeout(springTimer.current);
        springTimer.current = 0;
        const frame = getCurrentFrame();
        if (frame) frame.style.transition = 'none';
      }
      gesture = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: performance.now(),
        axis: null,
        animated: !reducedMotion,
      };
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!gesture) return;
      const touch = event.touches[0];
      if (!touch) return;
      const dx = touch.clientX - gesture.startX;
      const dy = touch.clientY - gesture.startY;
      if (!gesture.axis) {
        if (Math.abs(dx) < DRAG_AXIS_LOCK_PX && Math.abs(dy) < DRAG_AXIS_LOCK_PX) return;
        gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.05 ? 'x' : 'y';
        if (gesture.axis === 'y') {
          gesture = null;
          return;
        }
        if (gesture.animated) releaseOpeningClasses();
      }
      if (gesture.axis !== 'x') return;
      if (event.cancelable) event.preventDefault();
      if (!gesture.animated) return;

      const frame = getCurrentFrame();
      if (frame) {
        frame.style.transition = 'none';
        frame.style.transform = `translate3d(${dx}px, 0, 0) rotate(${dx * DRAG_ROTATE_DEG_PER_PX}deg)`;
      }
      const aura = getCurrentAura();
      if (aura) {
        aura.style.transition = 'none';
        aura.style.opacity = String(1 - Math.min(1, Math.abs(dx) / 320) * 0.65);
      }
      const meta = getCurrentMeta();
      if (meta) {
        meta.style.transition = 'none';
        meta.style.transform = `translate3d(${dx * 0.22}px, 0, 0)`;
      }
    };

    const finishGesture = (event: TouchEvent) => {
      const active = gesture;
      gesture = null;
      if (!active || active.axis !== 'x') return;
      const touch = event.changedTouches[0];
      const frame = getCurrentFrame();
      let dx = 0;
      if (touch) {
        dx = touch.clientX - active.startX;
      } else if (frame) {
        const match = /translate3d\((-?[\d.]+)px/.exec(frame.style.transform);
        dx = match ? Number.parseFloat(match[1]) : 0;
      }
      const elapsed = Math.max(1, performance.now() - active.startTime);
      const velocity = Math.abs(dx) / elapsed;
      if (Math.abs(dx) >= DRAG_DISMISS_PX || (Math.abs(dx) >= DRAG_FLICK_PX && velocity >= DRAG_FLICK_VELOCITY)) {
        if (active.animated) clearDrag(false);
        goRef.current(dx < 0 ? 1 : -1);
      } else if (active.animated) {
        clearDrag(true);
      }
    };

    const onTouchCancel = () => {
      const active = gesture;
      gesture = null;
      if (active && active.axis === 'x' && active.animated) clearDrag(true);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', finishGesture, { passive: true });
    el.addEventListener('touchcancel', onTouchCancel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', finishGesture);
      el.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [clearDrag, getCurrentAura, getCurrentFrame, getCurrentMeta, reducedMotion]);

  if (!memory) return null;

  const incomingClass = `lightbox__body ${
    opening ? 'lightbox__swap--open' : direction !== 'none' ? `lightbox__swap--${direction}` : ''
  }`.trim();

  return createPortal(
    <div
      ref={dialogRef}
      className={`lightbox${closing ? ' is-closing' : ''}${opening ? ' is-opening' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      tabIndex={-1}
    >
      <div className="lightbox__backdrop" aria-hidden="true" onClick={requestClose} />

      <div className="lightbox__top">
        <p className="lightbox__counter" aria-hidden="true">
          <span>{pad2(index + 1)}</span>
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

      <div className="lightbox__stage">
        {outgoing ? (
          <SlideBody
            key={`ghost-${outgoing.key}`}
            memory={outgoing.memory}
            ghost
            className={`lightbox__body lightbox__body--ghost lightbox__swap-out--${outgoing.direction}`}
          />
        ) : null}

        <SlideBody key={memory.id} memory={memory} className={incomingClass} />
      </div>

      <div className="lightbox__navs">
        <button
          type="button"
          className="lightbox__nav lightbox__nav--prev"
          onClick={() => go(-1)}
          aria-label={content.ui.lightboxPrev}
          data-sound="none"
        >
          <ArrowLeftIcon size={22} />
        </button>
        <button
          type="button"
          className="lightbox__nav lightbox__nav--next"
          onClick={() => go(1)}
          aria-label={content.ui.lightboxNext}
          data-sound="none"
        >
          <ArrowRightIcon size={22} />
        </button>
      </div>

      <p className="sr-only" aria-live="polite">
        {`${content.ui.memoryWord} ${index + 1} ${content.ui.memoryOf} ${count}: ${memory.title}`}
      </p>
    </div>,
    document.body,
  );
}
