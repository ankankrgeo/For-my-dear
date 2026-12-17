import { content, type Memory } from '../data/content';
import { CountdownLedger } from './CountdownLedger';
import { FeaturePlate } from './FeaturePlate';

interface ThresholdViewProps {
  featuredMemory: Memory;
  remainingMs: number;
  past: boolean;
  onOpenNow?: () => void;
}

/**
 * Sealed state: the same editorial cover as the opened hero, but the body
 * carries the midnight ledger. One memory still peeks out so the threshold is
 * never a bare clock.
 */
export function ThresholdView({ featuredMemory, remainingMs, past, onOpenNow }: ThresholdViewProps) {
  return (
    <section className="hero hero--threshold" aria-labelledby="threshold-title" data-sound-section>
      <div className="hero__inner">
        <h1 id="threshold-title" className="hero__title">
          {content.hero.titleLines.map((line) => (
            <span className="hero__title-line" key={line}>
              {line}
            </span>
          ))}
          <span className="hero__title-line hero__title-line--name">
            <em>{content.hero.titleEmphasis}</em>
            <svg className="hero__swoosh" viewBox="0 0 260 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M4 11 C 52 2, 112 18, 172 8 C 204 3, 230 6, 256 11" />
              <path d="M30 17 C 80 10, 138 21, 210 13" />
            </svg>
          </span>
        </h1>

        <div className="hero__stack">
          <FeaturePlate memory={featuredMemory} note={content.hero.plateNote} eager />
        </div>

        <div className="hero__body hero__body--threshold">
          <p className="hero__lede hero__lede--threshold">{content.hero.thresholdLede}</p>
          <CountdownLedger remainingMs={remainingMs} past={past} onOpenNow={onOpenNow} />
        </div>
      </div>
    </section>
  );
}
