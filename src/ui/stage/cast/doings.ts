/**
 * What somebody in a tableau (core/tableaux.ts) does, as a pose and with a
 * thing or two: a bowl, some sewing, dice, a bucket. The things are few and
 * small, and shared by everybody who has one.
 *
 * Depends on: three.js, core/tableaux.ts (types), figure/figure.ts, look.ts.
 */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { TableauDoing } from '../../../core/tableaux';
import type { Figure, Pose, SocketName } from '../figure/figure';
import { dress, type Look } from '../look';

/** The pose for each thing to do. */
export const POSE_OF: Readonly<Record<TableauDoing, Pose>> = {
  stand: 'stand',
  talk: 'talk',
  work: 'use',
  sit: 'camp',
  tend: 'tend',
  eat: 'eat',
  mend: 'mend',
  play: 'play',
  rest: 'rest',
  kneel: 'kneel',
  huddle: 'huddle',
  carry: 'bucket',
  sleep: 'sleep',
  laid: 'laid',
  slumped: 'slumped',
  shielding: 'shielding',
};

/** Whether somebody who does this turns to whoever speaks to them. Those on the ground only look up. */
export const isOnFeet = (doing: TableauDoing): boolean =>
  doing === 'stand' || doing === 'talk' || doing === 'work' || doing === 'carry';

/** The colours of the things, from the outside to the inside. */
const COLOURS = {
  bowl: '#7a5636',
  wood: '#8a6a45',
  iron: '#3f3d3c',
  water: '#2c3b42',
  cloth: '#74222b',
  bone: '#e2d6b8',
} as const;

/** What a thing hangs from: a hand, or nothing when it lies on the ground before them. */
interface Kind {
  readonly from: SocketName | null;
  /** Where it is from there, in metres, seen the way they face: to the left, up, forward. */
  readonly at: readonly [number, number, number];
  readonly build: () => readonly { readonly geometry: BufferGeometry; readonly colour: string }[];
}

/** Turns an outline around, seen from both sides. */
const round = (points: readonly (readonly [number, number])[], sides = 14): LatheGeometry =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    sides,
  );

/** A piece of cloth that hangs over a lap, with soft folds. */
function lapCloth(): BufferGeometry {
  const [wide, long] = [9, 9];
  const [place, index]: [number[], number[]] = [[], []];
  for (let j = 0; j <= long; j++) {
    for (let i = 0; i <= wide; i++) {
      const [u, v] = [i / wide - 0.5, j / long - 0.5];
      const fall = Math.max(0, Math.abs(u) - 0.28) * 0.75 + Math.max(0, v - 0.2) * 0.8;
      const fold = Math.sin(u * 17 + v * 5) * 0.008 + Math.cos(v * 21) * 0.005;
      place.push(u * 0.44, fold - fall, v * 0.36);
      if (i < wide && j < long) {
        const a = j * (wide + 1) + i;
        index.push(a, a + wide + 1, a + 1, a + 1, a + wide + 1, a + wide + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(place, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const KINDS: Partial<Readonly<Record<TableauDoing, Kind>>> = {
  eat: {
    from: 'handL',
    at: [-0.03, 0.03, 0.03],
    build: () => [
      {
        geometry: round([
          [0.001, 0],
          [0.04, 0],
          [0.075, 0.028],
          [0.086, 0.058],
          [0.078, 0.058],
          [0.066, 0.032],
          [0.001, 0.026],
        ]),
        colour: COLOURS.bowl,
      },
    ],
  },
  mend: {
    from: null,
    at: [0, 0.27, 0.17],
    build: () => [{ geometry: lapCloth(), colour: COLOURS.cloth }],
  },
  play: {
    from: null,
    at: [-0.04, 0.012, 0.62],
    build: () =>
      [
        [0, 0, 0.4],
        [0.07, 0.05, 1.1],
        [-0.05, 0.09, 0.1],
      ].map(([x = 0, z = 0, turn = 0]) => ({
        geometry: new BoxGeometry(0.024, 0.024, 0.024).rotateY(turn).translate(x, 0, z),
        colour: COLOURS.bone,
      })),
  },
  carry: {
    from: 'handR',
    at: [0, -0.42, 0],
    build: () => [
      {
        geometry: round([
          [0.001, 0.02],
          [0.095, 0.02],
          [0.095, 0],
          [0.125, 0.24],
          [0.113, 0.24],
          [0.108, 0.2],
        ]),
        colour: COLOURS.wood,
      },
      ...[0.06, 0.18].map((y) => ({
        geometry: new TorusGeometry(0.099 + y * 0.115, 0.007, 5, 16)
          .rotateX(Math.PI / 2)
          .translate(0, y, 0),
        colour: COLOURS.iron,
      })),
      {
        geometry: new TorusGeometry(0.12, 0.006, 5, 12, Math.PI)
          .scale(1, 1.45, 1)
          .translate(0, 0.24, 0),
        colour: COLOURS.iron,
      },
      {
        geometry: round([
          [0.001, 0.195],
          [0.107, 0.195],
        ]),
        colour: COLOURS.water,
      },
    ],
  },
};

/** The shapes and colours made so far, for each look. They are few, and stay. */
const made = new WeakMap<Look, Map<string, readonly Mesh[]>>();

function partsOf(doing: TableauDoing, kind: Kind, look: Look): readonly Mesh[] {
  const shelf = made.get(look) ?? new Map<string, readonly Mesh[]>();
  made.set(look, shelf);
  const known = shelf.get(doing);
  if (known) return known;
  const parts = kind.build().map(({ geometry, colour }) => {
    const material = new MeshStandardMaterial({
      color: new Color(colour),
      roughness: 0.85,
      side: DoubleSide,
    });
    return new Mesh(geometry, dress(material, look));
  });
  shelf.set(doing, parts);
  return parts;
}

/** The thing that somebody has with them. It stays upright, wherever the hand is. */
export class Prop {
  readonly #group = new Group();
  readonly #figure: Figure;
  readonly #look: Look;
  #doing: TableauDoing | undefined;
  #kind: Kind | undefined;
  readonly #at = new Vector3();

  constructor(figure: Figure, look: Look) {
    this.#figure = figure;
    this.#look = look;
  }

  /** Gives them what they need for what they do now, or takes it away. */
  hold(doing: TableauDoing | undefined): void {
    if (doing === this.#doing) return;
    this.#doing = doing;
    this.#group.clear();
    this.#group.removeFromParent();
    this.#kind = doing && KINDS[doing];
    if (!doing || !this.#kind) return;
    for (const part of partsOf(doing, this.#kind, this.#look)) {
      const mesh = new Mesh(part.geometry, part.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.#group.add(mesh);
    }
    this.#figure.group.add(this.#group);
  }

  /** Keeps it in the hand. Call it after the figure was moved. */
  update(): void {
    const kind = this.#kind;
    if (!kind) return;
    const { group, sockets } = this.#figure;
    this.#at.set(0, 0, 0);
    if (kind.from !== null) {
      sockets[kind.from].getWorldPosition(this.#at);
      group.worldToLocal(this.#at);
    }
    const [x, y, z] = kind.at;
    this.#group.position.set(this.#at.x + x, this.#at.y + y, this.#at.z + z);
  }
}
