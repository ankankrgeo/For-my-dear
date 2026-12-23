/**
 * Trusted clock for the midnight seal.
 *
 * The single canonical target is 2027-01-01 00:00:00 IST. On startup and every
 * return to a visible tab we ask `/api/time` for the server wall clock and pin
 * it to the monotonic `performance.now()` timeline (compensating for half the
 * round-trip latency). That keeps both a pre-load device-clock change and a
 * mid-session clock spoof from opening the seal early. If the endpoint is
 * unavailable (local Vite dev, offline, timeout) we fall back to `Date.now()`.
 */

export const NEW_YEAR_TARGET_MS = new Date('2027-01-01T00:00:00+05:30').getTime();

const SERVER_TIME_URL = '/api/time';
const FETCH_TIMEOUT_MS = 3000;
const MIN_VALID_SERVER_MS = Date.UTC(2020, 0, 1);
const MAX_VALID_SERVER_MS = Date.UTC(2100, 0, 1);

let anchorServerMs: number | null = null;
let anchorPerfMs = 0;
let syncStarted = false;
let listenerAttached = false;
let syncInFlight: Promise<void> | null = null;
const anchorListeners = new Set<() => void>();

function perfNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return 0;
}

export function hasServerTimeAnchor(): boolean {
  return anchorServerMs !== null;
}

/**
 * Best available wall clock: the server-anchored monotonic timeline when we
 * have one, otherwise the device clock as a graceful fallback.
 */
export function getTrustedNow(): number {
  if (anchorServerMs !== null) {
    return anchorServerMs + (perfNow() - anchorPerfMs);
  }
  return Date.now();
}

export function subscribeServerTime(listener: () => void): () => void {
  anchorListeners.add(listener);
  return () => {
    anchorListeners.delete(listener);
  };
}

function notifyAnchor(): void {
  anchorListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A listener failure must never break the clock sync.
    }
  });
}

/**
 * Fetch `/api/time` and re-anchor. Never rejects: network errors, timeouts,
 * non-OK responses, and malformed payloads simply keep the previous anchor or
 * let `getTrustedNow()` fall back to `Date.now()`.
 */
export function syncServerTime(): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve();
  }
  if (syncInFlight) return syncInFlight;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller
    ? window.setTimeout(() => {
        try {
          controller.abort();
        } catch {
          // Aborting an already-finished request is harmless.
        }
      }, FETCH_TIMEOUT_MS)
    : 0;

  const startedAt = perfNow();
  const request = fetch(SERVER_TIME_URL, {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: controller ? controller.signal : undefined,
  })
    .then(async (response) => {
      if (!response.ok) return;
      const payload: unknown = await response.json();
      const candidate =
        typeof payload === 'object' && payload !== null
          ? (payload as { now?: unknown }).now
          : undefined;
      if (
        typeof candidate !== 'number' ||
        !Number.isFinite(candidate) ||
        candidate < MIN_VALID_SERVER_MS ||
        candidate > MAX_VALID_SERVER_MS
      ) {
        return;
      }
      const finishedAt = perfNow();
      const roundTripMs = Math.max(0, finishedAt - startedAt);
      anchorServerMs = candidate + roundTripMs / 2;
      anchorPerfMs = finishedAt;
      notifyAnchor();
    })
    .catch(() => {
      // Keep any previous anchor; otherwise `getTrustedNow()` falls back to Date.now().
    })
    .finally(() => {
      if (timeoutId) window.clearTimeout(timeoutId);
      syncInFlight = null;
    });

  syncInFlight = request;
  return request;
}

/**
 * Idempotent startup wire-up. Runs once when the module is first loaded in a
 * browser and re-syncs whenever the tab returns to the foreground.
 */
export function initServerTimeSync(): void {
  if (syncStarted || typeof window === 'undefined') return;
  syncStarted = true;
  void syncServerTime();

  if (!listenerAttached && typeof document !== 'undefined') {
    listenerAttached = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void syncServerTime();
      }
    });
  }
}

// Kick off the initial fetch on module load in the browser.
if (typeof window !== 'undefined') {
  initServerTimeSync();
}
