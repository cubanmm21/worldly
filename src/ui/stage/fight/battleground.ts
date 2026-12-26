/**
 * What stands and burns on a battlefield, drawn from the state that core keeps
 * (core/fight/ground.ts): lean-tos, sacks, a goat pen, and fires of any size.
 * Things are built with the masonry of towns, so that a camp in a fight looks
 * like a camp outside one.
 *
 * To draw a new kind of thing: an entry in `MAKERS` with the ID it has in
 * props.json. Without one it is a stack of crates.
 *
 * Depends on: three.js, core/fight (types), goats.ts, town (clutter, encampment,
 * mason, site, styles, town), look.ts, random.ts, work.ts.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  Points,
  ShaderMaterial,
} from 'three';
import type { Ground, PropKind, Spot } from '../../../core/fight';
import type { Look } from '../look';
import { hash } from '../random';
import { crate, firewood, sack } from '../town/clutter';
import { ARMY } from '../town/encampment';
import { Mason, type Coat } from '../town/mason';
import { Site } from '../town/site';
import { styleOf } from '../town/styles';
import { raiseShapes } from '../town/town';
import { finishNow } from '../work';
import { GoatRun } from './goats';

/** Flames for each square metre that burns, and the most of one fire. */
const FLAMES = 34;
const MOST_FLAMES = 170;
/** How far from the middle of a fire its light falls on the ground, as a share of its radius. */
const GLOW = 2.4;
/** Seconds a fire takes to grow, and to go out. */
const GROWS = 0.5;
const DIES = 0.9;

type Heights = (x: number, z: number) => number;
type Thing = Ground['props'][number];

const RAW: Coat = { skin: 'timber', tint: '#8d7458', low: 0.8 };
const CHAR: Coat = { skin: 'timber', tint: '#2b2524' };
const BLUE: Coat = { skin: 'timber', tint: '#5b7392', low: 0.8 };
const STONE: Coat = { skin: 'rubble', tint: '#8f8a80', low: 0.7 };
/** The mark of Ashfield on its sacks: a stripe that is seen from far away. */
const MARK: Coat = { skin: 'cloth', tint: '#a23c2c' };

/** Posts and rails around a pen, with one side left out when it is open. */
function pen({ mason: m, ground }: Site, isOpen: boolean): void {
  const half = 1.5;
  const corners = [
    [-half, half],
    [half, half],
    [half, -half],
    [-half, -half],
  ] as const;
  corners.forEach(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4] ?? corners[0];
    const y = ground(x, z);
    m.box(x, y - 0.1, z, 0.13, 1.15, 0.13, RAW);
    if (isOpen && i === 0) {
      // The hurdle lies where it was thrown.
      m.beam([x, y + 0.06, z + 0.5], [nx - 0.4, y + 0.06, z + 1], 0.07, RAW);
      m.beam([x + 0.1, y + 0.1, z + 0.9], [nx - 0.3, y + 0.1, z + 1.3], 0.07, RAW);
      return;
    }
    const ny = ground(nx, nz);
    for (const [up, sag] of [
      [0.32, 0.03],
      [0.62, -0.04],
      [0.92, 0.02],
    ] as const) {
      m.beam([x, y + up + sag, z], [nx, ny + up - sag, nz], 0.07, RAW);
    }
    m.box((x + nx) / 2, (y + ny) / 2 - 0.1, (z + nz) / 2, 0.09, 1.05, 0.09, RAW);
  });
}

/** A cart that has lost a wheel. The wheel that is left was painted blue by somebody who liked it. */
function cart({ mason: m, ground }: Site): void {
  const y = ground(0, 0);
  m.placed(0, y + 0.42, 0, [0.96, -0.28, 0], [0.28, 0.96, 0], () => {
    m.box(0, 0, 0, 1.9, 0.09, 1.1, RAW);
    for (const z of [-0.55, 0.55]) m.box(0, 0.09, z, 1.9, 0.34, 0.06, RAW);
    m.box(-0.95, 0.09, 0, 0.06, 0.34, 1.1, RAW);
    m.beam([-0.9, 0, -0.35], [-2, -0.1, -0.3], 0.08, RAW);
    m.beam([-0.9, 0, 0.35], [-2, -0.1, 0.3], 0.08, RAW);
  });
  const spokes = 10;
  const rim = (i: number): readonly [number, number, number] => {
    const angle = (i / spokes) * Math.PI * 2;
    return [-0.35 + Math.cos(angle) * 0.48, y + 0.5 + Math.sin(angle) * 0.48, 0.72];
  };
  for (let i = 0; i < spokes; i++) {
    m.beam(rim(i), rim(i + 1), 0.09, BLUE);
    if (i % 2 === 0) m.beam([-0.35, y + 0.5, 0.72], rim(i), 0.05, BLUE);
  }
}

/** How each kind of thing is built, while it is whole. */
const MAKERS: Readonly<Record<string, (site: Site, thing: Thing) => void>> = {
  'lean-to': (site) => {
    ARMY['lean-to'](site, styleOf('aldermark'));
  },
  'marked-sacks': (site) => {
    const { mason: m, ground } = site;
    for (const [x, z, size] of [
      [-0.32, 0.05, 0.95],
      [0.3, -0.08, 1],
      [0.02, 0.38, 0.8],
    ] as const) {
      const y = ground(x, z) - 0.02;
      sack(m, x, y, z, size);
      m.at(x, y, z, x * 5, () => {
        m.lathe(
          [
            [0.325 * size, 0.17 * size],
            [0.315 * size, 0.28 * size],
          ],
          7,
          MARK,
          { squash: 0.8 },
        );
      });
    }
  },
  'goat-pen': (site, thing) => {
    pen(site, thing.state === 'open');
  },
  supplies: (site) => {
    const { mason: m, ground } = site;
    crate(m, -0.35, ground(-0.35, 0), 0, 0.62);
    crate(m, 0.36, ground(0.36, 0.1), 0.1, 0.55);
    crate(m, -0.1, ground(0, 0) + 0.6, 0.02, 0.5);
    sack(m, 0.55, ground(0.55, 0.6), 0.6, 0.9);
    firewood(site, -0.3, ground(-0.3, -0.55), -0.6, 1.1, 2);
  },
  'broken-cart': (site) => {
    cart(site);
  },
  rock: ({ mason: m, ground }) => {
    m.at(0, ground(0, 0) - 0.25, 0, 0.4, () => {
      m.lathe(
        [
          [1.25, 0],
          [1.32, 0.45],
          [1.02, 1.15],
          [0.5, 1.62],
          [0.001, 1.7],
        ],
        7,
        STONE,
        { squash: 0.82, sharp: true },
      );
    });
  },
  'fire-ring': ({ mason: m, ground }) => {
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      const [x, z] = [Math.cos(angle) * 0.78, Math.sin(angle) * 0.78];
      m.at(x, ground(x, z) - 0.05, z, angle, () => {
        m.box(0, 0, 0, 0.26, 0.24 + (i % 3) * 0.05, 0.34, STONE);
      });
    }
    for (const turn of [0.3, 1.5, 2.5]) {
      const [x, z] = [Math.cos(turn) * 0.45, Math.sin(turn) * 0.45];
      m.beam([-x, ground(0, 0) + 0.06, -z], [x, ground(0, 0) + 0.2, z], 0.12, CHAR);
    }
  },
};

/** What is left of something that has burnt: a few black sticks in their ash. */
function remains({ mason: m, ground }: Site, radius: number): void {
  for (let i = 0; i < 6; i++) {
    const angle = hash(i, 31) * Math.PI * 2;
    const far = (0.2 + hash(i, 32) * 0.6) * radius;
    const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
    const [dx, dz] = [Math.cos(angle * 3) * 0.35 * radius, Math.sin(angle * 3) * 0.35 * radius];
    const y = ground(x, z) + 0.05;
    m.beam([x - dx, y, z - dz], [x + dx, y + hash(i, 33) * 0.25, z + dz], 0.09, CHAR);
  }
}

/** Something standing on the field. */
interface Placed {
  readonly look: string;
  readonly group: Group;
  readonly dispose: () => void;
}

const FIRES = new WeakMap<Look, ShaderMaterial>();

/** The material of all flames under one look. Each flame is a square that rises, shrinks, and reddens. */
function flameMaterial(look: Look): ShaderMaterial {
  const known = FIRES.get(look);
  if (known) return known;
  const made = new ShaderMaterial({
    uniforms: { ...look },
    vertexShader: /* glsl */ `
      attribute vec4 aRandom;
      uniform float uTime; uniform float uHeight; uniform vec2 uWind;
      varying float vAge; varying float vHot;
      void main() {
        // z of the model's scale is how strongly it burns, so that one material serves all.
        float strong = length(modelMatrix[2].xyz);
        vAge = fract(uTime * (0.75 + aRandom.x * 0.7) + aRandom.y);
        vec4 root = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 p = root.xyz + position;
        float tall = (0.75 + aRandom.z * 1.1) * strong * aRandom.w;
        p.y += vAge * tall;
        p.xz -= position.xz * vAge * 0.55;
        p.xz += uWind * vAge * vAge * 0.5;
        p.x += sin(uTime * 6.0 + aRandom.y * 40.0) * 0.06 * vAge;
        vHot = aRandom.w;
        vec4 seen = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * seen;
        float size = (0.3 - vAge * 0.24) * strong * (0.6 + aRandom.w * 0.5);
        gl_PointSize = size * projectionMatrix[1][1] * uHeight * 0.69 / -seen.z;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAge; varying float vHot;
      void main() {
        vec2 p = floor((gl_PointCoord - 0.5) * 6.0) / 6.0;
        if (abs(p.x) + abs(p.y) > 0.62) discard;
        float heat = clamp(vHot * 1.15 - vAge * 1.05 - length(p) * 0.35, 0.0, 1.0);
        vec3 colour = mix(vec3(0.42, 0.06, 0.02), vec3(1.0, 0.33, 0.05), smoothstep(0.0, 0.3, heat));
        colour = mix(colour, vec3(1.0, 0.72, 0.2), smoothstep(0.3, 0.6, heat));
        colour = mix(colour, vec3(1.0, 0.95, 0.68), smoothstep(0.65, 0.95, heat));
        gl_FragColor = vec4(colour * 1.25, 1.0);
      }`,
  });
  FIRES.set(look, made);
  return made;
}

/** One fire: flames, and their light on the ground around them. */
class Fire {
  readonly group = new Group();
  readonly #flames: Points<BufferGeometry, ShaderMaterial>;
  readonly #glow: Mesh<CircleGeometry, MeshBasicMaterial>;
  #age = 0;
  /** Seconds since it began to go out, or null while it burns. */
  #dying: number | null = null;

  constructor({ x, z }: Spot, radius: number, floor: Heights, look: Look) {
    const many = Math.min(MOST_FLAMES, Math.round(FLAMES * radius * radius * Math.PI));
    const places = new Float32Array(many * 3);
    const random = new Float32Array(many * 4);
    const base = floor(x, z);
    for (let i = 0; i < many; i++) {
      const angle = hash(i, 41) * Math.PI * 2;
      const share = Math.sqrt(hash(i, 42));
      const [dx, dz] = [Math.cos(angle) * share * radius, Math.sin(angle) * share * radius];
      places.set([dx, floor(x + dx, z + dz) - base, dz], i * 3);
      // Hottest and highest in the middle.
      random.set([hash(i, 43), hash(i, 44), hash(i, 45), 1.05 - share * 0.65], i * 4);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(places, 3));
    geometry.setAttribute('aRandom', new BufferAttribute(random, 4));
    this.#flames = new Points(geometry, flameMaterial(look));
    this.#flames.frustumCulled = false;

    const disc = new CircleGeometry(radius * GLOW, 20).rotateX(-Math.PI / 2);
    const at = disc.getAttribute('position');
    const colours = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      at.setY(i, floor(x + at.getX(i), z + at.getZ(i)) - base + 0.07);
      // The first point is the middle; the light ends at the edge.
      if (i === 0) new Color('#ff8a2e').toArray(colours, 0);
    }
    disc.setAttribute('color', new BufferAttribute(colours, 3));
    this.#glow = new Mesh(
      disc,
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.group.position.set(x, base, z);
    this.group.add(this.#flames, this.#glow);
    this.update(0);
  }

  /** Lets it go out. */
  end(): void {
    this.#dying ??= 0;
  }

  /** Moves it on by some seconds. False once it has gone out. */
  update(seconds: number): boolean {
    this.#age += seconds;
    if (this.#dying !== null) this.#dying += seconds;
    const strong =
      Math.min(1, 0.15 + this.#age / GROWS) * Math.max(0, 1 - (this.#dying ?? 0) / DIES);
    this.#flames.scale.setScalar(Math.max(0.001, strong));
    const flicker = 0.85 + 0.1 * Math.sin(this.#age * 11) + 0.05 * Math.sin(this.#age * 27);
    this.#glow.material.opacity = 0.5 * strong * flicker;
    return this.#dying === null || this.#dying < DIES;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.#flames.geometry.dispose();
    this.#glow.geometry.dispose();
    this.#glow.material.dispose();
  }
}

/** Everything that stands, burns, and runs about on the field besides people. */
export class Battleground {
  readonly group = new Group();
  readonly #look: Look;
  readonly #kinds: Readonly<Record<string, PropKind>>;
  readonly #floor: Heights;
  readonly #things = new Map<string, Placed>();
  readonly #fires = new Map<string, Fire>();
  readonly #dying = new Set<Fire>();
  readonly #herds = new Set<GoatRun>();
  /** Goats still in their pens, by the pen. */
  readonly #penned = new Map<string, GoatRun>();
  #shown: Ground | undefined;

  constructor(look: Look, kinds: Readonly<Record<string, PropKind>>, floor: Heights) {
    this.#look = look;
    this.#kinds = kinds;
    this.#floor = floor;
  }

  /** Shows the field as it is now. Only what has changed is made anew. */
  show(ground: Ground): void {
    if (ground === this.#shown) return;
    this.#shown = ground;
    const burning = new Map<string, readonly [Spot, number]>();
    for (const fire of ground.fires) burning.set(`${fire.x}:${fire.z}`, [fire, 1.1]);
    for (const thing of ground.props) {
      this.#place(thing);
      const radius = this.#kinds[thing.kind]?.radius ?? 1;
      this.#pen(thing);
      if (thing.state === 'burning') burning.set(thing.id, [thing, radius]);
    }
    for (const [id, fire] of this.#fires) {
      if (burning.has(id)) continue;
      fire.end();
      this.#dying.add(fire);
      this.#fires.delete(id);
    }
    for (const [id, [spot, radius]] of burning) {
      if (this.#fires.has(id)) continue;
      const fire = new Fire(spot, radius, this.#floor, this.#look);
      this.#fires.set(id, fire);
      this.group.add(fire.group);
    }
  }

  /** Goats run along some ways. */
  herd(ways: readonly (readonly Spot[])[], pace: number): void {
    const herd = GoatRun.freed(ways, pace, this.#look, this.#floor);
    this.#herds.add(herd);
    this.group.add(herd.group);
  }

  /** Moves flames and goats on by some seconds. */
  update(seconds: number): void {
    for (const fire of this.#fires.values()) fire.update(seconds);
    for (const fire of this.#dying) {
      if (fire.update(seconds)) continue;
      fire.dispose();
      this.#dying.delete(fire);
    }
    for (const herd of this.#penned.values()) herd.update(seconds);
    for (const herd of this.#herds) {
      if (herd.update(seconds)) continue;
      herd.dispose();
      this.#herds.delete(herd);
    }
  }

  /** Takes everything away. */
  clear(): void {
    for (const thing of this.#things.values()) thing.dispose();
    for (const fire of [...this.#fires.values(), ...this.#dying]) fire.dispose();
    for (const herd of [...this.#herds, ...this.#penned.values()]) herd.dispose();
    this.#things.clear();
    this.#fires.clear();
    this.#dying.clear();
    this.#herds.clear();
    this.#penned.clear();
    this.#shown = undefined;
  }

  /** Which way the ground is turned as a whole, as an angle around the upright axis. */
  north = 0;

  /** Goats stand in a pen until it is open. */
  #pen(thing: Thing): void {
    if (thing.kind !== 'goat-pen') return;
    const there = this.#penned.get(thing.id);
    const isIn = thing.state === 'whole';
    if (isIn && !there) {
      const herd = GoatRun.penned(thing, this.#look, this.#floor);
      this.#penned.set(thing.id, herd);
      this.group.add(herd.group);
    } else if (!isIn && there) {
      there.dispose();
      this.#penned.delete(thing.id);
    }
  }

  #place(thing: Thing): void {
    const form = thing.state === 'burnt' || thing.state === 'open' ? thing.state : 'whole';
    const look = `${form} ${thing.x} ${thing.z}`;
    const known = this.#things.get(thing.id);
    if (known?.look === look) return;
    known?.dispose();
    this.#things.delete(thing.id);
    // The place has it already. Only what is left of it after a fire is new.
    if (thing.theirs && form !== 'burnt') return;
    const { x, z } = thing;
    const turn = (thing.turned * Math.PI) / 180 + this.north;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const base = this.#floor(x, z);
    const mason = new Mason();
    const seed = numberOf(thing.id);
    const site = new Site(
      mason,
      { lamps: [], smoke: [], sails: [], goats: [] },
      { use: 'house', width: 1, depth: 1, floors: 1, variety: seed % 1000 },
      seed,
      (px, pz) => this.#floor(x + px * cos + pz * sin, z - px * sin + pz * cos) - base,
    );
    if (form === 'burnt') remains(site, this.#kinds[thing.kind]?.radius ?? 1);
    else (MAKERS[thing.kind] ?? MAKERS['supplies'])?.(site, thing);
    const { group, dispose } = finishNow(raiseShapes(mason, this.#look));
    group.position.set(x, base, z);
    group.rotation.y = turn;
    this.group.add(group);
    this.#things.set(thing.id, { look, group, dispose });
  }
}

/** A whole number from a name. */
function numberOf(name: string): number {
  let sum = 7;
  for (const letter of name) sum = (sum * 31 + letter.charCodeAt(0)) % 100003;
  return sum;
}
