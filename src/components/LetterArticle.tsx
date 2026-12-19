import type { RefObject } from 'react';
import { content } from '../data/content';
import { StarMarkIcon } from './icons';

interface LetterArticleProps {
  articleRef: RefObject<HTMLElement | null>;
  onTuckAway: () => void;
}

/**
 * The opened letter: bookish Petrona at a 62ch measure, generous leading,
 * a wax-red drop cap, handwritten signature and a quiet postscript. Focus is
 * moved here when it appears so keyboard and screen-reader users land inside it.
 */
export function LetterArticle({ articleRef, onTuckAway }: LetterArticleProps) {
  const { letter } = content;
  const fromInitial = content.people.from.slice(0, 1);
  const toInitial = content.people.to.slice(0, 1);

  return (
    <article ref={articleRef} className="letter theme-paper" tabIndex={-1} aria-labelledby="letter-salutation">
      <span className="letter__fold" aria-hidden="true" />
      <span className="letter__border" aria-hidden="true" />
      <span className="letter__crease letter__crease--one" aria-hidden="true" />
      <span className="letter__crease letter__crease--two" aria-hidden="true" />

      <header className="letter__top">
        <span className="letter__stamp">{letter.letterStamp}</span>
        <span className="letter__mono" aria-hidden="true">
          {fromInitial} <span>·</span> {toInitial}
        </span>
      </header>
      <span className="letter__rule" aria-hidden="true" />

      <h3 id="letter-salutation" className="letter__salutation">
        <span className="letter__salutation-mask">
          <span className="letter__salutation-inner">{letter.salutation}</span>
        </span>
      </h3>

      <div className="letter__body">
        {letter.paragraphs.map((paragraph, index) => (
          <p key={index} className={`letter__para ${index === 0 ? 'letter__para--first' : ''}`}>
            {paragraph}
          </p>
        ))}
      </div>

      <div className="letter__signoff">
        <p className="letter__closing">{letter.closing}</p>
        <p className="letter__signature">{letter.signature}</p>
      </div>

      <p className="letter__postscript">{letter.postscript}</p>

      <footer className="letter__foot">
        <span className="letter__foot-mark" aria-hidden="true">
          <StarMarkIcon size={13} />
          <span>{letter.footMark}</span>
        </span>
        <button type="button" className="letter__tuck" onClick={onTuckAway} data-sound="none">
          <span>{letter.tuckAway}</span>
        </button>
      </footer>
    </article>
  );
}
