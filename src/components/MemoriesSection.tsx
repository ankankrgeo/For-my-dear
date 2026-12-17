import { useState, type CSSProperties } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { content, type Memory } from '../data/content';
import { formatLongDate } from '../lib/time';
import { ArrowRightIcon } from './icons';
import { MemoryArtwork } from './MemoryArtwork';
import { MemoryLightbox } from './MemoryLightbox';

interface MemoryCardProps {
  memory: Memory;
  index: number;
  onOpen: () => void;
}

function MemoryCard({ memory, index, onOpen }: MemoryCardProps) {
  const titleId = `memory-title-${memory.id}`;
  const captionId = `memory-caption-${memory.id}`;
  const delay = `${(index % 3) * 70}ms`;

  return (
    <article
      className={`memory memory--${memory.shape}`}
      data-reveal
      style={{ '--reveal-delay': delay } as CSSProperties}
    >
      <div className="memory__media">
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
          onClick={onOpen}
          aria-label={`${content.ui.memoryOpenPrefix} ${memory.title}`}
          aria-describedby={captionId}
          data-sound="touch"
        />
      </div>

      <div className="memory__body">
        <p className="memory__stamp">
          <time dateTime={memory.date}>{formatLongDate(memory.date)}</time>
          {memory.chapter ? <span className="memory__chapter">{memory.chapter}</span> : null}
        </p>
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

export function MemoriesSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const items = content.memories.items;

  const openMemory = (index: number) => {
    // The card click supplies the tactile tick + haptic; opening adds the warm chime.
    soundEngine.play('open');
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

        <div className="memory-grid">
          {items.map((memory, index) => (
            <MemoryCard key={memory.id} memory={memory} index={index} onOpen={() => openMemory(index)} />
          ))}
        </div>
      </div>

      {openIndex !== null ? (
        <MemoryLightbox
          items={items}
          index={openIndex}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
        />
      ) : null}
    </section>
  );
}
