import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { haptic, soundEngine } from '../audio/soundEngine';
import { PEAK_COUNT, voiceEngine } from '../audio/voiceEngine';
import { content } from '../data/content';
import { clamp, formatDuration, spokenDuration } from '../lib/time';

interface WaveformScrubberProps {
  noteId: string;
  title: string;
  peaks: number[];
  duration: number;
  position: number;
}

const FALLBACK_BARS = Array.from({ length: PEAK_COUNT }, (_, i) => 0.35 + 0.25 * Math.sin(i * 0.6));

/**
 * Tactile scrubbable waveform. Horizontal drags and taps move a local preview
 * and commit one seek on release; vertical swipes still scroll the page
 * (touch-action: pan-y). Keyboard: ←/→ ±5s, PageUp/PageDown ±10s, Home/End.
 */
export function WaveformScrubber({ noteId, title, peaks, duration, position }: WaveformScrubberProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [dragFraction, setDragFraction] = useState<number | null>(null);

  const bars = peaks.length > 0 ? peaks : FALLBACK_BARS;
  const liveFraction = duration > 0 ? clamp(position / duration, 0, 1) : 0;
  const fraction = dragFraction ?? liveFraction;
  const currentSeconds = fraction * duration;

  const fractionFromX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    soundEngine.play('tap', { pointerType: event.pointerType === 'touch' ? 'touch' : event.pointerType === 'pen' ? 'pen' : 'mouse' });
    if (event.pointerType !== 'mouse') haptic(4);
    draggingRef.current = true;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is a progressive enhancement.
    }
    setDragFraction(fractionFromX(event.clientX));
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    setDragFraction(fractionFromX(event.clientX));
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const nextFraction = fractionFromX(event.clientX);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore capture release failures.
    }
    setDragFraction(null);
    voiceEngine.seekFraction(noteId, nextFraction);
  };

  const cancelDrag = () => {
    draggingRef.current = false;
    setDragFraction(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const base = dragFraction !== null ? dragFraction * duration : position;
    let next: number | null = null;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = base + 5;
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = base - 5;
        break;
      case 'PageUp':
        next = base + 10;
        break;
      case 'PageDown':
        next = base - 10;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = duration;
        break;
      default:
        return;
    }
    event.preventDefault();
    soundEngine.play('tap', { pointerType: 'keyboard' });
    voiceEngine.seekSeconds(noteId, clamp(next, 0, duration));
  };

  const style = {
    '--progress': `${(fraction * 100).toFixed(3)}%`,
  } as CSSProperties;

  return (
    <div
      ref={trackRef}
      className={`waveform ${dragFraction !== null ? 'is-dragging' : ''}`}
      role="slider"
      tabIndex={0}
      aria-label={`${content.ui.waveformLabel}: ${title}`}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(currentSeconds)}
      aria-valuetext={`${spokenDuration(currentSeconds)} of ${spokenDuration(duration)}`}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onKeyDown={onKeyDown}
      data-sound="none"
    >
      <div className="waveform__bars waveform__bars--base" aria-hidden="true">
        {bars.map((value, i) => (
          <span key={i} className="waveform__bar" style={{ height: `${Math.round(clamp(value, 0.08, 1) * 100)}%` }} />
        ))}
      </div>
      <div className="waveform__bars waveform__bars--played" aria-hidden="true">
        {bars.map((value, i) => (
          <span key={i} className="waveform__bar" style={{ height: `${Math.round(clamp(value, 0.08, 1) * 100)}%` }} />
        ))}
      </div>
      <span className="waveform__thumb" aria-hidden="true" />
      <span className="sr-only">{`${formatDuration(duration)} ${content.ui.total.toLowerCase()}`}</span>
    </div>
  );
}
