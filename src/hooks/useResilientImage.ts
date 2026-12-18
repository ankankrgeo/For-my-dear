import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { isImagePreloaded, markImagePreloaded } from '../lib/imagePreloader';

export const PHOTO_FALLBACK_HOLD_MS = 500;

const MAX_RETRIES = 2;
const RETRY_BACKOFF_MS = [220, 520];

export interface ResilientImageState {
  imgRef: RefObject<HTMLImageElement | null>;
  /** Attach to the outer photo frame so the 500ms hold starts only when visible. */
  frameRef: RefObject<HTMLDivElement | null>;
  /** Current URL to hand to <img> (carries a retry token after a failure). */
  currentSrc: string;
  attempt: number;
  /** True once the real photo should be painted at opacity: 1. */
  loaded: boolean;
  /** True after all retries are exhausted or when there is no src. */
  failed: boolean;
  onLoad: () => void;
  onError: () => void;
}

function withRetryToken(src: string, attempt: number): string {
  if (attempt <= 0 || !src) return src;
  if (/^(data|blob):/i.test(src)) return src;
  try {
    const separator = src.includes('?') ? '&' : '?';
    return `${src}${separator}retry=${attempt}`;
  } catch {
    return src;
  }
}

function imageIsComplete(img: HTMLImageElement | null): boolean {
  if (!img) return false;
  try {
    return img.complete && img.naturalWidth > 0;
  } catch {
    return false;
  }
}

/**
 * Shared photo-loading state for hero, collage, and lightbox images:
 * - catches cached images that finished before React attached onLoad;
 * - retries transient failures twice with a short backoff before falling back;
 * - holds the engraved plate for at least minHoldMs when it was actually shown.
 * The owning component must be keyed by src when the source can change.
 */
export function useResilientImage(src: string, minHoldMs = 0): ResilientImageState {
  const hasSrc = Boolean(src);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<boolean>(() => hasSrc && isImagePreloaded(src));
  const [failed, setFailed] = useState<boolean>(!hasSrc);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const revealTimerRef = useRef(0);
  const retryTimerRef = useRef(0);
  const generationRef = useRef(0);
  const handledAttemptRef = useRef(-1);
  const loadedRef = useRef(loaded);
  const mountedRef = useRef(true);
  const minHoldRef = useRef(minHoldMs);
  const srcRef = useRef(src);

  loadedRef.current = loaded;
  minHoldRef.current = minHoldMs;
  srcRef.current = src;

  const isFrameVisible = useCallback((): boolean => {
    if (minHoldRef.current <= 0) return true;
    try {
      const rect = frameRef.current?.getBoundingClientRect();
      if (!rect) return true;
      const viewportH = window.innerHeight || document.documentElement.clientHeight || 800;
      return rect.bottom > 0 && rect.top < viewportH;
    } catch {
      return true;
    }
  }, []);

  const scheduleReveal = useCallback((token: number) => {
    const hold = minHoldRef.current;
    const startedAt = holdStartRef.current;
    const elapsed = startedAt == null ? hold : performance.now() - startedAt;
    const remaining = Math.max(0, hold - elapsed);

    window.clearTimeout(revealTimerRef.current);
    if (remaining <= 0) {
      setLoaded(true);
      return;
    }
    revealTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current || token !== generationRef.current) return;
      setLoaded(true);
    }, remaining);
  }, []);

  const handleReady = useCallback(
    (attemptAtReady: number) => {
      if (!srcRef.current || loadedRef.current) return;
      if (handledAttemptRef.current === attemptAtReady) return;
      handledAttemptRef.current = attemptAtReady;

      const token = ++generationRef.current;
      markImagePreloaded(srcRef.current);

      const finish = () => {
        if (!mountedRef.current || token !== generationRef.current) return;
        // If the fallback is on screen right now, start the clock here as a
        // belt-and-braces backup for browsers without IntersectionObserver.
        if (holdStartRef.current == null && isFrameVisible()) {
          holdStartRef.current = performance.now();
        }
        scheduleReveal(token);
      };

      const img = imgRef.current;
      try {
        if (img && typeof img.decode === 'function') {
          img.decode().then(finish, finish);
        } else {
          finish();
        }
      } catch {
        finish();
      }
    },
    [scheduleReveal, isFrameVisible],
  );

  const handleError = useCallback(() => {
    window.clearTimeout(revealTimerRef.current);
    generationRef.current += 1;
    handledAttemptRef.current = -1;
    loadedRef.current = false;
    setLoaded(false);

    if (holdStartRef.current == null && isFrameVisible()) {
      holdStartRef.current = performance.now();
    }

    if (attempt >= MAX_RETRIES) {
      setFailed(true);
      return;
    }

    const delay = RETRY_BACKOFF_MS[Math.min(attempt, RETRY_BACKOFF_MS.length - 1)] ?? 300;
    window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setAttempt((previous) => previous + 1);
    }, delay);
  }, [attempt, isFrameVisible]);

  // Cached-image race guard: on mount, src change, and each retry, check the
  // DOM node itself before paint. If the bytes are already ready before the
  // fallback ever painted, show the photo immediately with no hold.
  useLayoutEffect(() => {
    if (!hasSrc || failed) return;

    const img = imgRef.current;
    if (imageIsComplete(img)) {
      if (holdStartRef.current == null) {
        handledAttemptRef.current = attempt;
        loadedRef.current = true;
        markImagePreloaded(srcRef.current);
        setLoaded(true);
      } else {
        handleReady(attempt);
      }
      return;
    }

    if (!loadedRef.current && holdStartRef.current == null && isFrameVisible()) {
      holdStartRef.current = performance.now();
    }
  }, [attempt, hasSrc, failed, handleReady, isFrameVisible]);

  // Below-fold cards start their 500ms fallback hold only once they scroll
  // into view; if the photo already loaded offscreen, it reveals with no hold.
  useEffect(() => {
    if (!hasSrc || failed || loaded || minHoldMs <= 0) return;
    if (holdStartRef.current != null) return;
    const frame = frameRef.current;
    if (!frame || typeof IntersectionObserver === 'undefined') return;

    let observer: IntersectionObserver | null = null;
    try {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            if (!loadedRef.current && holdStartRef.current == null) {
              holdStartRef.current = performance.now();
            }
            try {
              observer?.unobserve(entry.target);
            } catch {
              // Best-effort disconnect; the timestamp is already recorded.
            }
          });
        },
        { threshold: 0.05 },
      );
      observer.observe(frame);
    } catch {
      observer = null;
    }

    return () => {
      try {
        observer?.disconnect();
      } catch {
        // Ignore teardown failures.
      }
    };
  }, [hasSrc, failed, loaded, minHoldMs]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.clearTimeout(revealTimerRef.current);
      window.clearTimeout(retryTimerRef.current);
      generationRef.current += 1;
      handledAttemptRef.current = -1;
    };
  }, []);

  const onLoad = useCallback(() => handleReady(attempt), [attempt, handleReady]);

  return {
    imgRef,
    frameRef,
    currentSrc: withRetryToken(src, attempt),
    attempt,
    loaded,
    failed,
    onLoad,
    onError: handleError,
  };
}
