import { content, type Memory } from '../data/content';
import { ArrowDownIcon } from './icons';
import { FeaturePlate } from './FeaturePlate';

interface HeroProps {
  featuredMemory: Memory;
  /** Replays the authored arrival after the midnight curtain lifts. */
  celebrating?: boolean;
}

export function Hero({ featuredMemory, celebrating = false }: HeroProps) {
  return (
    <section className={`hero ${celebrating ? 'is-celebrating' : ''}`} aria-labelledby="hero-title" data-sound-section>
      <div className="hero__inner">
        <h1 id="hero-title" className="hero__title">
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

        <div className="hero__body">
          <p className="hero__lede">{content.hero.lede}</p>

          <div className="hero__actions">
            <a href="#memories" className="btn btn--wax hero__cta">
              <span>{content.hero.cta}</span>
              <ArrowDownIcon size={18} />
            </a>
            <span className="hero__cta-hint">{content.hero.ctaHint}</span>
          </div>

          <div className="hero__stamp">
            <span className="hero__stamp-date">{content.hero.dateStamp}</span>
            <span className="hero__stamp-rule" aria-hidden="true" />
            <span className="hero__stamp-place">{content.hero.placeStamp}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
