import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic, soundEngine } from './audio/soundEngine';
import { AtmosphereCanvas } from './components/AtmosphereCanvas';
import { ExperienceView } from './components/ExperienceView';
import { Footer } from './components/Footer';
import { MidnightCurtain } from './components/MidnightCurtain';
import { SiteHeader } from './components/SiteHeader';
import { ThresholdView } from './components/ThresholdView';
import { TouchEffects } from './components/TouchEffects';
import { content } from './data/content';
import { useCountdown } from './hooks/useCountdown';
import { useSoundscape } from './hooks/useSoundEngine';
import { preloadMemoryImages } from './lib/imagePreloader';
import { NEW_YEAR_TARGET } from './lib/time';

type ForcedMode = 'locked' | 'unlocked' | null;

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

export default function App() {
  // forced === null follows the local clock; preview links/toggles override it.
  const [forced, setForced] = useState<ForcedMode>(() => (readPreviewParam() ? 'unlocked' : null));
  const [arrived, setArrived] = useState<boolean>(() => Date.now() >= NEW_YEAR_TARGET);
  const countdown = useCountdown(NEW_YEAR_TARGET, !arrived, () => setArrived(true));

  const timeReached = arrived || countdown.past;
  const unlocked = forced === 'unlocked' || (forced === null && timeReached);

  useSoundscape(unlocked);

  // Quietly warm the memory photos after first paint; never blocks render.
  useEffect(() => {
    const cancelPreload = preloadMemoryImages(content.memories.items);
    return cancelPreload;
  }, []);

  const [curtainOpen, setCurtainOpen] = useState(false);
  const [heroEntering, setHeroEntering] = useState(false);
  const wasUnlocked = useRef(unlocked);

  const featuredMemory = content.memories.items[0];

  useEffect(() => {
    const was = wasUnlocked.current;
    wasUnlocked.current = unlocked;

    if (!was && unlocked && forced === null) {
      // The clock reached midnight: hold the curtain, then lift into the keepsake.
      soundEngine.play('celebrate');
      haptic([10, 28, 12]);
      window.scrollTo(0, 0);
      setHeroEntering(false);
      setCurtainOpen(true);
    }

    if (!unlocked) {
      setCurtainOpen(false);
      setHeroEntering(false);
      window.scrollTo(0, 0);
    }
  }, [unlocked, forced]);

  const handleTogglePreview = useCallback(() => {
    if (unlocked) {
      soundEngine.play('close');
      haptic(6);
      setForced('locked');
      syncPreviewParam(false);
    } else {
      soundEngine.play('open');
      haptic(6);
      setForced('unlocked');
      syncPreviewParam(true);
    }
  }, [unlocked]);

  const handleOpenNow = useCallback(() => {
    soundEngine.play('celebrate');
    haptic([10, 28, 12]);
    setForced(null);
    syncPreviewParam(false);
  }, []);

  const handleCurtainDone = useCallback(() => setCurtainOpen(false), []);
  const handleCurtainLift = useCallback(() => setHeroEntering(true), []);

  const remainingMs = arrived ? 0 : countdown.remainingMs;

  return (
    <div className="app" id="top">
      <AtmosphereCanvas />

      <div id="site-shell" className="site-shell" inert={curtainOpen ? true : undefined}>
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

      <MidnightCurtain active={curtainOpen} onDone={handleCurtainDone} onLift={handleCurtainLift} />
      <TouchEffects />
    </div>
  );
}
