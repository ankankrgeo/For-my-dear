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
const REST_BARS = Array.from({ length: DISPLAY_BAR_COUNT }, (_, i) => 0.35 + 0.3 * Math.abs(Math.sin(i * 0.52)));

/** Live speech-band analysis: 85 Hz vocal fundamentals → 4.2 kHz air. */
const SPEECH_LOW_HZ = 85;
const SPEECH_HIGH_HZ = 4200;
const FLOOR_SCALE = 0.14;
const ATTACK = 0.38;
const RELEASE = 0.14;
const FRAME_MS = 1000 / 60;

// Symmetric log-frequency layout: the centre bars listen to bass fundamentals,
// the outer pairs climb through vocal body to airy consonant harmonics, so the
// whole waveform lights up instead of bunching on the left three bars.
const BAND_POSITIONS = new Float32Array(DISPLAY_BAR_COUNT);
const BAND_EDGES = new Float32Array(DISPLAY_BAR_COUNT);
{
  const half = (DISPLAY_BAR_COUNT - 1) / 2;
  const ratio = SPEECH_HIGH_HZ / SPEECH_LOW_HZ;
  for (let i = 0; i < DISPLAY_BAR_COUNT; i += 1) {
    const edge = Math.abs(i - half) / half;
    BAND_EDGES[i] = edge;
    BAND_POSITIONS[i] = SPEECH_LOW_HZ * Math.pow(ratio, edge);
  }
}

/** Resample the engine's 52 decoded/fallback peaks into 28 balanced bars. */
function resamplePeaks(peaks: number[], count: number): number[] {
  if (peaks.length === 0) return REST_BARS;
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
 * While playing, one rAF loop drives all 28 bars directly through DOM refs
 * (zero React re-renders) with transform: scaleY(). The engine exposes a live
 * AnalyserNode for real recordings (and the synthesized demo bus); its bytes
 * are mapped across 85 Hz–4.2 kHz on a symmetric logarithmic curve and shaped
 * with asymmetric attack/release smoothing. A live analyser is always the sole
 * driver; the harmonic fallback cadence runs only when no analyser is attached.
 * The loop exists only while this card is playing and is cancelled on pause,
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
    const levels = new Float32Array(DISPLAY_BAR_COUNT).fill(FLOOR_SCALE);
    const weights = bars.map((value) => 0.78 + 0.22 * value);
    const bandBins = new Float32Array(DISPLAY_BAR_COUNT);
    let spectrumAnalyser: AnalyserNode | null = null;
    let spectrum: Uint8Array<ArrayBuffer> | null = null;
    let lastNow = 0;

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);

      // The attached analyser (real file or demo bus) is the sole live driver.
      const analyser = voiceEngine.getAnalyser();
      let live = false;
      if (analyser) {
        const binCount = analyser.frequencyBinCount;
        if (spectrumAnalyser !== analyser || !spectrum || spectrum.length !== binCount) {
          spectrumAnalyser = analyser;
          spectrum = new Uint8Array(binCount);
          const binHz = analyser.context.sampleRate / analyser.fftSize || 1;
          const maxBin = Math.max(0, binCount - 1);
          for (let i = 0; i < DISPLAY_BAR_COUNT; i += 1) {
            bandBins[i] = Math.min(maxBin, (BAND_POSITIONS[i] ?? SPEECH_LOW_HZ) / binHz);
          }
        }
        analyser.getByteFrequencyData(spectrum);
        live = true;
      }

      const anchor = anchorRef.current;
      const elapsed = anchor.at > 0 ? (now - anchor.at) / 1000 : 0;
      const clock = anchor.pos + elapsed;
      // Normalise smoothing to real frame time so 120 Hz feels like 60 Hz.
      const dt = lastNow > 0 ? Math.min(64, Math.max(8, now - lastNow)) : FRAME_MS;
      lastNow = now;
      const attackK = 1 - Math.pow(1 - ATTACK, dt / FRAME_MS);
      const releaseK = 1 - Math.pow(1 - RELEASE, dt / FRAME_MS);
      const bins = spectrum ? spectrum.length : 0;

      for (let i = 0; i < DISPLAY_BAR_COUNT; i += 1) {
        const weight = weights[i] ?? 0.86;
        let target: number;

        if (live && spectrum && bins > 0) {
          const binPos = bandBins[i] ?? 0;
          const lo = Math.floor(binPos);
          const hi = Math.min(bins - 1, lo + 1);
          const blend = binPos - lo;
          const magnitude = (spectrum[lo] ?? 0) * (1 - blend) + (spectrum[hi] ?? 0) * blend;
          const normalised = clamp((magnitude - 6) / 190, 0, 1);
          const shaped = Math.pow(normalised, 0.85) * (0.94 + 0.1 * (BAND_EDGES[i] ?? 0));
          target = clamp(FLOOR_SCALE + shaped * 1.16 * weight, FLOOR_SCALE, 1.32);
        } else {
          // Gentle fallback cadence only when no analyser is attached.
          const carrier = Math.sin(clock * 5.6 + i * 0.48 + Math.sin(clock * 1.4) * 1.6);
          const phrase = 0.5 + 0.5 * Math.sin(clock * 2.1 + i * 0.17);
          const breath = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(clock * 2.8 + 0.7), 1.4);
          const speech = 0.5 + 0.5 * carrier;
          target = clamp(
            FLOOR_SCALE + (0.24 + 0.48 * speech * breath + 0.22 * phrase) * weight,
            FLOOR_SCALE,
            1.24,
          );
        }

        const current = levels[i] ?? FLOOR_SCALE;
        const easing = target > current ? attackK : releaseK;
        const next = current + (target - current) * easing;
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
