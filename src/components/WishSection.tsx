import {
  memo,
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

/**
 * 3-beat launch (4.2s hard fail-safe):
 * Beat 1  0.00–0.90s  candle glow blooms from the slip, slip condenses, lantern fills & hovers
 * Beat 2  0.90–2.76s  breeze-drift S-curve ascent with pendulum sway and 12 embers
 * Beat 3  2.60–3.30s  hairline flare cross-dissolves the lantern into the North Star + kept reveal
 */
const LAUNCH_TOTAL_MS = 3300;
const LAUNCH_REDUCED_MS = 350;
const LAUNCH_FAILSAFE_MS = 4200;
const WISH_BGM_RELEASE_MS = 2660;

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

/** 12 ultra-lightweight CSS embers (translate3d + opacity only); unmounted with the overlay. */
const WISH_EMBERS: readonly WishEmber[] = [
  { ox: -8, oy: 0, dx: -26, dy: -312, size: 4, delay: 900, dur: 1580, peak: 0.82 },
  { ox: 10, oy: 12, dx: 22, dy: -292, size: 3, delay: 980, dur: 1480, peak: 0.74 },
  { ox: -18, oy: 26, dx: -42, dy: -268, size: 3, delay: 1050, dur: 1520, peak: 0.68 },
  { ox: 16, oy: 4, dx: 34, dy: -326, size: 4, delay: 1120, dur: 1600, peak: 0.78 },
  { ox: 0, oy: 36, dx: -8, dy: -246, size: 2, delay: 1180, dur: 1360, peak: 0.62 },
  { ox: -22, oy: 14, dx: -46, dy: -282, size: 2, delay: 1240, dur: 1440, peak: 0.66 },
  { ox: 22, oy: 30, dx: 42, dy: -258, size: 3, delay: 1300, dur: 1420, peak: 0.6 },
  { ox: -4, oy: 46, dx: -16, dy: -224, size: 4, delay: 1360, dur: 1340, peak: 0.56 },
  { ox: 12, oy: 18, dx: 28, dy: -304, size: 3, delay: 1420, dur: 1500, peak: 0.7 },
  { ox: -14, oy: 38, dx: -32, dy: -240, size: 2, delay: 1480, dur: 1320, peak: 0.54 },
  { ox: 6, oy: 8, dx: 12, dy: -330, size: 3, delay: 1540, dur: 1520, peak: 0.64 },
  { ox: 24, oy: 42, dx: 48, dy: -228, size: 2, delay: 1600, dur: 1280, peak: 0.5 },
];

/** Inline paper lantern with warm core breath and flame; mounts only mid-flight. */
const WishLantern = memo(function WishLantern() {
  return (
    <span className="wish-lantern-wrap">
      <svg className="wish-lantern" viewBox="0 0 120 150" focusable="false">
        <defs>
          <linearGradient id="wishLanternPaper" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff3da" stopOpacity="0.96" />
            <stop offset="46%" stopColor="#f2cd8e" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#b06c2f" stopOpacity="0.84" />
          </linearGradient>
          <radialGradient id="wishLanternCore" cx="50%" cy="62%" r="46%">
            <stop offset="0%" stopColor="#fffbe9" stopOpacity="0.98" />
            <stop offset="38%" stopColor="#f7c974" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#f4c36e" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="wishLanternShade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4a2a12" stopOpacity="0.26" />
            <stop offset="22%" stopColor="#4a2a12" stopOpacity="0" />
            <stop offset="78%" stopColor="#fff6e0" stopOpacity="0" />
            <stop offset="100%" stopColor="#fff6e0" stopOpacity="0.16" />
          </linearGradient>
        </defs>
        <ellipse className="wish-lantern__core" cx="60" cy="82" rx="52" ry="60" fill="url(#wishLanternCore)" />
        <path
          className="wish-lantern__body"
          d="M60 16 C88 16 102 40 100 74 C98 104 85 126 60 136 C35 126 22 104 20 74 C18 40 32 16 60 16 Z"
          fill="url(#wishLanternPaper)"
        />
        <path
          className="wish-lantern__body"
          d="M60 16 C88 16 102 40 100 74 C98 104 85 126 60 136 C35 126 22 104 20 74 C18 40 32 16 60 16 Z"
          fill="url(#wishLanternShade)"
        />
        <path
          className="wish-lantern__rib"
          d="M60 16 V136 M41 21 C31 44 31 104 46 130 M79 21 C89 44 89 104 74 130 M23 60 C40 55 80 55 97 60 M21 90 C40 96 80 96 99 90"
        />
        <ellipse className="wish-lantern__rim" cx="60" cy="16" rx="20" ry="5" />
        <ellipse className="wish-lantern__rim" cx="60" cy="134" rx="18" ry="5" />
        <g className="wish-lantern__flame">
          <path
            className="wish-lantern__flame-outer"
            d="M60 108 C52 98 58 89 60 78 C64 88 70 97 60 108 Z"
          />
          <path className="wish-lantern__flame-core" d="M60 103 C56 97 59 92 60 86 C62 92 65 97 60 103 Z" />
        </g>
        <circle className="wish-lantern__wick" cx="60" cy="110" r="2.1" />
      </svg>
    </span>
  );
});

/** 12 GPU-only embers; each span rides transform + opacity, unmounted with the overlay. */
const WishEmbers = memo(function WishEmbers() {
  return (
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
  );
});

/**
 * "Your Wish for 2027" closing ceremony. Composing keeps the original archival
 * slip, validation, copy keys, and localStorage contract. The form and kept
 * keepsake are stacked in one grid cell so the stage height stays constant
 * across compose / launching / kept (zero footer bounce). Submitting runs a
 * self-contained 3-beat launch under one ref-backed sequence controller with
 * a 3.3s finish, a 4.2s hard fail-safe, and a calm ~350ms opacity crossfade
 * under reduced motion. A saved wish on load renders straight into the kept
 * night-sky state without replaying.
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

  /** Single ref-backed timer sequence; bumping the token invalidates every pending step. */
  const sequenceRef = useRef<{ token: number; timers: number[] }>({ token: 0, timers: [] });
  const focusFrame = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const keptRef = useRef<HTMLDivElement | null>(null);
  const mounted = useRef(true);

  const cancelSequence = useCallback(() => {
    const sequence = sequenceRef.current;
    sequence.token += 1;
    for (let i = 0; i < sequence.timers.length; i += 1) {
      window.clearTimeout(sequence.timers[i]);
    }
    sequence.timers.length = 0;
  }, []);

  const scheduleStep = useCallback((token: number, fn: () => void, ms: number) => {
    const sequence = sequenceRef.current;
    const id = window.setTimeout(() => {
      if (sequence.token !== token) return;
      fn();
    }, ms);
    sequence.timers.push(id);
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
    cancelSequence();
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
  }, [cancelSequence, releaseWishDuck]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelSequence();
      releaseWishDuck();
      if (focusFrame.current) {
        window.cancelAnimationFrame(focusFrame.current);
        focusFrame.current = 0;
      }
    };
  }, [cancelSequence, releaseWishDuck]);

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
      // Cancel any prior sequence (rapid release/edit) before arming a fresh one.
      cancelSequence();
      const sequence = sequenceRef.current;
      const token = sequence.token;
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

      const reduced = reducedRef.current;
      scheduleStep(token, releaseWishDuck, reduced ? LAUNCH_REDUCED_MS : WISH_BGM_RELEASE_MS);
      scheduleStep(token, finishLaunch, reduced ? LAUNCH_REDUCED_MS : LAUNCH_TOTAL_MS);
      // Hard fail-safe: never stranded mid-flight on a dropped animation event.
      scheduleStep(
        token,
        () => {
          if (phaseRef.current === 'launching') finishLaunch();
        },
        LAUNCH_FAILSAFE_MS,
      );
    },
    [cancelSequence, finishLaunch, releaseWishDuck, scheduleStep],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || phaseRef.current !== 'composing') return;
    const stored: StoredWish = { text, sealedAt: new Date().toISOString() };
    runLaunch(stored, true);
  };

  const handleReplay = () => {
    if (!wish || phaseRef.current !== 'sealed') return;
    runLaunch(wish, false);
  };

  const handleRewrite = () => {
    if (phaseRef.current === 'launching') return;
    cancelSequence();
    releaseWishDuck();
    setDraft(wish?.text ?? '');
    phaseRef.current = 'composing';
    setPhase('composing');
    setStatus('');
    focusInput();
  };

  const handleClear = () => {
    if (phaseRef.current === 'launching') return;
    cancelSequence();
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
  const isComposing = phase === 'composing';
  const isLaunching = phase === 'launching';
  const showKept = !isComposing;
  // While composing, the hidden kept layer mirrors the draft so the shared
  // stage height is already settled before the launch starts.
  const activeWishText = wish?.text ?? draft;

  return (
    <section id="wish" className="wish" aria-labelledby="wish-title" tabIndex={-1} data-sound-section>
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
            <span className="wish-card__paper" aria-hidden="true" />

            <form
              className="wish-card__form"
              onSubmit={handleSubmit}
              noValidate
              inert={!isComposing || undefined}
              aria-hidden={!isComposing || undefined}
            >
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

            <div
              ref={keptRef}
              className="wish-card__sealed"
              role="group"
              aria-labelledby="wish-sealed-prompt"
              inert={!showKept || isLaunching || undefined}
              aria-hidden={!showKept || undefined}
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
                  <circle cx="56" cy="98" r="1.4" />
                  <circle cx="104" cy="66" r="1.8" />
                  <circle cx="150" cy="82" r="1.3" />
                  <circle cx="210" cy="82" r="1.3" />
                  <circle cx="256" cy="66" r="1.8" />
                  <circle cx="304" cy="98" r="1.4" />
                  <circle cx="126" cy="128" r="1.3" />
                  <circle cx="180" cy="146" r="1.6" />
                  <circle cx="234" cy="128" r="1.3" />
                  <circle cx="94" cy="32" r="1.1" />
                  <circle cx="266" cy="32" r="1.1" />
                </svg>
                <span className="wish-kept__flare">
                  <svg viewBox="0 0 160 160" focusable="false">
                    <path className="wish-kept__flare-ray" d="M80 3 V157 M3 80 H157" />
                    <path
                      className="wish-kept__flare-ray wish-kept__flare-ray--fine"
                      d="M40 40 L60 60 M120 40 L100 60 M40 120 L60 100 M120 120 L100 100"
                    />
                    <circle className="wish-kept__flare-core" cx="80" cy="80" r="2.3" />
                  </svg>
                </span>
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
              <div className="wish-kept__mask wish-kept__mask--wish">
                <blockquote className="wish-card__wish">{activeWishText}</blockquote>
              </div>
              <p className="wish-card__archive-stamp">{WISH_ARCHIVE_STAMP}</p>

              <p className="wish-card__sealed-meta">
                {copy.sealedOn}{' '}
                <time dateTime={wish?.sealedAt}>{wish ? formatLocalStamp(wish.sealedAt) : ''}</time>
              </p>
              <p className="wish-card__sealed-note">{storageOk ? copy.sealedNote : copy.storageWarning}</p>

              <div className="wish-kept__mask wish-kept__mask--actions">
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
            </div>

            {isLaunching ? (
              <div key={launchKey} className="wish-launch" aria-hidden="true">
                <span className="wish-launch__glow" />
                <span className="wish-launch__slip">{activeWishText}</span>
                <WishEmbers />
                <WishLantern />
              </div>
            ) : null}
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
}
