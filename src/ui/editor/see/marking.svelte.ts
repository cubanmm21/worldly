/**
 * The marks as they are being made. They are saved at once, a note as soon as
 * the typing pauses, one save after the other so that the last always wins.
 *
 * They are kept here and not in the room, or leaving it and coming back would
 * bring back the marks from when the page was opened.
 *
 * Depends on: Svelte 5 runes, editor/marks.ts, editor/files.ts.
 */
import { saveFile } from '../files';
import { savedMarks, type Mark, type Verdict } from '../marks';

/** Milliseconds without a key before a note is saved. */
const PAUSE = 600;

/** Saves all marks. Gives what went wrong, or nothing. */
type Save = (marks: readonly Mark[]) => Promise<string | undefined>;

/** Today as the clock on the wall has it, such as "2026-12-26". */
function today(): string {
  const now = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Keeps and saves what is thought of each asset. */
export class Marking {
  #marks = $state<Readonly<Record<string, Mark>>>({});
  /** Whether everything is saved, is about to be, or could not be. */
  state = $state<'saved' | 'waiting' | 'failed'>('saved');
  /** What went wrong with the last save. */
  problem = $state('');
  readonly #save: Save;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #saving = false;
  #changed = false;

  constructor(marks: readonly Mark[], save: Save) {
    this.#marks = Object.fromEntries(marks.map((mark) => [mark.asset, mark]));
    this.#save = save;
  }

  /** What is thought of an asset, if it has been looked at. */
  of(asset: string): Mark | undefined {
    return Object.hasOwn(this.#marks, asset) ? this.#marks[asset] : undefined;
  }

  /** All marks, in the order they are saved in. */
  get all(): Mark[] {
    return Object.values(this.#marks).sort((a, b) => (a.asset < b.asset ? -1 : 1));
  }

  /** Marks an asset, keeping its note. */
  judge(asset: string, verdict: Verdict): void {
    this.#put({ asset, verdict, note: this.of(asset)?.note ?? '', on: today() }, 0);
  }

  /** Changes the note. Whoever has something to say about an unmarked asset wants it changed. */
  write(asset: string, note: string): void {
    const verdict = this.of(asset)?.verdict;
    if (verdict === undefined && note.trim() === '') return;
    this.#put({ asset, verdict: verdict ?? 'rework', note, on: today() }, PAUSE);
  }

  /** Takes a mark away, with its note. */
  clear(asset: string): void {
    if (!this.of(asset)) return;
    this.#marks = Object.fromEntries(Object.entries(this.#marks).filter(([id]) => id !== asset));
    this.#later(0);
  }

  /** Saves now what still waits, or tries again what failed. */
  flush(): void {
    if (this.state !== 'saved') this.#later(0);
  }

  #put(mark: Mark, wait: number): void {
    this.#marks = { ...this.#marks, [mark.asset]: mark };
    this.#later(wait);
  }

  #later(wait: number): void {
    this.#changed = true;
    this.state = 'waiting';
    clearTimeout(this.#timer);
    if (wait === 0) void this.#go();
    else this.#timer = setTimeout(() => void this.#go(), wait);
  }

  async #go(): Promise<void> {
    if (this.#saving) return;
    this.#saving = true;
    let problem: string | undefined;
    while (this.#changed && problem === undefined) {
      this.#changed = false;
      problem = await this.#save(this.all);
    }
    this.#saving = false;
    this.problem = problem ?? '';
    this.state = problem === undefined ? 'saved' : 'failed';
  }
}

/** The marks of this repository. */
export const marking = new Marking(savedMarks, (marks) => saveFile('marks', { marks }));
