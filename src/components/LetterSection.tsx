import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic, soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { HeartSealIcon } from './icons';
import { LetterArticle } from './LetterArticle';

type LetterPhase = 'closed' | 'opening' | 'opened';

/**
 * Sealed letter with a tactile wax-and-envelope reveal. The envelope is a
 * real button; breaking the seal flips the flap, slides the paper out, then
 * swaps the scene for the typeset letter. "Tuck it back" reverses the state.
 */
export function LetterSection() {
  const [phase, setPhase] = useState<LetterPhase>('closed');
  const reducedMotion = useReducedMotion();
  const openTimer = useRef(0);
  const articleRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const hadOpened = useRef(false);

  const clearOpenTimer = useCallback(() => window.clearTimeout(openTimer.current), []);

  useEffect(() => clearOpenTimer, [clearOpenTimer]);

  const openLetter = () => {
    if (phase !== 'closed') return;
    soundEngine.play('open');
    haptic(6);
    setPhase('opening');
    clearOpenTimer();
    openTimer.current = window.setTimeout(
      () => {
        setPhase('opened');
      },
      reducedMotion ? 40 : 720,
    );
  };

  const tuckAway = () => {
    clearOpenTimer();
    soundEngine.play('close');
    haptic(5);
    setPhase('closed');
  };

  // Once the letter has appeared, bring it into view and move focus into it.
  useEffect(() => {
    if (phase !== 'opened') return;
    hadOpened.current = true;
    const article = articleRef.current;
    if (!article) return;
    article.focus({ preventScroll: true });
    article.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }, [phase, reducedMotion]);

  // When tucked away, return focus to the envelope so the next step is obvious.
  useEffect(() => {
    if (phase === 'closed' && hadOpened.current) {
      hadOpened.current = false;
      const trigger = triggerRef.current;
      if (trigger) {
        trigger.focus({ preventScroll: true });
        trigger.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
      }
    }
  }, [phase, reducedMotion]);

  const { letter } = content;
  const sealMonogram = `${content.people.from.slice(0, 1)} · ${content.people.to.slice(0, 1)}`;

  return (
    <section id="letter" className="letter-section" aria-labelledby="letter-title" tabIndex={-1} data-sound-section>
      <div className="container letter-section__inner">
        <header className="letter-section__header" data-reveal>
          <h2 id="letter-title" className="section-title letter-section__title">
            <span>{letter.titleLead}</span> <em>{letter.titleAccent}</em>
          </h2>
          <p className="letter-section__intro">{letter.intro}</p>
        </header>

        <div className="letter-section__stage">
          {phase !== 'opened' ? (
            <div className={`envelope-scene ${phase === 'opening' ? 'is-opening' : ''}`} data-reveal>
              <button
                ref={triggerRef}
                type="button"
                className="envelope-trigger"
                onClick={openLetter}
                disabled={phase === 'opening'}
                aria-label={phase === 'opening' ? letter.envelopeOpening : letter.envelopeAction}
                data-sound="none"
              >
                <span className="envelope" aria-hidden="true">
                  <span className="envelope__back" />
                  <span className="envelope__peek">
                    <span className="envelope__peek-line" />
                    <span className="envelope__peek-line" />
                    <span className="envelope__peek-line envelope__peek-line--short" />
                  </span>
                  <span className="envelope__front" />
                  <span className="envelope__lines">
                    <svg viewBox="0 0 460 302" preserveAspectRatio="none" focusable="false">
                      <path d="M2 56 L230 190 L458 56" />
                      <path d="M2 294 L168 176 M458 294 L292 176" />
                    </svg>
                  </span>
                  <span className="envelope__flap" />
                  <span className="envelope__to">{letter.envelopeTo}</span>
                  <span className="envelope__from">{letter.envelopeFrom}</span>
                  <span className="envelope__seal">
                    <span className="envelope__seal-half envelope__seal-half--left">
                      <span className="envelope__seal-inner">
                        <span className="envelope__seal-ring" />
                        <span className="envelope__seal-text">{sealMonogram}</span>
                      </span>
                    </span>
                    <span className="envelope__seal-half envelope__seal-half--right">
                      <span className="envelope__seal-inner">
                        <span className="envelope__seal-ring" />
                        <span className="envelope__seal-text">{sealMonogram}</span>
                      </span>
                    </span>
                  </span>
                </span>

                <span className="envelope-trigger__cta">
                  <HeartSealIcon size={18} />
                  <span>{phase === 'opening' ? letter.envelopeOpening : letter.envelopeAction}</span>
                </span>
              </button>
              <p className="envelope-scene__hint">{letter.envelopeHint}</p>
            </div>
          ) : (
            <LetterArticle articleRef={articleRef} onTuckAway={tuckAway} />
          )}
        </div>
      </div>
    </section>
  );
}
