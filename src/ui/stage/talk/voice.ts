/**
 * The voice: how a mouth moves while words are told. There is no sound, so
 * the movement is generic: it opens on every group of vowels, wide or a little,
 * and rests at commas and stops. Only what stands between quotation marks is
 * spoken. The rest of a passage is told by nobody, and passes sooner.
 *
 * Words appear faster than anyone could say them. A voice takes about as long as
 * reading takes, so that people speak while the player reads.
 *
 * Depends on: nothing.
 */

/** How open a mouth is: shut, a little, or wide. */
export type Mouth = 0 | 0.5 | 1;

/** Seconds a mouth is open for a group of vowels, and nearly shut after it. */
const OPEN = 0.11;
const SHUT = 0.065;
/** Seconds of rest at a comma, at a stop, and between paragraphs. */
const COMMA = 0.2;
const STOP = 0.4;
const PARAGRAPH = 0.45;
/** Letters of what nobody says that pass in a second. */
const TOLD = 55;

/** A stretch of time and the mouth during it. */
interface Beat {
  readonly until: number;
  readonly mouth: Mouth;
  readonly spoken: boolean;
}

/** How a passage is spoken. */
export class Voice {
  readonly #beats: Beat[] = [];
  /** Seconds until all of it is said. */
  readonly lasts: number;

  constructor(text: string) {
    let time = 0;
    const rest = (seconds: number, mouth: Mouth, spoken: boolean): void => {
      time += seconds;
      this.#beats.push({ until: time, mouth, spoken });
    };
    for (const paragraph of text.split(/\n\s*\n/)) {
      // A quotation that goes on in the next paragraph is opened again there.
      let spoken = false;
      for (const [part] of paragraph.matchAll(/["“”]|[aeiouyà-öø-ü]+|[.!?…]+|[,;:–—]|[^"“”]/gi)) {
        if (/["“”]/.test(part)) spoken = !spoken;
        else if (!spoken) rest(part.length / TOLD, 0, false);
        else if (/[.!?…]/.test(part)) rest(STOP, 0, true);
        else if (/[,;:–—]/.test(part)) rest(COMMA, 0, true);
        else if (/[aeiouyà-ü]/i.test(part)) {
          const wide = /[aoà-åò-ö]/i.test(part);
          rest(OPEN, wide ? 1 : 0.5, true);
          rest(SHUT, wide ? 0.5 : 0, true);
        }
      }
      rest(PARAGRAPH, 0, spoken);
    }
    this.lasts = time;
  }

  /** The mouth some seconds into the passage, or nothing while nobody speaks. */
  at(seconds: number): Mouth | undefined {
    const beat = this.#beats.find(({ until }) => seconds < until);
    return beat?.spoken ? beat.mouth : undefined;
  }
}
