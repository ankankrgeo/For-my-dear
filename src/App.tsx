import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic, soundEngine } from './audio/soundEngine';
import { AtmosphereCanvas } from './components/AtmosphereCanvas';
import { ChapterInterlude } from './components/ChapterInterlude';
import { ExperienceView } from './components/ExperienceView';
import { Footer } from './components/Footer';
import { MidnightReveal } from './components/MidnightReveal';
import { SiteHeader } from './components/SiteHeader';
import { SiteIntro, type SiteIntroPhase } from './components/SiteIntro';
import { TouchEffects } from './components/TouchEffects';
import { content } from './data/content';
import { useSoundscape } from './hooks/useSoundEngine';
import { preloadMemoryImages } from './lib/imagePreloader';
import {
  NEW_YEAR_TARGET_MS,
  getTrustedNow,
  hasServerTimeAnchor,
  subscribeServerTime,
  syncServerTime,
} from './utils/serverTime';

interface BootState {
  preview: boolean;
  bypassIntro: boolean;
}

function readPreviewParam(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('preview') === 'true';
  } catch {
    return false;
  }
}

function syncPreviewParam(on: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (on) url.searchParams.set('preview', 'true');
    else url.searchParams.delete('preview');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // URL rewriting is a convenience; state still flips if the History API is restricted.
  }
}

/** `?intro=false`, `?intro=0`, `?no-intro=1`, `?no-intro=true` bypass the opening after midnight. */
function readIntroBypassParam(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const intro = params.get('intro');
    const noIntro = params.get('no-intro');
    return intro === 'false' || intro === '0' || noIntro === '1' || noIntro === 'true';
  } catch {
    return false;
  }
}

function readBootState(): BootState {
  return {
    preview: readPreviewParam(),
    bypassIntro: readIntroBypassParam(),
  };
}

export default function App() {
  const [boot] = useState<BootState>(readBootState);
  const [previewMode, setPreviewMode] = useState<boolean>(boot.preview);
  const [skipIntro, setSkipIntro] = useState<boolean>(boot.bypassIntro);

  /*
   * Trusted clock. `/api/time` runs on module load; this component subscribes
   * to anchor updates, waits for the first sync attempt to settle (so a device
   * clock set ahead cannot open the folio before the server answers), and
   * falls back to Date.now() when the endpoint is unavailable.
   */
  const [trustedNow, setTrustedNow] = useState<number>(() => getTrustedNow());
  const [clockSettled, setClockSettled] = useState<boolean>(
    () => hasServerTimeAnchor() || typeof fetch !== 'function',
  );

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeServerTime(() => {
      if (active) setTrustedNow(getTrustedNow());
    });
    const settle = () => {
      if (!active) return;
      setTrustedNow(getTrustedNow());
      setClockSettled(true);
    };
    syncServerTime().then(settle, settle);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const clockTrusted = clockSettled || hasServerTimeAnchor();
  const isMidnightReached = previewMode || (clockTrusted && trustedNow >= NEW_YEAR_TARGET_MS);

  // Lightweight aligned 1-second tick while the folio is still locked. Once
  // `isMidnightReached` flips, the effect cleans up and the interval stops.
  useEffect(() => {
    if (isMidnightReached) return;
    let cancelled = false;
    let timer = 0;
    const tick = () => {
      if (cancelled) return;
      const now = getTrustedNow();
      setTrustedNow(now);
      // Keep ticking even when the local clock claims midnight while the
      // server anchor is still pending; the anchor will correct it.
      const delay =
        now >= NEW_YEAR_TARGET_MS ? 1000 : Math.max(50, 1000 - (now % 1000) + 10);
      timer = window.setTimeout(tick, delay);
    };
    timer = window.setTimeout(tick, 40);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isMidnightReached]);

  const remainingMs = Math.max(0, NEW_YEAR_TARGET_MS - trustedNow);

  /*
   * Seal state. `sealBroken` flips on the unlocking tap; `introPhase` then
   * walks active → revealing (cover lift) → done (overlay gone). Everything
   * behind the seal stays unmounted until both midnight has arrived and the
   * seal is broken.
   */
  const [sealBroken, setSealBroken] = useState(false);
  const [introPhase, setIntroPhase] = useState<SiteIntroPhase>(() =>
    boot.preview && boot.bypassIntro ? 'done' : 'active',
  );
  const [introSkipping, setIntroSkipping] = useState(false);
  const [introKey, setIntroKey] = useState(0);

  const bypassActive = isMidnightReached && skipIntro;
  useEffect(() => {
    if (!bypassActive) return;
    setSealBroken(true);
    setIntroPhase('done');
  }, [bypassActive]);

  const introActive = introPhase !== 'done';
  const showIntro = introActive && !bypassActive;
  const isUnlocked = isMidnightReached && (sealBroken || bypassActive);

  const [reveal, setReveal] = useState(false);
  const [heroEntering, setHeroEntering] = useState(false);
  const revealCrashGuard = useRef<number | null>(null);

  // Only the unlocked keepsake gets the soundscape; the hook's gesture unlock
  // is gated by this flag, so BGM cannot start while the seal is locked.
  useSoundscape(isUnlocked);

  const featuredMemory = content.memories.items[0];

  // Quietly warm the memory photos once the seal is open; never blocks render.
  useEffect(() => {
    if (!isUnlocked) return;
    const cancelPreload = preloadMemoryImages(content.memories.items);
    return cancelPreload;
  }, [isUnlocked]);

  const handleIntroReveal = useCallback((quick = false) => {
    setIntroSkipping(quick);
    // Break the gate in the same render as the cover lift so the header, hero
    // and keepsake mount underneath while the folio sweeps away.
    setSealBroken(true);
    setIntroPhase('revealing');
  }, []);

  const handleIntroDone = useCallback(() => {
    // Defensive: even if the overlay settles before its reveal callback (e.g.
    // tab hidden mid-break), the keepsake must always be mounted when it leaves.
    setSealBroken(true);
    setIntroPhase('done');
    setIntroSkipping(false);
    // At real midnight the full "Unsealing of 2027" follows the wax-break
    // sweep. `?preview=true` opens straight into the keepsake, as before.
    if (!previewMode && isMidnightReached) {
      setReveal(true);
    }
  }, [previewMode, isMidnightReached]);

  const handleRevealLift = useCallback(() => {
    setHeroEntering(true);
  }, []);

  const handleRevealDone = useCallback(() => {
    setReveal(false);
    if (revealCrashGuard.current !== null) {
      window.clearTimeout(revealCrashGuard.current);
      revealCrashGuard.current = null;
    }
  }, []);

  // Safety net: if the reveal overlay never finishes, still release the veil.
  useEffect(() => {
    if (!reveal) return;
    revealCrashGuard.current = window.setTimeout(() => {
      revealCrashGuard.current = null;
      setReveal(false);
    }, 5600);
    return () => {
      if (revealCrashGuard.current !== null) {
        window.clearTimeout(revealCrashGuard.current);
        revealCrashGuard.current = null;
      }
    };
  }, [reveal]);

  const handleTogglePreview = useCallback(() => {
    // Header toggle from the opened keepsake returns to the sealed folio:
    // after midnight the seal is armed and ready to be broken again; before
    // midnight (preview link) the countdown lock returns.
    soundEngine.play('close');
    haptic(6);
    setReveal(false);
    setHeroEntering(false);
    setSealBroken(false);
    setPreviewMode(false);
    setSkipIntro(false);
    syncPreviewParam(false);
    setIntroKey((key) => key + 1);
    setIntroSkipping(false);
    setIntroPhase('active');
    window.scrollTo(0, 0);
  }, []);

  return (
    <div
      className={`app${introSkipping ? ' intro-skipping' : ''}`}
      id="top"
      data-intro-phase={introPhase}
      data-reveal-active={reveal ? 'true' : undefined}
    >
      {isUnlocked ? <AtmosphereCanvas /> : null}

      {isUnlocked ? (
        <div id="site-shell" className="site-shell" inert={reveal || introActive ? true : undefined}>
          <a className="skip-link" href="#main-content">
            {content.ui.skipToContent}
          </a>

          <SiteHeader unlocked onTogglePreview={handleTogglePreview} />

          <main id="main-content" tabIndex={-1}>
            <ExperienceView featuredMemory={featuredMemory} celebrating={heroEntering} />
          </main>

          <Footer unlocked onTogglePreview={handleTogglePreview} />
        </div>
      ) : null}

      {showIntro ? (
        <SiteIntro
          key={introKey}
          mode={isMidnightReached ? 'opened' : 'sealed'}
          locked={!isMidnightReached}
          remainingMs={remainingMs}
          onReveal={handleIntroReveal}
          onDone={handleIntroDone}
        />
      ) : null}

      {reveal ? <MidnightReveal onLift={handleRevealLift} onDone={handleRevealDone} /> : null}
      {isUnlocked ? <ChapterInterlude enabled={!introActive && !reveal} /> : null}
      {isUnlocked ? <TouchEffects /> : null}
    </div>
  );
}
