import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptic, soundEngine } from './audio/soundEngine';
import { AtmosphereCanvas } from './components/AtmosphereCanvas';
import { ExperienceView } from './components/ExperienceView';
import { Footer } from './components/Footer';
import { MidnightReveal } from './components/MidnightReveal';
import { SiteHeader } from './components/SiteHeader';
import { ThresholdView } from './components/ThresholdView';
import { TouchEffects } from './components/TouchEffects';
import { content } from './data/content';
import { useCountdown } from './hooks/useCountdown';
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

export default function App() {
  const [boot] = useState<BootState>(readBootState);
  // forced === null follows the local clock; preview links/toggles override it.
  const [forced, setForced] = useState<ForcedMode>(() => (boot.preview ? 'unlocked' : null));
  const [arrived, setArrived] = useState<boolean>(() => boot.past);
  const countdown = useCountdown(NEW_YEAR_TARGET, !arrived, () => setArrived(true));

  const timeReached = arrived || countdown.past;
  const unlocked = forced === 'unlocked' || (forced === null && timeReached);

  useSoundscape(unlocked);

  // Quietly warm the memory photos after first paint; never blocks render.
  useEffect(() => {
    const cancelPreload = preloadMemoryImages(content.memories.items);
    return cancelPreload;
  }, []);

  const [reveal, setReveal] = useState<boolean>(() => boot.unseenAfterMidnight);
  const [heroEntering, setHeroEntering] = useState(false);

  // Persist the seen flag as soon as the first post-midnight reveal arms, so a
  // refresh mid-ceremony opens straight into the keepsake.
  useEffect(() => {
    if (boot.unseenAfterMidnight) writeMidnightSeen();
  }, [boot.unseenAfterMidnight]);

  const wasTimeReached = useRef(timeReached);

  // Live midnight crossing: arm the reveal in the same frame as the state flip.
  useLayoutEffect(() => {
    const was = wasTimeReached.current;
    wasTimeReached.current = timeReached;
    if (was || !timeReached || forced !== null) return;
    writeMidnightSeen();
    haptic([10, 28, 12]);
    window.scrollTo(0, 0);
    setHeroEntering(false);
    setReveal(true);
  }, [timeReached, forced]);

  const featuredMemory = content.memories.items[0];

  const handleTogglePreview = useCallback(() => {
    if (unlocked) {
      // Opened → Sealed stays instant and clean.
      soundEngine.play('close');
      haptic(6);
      setReveal(false);
      setHeroEntering(false);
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
    setHeroEntering(false);
    window.scrollTo(0, 0);
    setReveal(true);
  }, [unlocked]);

  const handleOpenNow = useCallback(() => {
    haptic([10, 28, 12]);
    writeMidnightSeen();
    setForced(null);
    syncPreviewParam(false);
    setHeroEntering(false);
    window.scrollTo(0, 0);
    setReveal(true);
  }, []);

  const handleRevealLift = useCallback(() => setHeroEntering(true), []);
  const handleRevealDone = useCallback(() => {
    setReveal(false);
    setHeroEntering(false);
  }, []);

  const remainingMs = arrived ? 0 : countdown.remainingMs;

  return (
    <div className="app" id="top">
      <AtmosphereCanvas />

      <div id="site-shell" className="site-shell" inert={reveal ? true : undefined}>
        <a className="skip-link" href="#main-content">
          {content.ui.skipToContent}
        </a>

        <SiteHeader unlocked={unlocked} onTogglePreview={handleTogglePreview} />

        <main id="main-content" tabIndex={-1}>
          {unlocked ? (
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

        {unlocked ? <Footer unlocked onTogglePreview={handleTogglePreview} /> : null}
      </div>

      {reveal ? <MidnightReveal onLift={handleRevealLift} onDone={handleRevealDone} /> : null}
      <TouchEffects />
    </div>
  );
}
