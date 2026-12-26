/**
 * The gauge: how long frames take, and how much is drawn in them, shown in a
 * corner when F3 is pressed. Numbers to keep within are in
 * docs/design/performance.md.
 *
 * Depends on: three.js (for what the renderer counts).
 */
import type { WebGLRenderer } from 'three';

/** How many frames the numbers are taken over. */
const FRAMES = 240;
/** How often the words are written, in milliseconds. */
const WRITE_EVERY = 500;

/** What was measured over the last frames. Times are in milliseconds. */
export interface Reading {
  /** From one frame to the next: the usual, the slowest 5%, and the slowest 1%. */
  readonly frame: readonly [number, number, number];
  /** Work on the main thread in each frame, likewise. */
  readonly work: readonly [number, number, number];
  readonly draws: number;
  readonly triangles: number;
  readonly programs: number;
  readonly geometries: number;
  readonly textures: number;
}

/** Measures frames, and shows the numbers if asked. */
export class Gauge {
  readonly #renderer: WebGLRenderer;
  readonly #host: HTMLElement;
  readonly #between = new Float32Array(FRAMES);
  readonly #work = new Float32Array(FRAMES);
  #count = 0;
  #began = 0;
  #last = 0;
  #written = 0;
  #words: HTMLElement | undefined;

  constructor(renderer: WebGLRenderer, host: HTMLElement) {
    this.#renderer = renderer;
    this.#host = host;
    // One frame is drawn in several passes, and all of them count.
    renderer.info.autoReset = false;
  }

  /** Call as a frame begins. */
  begin(): void {
    this.#began = performance.now();
    this.#renderer.info.reset();
  }

  /** Call once a frame is drawn. */
  end(): void {
    const now = performance.now();
    const i = this.#count % FRAMES;
    this.#between[i] = this.#last === 0 ? 0 : this.#began - this.#last;
    this.#work[i] = now - this.#began;
    this.#last = this.#began;
    this.#count++;
    if (!this.#words || now - this.#written < WRITE_EVERY) return;
    this.#written = now;
    const { frame, work, draws, triangles, programs, geometries, textures } = this.read();
    const three = (times: readonly number[]): string => times.map((t) => t.toFixed(1)).join(' / ');
    this.#words.textContent = [
      `${(1000 / Math.max(0.1, frame[0])).toFixed(0)} frames a second`,
      `frame ${three(frame)} ms`,
      `work  ${three(work)} ms`,
      `${draws} draws, ${(triangles / 1000).toFixed(0)}k triangles`,
      `${programs} programs, ${geometries} shapes, ${textures} textures`,
    ].join('\n');
  }

  /** Forgets what was measured, to begin again. */
  reset(): void {
    this.#count = 0;
    this.#last = 0;
  }

  /** What was measured over the last frames. */
  read(): Reading {
    const { render, memory, programs } = this.#renderer.info;
    const taken = Math.min(this.#count, FRAMES);
    const spread = (times: Float32Array): [number, number, number] => {
      const sorted = times.slice(0, taken).sort();
      const at = (share: number): number =>
        sorted[Math.min(taken - 1, Math.floor(taken * share))] ?? 0;
      return [at(0.5), at(0.95), at(0.99)];
    };
    return {
      frame: spread(this.#between),
      work: spread(this.#work),
      draws: render.calls,
      triangles: render.triangles,
      programs: programs?.length ?? 0,
      geometries: memory.geometries,
      textures: memory.textures,
    };
  }

  /** Shows or hides the numbers. */
  toggle(): void {
    if (this.#words) {
      this.#words.remove();
      this.#words = undefined;
      return;
    }
    this.#words = document.createElement('pre');
    this.#words.className = 'gauge';
    this.#host.append(this.#words);
  }

  dispose(): void {
    this.#words?.remove();
  }
}
