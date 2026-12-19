import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import { bgmEngine } from '../audio/bgmEngine';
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

type WishPhase = 'composing' | 'launching' | 'sealed';

/** 3-act launch: ignition 0–0.85s, ascent 0.72–2.77s, star lock ~2.42–3.2s. */
const LAUNCH_TOTAL_MS = 3200;
const LAUNCH_REDUCED_MS = 350;
const LAUNCH_FAILSAFE_MS = 4200;
const WISH_BGM_RELEASE_MS = 2460;

const WISH_ARCHIVE_STAMP = 'KEPT FOR 2027 · 01 · 01 · 2027';
const WISH_ACTION_LAUNCH = 'Light & release into 2027';
const WISH_ACTION_LAUNCHING = 'Lighting the lantern…';
const WISH_REPLAY_LABEL = 'Release again';
const WISH_EDIT_LABEL = 'Edit wish';

interface WishEmber {
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  size: number;
  delay: number;
  dur: number;
  peak: number;
}

/** 16 pure-CSS warm golden embers trailing the ascent; unmounted on completion. */
const WISH_EMBERS: readonly WishEmber[] = [
  { ox: -8, oy: 0, dx: -24, dy: -318, size: 4, delay: 760, dur: 1680, peak: 0.85 },
  { ox: 10, oy: 12, dx: 22, dy: -296, size: 3, delay: 820, dur: 1560, peak: 0.78 },
  { ox: -18, oy: 24, dx: -42, dy: -270, size: 3, delay: 880, dur: 1600, peak: 0.72 },
  { ox: 16, oy: 4, dx: 36, dy: -330, size: 4, delay: 930, dur: 1720, peak: 0.82 },
  { ox: 0, oy: 34, dx: -8, dy: -250, size: 2, delay: 980, dur: 1480, peak: 0.68 },
  { ox: -22, oy: 14, dx: -48, dy: -284, size: 3, delay: 1030, dur: 1620, peak: 0.74 },
  { ox: 22, oy: 28, dx: 44, dy: -262, size: 2, delay: 1080, dur: 1520, peak: 0.65 },
  { ox: -4, oy: 46, dx: -18, dy: -226, size: 4, delay: 1120, dur: 1460, peak: 0.7 },
  { ox: 12, oy: 18, dx: 28, dy: -308, size: 3, delay: 1170, dur: 1640, peak: 0.8 },
  { ox: -14, oy: 38, dx: -34, dy: -244, size: 2, delay: 1210, dur: 1420, peak: 0.62 },
  { ox: 4, oy: 8, dx: 10, dy: -334, size: 3, delay: 1250, dur: 1660, peak: 0.76 },
  { ox: 26, oy: 42, dx: 50, dy: -232, size: 3, delay: 1290, dur: 1380, peak: 0.6 },
  { ox: -26, oy: 30, dx: -44, dy: -256, size: 2, delay: 1320, dur: 1400, peak: 0.58 },
  { ox: 8, oy: 52, dx: 20, dy: -212, size: 4, delay: 1360, dur: 1360, peak: 0.66 },
  { ox: -10, oy: 20, dx: -26, dy: -290, size: 2, delay: 1390, dur: 1500, peak: 0.64 },
  { ox: 18, oy: 36, dx: 32, dy: -240, size: 3, delay: 1420, dur: 1340, peak: 0.56 },
];

/**
 * "Your Wish for 2027" closing ceremony. Composing keeps the original archival
 * slip, validation, copy keys, and localStorage contract. Submitting runs a
 * self-contained 3-act launch (ignition + paper fold → sky-lantern ascent with
 * CSS embers → kept North Star keepsake), with a 3.2s finish, a 4.2s fail-safe,
 * and a calm ~350ms opacity crossfade under reduced motion. A saved wish on
 * load renders straight into the kept night-sky state without replaying.
 */
export function WishSection() {
  const [initial] = useState<StoredWish | null>(() => readStoredWish());
  const [wish, setWish] = useState<StoredWish | null>(initial);
  const [draft, setDraft] = useState(initial?.text ?? '');
  const [phase, setPhase] = useState<WishPhase>(initial ? 'sealed' : 'composing');
  const [storageOk, setStorageOk] = useState<boolean>(() => isStorageAvailable());
  const [status, setStatus] = useState('');
  const [launchKey, setLaunchKey] = useState(0);
  const reducedMotion = useReducedMotion();

  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const phaseRef = useRef<WishPhase>(phase);
  phaseRef.current = phase;

  const storageOkRef = useRef(storageOk);
  storageOkRef.current = storageOk;

  const timersRef = useRef<Set<number>>(new Set());
  const focusFrame = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const keptRef = useRef<HTMLDivElement | null>(null);
  const mounted = useRef(true);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const releaseWishDuck = useCallback(() => {
    try {
      bgmEngine.triggerWishDuck(false);
    } catch {
      // BGM cleanup is best-effort.
    }
  }, []);

  const finishLaunch = useCallback(() => {
    if (phaseRef.current !== 'launching') return;
    clearTimers();
    releaseWishDuck();
    phaseRef.current = 'sealed';
    setPhase('sealed');
    const saved = storageOkRef.current;
    setStatus(saved ? content.wish.confirmation : content.wish.storageWarning);
    haptic([12, 24, 12]);
    if (typeof document !== 'undefined' && document.hidden) return;
    if (focusFrame.current) window.cancelAnimationFrame(focusFrame.current);
    try {
      focusFrame.current = window.requestAnimationFrame(() => {
        focusFrame.current = 0;
        if (!mounted.current) return;
        keptRef.current?.focus({ preventScroll: true });
      });
    } catch {
      keptRef.current?.focus({ preventScroll: true });
    }
  }, [clearTimers, releaseWishDuck]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimers();
      releaseWishDuck();
      if (focusFrame.current) {
        window.cancelAnimationFrame(focusFrame.current);
        focusFrame.current = 0;
      }
    };
  }, [clearTimers, releaseWishDuck]);

  // Hidden tabs always release the music dip and resolve any half-state.
  useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      releaseWishDuck();
      if (phaseRef.current === 'launching') finishLaunch();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [finishLaunch, releaseWishDuck]);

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

  const runLaunch = useCallback(
    (stored: StoredWish, persist: boolean) => {
      clearTimers();
      if (persist) {
        const saved = writeStoredWish(stored);
        storageOkRef.current = saved;
        setStorageOk(saved);
      }
      setWish(stored);
      setDraft(stored.text);
      setStatus('');
      setLaunchKey((key) => key + 1);
      phaseRef.current = 'launching';
      setPhase('launching');
      try {
        soundEngine.playWishLaunch();
      } catch {
        // Audio is optional; the lantern still ascends.
      }
      try {
        bgmEngine.triggerWishDuck(true);
      } catch {
        // BGM coordination is best-effort.
      }
      haptic(5);

      if (reducedRef.current) {
        schedule(() => releaseWishDuck(), LAUNCH_REDUCED_MS);
        schedule(() => finishLaunch(), LAUNCH_REDUCED_MS);
      } else {
        schedule(() => releaseWishDuck(), WISH_BGM_RELEASE_MS);
        schedule(() => finishLaunch(), LAUNCH_TOTAL_MS);
      }
      // Hard fail-safe: never stranded mid-flight on a dropped animation event.
      schedule(() => {
        if (phaseRef.current === 'launching') finishLaunch();
      }, LAUNCH_FAILSAFE_MS);
    },
    [clearTimers, finishLaunch, releaseWishDuck, schedule],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || phaseRef.current === 'launching') return;
    const stored: StoredWish = { text, sealedAt: new Date().toISOString() };
    runLaunch(stored, true);
  };

  const handleReplay = () => {
    if (!wish || phaseRef.current === 'launching') return;
    runLaunch(wish, false);
  };

  const handleRewrite = () => {
    clearTimers();
    releaseWishDuck();
    setDraft(wish?.text ?? '');
    phaseRef.current = 'composing';
    setPhase('composing');
    setStatus('');
    focusInput();
  };

  const handleClear = () => {
    clearTimers();
    releaseWishDuck();
    clearStoredWish();
    setWish(null);
    setDraft('');
    phaseRef.current = 'composing';
    setPhase('composing');
    setStatus(content.ui.wishCleared);
    focusInput();
  };

  const { wish: copy } = content;
  const trimmedLength = draft.trim().length;
  const remaining = WISH_MAX_LENGTH - draft.length;
  const showKept = phase !== 'composing';
  const isLaunching = phase === 'launching';
  const activeWishText = wish?.text ?? draft;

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
          className={`wish-card ${phase === 'sealed' ? 'is-sealed' : phase === 'launching' ? 'is-launching' : 'is-composing'}`}
          data-reveal
        >
          <div className="wish-card__frame">
            <span className="wish-card__night" aria-hidden="true" />

            {!showKept ? (
              <form className="wish-card__form" onSubmit={handleSubmit} noValidate>
                <header className="wish-card__top">
                  <span className="wish-card__stamp">{content.hero.dateStamp}</span>
                  <span className="wish-card__seal-mini" aria-hidden="true">
                    <span>{content.people.from.slice(0, 1)}</span>
                  </span>
                </header>

                <p className="wish-card__crest" aria-hidden="true">
                  <StarMarkIcon size={18} />
                </p>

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
                  disabled={isLaunching}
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
                    disabled={trimmedLength === 0 || isLaunching}
                    data-sound="none"
                  >
                    <HeartSealIcon size={18} />
                    <span>{isLaunching ? WISH_ACTION_LAUNCHING : WISH_ACTION_LAUNCH}</span>
                  </button>
                  {trimmedLength === 0 ? <span className="wish-card__empty">{copy.emptyHint}</span> : null}
                </div>
              </form>
            ) : (
              <>
                {isLaunching ? (
                  <div key={launchKey} className="wish-launch" aria-hidden="true">
                    <span className="wish-launch__ignite" />
                    <span className="wish-launch__slip">{activeWishText}</span>
                    <span className="wish-launch__halo" />
                    <div className="wish-embers">
                      {WISH_EMBERS.map((mote, index) => (
                        <span
                          key={index}
                          className="wish-ember"
                          style={
                            {
                              '--ox': `${mote.ox}px`,
                              '--oy': `${mote.oy}px`,
                              '--dx': `${mote.dx}px`,
                              '--dy': `${mote.dy}px`,
                              '--size': `${mote.size}px`,
                              '--delay': `${mote.delay}ms`,
                              '--dur': `${mote.dur}ms`,
                              '--peak': `${mote.peak}`,
                            } as CSSProperties
                          }
                        />
                      ))}
                    </div>
                    <span className="wish-lantern-wrap">
                      <svg className="wish-lantern" viewBox="0 0 120 150" focusable="false">
                        <defs>
                          <linearGradient id="wishLanternPaper" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#f8e7c2" stopOpacity="0.92" />
                            <stop offset="52%" stopColor="#e7b56a" stopOpacity="0.86" />
                            <stop offset="100%" stopColor="#a9632a" stopOpacity="0.8" />
                          </linearGradient>
                          <radialGradient id="wishLanternCore" cx="50%" cy="66%" r="42%">
                            <stop offset="0%" stopColor="#fff7dc" stopOpacity="0.95" />
                            <stop offset="42%" stopColor="#f4c36e" stopOpacity="0.5" />
                            <stop offset="100%" stopColor="#f4c36e" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                        <ellipse cx="60" cy="78" rx="54" ry="62" fill="url(#wishLanternCore)" />
                        <path
                          className="wish-lantern__body"
                          d="M60 16 C88 16 102 40 100 74 C98 104 85 126 60 136 C35 126 22 104 20 74 C18 40 32 16 60 16 Z"
                          fill="url(#wishLanternPaper)"
                        />
                        <path
                          className="wish-lantern__rib"
                          d="M60 16 V136 M40 21 C30 46 30 102 45 129 M80 21 C90 46 90 102 75 129 M24 62 H96 M25 92 H95"
                        />
                        <ellipse className="wish-lantern__rim" cx="60" cy="16" rx="20" ry="5" />
                        <ellipse className="wish-lantern__rim" cx="60" cy="134" rx="18" ry="5" />
                        <path
                          className="wish-lantern__flame"
                          d="M60 104 C54 96 59 89 60 80 C64 89 68 96 60 104 Z"
                        />
                        <circle className="wish-lantern__wick" cx="60" cy="108" r="2.2" />
                      </svg>
                    </span>
                  </div>
                ) : null}

                <div
                  ref={keptRef}
                  className="wish-card__sealed"
                  role="group"
                  aria-labelledby="wish-sealed-prompt"
                  inert={isLaunching || undefined}
                >
                  <header className="wish-card__top wish-card__top--sealed">
                    <p className="wish-card__stamp">
                      <span>{copy.sealedLabel}</span>
                      <span className="wish-card__stamp-dot" aria-hidden="true" />
                      <span>{storageOk ? content.ui.wishSaved : copy.sessionOnly}</span>
                    </p>
                    <span className="wish-card__kept-crest" aria-hidden="true">
                      {content.people.from.slice(0, 1)} · {content.people.to.slice(0, 1)}
                    </span>
                  </header>

                  <div className="wish-kept__sky" aria-hidden="true">
                    <svg
                      className="wish-kept__constellation"
                      viewBox="0 0 360 180"
                      preserveAspectRatio="xMidYMid meet"
                      focusable="false"
                    >
                      <path d="M56 98 L104 66 L150 82 M210 82 L256 66 L304 98 M126 128 L180 146 L234 128 M104 66 L94 32 M256 66 L266 32" />
                      <circle cx="56" cy="98" r="1.5" />
                      <circle cx="104" cy="66" r="2" />
                      <circle cx="150" cy="82" r="1.4" />
                      <circle cx="210" cy="82" r="1.4" />
                      <circle cx="256" cy="66" r="2" />
                      <circle cx="304" cy="98" r="1.5" />
                      <circle cx="126" cy="128" r="1.4" />
                      <circle cx="180" cy="146" r="1.8" />
                      <circle cx="234" cy="128" r="1.4" />
                      <circle cx="94" cy="32" r="1.2" />
                      <circle cx="266" cy="32" r="1.2" />
                    </svg>
                    <span className="wish-kept__star-halo" />
                    <span className="wish-kept__star">
                      <svg viewBox="0 0 120 120" focusable="false">
                        <path
                          d="M60 4 C64.5 40 80 55.5 116 60 C80 64.5 64.5 80 60 116 C55.5 80 40 64.5 4 60 C40 55.5 55.5 40 60 4 Z"
                          fill="currentColor"
                        />
                      </svg>
                    </span>
                  </div>

                  <p id="wish-sealed-prompt" className="wish-card__sealed-prompt">
                    {copy.prompt}
                  </p>
                  <blockquote className="wish-card__wish">{wish?.text}</blockquote>
                  <p className="wish-card__archive-stamp">{WISH_ARCHIVE_STAMP}</p>

                  <p className="wish-card__sealed-meta">
                    {copy.sealedOn}{' '}
                    <time dateTime={wish?.sealedAt}>{wish ? formatLocalStamp(wish.sealedAt) : ''}</time>
                  </p>
                  <p className="wish-card__sealed-note">{storageOk ? copy.sealedNote : copy.storageWarning}</p>

                  <div className="wish-card__sealed-actions">
                    <button type="button" className="btn btn--ghost-paper wish-kept__action" onClick={handleReplay}>
                      <StarMarkIcon size={17} />
                      <span>{WISH_REPLAY_LABEL}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost-paper wish-kept__action"
                      onClick={handleRewrite}
                      aria-label={copy.rewrite}
                    >
                      <PenIcon size={17} />
                      <span>{WISH_EDIT_LABEL}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--text-paper wish-kept__action wish-kept__action--quiet"
                      onClick={handleClear}
                    >
                      <TrashIcon size={17} />
                      <span>{copy.clear}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
}
