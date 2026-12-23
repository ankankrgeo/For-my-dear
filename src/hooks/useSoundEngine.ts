import { useEffect, useSyncExternalStore } from 'react';
import { bgmEngine } from '../audio/bgmEngine';
import { haptic, soundEngine, type SoundName, type SoundPointerType } from '../audio/soundEngine';
import { voiceEngine } from '../audio/voiceEngine';
import { useReducedMotion } from './useReducedMotion';

export function useSoundMuted(): boolean {
  return useSyncExternalStore(soundEngine.subscribe, soundEngine.getMutedSnapshot, soundEngine.getMutedSnapshot);
}

export function useMusicMuted(): boolean {
  return useSyncExternalStore(bgmEngine.subscribe, bgmEngine.getMutedSnapshot, bgmEngine.getMutedSnapshot);
}

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  '[role="button"]:not([aria-disabled="true"])',
  '[data-sound]',
].join(',');

const HOVER_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="slider"]',
].join(',');

const CLICK_SOUNDS: ReadonlySet<SoundName> = new Set([
  'tap',
  'touch',
  'open',
  'close',
  'sectionEnter',
  'scrollDetent',
  'celebrate',
]);

const SECTION_COOLDOWN_MS = 900;

function normalizePointerType(value: string): SoundPointerType {
  if (value === 'mouse' || value === 'touch' || value === 'pen') return value;
  return 'unknown';
}

/**
 * App-wide UI soundscape. Call once from App.
 *
 * - Unlocks the audio context on the first pointer/touch/key gesture.
 * - Delegates tap/touch/hover sounds so individual controls stay simple.
 * - Holds the SFX bus at zero while any voice note is playing.
 * - Fires one warm section chime per entry via IntersectionObserver (never on
 *   raw scroll pixels, never with React state), disabled under reduced motion.
 */
export function useSoundscape(enabled: boolean): void {
  const reducedMotion = useReducedMotion();

  // Gesture unlock: creating the AudioContext is deferred until a real gesture.
  // While the wax seal is still locked the app is disabled here, so BGM can
  // never start before the seal is broken. The seal's own unlock gesture hands
  // the first play straight to the engines.
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const unlock = () => {
      try {
        soundEngine.unlock();
        bgmEngine.onUserGesture();
      } catch {
        // Audio is progressive: restricted browsers simply stay silent.
      }
    };
    const options: AddEventListenerOptions = { capture: true, passive: true };
    document.addEventListener('pointerdown', unlock, options);
    document.addEventListener('touchstart', unlock, options);
    document.addEventListener('keydown', unlock, options);
    return () => {
      document.removeEventListener('pointerdown', unlock, options);
      document.removeEventListener('touchstart', unlock, options);
      document.removeEventListener('keydown', unlock, options);
    };
  }, [enabled]);

  // Background music pauses gently when the tab is hidden and returns on focus.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      try {
        bgmEngine.setPageHidden(document.hidden);
      } catch {
        // Visibility sync is best-effort.
      }
    };
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      try {
        bgmEngine.setPageHidden(true);
      } catch {
        // Ignore teardown failures in restricted audio stacks.
      }
    };
  }, []);

  // Voice-note auto-ducking: the active engine plus any DOM audio elements.
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const setDucking = (source: string, active: boolean) => {
      try {
        soundEngine.setDucking(source, active);
        bgmEngine.setDucking(source, active);
      } catch {
        // Ducking must never break playback or the page.
      }
    };

    const syncEngine = () => {
      setDucking('voice-engine', voiceEngine.getSnapshot().status === 'playing');
    };
    syncEngine();
    const unsubscribe = voiceEngine.subscribe(syncEngine);

    const activeAudio = new Set<HTMLAudioElement>();
    const isAudio = (target: EventTarget | null): target is HTMLAudioElement =>
      typeof HTMLAudioElement !== 'undefined' && target instanceof HTMLAudioElement;

    const onPlay = (event: Event) => {
      if (!isAudio(event.target)) return;
      activeAudio.add(event.target);
      setDucking('dom-audio', true);
    };
    const onStop = (event: Event) => {
      if (!isAudio(event.target)) return;
      if (activeAudio.delete(event.target)) {
        setDucking('dom-audio', activeAudio.size > 0);
      }
    };

    document.addEventListener('play', onPlay, true);
    document.addEventListener('pause', onStop, true);
    document.addEventListener('ended', onStop, true);
    return () => {
      unsubscribe();
      document.removeEventListener('play', onPlay, true);
      document.removeEventListener('pause', onStop, true);
      document.removeEventListener('ended', onStop, true);
      setDucking('voice-engine', false);
      setDucking('dom-audio', false);
    };
  }, []);

  // Delegated tactile feedback: tap/touch on click, micro-tick on fine pointer hover.
  useEffect(() => {
    if (typeof document === 'undefined') return;

    let lastPointerType: SoundPointerType = 'mouse';
    let lastPointerAt = 0;
    let lastHoverTarget: Element | null = null;

    const onPointerDown = (event: PointerEvent) => {
      lastPointerType = normalizePointerType(event.pointerType);
      lastPointerAt = performance.now();
    };

    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(INTERACTIVE_SELECTOR) : null;
      if (!target || target.getAttribute('aria-disabled') === 'true') return;

      const explicit = target.dataset.sound;
      if (explicit === 'none') return;

      let pointerType: SoundPointerType;
      if (event.detail === 0) pointerType = 'keyboard';
      else if (lastPointerAt > 0 && performance.now() - lastPointerAt < 1200) pointerType = lastPointerType;
      else pointerType = 'mouse';
      const isTouch = pointerType === 'touch' || pointerType === 'pen';

      if (explicit === 'touch') {
        soundEngine.play('touch', { pointerType });
        if (isTouch) haptic(8);
        return;
      }

      if (explicit && CLICK_SOUNDS.has(explicit as SoundName)) {
        const sound = explicit as SoundName;
        soundEngine.play(sound, { pointerType });
        if (isTouch) haptic(sound === 'touch' ? 8 : 5);
        return;
      }

      soundEngine.play('tap', { pointerType });
      if (isTouch) haptic(5);
    };

    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(HOVER_SELECTOR) : null;
      if (!target || target.getAttribute('data-sound') === 'none') {
        lastHoverTarget = null;
        return;
      }
      if (target === lastHoverTarget) return;
      lastHoverTarget = target;
      if (target.getAttribute('aria-disabled') === 'true') return;
      soundEngine.play('hover', { pointerType: 'mouse' });
    };

    document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    document.addEventListener('click', onClick, { capture: true, passive: true });
    if (!reducedMotion) document.addEventListener('pointerover', onPointerOver, { capture: true, passive: true });

    return () => {
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
      document.removeEventListener('click', onClick, { capture: true });
      document.removeEventListener('pointerover', onPointerOver, { capture: true });
    };
  }, [reducedMotion]);

  // One section chime per entry, with a cooldown; the first observation only primes state.
  useEffect(() => {
    if (!enabled || reducedMotion || typeof document === 'undefined') return;
    if (typeof IntersectionObserver === 'undefined') return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-sound-section]'));
    if (sections.length === 0) return;

    const initialized = new WeakSet<Element>();
    const inView = new WeakSet<Element>();
    let lastPlayedAt = Number.NEGATIVE_INFINITY;
    let observer: IntersectionObserver;

    try {
      observer = new IntersectionObserver(
        (entries) => {
          try {
            entries.forEach((entry) => {
              const el = entry.target;
              if (!initialized.has(el)) {
                initialized.add(el);
                if (entry.isIntersecting) inView.add(el);
                return;
              }

              if (entry.isIntersecting) {
                if (inView.has(el)) return;
                inView.add(el);
                const now = performance.now();
                if (now - lastPlayedAt < SECTION_COOLDOWN_MS) return;
                lastPlayedAt = now;
                soundEngine.play('sectionEnter');
              } else {
                inView.delete(el);
              }
            });
          } catch {
            // A chime is optional; never let observation errors surface.
          }
        },
        { threshold: 0.2, rootMargin: '-20% 0px -15% 0px' },
      );
      sections.forEach((section) => observer.observe(section));
    } catch {
      return;
    }
    return () => {
      try {
        observer.disconnect();
      } catch {
        // Ignore teardown failures.
      }
    };
  }, [enabled, reducedMotion]);
}
