import type { Memory } from '../data/content';
import { PHOTO_FALLBACK_HOLD_MS, useResilientImage } from '../hooks/useResilientImage';
import { resolvePhotoSrc } from '../lib/imagePreloader';
import { EngravedPlate } from './plates/EngravedPlate';

interface MemoryArtworkProps {
  memory: Memory;
  /** Load immediately for first-viewport plates. */
  eager?: boolean;
  /** Decorative duplicate inside the hero stack may opt out of announcing. */
  decorative?: boolean;
  className?: string;
  /** Minimum engraved-plate hold before the real photo shows (lightbox uses 0). */
  holdFallbackMs?: number;
}

interface MemoryArtworkFrameProps extends MemoryArtworkProps {
  src: string;
  holdFallbackMs: number;
}

export function getMemorySrc(memory: Memory): string {
  return resolvePhotoSrc(memory);
}

function MemoryArtworkFrame({
  memory,
  src,
  eager = false,
  decorative = false,
  className = '',
  holdFallbackMs,
}: MemoryArtworkFrameProps) {
  const { imgRef, frameRef, currentSrc, attempt, loaded, failed, onLoad, onError } = useResilientImage(
    src,
    holdFallbackMs,
  );

  const a11yProps = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': memory.alt };

  return (
    <div
      ref={frameRef}
      className={`artwork ${loaded ? 'is-loaded' : ''} ${failed ? 'is-plate' : ''} ${className}`}
      style={{ aspectRatio: memory.aspect }}
      {...a11yProps}
    >
      <EngravedPlate memory={memory} />
      {!failed && currentSrc ? (
        <img
          key={attempt}
          ref={imgRef}
          className="artwork__photo"
          src={currentSrc}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={eager ? 'high' : 'auto'}
          draggable={false}
          onLoad={onLoad}
          onError={onError}
        />
      ) : null}
      <span className="artwork__ticks" aria-hidden="true" />
    </div>
  );
}

/**
 * One frame for both real photos and engraved placeholder plates.
 * The plate is always painted underneath; a real photo fades over it on load
 * (after a 500ms minimum hold when the plate was actually visible).
 * Cached and transiently failed photos are handled in useResilientImage.
 */
export function MemoryArtwork({
  memory,
  eager = false,
  decorative = false,
  className = '',
  holdFallbackMs = PHOTO_FALLBACK_HOLD_MS,
}: MemoryArtworkProps) {
  const src = getMemorySrc(memory);
  return (
    <MemoryArtworkFrame
      key={`${memory.id}:${src}`}
      memory={memory}
      src={src}
      eager={eager}
      decorative={decorative}
      className={className}
      holdFallbackMs={holdFallbackMs}
    />
  );
}
