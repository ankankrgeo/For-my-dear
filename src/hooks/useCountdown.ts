import { useEffect, useRef, useState } from 'react';

export interface CountdownState {
  remainingMs: number;
  past: boolean;
}

/**
 * Ticks on second boundaries and calls onReachZero once when the local target passes.
 * When inactive, it holds a stable snapshot without scheduling timers.
 */
export function useCountdown(targetMs: number, active: boolean, onReachZero?: () => void): CountdownState {
  const [remainingMs, setRemainingMs] = useState(() => Math.max(0, targetMs - Date.now()));
  const onReachZeroRef = useRef(onReachZero);
  onReachZeroRef.current = onReachZero;

  useEffect(() => {
    if (!active) return;

    let timer = 0;
    let cancelled = false;
    let fired = false;
    const initial = Math.max(0, targetMs - Date.now());
    setRemainingMs(initial);
    if (initial === 0) return;

    const tick = () => {
      if (cancelled) return;
      const now = Date.now();
      const remaining = Math.max(0, targetMs - now);
      setRemainingMs(remaining);
      if (remaining <= 0) {
        if (!fired) {
          fired = true;
          onReachZeroRef.current?.();
        }
        return;
      }
      // Land on the next wall-clock second so digits change when the clock does.
      const delay = Math.min(remaining, 1000 - (now % 1000) + 12);
      timer = window.setTimeout(tick, Math.max(16, delay));
    };

    tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [active, targetMs]);

  return { remainingMs: active ? remainingMs : Math.max(0, targetMs - Date.now()), past: active ? remainingMs <= 0 : Date.now() >= targetMs };
}
