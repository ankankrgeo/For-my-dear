import { content } from '../data/content';
import { pad2, splitRemaining } from '../lib/time';

interface CountdownLedgerProps {
  remainingMs: number;
  past: boolean;
  onOpenNow?: () => void;
}

const PART_ORDER = ['days', 'hours', 'minutes', 'seconds'] as const;

/**
 * The threshold ledger: four editorial cells with large display numerals and
 * mono labels. Accessible name carries the full remaining time; visual cells
 * are hidden from the tree so the ticking never becomes noisy announcements.
 */
export function CountdownLedger({ remainingMs, past, onOpenNow }: CountdownLedgerProps) {
  const parts = splitRemaining(past ? 0 : remainingMs);
  const spoken = past
    ? content.threshold.pastLine
    : `${parts.days} days, ${parts.hours} hours, ${parts.minutes} minutes, ${parts.seconds} seconds until midnight.`;

  return (
    <div className="countdown">
      <div className="countdown__head">
        <p className="countdown__title">{content.threshold.countdownTitle}</p>
        <span className={`countdown__chip ${past ? 'is-past' : ''}`}>{past ? '00:00' : content.threshold.sealedChip}</span>
      </div>

      <div className="countdown__ledger" role="timer" aria-label={spoken}>
        {PART_ORDER.map((part, index) => (
          <div className="countdown__cell" key={part} aria-hidden="true">
            <span className="countdown__value">{pad2(parts[part])}</span>
            <span className="countdown__label">{content.threshold.partLabels[part]}</span>
            {index < PART_ORDER.length - 1 ? <span className="countdown__divider" /> : null}
          </div>
        ))}
      </div>

      {past ? (
        <div className="countdown__past">
          <p className="countdown__note">{content.threshold.pastLine}</p>
          {onOpenNow ? (
            <button type="button" className="btn btn--wax countdown__open" onClick={onOpenNow}>
              <span>{content.threshold.pastCta}</span>
            </button>
          ) : null}
        </div>
      ) : (
        <p className="countdown__note">{content.threshold.countdownNote}</p>
      )}
    </div>
  );
}
