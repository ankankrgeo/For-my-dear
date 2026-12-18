import { useEffect, type RefObject } from 'react';
import { useReducedMotion } from './useReducedMotion';

const VIEWPORT_REVEAL_RATIO = 0.94;
const FAILSAFE_SWEEPS_MS = [80, 480, 1400];

/**
 * Progressive scroll reveals. Elements already in or above the viewport on
 * reload stay visible immediately; only below-fold elements are marked pending.
 * IntersectionObserver is backed by a scroll/resize rect sweep, delayed
 * fail-safe sweeps, and cleanup that always strips any lingering pending class
 * so a missed callback can never leave content hidden at opacity: 0.
 */
export function useScrollReveal(rootRef: RefObject<HTMLElement | null>, enabled: boolean): void {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!enabled || reducedMotion || typeof window === 'undefined') return;
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const elements = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (elements.length === 0) return;

    const pending = new Set<HTMLElement>();
    let observer: IntersectionObserver | null = null;
    let rafId = 0;
    let stopped = false;
    const timers: number[] = [];

    const revealNow = (el: HTMLElement) => {
      el.classList.remove('is-pending');
      el.classList.add('is-revealed');
    };

    const isAtOrAboveFold = (el: HTMLElement): boolean => {
      try {
        const rect = el.getBoundingClientRect();
        const viewportH = window.innerHeight || document.documentElement.clientHeight || 800;
        // Negative/zero top means the element is already above the fold too.
        return rect.top < viewportH * VIEWPORT_REVEAL_RATIO;
      } catch {
        return true;
      }
    };

    const revealPendingVisible = () => {
      rafId = 0;
      if (stopped) return;
      pending.forEach((el) => {
        if (!isAtOrAboveFold(el)) return;
        revealNow(el);
        pending.delete(el);
        try {
          observer?.unobserve(el);
        } catch {
          // The sweep already revealed the element; observer cleanup is best-effort.
        }
      });
    };

    const scheduleSweep = () => {
      if (stopped || rafId) return;
      try {
        rafId = window.requestAnimationFrame(revealPendingVisible);
      } catch {
        revealPendingVisible();
      }
    };

    const revealEverything = () => {
      stopped = true;
      pending.forEach((el) => revealNow(el));
      pending.clear();
      try {
        observer?.disconnect();
      } catch {
        // Nothing else to detach.
      }
    };

    try {
      observer = new IntersectionObserver(
        (entries) => {
          try {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              const el = entry.target as HTMLElement;
              if (!pending.has(el)) return;
              revealNow(el);
              pending.delete(el);
              observer?.unobserve(el);
            });
            scheduleSweep();
          } catch {
            revealEverything();
          }
        },
        { threshold: 0.08, rootMargin: '0px 0px -4% 0px' },
      );
    } catch {
      // No observer support: leave every element in its visible default state.
      return;
    }

    elements.forEach((el) => {
      // Already visible or above the current scroll position on reload: leave
      // untouched so there is never a flash or hidden section on scroll-up.
      if (isAtOrAboveFold(el)) {
        el.classList.remove('is-pending');
        return;
      }
      el.classList.add('is-pending');
      pending.add(el);
      try {
        observer?.observe(el);
      } catch {
        revealNow(el);
        pending.delete(el);
      }
    });

    if (pending.size === 0) {
      try {
        observer.disconnect();
      } catch {
        // Ignore.
      }
      return;
    }

    const onViewportChange = () => scheduleSweep();
    window.addEventListener('scroll', onViewportChange, { passive: true });
    window.addEventListener('resize', onViewportChange, { passive: true });
    window.addEventListener('pageshow', onViewportChange);
    document.addEventListener('visibilitychange', onViewportChange);

    FAILSAFE_SWEEPS_MS.forEach((delay) => {
      timers.push(
        window.setTimeout(() => {
          if (!stopped) revealPendingVisible();
        }, delay),
      );
    });
    scheduleSweep();

    return () => {
      stopped = true;
      window.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('pageshow', onViewportChange);
      document.removeEventListener('visibilitychange', onViewportChange);
      if (rafId) window.cancelAnimationFrame(rafId);
      timers.forEach((timer) => window.clearTimeout(timer));
      try {
        observer?.disconnect();
      } catch {
        // Ignore teardown failures.
      }
      // Cleanup must never strand an element at opacity: 0.
      pending.forEach((el) => el.classList.remove('is-pending'));
    };
  }, [enabled, reducedMotion, rootRef]);
}
