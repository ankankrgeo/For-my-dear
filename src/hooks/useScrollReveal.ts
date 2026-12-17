import { useEffect, type RefObject } from 'react';
import { useReducedMotion } from './useReducedMotion';

/**
 * Progressive scroll reveals. Elements already near/in the viewport stay visible;
 * only elements below the fold are marked pending and then revealed once.
 * Under reduced motion, nothing is hidden or observed.
 */
export function useScrollReveal(rootRef: RefObject<HTMLElement | null>, enabled: boolean): void {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!enabled || reducedMotion) return;
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const elements = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (elements.length === 0) return;

    const pending: HTMLElement[] = [];
    const reveal = (el: HTMLElement, delay = 0) => {
      if (delay > 0) {
        window.setTimeout(() => {
          el.classList.remove('is-pending');
          el.classList.add('is-revealed');
        }, delay);
      } else {
        el.classList.remove('is-pending');
        el.classList.add('is-revealed');
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target as HTMLElement;
          reveal(el);
          observer.unobserve(el);
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -4% 0px' },
    );

    const viewportH = window.innerHeight || 800;
    elements.forEach((el) => {
      const rect = el.getBoundingClientRect();
      // Already visible or above the fold: leave alone, never flash.
      if (rect.top < viewportH * 0.94 && rect.bottom > 0) return;
      el.classList.add('is-pending');
      pending.push(el);
      observer.observe(el);
    });

    return () => {
      observer.disconnect();
      pending.forEach((el) => el.classList.remove('is-pending'));
    };
  }, [enabled, reducedMotion, rootRef]);
}
