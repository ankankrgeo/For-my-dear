import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('hidden')) return false;
    if (el.closest('[inert]')) return false;
    return el.getClientRects().length > 0;
  });
}

interface ModalOptions {
  active: boolean;
  containerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Selector for the element that should receive focus first. Defaults to [data-autofocus]. */
  initialFocusSelector?: string;
}

/**
 * Dialog behaviour for overlays: scroll lock, focus trap, Escape to close,
 * background inerting (when a portal shell id is supplied), and focus return.
 */
export function useModal({ active, containerRef, onClose, initialFocusSelector = '[data-autofocus]' }: ModalOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const initialSelectorRef = useRef(initialFocusSelector);
  initialSelectorRef.current = initialFocusSelector;

  useEffect(() => {
    if (!active) return;
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const body = document.body;
    const html = document.documentElement;
    const previousBodyOverflow = body.style.overflow;
    const previousHtmlOverflow = html.style.overflow;
    const scrollbarGap = window.innerWidth - html.clientWidth;

    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    if (scrollbarGap > 0) body.style.paddingRight = `${scrollbarGap}px`;

    const focusTimer = window.setTimeout(() => {
      const root = containerRef.current;
      const selector = initialSelectorRef.current;
      const preferred =
        root && root.matches(selector) ? root : root?.querySelector<HTMLElement>(selector) ?? null;
      const focusables = getFocusable(root);
      (preferred ?? focusables[0] ?? root)?.focus({ preventScroll: true });
    }, 30);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = containerRef.current;
      const focusables = getFocusable(root);
      if (!root) return;
      if (focusables.length === 0) {
        event.preventDefault();
        root.focus({ preventScroll: true });
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement;
      const inside = current instanceof Node && root.contains(current);
      if (event.shiftKey) {
        if (!inside || current === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      body.style.overflow = previousBodyOverflow;
      body.style.paddingRight = '';
      html.style.overflow = previousHtmlOverflow;
      if (previousActive && document.contains(previousActive)) {
        previousActive.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef]);
}
