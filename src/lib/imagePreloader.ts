import { content, type Memory } from '../data/content';

const loadedUrls = new Set<string>();
const startedUrls = new Set<string>();

const FIRST_WAVE_SIZE = 4;
const BATCH_SIZE = 4;
const INITIAL_DELAY_MS = 80;
const BATCH_GAP_MS = 140;

/** Resolve a memory's final image URL without touching content copy. */
export function resolvePhotoSrc(memory: Pick<Memory, 'src' | 'file'>): string {
  if (memory.src) return memory.src;
  if (!memory.file) return '';
  return `${content.media.photosBase}${memory.file}`;
}

/** True only after the image has loaded (and decoded when supported). */
export function isImagePreloaded(src: string): boolean {
  return Boolean(src) && loadedUrls.has(src);
}

/** Lets the in-app photo component share successful loads with the cache. */
export function markImagePreloaded(src: string): void {
  if (src) loadedUrls.add(src);
}

function loadPreloadImage(url: string, priority: boolean): Promise<void> {
  return new Promise((resolve) => {
    if (!url || loadedUrls.has(url) || startedUrls.has(url)) {
      resolve();
      return;
    }

    startedUrls.add(url);

    let img: HTMLImageElement;
    try {
      img = new Image();
      img.decoding = 'async';
      if (priority) img.setAttribute('fetchpriority', 'high');
    } catch {
      startedUrls.delete(url);
      resolve();
      return;
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      try {
        img.onload = null;
        img.onerror = null;
      } catch {
        // Detached image elements can be picky in older browsers.
      }
      if (ok) {
        loadedUrls.add(url);
      } else {
        startedUrls.delete(url);
      }
      resolve();
    };

    img.onload = () => {
      try {
        if (typeof img.decode === 'function') {
          img.decode().then(
            () => finish(true),
            () => finish(true),
          );
          return;
        }
      } catch {
        // decode() is a progressive enhancement.
      }
      finish(true);
    };
    img.onerror = () => finish(false);

    try {
      img.src = url;
    } catch {
      finish(false);
    }
  });
}

/**
 * Quietly warms the 16 memory photos after mount, non-blocking and throttled:
 * hero/cover + first three collage photos first, then the rest in small batches.
 * Returns a cleanup that cancels pending work without disturbing finished loads.
 */
export function preloadMemoryImages(memories: readonly Memory[]): () => void {
  if (typeof window === 'undefined') return () => {};

  const urls: string[] = [];
  for (const memory of memories) {
    const src = resolvePhotoSrc(memory);
    if (!src || urls.includes(src)) continue;
    if (loadedUrls.has(src) || startedUrls.has(src)) continue;
    urls.push(src);
  }
  if (urls.length === 0) return () => {};

  let disposed = false;
  let timerId = 0;
  let index = 0;
  let wave = 0;

  const runBatch = () => {
    if (disposed) return;
    const size = wave === 0 ? FIRST_WAVE_SIZE : BATCH_SIZE;
    const batch = urls.slice(index, index + size);
    index += batch.length;
    if (batch.length === 0) return;
    const priority = wave === 0;
    wave += 1;

    Promise.all(batch.map((url) => loadPreloadImage(url, priority))).then(() => {
      if (disposed || index >= urls.length) return;
      timerId = window.setTimeout(runBatch, BATCH_GAP_MS);
    });
  };

  timerId = window.setTimeout(runBatch, INITIAL_DELAY_MS);

  return () => {
    disposed = true;
    window.clearTimeout(timerId);
  };
}
