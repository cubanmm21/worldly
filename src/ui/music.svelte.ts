/**
 * Music: one track at a time, faded into the next. Missing files are no
 * error; the game is then quiet. See docs/design/audio.md.
 *
 * For now the tracks are placeholders in /placeholders/music, which is not in
 * the repository and stops release builds (vite.config.ts).
 *
 * Depends on: platform/preferences.ts, Svelte 5 runes.
 */
import { loadMusicVolume, saveMusicVolume } from '../platform/preferences';

/** Every track, by where it plays, with the name of its file. */
const TRACKS = { menu: 'main-theme', world: 'open-country', combat: 'combat-road' } as const;
/** A moment that has its own music. */
export type Track = keyof typeof TRACKS;

/** How long one track takes to fade into the next, in milliseconds. A fight comes suddenly. */
const FADE: Readonly<Record<Track, number>> = { menu: 2500, world: 2500, combat: 700 };
/** Quiet between two plays of the same track, in milliseconds, so it does not tire. */
const PAUSE: Readonly<Record<Track, number>> = { menu: 4000, world: 45_000, combat: 0 };

const files = import.meta.glob<string>('/placeholders/music/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Plays the music. */
class Music {
  /** From 0 to 1, as the player set it. */
  volume = $state(loadMusicVolume());
  /** Whether there is any music to play. */
  readonly available = Object.keys(files).length > 0;

  #track: Track | undefined;
  #playing: HTMLAudioElement | undefined;
  #again: ReturnType<typeof setTimeout> | undefined;

  /** Changes to a track. Does nothing if it is already playing. */
  play(track: Track): void {
    if (track === this.#track) return;
    this.#track = track;
    clearTimeout(this.#again);
    if (this.#playing) fade(this.#playing, () => 0, FADE[track]);
    this.#playing = undefined;
    const url = files[`/placeholders/music/${TRACKS[track]}.mp3`];
    if (url === undefined) return;
    const audio = new Audio(url);
    audio.volume = 0;
    // Without a pause the browser repeats it by itself, with less of a gap.
    audio.loop = PAUSE[track] === 0;
    this.#playing = audio;
    audio.addEventListener('ended', () => {
      this.#again = setTimeout(() => void audio.play().catch(() => undefined), PAUSE[track]);
    });
    this.#begin(audio, track);
  }

  /** Sets and remembers the volume. */
  setVolume(volume: number): void {
    this.volume = volume;
    if (this.#playing) this.#playing.volume = loudness(volume);
    saveMusicVolume(volume);
  }

  /** Starts a track. Browsers allow no sound before the first press, so it may have to wait. */
  #begin(audio: HTMLAudioElement, track: Track): void {
    audio.play().then(
      () => {
        fade(audio, () => (audio === this.#playing ? loudness(this.volume) : 0), FADE[track]);
      },
      () => {
        const retry = (): void => {
          removeEventListener('pointerup', retry);
          removeEventListener('keyup', retry);
          if (audio === this.#playing) this.#begin(audio, track);
        };
        addEventListener('pointerup', retry);
        addEventListener('keyup', retry);
      },
    );
  }
}

/** Ears hear loudness on a curve, so the middle of the slider should sound like the middle. */
function loudness(volume: number): number {
  return volume * volume;
}

/** Eases a track to a volume, and stops it if that is silence and another took over. */
function fade(audio: HTMLAudioElement, goal: () => number, lasts: number): void {
  const from = audio.volume;
  const start = performance.now();
  const timer = setInterval(() => {
    const t = Math.min(1, (performance.now() - start) / lasts);
    audio.volume = from + (goal() - from) * t;
    if (t < 1) return;
    clearInterval(timer);
    if (goal() === 0 && audio.volume === 0) audio.pause();
  }, 50);
}

/** The game's music. */
export const music = new Music();
