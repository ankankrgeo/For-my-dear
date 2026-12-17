import { useEffect, useState } from 'react';
import { content, type Memory } from '../data/content';
import { EngravedPlate } from './plates/EngravedPlate';

interface MemoryArtworkProps {
  memory: Memory;
  /** Load immediately for first-viewport plates. */
  eager?: boolean;
  /** Decorative duplicate inside the hero stack may opt out of announcing. */
  decorative?: boolean;
  className?: string;
}

export function getMemorySrc(memory: Memory): string {
  if (memory.src) return memory.src;
  if (!memory.file) return '';
  return `${content.media.photosBase}${memory.file}`;
}

/**
 * One frame for both real photos and engraved placeholder plates.
 * The plate is always painted underneath; a real photo fades over it on load.
 * If the image is absent or fails, the plate remains and carries the alt text.
 */
export function MemoryArtwork({ memory, eager = false, decorative = false, className = '' }: MemoryArtworkProps) {
  const src = getMemorySrc(memory);
  const [failed, setFailed] = useState(!src);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(!src);
    setLoaded(false);
  }, [src, memory.id]);

  const a11yProps = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': memory.alt };

  return (
    <div className={`artwork ${loaded ? 'is-loaded' : ''} ${failed ? 'is-plate' : ''} ${className}`} style={{ aspectRatio: memory.aspect }} {...a11yProps}>
      <EngravedPlate memory={memory} />
      {!failed && src ? (
        <img
          className="artwork__photo"
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={eager ? 'high' : 'auto'}
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
      <span className="artwork__ticks" aria-hidden="true" />
    </div>
  );
}
