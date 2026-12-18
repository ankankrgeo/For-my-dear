import { useEffect, useState } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function readReducedMotion(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  } catch {
    return false;
  }
}

/** Live-tracks the user's reduced-motion preference, degrading to calm default. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(readReducedMotion);

  useEffect(() => {
    try {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const media = window.matchMedia(REDUCED_MOTION_QUERY);
      const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);

      if (typeof media.addEventListener === 'function') {
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
      }
      // Older Safari/iOS fallback.
      if (typeof media.addListener === 'function') {
        media.addListener(onChange);
        return () => media.removeListener(onChange);
      }
    } catch {
      // MatchMedia can throw in restricted browser modes; keep the default.
    }
  }, []);

  return reduced;
}
