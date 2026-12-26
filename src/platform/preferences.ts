/**
 * Small settings that belong to this computer, not to a campaign, such as the
 * music volume. Kept in the browser's local storage; if that is not
 * available, they last until the game closes.
 *
 * Depends on: nothing.
 */

const VOLUME_KEY = 'worldly.music-volume';
const USUAL_VOLUME = 0.5;

/** The music volume, from 0 to 1. Anything unreadable gives the usual one. */
export function loadMusicVolume(): number {
  try {
    const text = localStorage.getItem(VOLUME_KEY);
    const value = text === null ? NaN : Number(text);
    return value >= 0 && value <= 1 ? value : USUAL_VOLUME;
  } catch {
    return USUAL_VOLUME;
  }
}

/** Remembers the music volume. */
export function saveMusicVolume(volume: number): void {
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // Storage is off: the volume still holds until the game closes.
  }
}
