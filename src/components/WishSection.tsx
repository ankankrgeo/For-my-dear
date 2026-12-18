import { useEffect, useRef, useState, type FormEvent } from 'react';
import { haptic, soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useReducedMotion } from '../hooks/useReducedMotion';
import {
  WISH_MAX_LENGTH,
  clearStoredWish,
  isStorageAvailable,
  readStoredWish,
  writeStoredWish,
  type StoredWish,
} from '../lib/storage';
import { formatLocalStamp } from '../lib/time';
import { HeartSealIcon, PenIcon, StarMarkIcon, TrashIcon } from './icons';

type WishPhase = 'composing' | 'sealing' | 'sealed';

export function WishSection() {
  const [initial] = useState<StoredWish | null>(() => readStoredWish());
  const [wish, setWish] = useState<StoredWish | null>(initial);
  const [draft, setDraft] = useState(initial?.text ?? '');
  const [phase, setPhase] = useState<WishPhase>(initial ? 'sealed' : 'composing');
  const [storageOk, setStorageOk] = useState<boolean>(() => isStorageAvailable());
  const [status, setStatus] = useState('');
  const reducedMotion = useReducedMotion();
  const sealTimer = useRef(0);
  const focusFrame = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(sealTimer.current);
      if (focusFrame.current) window.cancelAnimationFrame(focusFrame.current);
    };
  }, []);

  const focusInput = () => {
    if (focusFrame.current) window.cancelAnimationFrame(focusFrame.current);
    try {
      focusFrame.current = window.requestAnimationFrame(() => {
        focusFrame.current = 0;
        if (!mounted.current) return;
        inputRef.current?.focus({ preventScroll: true });
      });
    } catch {
      inputRef.current?.focus({ preventScroll: true });
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || phase === 'sealing') return;
    soundEngine.play('tap');
    haptic(5);
    setStatus('');
    setPhase('sealing');
    window.clearTimeout(sealTimer.current);
    sealTimer.current = window.setTimeout(
      () => {
        if (!mounted.current) return;
        const stored: StoredWish = { text, sealedAt: new Date().toISOString() };
        const saved = writeStoredWish(stored);
        setStorageOk(saved);
        setWish(stored);
        setDraft(text);
        setPhase('sealed');
        setStatus(saved ? content.wish.confirmation : content.wish.storageWarning);
        soundEngine.play('celebrate');
        haptic([12, 28, 14]);
      },
      reducedMotion ? 60 : 560,
    );
  };

  const handleRewrite = () => {
    window.clearTimeout(sealTimer.current);
    setDraft(wish?.text ?? '');
    setPhase('composing');
    setStatus('');
    focusInput();
  };

  const handleClear = () => {
    window.clearTimeout(sealTimer.current);
    clearStoredWish();
    setWish(null);
    setDraft('');
    setPhase('composing');
    setStatus(content.ui.wishCleared);
    focusInput();
  };

  const { wish: copy } = content;
  const trimmedLength = draft.trim().length;
  const remaining = WISH_MAX_LENGTH - draft.length;

  return (
    <section id="wish" className="wish theme-paper" aria-labelledby="wish-title" tabIndex={-1} data-sound-section>
      <span className="wish__ghost-year" aria-hidden="true">
        {content.people.year}
      </span>
      <div className="container wish__inner">
        <div className="wish__copy" data-reveal>
          <h2 id="wish-title" className="section-title wish__title">
            <span>{copy.titleLead}</span> <em>{copy.titleAccent}</em>
          </h2>
          <p className="wish__intro">{copy.intro}</p>
          <p className="wish__mark" aria-hidden="true">
            <StarMarkIcon size={14} />
            <span>{content.hero.dateStamp}</span>
            <span className="wish__mark-rule" />
          </p>
        </div>

        <div
          className={`wish-card ${phase === 'sealed' ? 'is-sealed' : phase === 'sealing' ? 'is-sealing' : 'is-composing'}`}
          data-reveal
        >
          {phase !== 'sealed' ? (
            <form className="wish-card__form" onSubmit={handleSubmit} noValidate>
              <header className="wish-card__top">
                <span className="wish-card__stamp">{content.hero.dateStamp}</span>
                <span className="wish-card__seal-mini" aria-hidden="true">
                  <span>{content.people.from.slice(0, 1)}</span>
                </span>
              </header>

              <label htmlFor="wish-input" className="wish-card__label">
                {copy.label}
              </label>
              <textarea
                ref={inputRef}
                id="wish-input"
                className="wish-card__input"
                value={draft}
                onChange={(event) => setDraft(event.target.value.slice(0, WISH_MAX_LENGTH))}
                maxLength={WISH_MAX_LENGTH}
                rows={4}
                placeholder={copy.placeholder}
                aria-describedby="wish-help"
                spellCheck="true"
                autoComplete="off"
                disabled={phase === 'sealing'}
              />

              <div className="wish-card__meta">
                <p id="wish-help" className={`wish-card__help ${storageOk ? '' : 'is-warning'}`}>
                  {storageOk ? copy.helper : copy.storageWarning}
                </p>
                <span className="wish-card__count" aria-hidden="true">
                  {remaining} {content.ui.charactersLeft}
                </span>
              </div>

              <div className="wish-card__actions">
                <button
                  type="submit"
                  className="btn btn--wax wish-card__submit"
                  disabled={trimmedLength === 0 || phase === 'sealing'}
                  data-sound="none"
                >
                  <HeartSealIcon size={18} />
                  <span>{phase === 'sealing' ? copy.sealing : copy.action}</span>
                </button>
                {trimmedLength === 0 ? <span className="wish-card__empty">{copy.emptyHint}</span> : null}
              </div>
            </form>
          ) : (
            <div className="wish-card__sealed" role="group" aria-labelledby="wish-sealed-prompt">
              <header className="wish-card__top wish-card__top--sealed">
                <p className="wish-card__stamp">
                  <span>{copy.sealedLabel}</span>
                  <span className="wish-card__stamp-dot" aria-hidden="true" />
                  <span>{storageOk ? content.ui.wishSaved : copy.sessionOnly}</span>
                </p>
                <span className="wish-card__seal-big" aria-hidden="true">
                  <span className="wish-card__seal-big-ring" />
                  <span className="wish-card__seal-big-text">{content.people.to.slice(0, 1)}</span>
                </span>
              </header>

              <p id="wish-sealed-prompt" className="wish-card__sealed-prompt">
                {copy.prompt}
              </p>
              <blockquote className="wish-card__wish">{wish?.text}</blockquote>

              <p className="wish-card__sealed-meta">
                {copy.sealedOn}{' '}
                <time dateTime={wish?.sealedAt}>{wish ? formatLocalStamp(wish.sealedAt) : ''}</time>
              </p>
              <p className="wish-card__sealed-note">{storageOk ? copy.sealedNote : copy.storageWarning}</p>

              <div className="wish-card__sealed-actions">
                <button type="button" className="btn btn--ghost-paper" onClick={handleRewrite}>
                  <PenIcon size={17} />
                  <span>{copy.rewrite}</span>
                </button>
                <button type="button" className="btn btn--text-paper" onClick={handleClear}>
                  <TrashIcon size={17} />
                  <span>{copy.clear}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
}
