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
  /** What it is called for screen readers, where the text does not say so. */
  readonly name?: string;
  /** Chooses its style: "country", "region", "city", "town", "village", "site", "mark", "point", "goal", "speech", "you", "band", "blow". */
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

/** Pixels kept between a bubble and the edges of the picture. The top has the clock and buttons. */
const EDGE = { side: 10, top: 64, bottom: 10 } as const;
/** Pixels between a bubble and a mark it makes room for. */
const GAP = 6;
/** Half the width of a mark over someone's head, in pixels. */
const MARK = 15;
/** Pixels from the corner of a bubble within which its tail does not fit. */
const TAIL = 16;
/** How far past the edge someone can be and still be heard, as a share of half the picture. */
const HEARD = 1.05;

/** A box on the screen, in pixels: its middle, and half its size. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Where a bubble of some size goes so that its tail points at a spot: above
 * it, inside the picture, and above any box it would cover. `tail` is how far
 * the tail is from the bubble's middle.
 */
export function placeBubble(
  spot: { readonly x: number; readonly y: number },
  size: { readonly w: number; readonly h: number },
  picture: { readonly width: number; readonly height: number },
  taken: readonly Box[],
): Box & { readonly tail: number } {
  const [w, h] = [size.w / 2, size.h / 2];
  const clamp = (value: number, from: number, to: number): number =>
    Math.max(from, Math.min(Math.max(from, to), value));
  const x = clamp(spot.x, EDGE.side + w, picture.width - EDGE.side - w);
  let y = spot.y - h;
  // From the lowest up, so that making room for one never lands on the next.
  for (const box of [...taken].sort((a, b) => b.y - a.y)) {
    const covers = Math.abs(box.x - x) < box.w + w && Math.abs(box.y - y) < box.h + h + GAP;
    if (covers) y = box.y - box.h - h - GAP;
  }
  y = clamp(y, EDGE.top + h, picture.height - EDGE.bottom - h);
  return { x, y, w, h, tail: clamp(spot.x - x, TAIL - w, w - TAIL) };
}

/**
 * Where on the screen the mark of a goal goes, from -1 to 1 both ways: over the
 * goal, or at the edge of the picture on the side where it lies. `p` is the
 * goal as the camera sees it, with `z` over 1 behind the camera.
 */
export function placeGoal(p: { readonly x: number; readonly y: number; readonly z: number }): {
  readonly x: number;
  readonly y: number;
} {
  const isBehind = p.z >= 1;
  const [x, y] = isBehind ? [-p.x, -p.y] : [p.x, p.y];
  const far = Math.max(Math.abs(x) / GOAL_EDGE.x, Math.abs(y) / GOAL_EDGE.y);
  if (far <= 1 && !isBehind) return { x, y };
  return far === 0 ? { x: 0, y: -GOAL_EDGE.y } : { x: x / far, y: y / far };
}

/** Makes a bubble only as wide as its longest line, which CSS alone cannot do. */
function hug(element: HTMLElement): void {
  const range = document.createRange();
  range.selectNodeContents(element);
  const { paddingLeft, borderLeftWidth, fontSize } = getComputedStyle(element);
  const around = 2 * (parseFloat(paddingLeft) + parseFloat(borderLeftWidth));
  // In the size of the letters, so that it still fits after a change in the settings.
  const wide = (range.getBoundingClientRect().width + around + 1) / parseFloat(fontSize);
  element.style.width = `${wide.toFixed(2)}em`;
}

/** How far out the mark of a goal can be, in parts of the way from the middle to the edge. */
const GOAL_EDGE = { x: 0.95, y: 0.9 };

/** Kinds that may overlap others. */
const FREE: ReadonlySet<string> = new Set([
  'mark',
  'point',
  'goal',
  'you',
  'speech',
  'band',
  'blow',
]);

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
      if (label.name !== undefined) element.setAttribute('aria-label', label.name);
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
    const taken: Box[] = [];
    // Bubbles come last, because they make room for everything else.
    const last = (label: Label): number => (label.kind === 'speech' ? 1 : 0);
    const ordered = [...this.#elements].sort(([a], [b]) => last(a) - last(b) || a.rank - b.rank);
    for (const [label, element] of ordered) {
      const share = label.shown(up) * strength;
      const p = this.#spot.copy(label.at).project(camera);
      if (label.kind === 'goal') {
        const edge = placeGoal(p);
        p.set(edge.x, edge.y, 0);
      }
      const x = (p.x * 0.5 + 0.5) * width;
      const y = (0.5 - p.y * 0.5) * height + (label.drop ?? 0);
      if (label.kind === 'speech') {
        const heard = share > 0.02 && p.z < 1 && Math.max(Math.abs(p.x), Math.abs(p.y)) < HEARD;
        element.hidden = !heard;
        if (!heard) continue;
        if (element.style.width === '') hug(element);
        const size = { w: element.offsetWidth, h: element.offsetHeight };
        const at = placeBubble({ x, y }, size, { width, height }, taken);
        element.style.opacity = share.toFixed(2);
        element.style.setProperty('--tail', `${at.tail.toFixed(1)}px`);
        element.style.transform = `translate(-50%, -50%) translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
        continue;
      }
      let shown = share > 0.02 && p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15;
      if (shown && !FREE.has(label.kind.split(' ')[0] ?? '')) {
        const w = label.text.length * 4.6 + 8;
        const box = { x, y, w, h: 13 };
        shown = taken.every((t) => Math.abs(t.x - x) > t.w + w || Math.abs(t.y - y) > t.h + 13);
        if (shown) taken.push(box);
      }
      element.hidden = !shown;
      if (!shown) continue;
      if (label.kind === 'mark') taken.push({ x, y, w: MARK, h: MARK });
      element.style.opacity = share.toFixed(2);
      element.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  dispose(): void {
    this.set([]);
  }
}
