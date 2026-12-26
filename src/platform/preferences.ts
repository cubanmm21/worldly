/**
 * Small settings that belong to this computer, not to a campaign, such as the
 * music volume, the graphics, and how often people speak. Kept in the browser's local storage; if that
 * is not available, they last until the game closes.
 *
 * Depends on: nothing.
 */

/** What can be remembered, with the name each is kept under. */
const KEYS = {
  volume: 'worldly.music-volume',
  graphics: 'worldly.graphics',
  learnt: 'worldly.learnt',
  remarks: 'worldly.remarks',
} as const;
const USUAL_VOLUME = 0.5;

/** Reads a setting. Whoever asks must check it: the player could have changed it by hand. */
export function loadPreference(name: keyof typeof KEYS): unknown {
  try {
    return JSON.parse(localStorage.getItem(KEYS[name]) ?? 'null');
  } catch {
    return null;
  }
}

/** Remembers a setting. */
export function savePreference(name: keyof typeof KEYS, value: unknown): void {
  try {
    localStorage.setItem(KEYS[name], JSON.stringify(value));
  } catch {
    // Storage is off: the setting still holds until the game closes.
  }
}

/** The music volume, from 0 to 1. Anything unreadable gives the usual one. */
export function loadMusicVolume(): number {
  const value = loadPreference('volume');
  return typeof value === 'number' && value >= 0 && value <= 1 ? value : USUAL_VOLUME;
}

/** Remembers the music volume. */
export function saveMusicVolume(volume: number): void {
  savePreference('volume', volume);
}
