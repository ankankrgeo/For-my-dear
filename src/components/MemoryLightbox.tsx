import { useCallback, useEffect, useRef, useState, type CSSProperties, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { haptic, soundEngine } from '../audio/soundEngine';
import { content, type Memory } from '../data/content';
import { useModal } from '../hooks/useModal';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useResilientImage } from '../hooks/useResilientImage';
import { formatLongDate, pad2 } from '../lib/time';
import { ArrowLeftIcon, ArrowRightIcon, CloseIcon } from './icons';
import { MemoryArtwork, getMemorySrc } from './MemoryArtwork';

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
}

function aspectRatioValue(aspect: string): number {
  const [w, h] = aspect.split('/').map((part) => Number.parseFloat(part.trim()));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 1;
  return w / h;
}

/**
 * Full-screen memory viewer. Native-feeling on both inputs: arrow keys and
 * visible buttons on desktop, horizontal swipe on touch, Escape or backdrop
 * to close. Focus is trapped, the page shell is inert, and the body is locked.
 */
export function MemoryLightbox({ items, index, onIndexChange, onClose }: MemoryLightboxProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [closing, setClosing] = useState(false);
  const [direction, setDirection] = useState<'next' | 'prev' | 'none'>('none');
  const closingRef = useRef(false);
  const closeTimer = useRef(0);
  const touchStart = useRef<{ x: number; y: number; time: number } | null>(null);
  const reducedMotion = useReducedMotion();

  const memory = items[index] ?? items[0];
  const count = items.length;

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    soundEngine.play('close');
    haptic(5);
    setClosing(true);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(onClose, reducedMotion ? 20 : 230);
  }, [onClose, reducedMotion]);

  const go = useCallback(
    (delta: number) => {
      if (closingRef.current || count <= 1) return;
      soundEngine.play('scrollDetent');
      haptic(4);
      setDirection(delta > 0 ? 'next' : 'prev');
      onIndexChange((index + delta + count) % count);
    },
    [count, index, onIndexChange],
  );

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

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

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

  // Swipe navigation. Vertical travel is ignored so scrolling the caption still works.
  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const target = event.target as Element | null;
    if (target && typeof target.closest === 'function' && target.closest('button')) {
      touchStart.current = null;
      return;
    }
    const touch = event.touches[0];
    if (!touch) return;
    touchStart.current = { x: touch.clientX, y: touch.clientY, time: performance.now() };
  };

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const elapsed = performance.now() - start.time;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4 && elapsed < 800) {
      go(dx < 0 ? 1 : -1);
    }
  };

  if (!memory) return null;

  const ambient = memory.ambientColors ?? ['#572c28', '#654327'];
  const hasStamp = Boolean(memory.date || memory.chapter);

  return createPortal(
    <div
      ref={dialogRef}
      className={`lightbox ${closing ? 'is-closing' : ''}`}
      style={{ '--amb-1': ambient[0], '--amb-2': ambient[1] } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      tabIndex={-1}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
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

      <div
        key={memory.id}
        className={`lightbox__body lightbox__swap--${direction}`}
        style={{ '--art-ratio': aspectRatioValue(memory.aspect) } as CSSProperties}
      >
        <figure className="lightbox__figure">
          <div className="lightbox__stack">
            <div className="lightbox__frame">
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
          <h2 id="lightbox-title" className="lightbox__title">
            {memory.title}
          </h2>
          <p className="lightbox__caption">{memory.caption}</p>
          <span className="lightbox__rule" aria-hidden="true" />
          <p className="lightbox__hint lightbox__hint--desktop">{content.ui.lightboxHint}</p>
          <p className="lightbox__hint lightbox__hint--touch">{content.ui.lightboxSwipeHint}</p>
        </div>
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
