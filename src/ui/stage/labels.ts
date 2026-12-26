/**
 * Names on the map: countries and regions from high above, settlements as the
 * view nears; and in the world, marks over people with something to say. They
 * are ordinary page elements moved over the picture, so text stays sharp.
 *
 * Depends on: three.js, core/world.ts and core/land.ts; styles in
 * WorldView.svelte.
 */
import { Vector3, type Camera } from 'three';

/** One name or mark. */
export interface Label {
  /** Where it is in the world, in metres. */
  readonly at: Vector3;
  readonly text: string;
  /** Chooses its style: "country", "region", "city", "town", "village", "mark", "speech", "you". */
  readonly kind: string;
  /** How visible it is with the camera at a height (see cameraRig.ts), from 0 to 1. */
  readonly shown: (height: number) => number;
  /** Pixels it hangs below its place, such as under a sign on the map. */
  readonly drop?: number;
  /** Names with a lower rank win when two would overlap. */
  readonly rank: number;
  readonly onClick?: () => void;
}

/** How visible something is between two distances, fading in and out over a part of them. */
export function between(from: number, to: number): (distance: number) => number {
  return (d) => {
    const rise = Math.min(1, Math.max(0, (d - from * 0.75) / (from * 0.25 + 1)));
    const fall = Math.min(1, Math.max(0, (to * 1.25 - d) / (to * 0.25 + 1)));
    return Math.min(rise, fall);
  };
}

/** Kinds that may overlap others. */
const FREE: ReadonlySet<string> = new Set(['mark', 'you', 'speech']);

/** Draws labels in an element that covers the picture. */
export class Labels {
  readonly #host: HTMLElement;
  readonly #elements = new Map<Label, HTMLElement>();
  readonly #spot = new Vector3();

  constructor(host: HTMLElement) {
    this.#host = host;
  }

  /** Replaces the labels, keeping the elements of those that stay. */
  set(labels: readonly Label[]): void {
    const wanted = new Set(labels);
    for (const [label, element] of this.#elements) {
      if (wanted.has(label)) continue;
      element.remove();
      this.#elements.delete(label);
    }
    for (const label of labels) {
      if (this.#elements.has(label)) continue;
      const element = document.createElement(label.onClick ? 'button' : 'span');
      element.className = `label ${label.kind}`;
      element.textContent = label.text;
      element.hidden = true;
      if (label.onClick) {
        element.tabIndex = -1;
        element.addEventListener('click', label.onClick);
      }
      this.#host.append(element);
      this.#elements.set(label, element);
    }
  }

  /**
   * Moves every label to its place on the screen. `up` is the height of the
   * camera, and `strength` how much of any label is seen, from 0 to 1.
   */
  update(camera: Camera, up: number, strength: number, width: number, height: number): void {
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    const ordered = [...this.#elements].sort(([a], [b]) => a.rank - b.rank);
    for (const [label, element] of ordered) {
      const share = label.shown(up) * strength;
      const p = this.#spot.copy(label.at).project(camera);
      const x = (p.x * 0.5 + 0.5) * width;
      const y = (0.5 - p.y * 0.5) * height + (label.drop ?? 0);
      let shown = share > 0.02 && p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15;
      if (shown && !FREE.has(label.kind)) {
        const w = label.text.length * 4.6 + 8;
        const box = { x, y, w, h: 13 };
        shown = taken.every((t) => Math.abs(t.x - x) > t.w + w || Math.abs(t.y - y) > t.h + 13);
        if (shown) taken.push(box);
      }
      element.hidden = !shown;
      if (!shown) continue;
      element.style.opacity = share.toFixed(2);
      element.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  dispose(): void {
    this.set([]);
  }
}
