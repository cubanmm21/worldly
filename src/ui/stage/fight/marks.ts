/**
 * Marks on the ground of a fight: how far someone can go, the way there, and a
 * ring under everyone. They are painted on one small picture that lies over the
 * land like a cloth, in the same coarse pixels as everything else.
 *
 * Depends on: three.js, core/fight (types).
 */
import {
  BufferAttribute,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import type { Reach, Spot } from '../../../core/fight';

/** Metres the picture covers each way, and pixels for each of them. */
const WIDE = 64;
const SHARP = 16;
/** Spacing of the points that follow the land, in metres. */
const CELL = 0.5;
/** How far it is pulled toward the camera, over the grass, in metres. */
const ABOVE_GRASS = 0.55;

/** The colours of the marks. Shapes differ as well: nothing is told by colour alone. */
const INK = {
  party: '#f4e2a8',
  foes: '#d2502f',
  reach: '#f4e2a8',
  bad: '#c9422b',
  dark: 'rgb(24 16 10 / 0.75)',
} as const;

/** A ring under someone. */
export interface Ring extends Spot {
  readonly radius: number;
  readonly side: 'party' | 'foes';
  /** Whose turn it is. */
  readonly acting: boolean;
  /** Whom a click would strike. */
  readonly aimedAt: boolean;
  /** Lying on the ground. */
  readonly down: boolean;
}

/** Everything there is to paint. */
export interface Marked {
  readonly rings: readonly Ring[];
  readonly reach: Reach | undefined;
  readonly way: readonly Spot[];
  /** Whether the way can be gone this turn. */
  readonly possible: boolean;
  readonly sent: { readonly from: Spot; readonly to: Spot } | undefined;
}

/** The cloth that the marks are painted on. */
export class Marks {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly #paint: CanvasRenderingContext2D;
  readonly #reach: CanvasRenderingContext2D;
  readonly #texture: CanvasTexture;
  #centre: Spot = { x: 0, z: 0 };
  #painted: Reach | undefined;

  constructor() {
    this.#paint = surface();
    this.#reach = surface();
    this.#texture = new CanvasTexture(this.#paint.canvas);
    this.#texture.colorSpace = SRGBColorSpace;
    this.#texture.magFilter = NearestFilter;
    this.#texture.generateMipmaps = false;
    this.#texture.minFilter = NearestFilter;
    const cells = WIDE / CELL;
    const geometry = new PlaneGeometry(WIDE, WIDE, cells, cells).rotateX(-Math.PI / 2);
    const material = new MeshBasicMaterial({
      map: this.#texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    // Over the grass and not over people: a little nearer to the camera than it is.
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        mvPosition.xyz -= normalize(mvPosition.xyz) * ${ABOVE_GRASS.toFixed(2)};
        gl_Position = projectionMatrix * mvPosition;`,
      );
    };
    this.mesh = new Mesh(geometry, material);
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  /** Lays the cloth over the land around a spot. */
  lay(centre: Spot, heightAt: (x: number, z: number) => number): void {
    this.#centre = centre;
    this.mesh.position.set(centre.x, 0, centre.z);
    // Safe: a plane always has these.
    const at = this.mesh.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < at.count; i++) {
      at.setY(i, Math.max(0, heightAt(centre.x + at.getX(i), centre.z + at.getZ(i))) + 0.04);
    }
    at.needsUpdate = true;
    this.mesh.visible = true;
  }

  /** Takes it away. */
  hide(): void {
    this.mesh.visible = false;
  }

  /** Paints everything anew. */
  show({ rings, reach, way, possible, sent }: Marked): void {
    const g = this.#paint;
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    if (reach) {
      if (reach !== this.#painted) this.#paintReach(reach);
      this.#painted = reach;
      g.drawImage(this.#reach.canvas, 0, 0);
    }
    if (way.length > 1) this.#paintWay(way, possible ? INK.reach : INK.bad);
    if (sent) this.#paintArrow(sent.from, sent.to);
    for (const ring of rings) this.#paintRing(ring);
    this.#texture.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.#texture.dispose();
  }

  #at({ x, z }: Spot): readonly [number, number] {
    return [(x - this.#centre.x + WIDE / 2) * SHARP, (z - this.#centre.z + WIDE / 2) * SHARP];
  }

  /** Everywhere one can go, as one soft patch with an edge. */
  #paintReach(reach: Reach): void {
    const g = this.#reach;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    const patch = (radius: number): void => {
      g.beginPath();
      for (const spot of reach.spots) {
        const [x, y] = this.#at(spot);
        g.moveTo(x + radius, y);
        g.arc(x, y, radius, 0, Math.PI * 2);
      }
      g.fill();
    };
    const wide = 0.86 * SHARP;
    g.fillStyle = INK.dark;
    patch(wide + 3);
    g.fillStyle = INK.reach;
    patch(wide + 1.5);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    patch(wide - 0.5);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgb(244 226 168 / 0.13)';
    patch(wide - 0.5);
  }

  #paintWay(way: readonly Spot[], colour: string): void {
    const g = this.#paint;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [style, width] of [
      [INK.dark, 6],
      [colour, 3],
    ] as const) {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.setLineDash([7, 8]);
      g.beginPath();
      way.forEach((spot, i) => {
        if (i === 0) g.moveTo(...this.#at(spot));
        else g.lineTo(...this.#at(spot));
      });
      g.stroke();
    }
    g.setLineDash([]);
    const end = way.at(-1);
    if (!end) return;
    const [x, y] = this.#at(end);
    this.#circle(x, y, 0.38 * SHARP, colour, 2.5);
  }

  /** Where someone is sent, or lands. */
  #paintArrow(from: Spot, to: Spot): void {
    const g = this.#paint;
    const [ax, ay] = this.#at(from);
    const [bx, by] = this.#at(to);
    const long = Math.hypot(bx - ax, by - ay);
    if (long < 4) return;
    const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
    for (const [style, width] of [
      [INK.dark, 7],
      [INK.bad, 3.5],
    ] as const) {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      for (const side of [1, -1]) {
        g.moveTo(bx, by);
        g.lineTo(bx - ux * 8 - uy * 6 * side, by - uy * 8 + ux * 6 * side);
      }
      g.stroke();
    }
  }

  #paintRing({ x, z, radius, side, acting, aimedAt, down }: Ring): void {
    const [cx, cy] = this.#at({ x, z });
    const wide = (radius + 0.16) * SHARP;
    const colour = INK[side];
    if (down) {
      this.#circle(cx, cy, wide, colour, 1.5, [3, 5]);
      return;
    }
    this.#circle(cx, cy, wide, colour, acting ? 3 : 2);
    const g = this.#paint;
    g.fillStyle = colour;
    // Enemies have a notched ring.
    if (side === 'foes') {
      for (let i = 0; i < 4; i++) {
        const angle = Math.PI / 4 + (i * Math.PI) / 2;
        const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
        g.fillRect(cx + dx * (wide + 2) - 1.5, cy + dy * (wide + 2) - 1.5, 4, 4);
      }
    }
    if (acting) this.#circle(cx, cy, wide + 5, colour, 1.5, [6, 5]);
    if (aimedAt) this.#circle(cx, cy, wide + 6, INK.bad, 4);
  }

  #circle(
    x: number,
    y: number,
    radius: number,
    colour: string,
    width: number,
    dash: number[] = [],
  ): void {
    const g = this.#paint;
    for (const [style, wide] of [
      [INK.dark, width + 2.5],
      [colour, width],
    ] as const) {
      g.setLineDash(dash);
      g.strokeStyle = style;
      g.lineWidth = wide;
      g.beginPath();
      g.arc(x, y, radius, 0, Math.PI * 2);
      g.stroke();
    }
    g.setLineDash([]);
  }
}

function surface(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = WIDE * SHARP;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This computer cannot paint marks on the ground.');
  return context;
}
