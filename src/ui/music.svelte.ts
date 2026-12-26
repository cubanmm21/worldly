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
export const TRACKS = { menu: 'main-theme', world: 'open-country', combat: 'combat-road' } as const;
/** A moment that has its own music. */
export type Track = keyof typeof TRACKS;

/** How long one track takes to fade into the next, in milliseconds. A fight comes suddenly. */
const FADE: Readonly<Record<Track, number>> = { menu: 2500, world: 2500, combat: 700 };
/** Quiet between two plays of the same track, in milliseconds, so it does not tire. */
const PAUSE: Readonly<Record<Track, number>> = { menu: 4000, world: 45_000, combat: 0 };

/**
 * Tracks that go round without a pause: from which second they jump back, and to
 * which. Both are the first beat of a bar, so the join is not heard, and what
 * comes after, the end of the piece, is never played.
 */
const LOOPS: Partial<Readonly<Record<Track, { from: number; to: number }>>> = {
  combat: { from: 113.629, to: 0.418 },
};
/** How long the end of one round rings on under the next, in milliseconds. */
const RING = 180;

const files = import.meta.glob<string>('/placeholders/music/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Where the file of a track is, or nothing if it is not on this computer. */
export function trackUrl(track: Track): string | undefined {
  return files[`/placeholders/music/${TRACKS[track]}.mp3`];
}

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
    const url = trackUrl(track);
    if (url === undefined) return;
    const audio = new Audio(url);
    audio.volume = 0;
    this.#playing = audio;
    const loop = LOOPS[track];
    if (loop) this.#goRound(audio, url, loop);
    audio.addEventListener('ended', () => {
      this.#again = setTimeout(() => void audio.play().catch(() => undefined), PAUSE[track]);
    });
    this.#begin(audio, track);
  }

  /** Starts the next round of a track on the beat, from a second player that is ready for it. */
  #goRound(audio: HTMLAudioElement, url: string, loop: { from: number; to: number }): void {
    let next: HTMLAudioElement | undefined;
    const listen = (): void => {
      const left = loop.from - audio.currentTime;
      if (audio !== this.#playing || left > 5) return;
      if (!next) {
        next = new Audio(url);
        next.currentTime = loop.to;
      }
      // Told of the time four times a second, which is too seldom to be on the beat.
      if (left > 0.6) return;
      audio.removeEventListener('timeupdate', listen);
      setTimeout(
        () => {
          if (!next || audio !== this.#playing) return;
          next.volume = audio.volume;
          this.#playing = next;
          this.#goRound(next, url, loop);
          void next.play().catch(() => undefined);
          fade(audio, () => 0, RING);
        },
        Math.max(0, left * 1000),
      );
    };
    audio.addEventListener('timeupdate', listen);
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
