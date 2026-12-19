import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptic, soundEngine } from './audio/soundEngine';
import { AtmosphereCanvas } from './components/AtmosphereCanvas';
import { ChapterInterlude } from './components/ChapterInterlude';
import { ExperienceView } from './components/ExperienceView';
import { Footer } from './components/Footer';
import { MidnightReveal } from './components/MidnightReveal';
import { SiteHeader } from './components/SiteHeader';
import { SiteIntro, type SiteIntroPhase } from './components/SiteIntro';
import { ThresholdView } from './components/ThresholdView';
import { TouchEffects } from './components/TouchEffects';
import { content } from './data/content';
import { useCountdown } from './hooks/useCountdown';
import { useReducedMotion } from './hooks/useReducedMotion';
import { useSoundscape } from './hooks/useSoundEngine';
import { preloadMemoryImages } from './lib/imagePreloader';
import { readMidnightSeen, writeMidnightSeen } from './lib/storage';
import { NEW_YEAR_TARGET } from './lib/time';

type ForcedMode = 'locked' | 'unlocked' | null;

interface BootState {
  preview: boolean;
  past: boolean;
  /** Plain-URL arrival after midnight with no seen flag yet. */
  unseenAfterMidnight: boolean;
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

function readBootState(): BootState {
  const preview = readPreviewParam();
  const past = Date.now() >= NEW_YEAR_TARGET;
  return {
    preview,
    past,
    unseenAfterMidnight: !preview && past && !readMidnightSeen(),
  };
}

/** `?intro=false`, `?intro=0`, `?no-intro=1`, `?no-intro=true` bypass the opening. */
function readIntroBypassParam(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    const intro = params.get('intro');
    const noIntro = params.get('no-intro');
    return intro === 'false' || intro === '0' || noIntro === '1' || noIntro === 'true';
  } catch {
    return false;
  }
}

function isBackForwardNavigation(): boolean {
  try {
    if (typeof performance === 'undefined') return false;
    const entries =
      typeof performance.getEntriesByType === 'function'
        ? performance.getEntriesByType('navigation')
        : [];
    const nav = entries[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.type === 'back_forward') return true;
    const legacy = (performance as Performance & { navigation?: { type?: number } }).navigation;
    return legacy?.type === 2;
  } catch {
    return false;
  }
}

/**
 * Opening rules: plays on fresh plain/?preview=true loads, suppresses itself
 * whenever the post-midnight MidnightReveal is about to auto-run, and steps
 * aside for mid-page reload restores, back/forward navigation, or query bypass.
 */
function shouldPlaySiteIntro(suppressForMidnightReveal: boolean): boolean {
  if (typeof window === 'undefined') return false;
  if (suppressForMidnightReveal) return false;
  if (readIntroBypassParam()) return false;
  if (isBackForwardNavigation()) return false;
  try {
    if (window.scrollY > 120) return false;
  } catch {
    return false;
  }
  return true;
}

export default function App() {
  const [boot] = useState<BootState>(readBootState);
  // forced === null follows the local clock; preview links/toggles override it.
  const [forced, setForced] = useState<ForcedMode>(() => (boot.preview ? 'unlocked' : null));
  const [arrived, setArrived] = useState<boolean>(() => boot.past);
  const countdown = useCountdown(NEW_YEAR_TARGET, !arrived, () => setArrived(true));

  const timeReached = arrived || countdown.past;
  const unlocked = forced === 'unlocked' || (forced === null && timeReached);

  const [reveal, setReveal] = useState<boolean>(() => boot.unseenAfterMidnight);
  const [heroEntering, setHeroEntering] = useState(false);
  // Holds the sealed view behind the opaque velvet veil so Opened can swap
  // silently behind closed curtains, then lift as the panels part.
  const [revealSealed, setRevealSealed] = useState<boolean>(() => boot.unseenAfterMidnight);
  const revealCrashGuard = useRef<number | null>(null);

  // Opening overture: superseded by the post-midnight reveal, bypassed on
  // mid-page/back-forward loads, and never replayed by the Sealed/Opened pill.
  const reducedMotion = useReducedMotion();
  const [introPhase, setIntroPhase] = useState<SiteIntroPhase>(() =>
    shouldPlaySiteIntro(boot.unseenAfterMidnight) ? 'active' : 'done',
  );
  const [introSkipping, setIntroSkipping] = useState(false);
  const introActive = introPhase !== 'done';
  const introAttrPhase: SiteIntroPhase = reducedMotion ? 'done' : introPhase;

  const keepSealed = reveal && revealSealed;
  const keepUnlocked = unlocked && !keepSealed;

  useSoundscape(keepUnlocked);

  // Quietly warm the memory photos after first paint; never blocks render.
  useEffect(() => {
    const cancelPreload = preloadMemoryImages(content.memories.items);
    return cancelPreload;
  }, []);

  // Persist the seen flag as soon as the first post-midnight reveal arms, so a
  // refresh mid-ceremony opens straight into the keepsake.
  useEffect(() => {
    if (boot.unseenAfterMidnight) writeMidnightSeen();
  }, [boot.unseenAfterMidnight]);

  const wasTimeReached = useRef(timeReached);

  const armReveal = useCallback(() => {
    setRevealSealed(true);
    setHeroEntering(false);
    window.scrollTo(0, 0);
    setReveal(true);
  }, []);

  const clearRevealArm = useCallback(() => {
    setRevealSealed(false);
    setReveal(false);
    setHeroEntering(false);
  }, []);

  // Live midnight crossing: arm the reveal in the same frame as the state flip.
  useLayoutEffect(() => {
    const was = wasTimeReached.current;
    wasTimeReached.current = timeReached;
    if (was || !timeReached || forced !== null) return;
    writeMidnightSeen();
    haptic([10, 28, 12]);
    armReveal();
  }, [timeReached, forced, armReveal]);

  const featuredMemory = content.memories.items[0];

  const handleTogglePreview = useCallback(() => {
    if (unlocked) {
      // Opened → Sealed stays instant and clean.
      soundEngine.play('close');
      haptic(6);
      clearRevealArm();
      setForced('locked');
      syncPreviewParam(false);
      window.scrollTo(0, 0);
      return;
    }

    // Sealed → Opened always plays the full ceremony so it can be inspected on demand.
    soundEngine.play('open');
    haptic(6);
    setForced('unlocked');
    syncPreviewParam(true);
    armReveal();
  }, [unlocked, armReveal, clearRevealArm]);

  const handleOpenNow = useCallback(() => {
    haptic([10, 28, 12]);
    writeMidnightSeen();
    setForced(null);
    syncPreviewParam(false);
    armReveal();
  }, [armReveal]);

  // Act I, 350 ms: the veil is opaque; reveal Opened behind it.
  const handleRevealSeal = useCallback(() => setRevealSealed(false), []);
  // Act III: hero arrives with the light as the velvet parts.
  const handleRevealLift = useCallback(() => {
    setRevealSealed(false);
    setHeroEntering(true);
  }, []);
  const handleRevealDone = useCallback(() => {
    clearRevealArm();
    if (revealCrashGuard.current !== null) {
      window.clearTimeout(revealCrashGuard.current);
      revealCrashGuard.current = null;
    }
  }, [clearRevealArm]);

  const handleIntroReveal = useCallback((quick = false) => {
    setIntroSkipping(quick);
    setIntroPhase('revealing');
  }, []);

  const handleIntroDone = useCallback(() => {
    setIntroPhase('done');
    setIntroSkipping(false);
  }, []);

  // A live midnight crossing mid-opening yields immediately to MidnightReveal.
  useLayoutEffect(() => {
    if (reveal && introPhase !== 'done') {
      setIntroPhase('done');
      setIntroSkipping(false);
    }
  }, [reveal, introPhase]);

  // Mid-page scroll restoration guard while the opening veil is still active.
  useLayoutEffect(() => {
    if (introPhase !== 'active' || typeof window === 'undefined') return;
    if (window.scrollY > 120) {
      setIntroPhase('done');
      setIntroSkipping(false);
    }
  }, [introPhase]);

  useEffect(() => {
    if (introPhase !== 'active' || typeof window === 'undefined') return;
    const onScroll = () => {
      if (window.scrollY > 120) {
        setIntroPhase('done');
        setIntroSkipping(false);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [introPhase]);

  // Safety net: if the reveal overlay ever throws out of the error boundary,
  // the hero must still surface instead of staying hidden behind the veil state.
  useEffect(() => {
    if (!reveal) return;
    revealCrashGuard.current = window.setTimeout(() => {
      revealCrashGuard.current = null;
      setRevealSealed(false);
    }, 5600);
    return () => {
      if (revealCrashGuard.current !== null) {
        window.clearTimeout(revealCrashGuard.current);
        revealCrashGuard.current = null;
      }
    };
  }, [reveal]);

  const remainingMs = arrived ? 0 : countdown.remainingMs;

  return (
    <div
      className={`app${introSkipping ? ' intro-skipping' : ''}`}
      id="top"
      data-intro-phase={introAttrPhase}
      data-reveal-active={reveal ? 'true' : undefined}
    >
      <AtmosphereCanvas />

      <div id="site-shell" className="site-shell" inert={reveal || introActive ? true : undefined}>
        <a className="skip-link" href="#main-content">
          {content.ui.skipToContent}
        </a>

        <SiteHeader unlocked={keepUnlocked} onTogglePreview={handleTogglePreview} />

        <main id="main-content" tabIndex={-1}>
          {keepUnlocked ? (
            <ExperienceView featuredMemory={featuredMemory} celebrating={heroEntering} />
          ) : (
            <ThresholdView
              featuredMemory={featuredMemory}
              remainingMs={remainingMs}
              past={timeReached}
              onOpenNow={timeReached ? handleOpenNow : undefined}
            />
          )}
        </main>

        {keepUnlocked ? <Footer unlocked onTogglePreview={handleTogglePreview} /> : null}
      </div>

      {introActive ? (
        <SiteIntro
          mode={keepUnlocked ? 'opened' : 'sealed'}
          onReveal={handleIntroReveal}
          onDone={handleIntroDone}
        />
      ) : null}

      {reveal ? (
        <MidnightReveal onSeal={handleRevealSeal} onLift={handleRevealLift} onDone={handleRevealDone} />
      ) : null}
      {keepUnlocked ? <ChapterInterlude enabled={!introActive && !reveal} /> : null}
      <TouchEffects />
    </div>
  );
}
