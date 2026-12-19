import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { haptic, soundEngine } from '../audio/soundEngine';
import { voiceEngine } from '../audio/voiceEngine';
import { content } from '../data/content';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { clamp, formatDuration, spokenDuration } from '../lib/time';

interface WaveformScrubberProps {
  noteId: string;
  title: string;
  peaks: number[];
  duration: number;
  position: number;
  isPlaying: boolean;
}

/** Minimalist 28-bar archival waveform (within the 24–32 bar range). */
const DISPLAY_BAR_COUNT = 28;
const FALLBACK_BARS = Array.from({ length: DISPLAY_BAR_COUNT }, (_, i) => 0.35 + 0.3 * Math.abs(Math.sin(i * 0.52)));

/** Resample the engine's 52 decoded/fallback peaks into 28 balanced bars. */
function resamplePeaks(peaks: number[], count: number): number[] {
  if (peaks.length === 0) return FALLBACK_BARS;
  const result: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const start = Math.floor((i * peaks.length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * peaks.length) / count));
    let sum = 0;
    let n = 0;
    for (let j = start; j < end && j < peaks.length; j += 1) {
      sum += peaks[j] ?? 0;
      n += 1;
    }
    const value = n > 0 ? sum / n : 0.35;
    result.push(clamp(value, 0.14, 1));
  }
  return result;
}

/**
 * Tactile scrubbable waveform. Horizontal drags and taps move a local preview
 * and commit one seek on release; vertical swipes still scroll the page
 * (touch-action: pan-y). Keyboard: ←/→ ±5s, PageUp/PageDown ±10s, Home/End.
 *
 * While playing, one rAF loop drives the bars through GPU transform: scaleY().
 * When the synthesized demo analyser has real signal it maps smoothed frequency
 * bins across the bars; otherwise (real-file audio, muted/flat levels) a
 * deterministic multi-harmonic speech envelope keeps the waveform alive.
 * The loop only exists while this card is playing and is cancelled on pause,
 * end, or unmount. Paused/reduced-motion states rest at the sculpted profile.
 */
export function WaveformScrubber({
  noteId,
  title,
  peaks,
  duration,
  position,
  isPlaying,
}: WaveformScrubberProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const anchorRef = useRef({ pos: position, at: 0 });
  const [dragFraction, setDragFraction] = useState<number | null>(null);
  const reducedMotion = useReducedMotion();

  const bars = useMemo(() => resamplePeaks(peaks, DISPLAY_BAR_COUNT), [peaks]);
  const liveFraction = duration > 0 ? clamp(position / duration, 0, 1) : 0;
  const fraction = dragFraction ?? liveFraction;
  const currentSeconds = fraction * duration;

  useEffect(() => {
    anchorRef.current = { pos: position, at: typeof performance !== 'undefined' ? performance.now() : 0 };
  }, [position]);

  useEffect(() => {
    const resetBars = () => {
      for (let i = 0; i < barRefs.current.length; i += 1) {
        const bar = barRefs.current[i];
        if (bar) bar.style.transform = '';
      }
    };

    if (!isPlaying || reducedMotion) {
      resetBars();
      return;
    }

    let rafId = 0;
    const levels = new Float32Array(DISPLAY_BAR_COUNT).fill(1);
    const weights = bars.map((value) => 0.72 + 0.28 * value);
    let spectrumAnalyser: AnalyserNode | null = null;
    let spectrum: Uint8Array<ArrayBuffer> | null = null;
    let lastNow = 0;

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      // Keep the loop around 40 fps on high-refresh displays; plenty smooth,
      // and cuts bar style writes and thermal load roughly in half.
      if (now - lastNow < 24) return;
      lastNow = now;

      const anchor = anchorRef.current;
      const elapsed = anchor.at > 0 ? (now - anchor.at) / 1000 : 0;
      const clock = anchor.pos + elapsed;

      let useAnalyser = false;
      const analyser = voiceEngine.getDemoAnalyser();
      if (analyser) {
        if (spectrumAnalyser !== analyser || !spectrum || spectrum.length !== analyser.frequencyBinCount) {
          spectrumAnalyser = analyser;
          spectrum = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(spectrum);
        let peakBin = 0;
        const binLimit = Math.min(spectrum.length, 17);
        for (let b = 1; b < binLimit; b += 1) {
          if (spectrum[b] > peakBin) peakBin = spectrum[b];
        }
        if (peakBin > 12) useAnalyser = true;
      }

      for (let i = 0; i < DISPLAY_BAR_COUNT; i += 1) {
        const weight = weights[i] ?? 0.85;
        let target: number;

        if (useAnalyser && spectrum) {
          const u = i / (DISPLAY_BAR_COUNT - 1);
          const rawBin = 1 + u * 14;
          const lo = Math.floor(rawBin);
          const hi = Math.min(spectrum.length - 1, lo + 1);
          const blend = rawBin - lo;
          const level = ((spectrum[lo] ?? 0) * (1 - blend) + (spectrum[hi] ?? 0) * blend) / 255;
          target = clamp(0.44 + level * 1.18 * weight, 0.3, 1.3);
        } else {
          const carrier = Math.sin(clock * 5.6 + i * 0.48 + Math.sin(clock * 1.4) * 1.6);
          const phrase = 0.5 + 0.5 * Math.sin(clock * 2.1 + i * 0.17);
          const breath = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(clock * 2.8 + 0.7), 1.4);
          const speech = 0.5 + 0.5 * carrier;
          target = clamp(0.52 + (0.34 * speech * breath + 0.24 * phrase + 0.16) * weight * 1.25, 0.28, 1.3);
        }

        const next = (levels[i] ?? 1) + (target - (levels[i] ?? 1)) * 0.24;
        levels[i] = next;
        const bar = barRefs.current[i];
        if (bar) bar.style.transform = `scaleY(${next.toFixed(3)})`;
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resetBars();
    };
  }, [bars, isPlaying, reducedMotion]);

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
    '--p': fraction,
  } as CSSProperties;

  return (
    <div
      ref={trackRef}
      className={`waveform ${dragFraction !== null ? 'is-dragging' : ''} ${isPlaying ? 'is-playing' : ''}`}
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
      <div className="waveform__bars" aria-hidden="true">
        {bars.map((value, i) => {
          const played = fraction > 0.0001 && (i + 0.5) / bars.length <= fraction;
          return (
            <span
              key={i}
              ref={(el) => {
                barRefs.current[i] = el;
              }}
              className={`waveform__bar${played ? ' is-played' : ''}`}
              style={{ height: `${Math.round(clamp(value, 0.08, 1) * 100)}%` }}
            />
          );
        })}
      </div>
      <span className="waveform__playhead" aria-hidden="true">
        <span className="waveform__thumb" />
      </span>
      <span className="sr-only">{`${formatDuration(duration)} ${content.ui.total.toLowerCase()}`}</span>
    </div>
  );
}
