export const WISH_STORAGE_KEY = 'rinky-2027-wish-v1';
export const WISH_MAX_LENGTH = 280;
export const SOUND_MUTED_STORAGE_KEY = 'rinky-2027-sound-muted-v1';
export const MUSIC_MUTED_STORAGE_KEY = 'rinky-2027-music-muted-v1';
export const MIDNIGHT_SEEN_STORAGE_KEY = 'rinky-2027-midnight-seen-v1';

export interface StoredWish {
  text: string;
  sealedAt: string;
}

function isStoredWish(value: unknown): value is StoredWish {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<StoredWish>;
  return (
    typeof candidate.text === 'string' &&
    candidate.text.trim().length > 0 &&
    typeof candidate.sealedAt === 'string' &&
    !Number.isNaN(new Date(candidate.sealedAt).getTime())
  );
}

/** Returns the saved wish, or null. Never throws, even in locked-down browsers. */
export function readStoredWish(): StoredWish | null {
  try {
    const raw = window.localStorage.getItem(WISH_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isStoredWish(parsed)) return null;
    return { text: parsed.text.trim().slice(0, WISH_MAX_LENGTH), sealedAt: parsed.sealedAt };
  } catch {
    return null;
  }
}

/** Stores the wish. Returns false when storage is unavailable or full. */
export function writeStoredWish(wish: StoredWish): boolean {
  try {
    window.localStorage.setItem(WISH_STORAGE_KEY, JSON.stringify(wish));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredWish(): boolean {
  try {
    window.localStorage.removeItem(WISH_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function isStorageAvailable(): boolean {
  try {
    const probe = '__rinky_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** UI sound is on by default; only an explicit opt-out is persisted. */
export function readSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.localStorage.getItem(SOUND_MUTED_STORAGE_KEY);
    return stored === '1' || stored === 'true';
  } catch {
    return false;
  }
}

export function writeSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (muted) window.localStorage.setItem(SOUND_MUTED_STORAGE_KEY, '1');
    else window.localStorage.removeItem(SOUND_MUTED_STORAGE_KEY);
  } catch {
    // Storage can be unavailable; the in-memory toggle still works for this visit.
  }
}

/** Background music is on by default; only an explicit opt-out is persisted. */
export function readMusicMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.localStorage.getItem(MUSIC_MUTED_STORAGE_KEY);
    return stored === '1' || stored === 'true';
  } catch {
    return false;
  }
}

export function writeMusicMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (muted) window.localStorage.setItem(MUSIC_MUTED_STORAGE_KEY, '1');
    else window.localStorage.removeItem(MUSIC_MUTED_STORAGE_KEY);
  } catch {
    // Storage can be unavailable; the in-memory toggle still works for this visit.
  }
}

/** True once the midnight reveal has played on this device (post-midnight entry). */
export function readMidnightSeen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MIDNIGHT_SEEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeMidnightSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MIDNIGHT_SEEN_STORAGE_KEY, '1');
  } catch {
    // Storage can be unavailable; the ceremony still plays for this visit.
  }
}
