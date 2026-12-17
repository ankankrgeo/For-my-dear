import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { content } from '../data/content';
import { useModal } from '../hooks/useModal';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { StarMarkIcon } from './icons';

interface MidnightCurtainProps {
  active: boolean;
  onDone: () => void;
  /** Fired when the curtain begins to lift, so the hero can arrive with it. */
  onLift?: () => void;
}

type CurtainPhase = 'holding' | 'lifting';

/**
 * The one authored focal sequence: when the local clock reaches midnight,
 * this ink curtain holds the midnight line, then lifts like a turned page to
 * reveal the opened keepsake beneath. Skippable by click, key, or its button;
 * reduced motion swaps the lift for a short crossfade.
 */
export function MidnightCurtain({ active, onDone, onLift }: MidnightCurtainProps) {
  const [rendered, setRendered] = useState(active);
  const [phase, setPhase] = useState<CurtainPhase>('holding');
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();
  const timers = useRef<number[]>([]);
  const finished = useRef(false);

  const clearTimers = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  }, []);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    clearTimers();
    setRendered(false);
    onDone();
  }, [clearTimers, onDone]);
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const skip = useCallback(() => {
    finishRef.current();
  }, []);

  const onLiftRef = useRef(onLift);
  onLiftRef.current = onLift;

  useEffect(() => {
    if (!active) return;
    finished.current = false;
    setRendered(true);
    setPhase('holding');
    clearTimers();

    const holdMs = reducedMotion ? 480 : 1150;
    const liftMs = reducedMotion ? 330 : 1320;

    timers.current.push(
      window.setTimeout(() => {
        setPhase('lifting');
        onLiftRef.current?.();
      }, holdMs),
    );
    timers.current.push(
      window.setTimeout(() => {
        finishRef.current();
      }, holdMs + liftMs),
    );

    return clearTimers;
  }, [active, reducedMotion, clearTimers]);

  useModal({ active: rendered, containerRef: overlayRef, onClose: skip, initialFocusSelector: '[data-autofocus]' });

  if (!rendered) return null;

  return createPortal(
    <div
      ref={overlayRef}
      className={`midnight-curtain is-${phase} ${reducedMotion ? 'is-reduced' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={content.threshold.midnightLead}
      tabIndex={-1}
      data-autofocus
      onClick={skip}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          skip();
        }
      }}
    >
      <div className="midnight-curtain__glow" aria-hidden="true" />
      <div className="midnight-curtain__content" role="status" aria-live="assertive">
        <StarMarkIcon size={26} className="midnight-curtain__star" />
        <p className="midnight-curtain__line">
          {content.threshold.midnightLead} <em>{content.threshold.midnightName}</em>
        </p>
        <span className="midnight-curtain__rule" aria-hidden="true" />
        <p className="midnight-curtain__sub">{content.threshold.midnightSubline}</p>
      </div>
      <button
        type="button"
        className="midnight-curtain__skip"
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
