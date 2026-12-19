import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type RefObject } from 'react';
import { content, type Memory } from '../data/content';
import { formatLongDate } from '../lib/time';
import { ErrorBoundary } from './ErrorBoundary';
import { ArrowRightIcon } from './icons';
import { MemoryArtwork } from './MemoryArtwork';
import { MemoryLightbox, type OriginRect } from './MemoryLightbox';

const FALLBACK_AMBIENT: [string, string] = ['#572c28', '#654327'];

interface MemoryCardProps {
  memory: Memory;
  index: number;
  active: boolean;
  onOpen: (origin: OriginRect | null) => void;
}

function MemoryCard({ memory, index, active, onOpen }: MemoryCardProps) {
  const titleId = `memory-title-${memory.id}`;
  const captionId = `memory-caption-${memory.id}`;
  const delay = `${(index % 3) * 70}ms`;
  const hasStamp = Boolean(memory.date || memory.chapter);
  const ambient = memory.ambientColors ?? FALLBACK_AMBIENT;

  const handleOpen = (event: MouseEvent<HTMLButtonElement>) => {
    // Keyboard / programmatic activation uses the gentle centered lift fallback.
    if (event.detail === 0) {
      onOpen(null);
      return;
    }
    const mat = event.currentTarget.closest('.memory')?.querySelector<HTMLElement>('.memory__mat');
    if (!mat) {
      onOpen(null);
      return;
    }
    const rect = mat.getBoundingClientRect();
    onOpen(
      rect.width > 0 && rect.height > 0
        ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
        : null,
    );
  };

  return (
    <article
      className={`memory memory--${memory.shape}${active ? ' is-active' : ''}`}
      data-reveal
      style={
        {
          '--reveal-delay': delay,
          '--amb-1': ambient[0],
          '--amb-2': ambient[1],
        } as CSSProperties
      }
    >
      <div className="memory__media">
        <span className="memory__aura" aria-hidden="true" />
        <div className="memory__mat">
          <MemoryArtwork memory={memory} />
          <span className="memory__view" aria-hidden="true">
            {content.ui.memoryOpenShort} <ArrowRightIcon size={16} />
          </span>
        </div>
        {/* The hit area is its own overlay so the button's accessible name is
            never tangled up with the plate's decorative stamp text. */}
        <button
          type="button"
          className="memory__open"
          onClick={handleOpen}
          aria-label={`${content.ui.memoryOpenPrefix} ${memory.title}`}
          aria-describedby={captionId}
          data-sound="touch"
        />
      </div>

      <div className="memory__body">
        {hasStamp ? (
          <p className="memory__stamp">
            {memory.date ? <time dateTime={memory.date}>{formatLongDate(memory.date)}</time> : null}
            {memory.chapter ? (
              <span className={`memory__chapter${memory.date ? '' : ' memory__chapter--solo'}`}>
                {memory.chapter}
              </span>
            ) : null}
          </p>
        ) : null}
        <h3 className="memory__title" id={titleId}>
          {memory.title}
        </h3>
        <p className="memory__caption" id={captionId}>
          {memory.caption}
        </p>
        {memory.marginNote ? <p className="memory__note">{memory.marginNote}</p> : null}
      </div>
    </article>
  );
}

/**
 * Tracks which memory card is most prominent in the viewport with a
 * rAF-throttled scroll/resize pass. Returns the active card index.
 */
function useActiveMemoryIndex(count: number, gridRef: RefObject<HTMLDivElement | null>): number {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || count <= 0) return;

    let frame = 0;

    const measure = () => {
      frame = 0;
      const cards = grid.querySelectorAll<HTMLElement>('.memory');
      const viewportH = window.innerHeight || 1;
      let bestIndex = -1;
      let bestScore = -1;

      cards.forEach((card, index) => {
        const rect = card.getBoundingClientRect();
        const visible = Math.min(rect.bottom, viewportH) - Math.max(rect.top, 0);
        if (visible <= 0) return;
        const center = (rect.top + rect.bottom) / 2;
        const centerWeight = Math.max(0, 1 - Math.abs(center - viewportH * 0.5) / (viewportH * 0.75));
        const visibleRatio = visible / Math.min(rect.height || viewportH, viewportH);
        const score = visibleRatio * (0.55 + 0.45 * centerWeight);
        if (score > bestScore) {
          bestScore = score;
          bestIndex = index;
        }
      });

      if (bestIndex >= 0) {
        setActiveIndex((prev) => (prev === bestIndex ? prev : bestIndex));
      }
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };

    // Scroll/resize keeps the active card synced; IntersectionObserver also
    // nudges a re-measure whenever cards enter/leave mobile viewports.
    let observer: IntersectionObserver | null = null;
    try {
      if (typeof IntersectionObserver !== 'undefined') {
        observer = new IntersectionObserver(schedule, {
          rootMargin: '-15% 0px -15% 0px',
          threshold: [0, 0.25, 0.5, 0.75, 1],
        });
        grid.querySelectorAll<HTMLElement>('.memory').forEach((card) => observer?.observe(card));
      }
    } catch {
      observer = null;
    }

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [count, gridRef]);

  return activeIndex;
}

export function MemoriesSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [originRect, setOriginRect] = useState<OriginRect | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const items = content.memories.items;
  const activeIndex = useActiveMemoryIndex(items.length, gridRef);
  const safeActive = Math.min(activeIndex, Math.max(0, items.length - 1));

  const openMemory = (index: number, origin: OriginRect | null) => {
    // The card click supplies the tactile tick + haptic; the lightbox mount
    // plays its own whisper-soft print-lift note.
    setOriginRect(origin);
    setOpenIndex(index);
  };

  return (
    <section
      id="memories"
      className="memories theme-paper"
      aria-labelledby="memories-title"
      tabIndex={-1}
      data-sound-section
    >
      <div className="container memories__inner">
        <header className="memories__header" data-reveal>
          <h2 id="memories-title" className="section-title memories__title">
            <span>{content.memories.titleLead}</span> <em>{content.memories.titleAccent}</em>
          </h2>
          <p className="memories__intro">{content.memories.intro}</p>
        </header>

        <p className="memories__scribble" aria-hidden="true" data-reveal>
          <span>{content.memories.marginNote}</span>
          <svg viewBox="0 0 96 42" preserveAspectRatio="none" focusable="false">
            <path d="M4 8 C 28 24, 54 30, 86 22" />
            <path d="M72 12 C 78 18, 84 22, 90 24 C 82 27, 76 31, 70 37" />
          </svg>
        </p>

        <div className="memory-grid" ref={gridRef}>
          {items.map((memory, index) => (
            <MemoryCard
              key={memory.id}
              memory={memory}
              index={index}
              active={index === safeActive}
              onOpen={(origin) => openMemory(index, origin)}
            />
          ))}
        </div>
      </div>

      {openIndex !== null ? (
        <ErrorBoundary scope="lightbox">
          <MemoryLightbox
            items={items}
            index={openIndex}
            originRect={originRect}
            onIndexChange={setOpenIndex}
            onClose={() => {
              setOpenIndex(null);
              setOriginRect(null);
            }}
          />
        </ErrorBoundary>
      ) : null}
    </section>
  );
}
