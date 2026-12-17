import { content, type Memory } from '../data/content';
import { formatLongDate } from '../lib/time';
import { MemoryArtwork } from './MemoryArtwork';
import { StarMarkIcon } from './icons';

interface FeaturePlateProps {
  memory: Memory;
  note: string;
  eager?: boolean;
}

/**
 * The tipped-in memory print that leads the first viewport in both states:
 * a cream print with a handwritten caption, wax seal and a darker backing card.
 */
export function FeaturePlate({ memory, note, eager = true }: FeaturePlateProps) {
  const fromInitial = content.people.from.slice(0, 1);
  const toInitial = content.people.to.slice(0, 1);

  return (
    <div className="feature-plate">
      <div className="feature-plate__back" aria-hidden="true">
        <span className="feature-plate__back-year">{content.memories.yearMark}</span>
        <StarMarkIcon size={18} className="feature-plate__back-star" />
        <span className="feature-plate__back-rule" />
        <span className="feature-plate__back-caption">{content.hero.plateBackLine}</span>
      </div>

      <figure className="feature-plate__print">
        <span className="feature-plate__tape" aria-hidden="true" />
        <div className="feature-plate__frame">
          <MemoryArtwork memory={memory} eager={eager} />
        </div>
        <figcaption className="feature-plate__caption">
          <span className="feature-plate__note">{note}</span>
          <span className="feature-plate__date">{formatLongDate(memory.date)}</span>
        </figcaption>
      </figure>

      <span className="feature-plate__seal" aria-hidden="true">
        <span className="feature-plate__seal-ring" />
        <span className="feature-plate__seal-text">
          {fromInitial} · {toInitial}
        </span>
      </span>
    </div>
  );
}
