/**
 * The forest: draws trees, rocks, bushes, and logs around the focus. The
 * land is cut into tiles. A tile first shows its trees as impostors; the
 * quarters of it that are near the focus also get the real models. The
 * materials fade one into the other.
 *
 * Depends on: three.js, planter.ts, materials.ts, impostors.ts, species.ts,
 * work.ts.
 */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Sphere,
  Vector3,
} from 'three';
import type { Impostor, ImpostorSet } from './impostors';
import type { Skin } from './materials';
import { SCRUB_CELL, TREE_CELL, type Planted, type Planter } from './planter';
import type { ModelSet } from './species';
import { awayFrom, squaresAround, type Layer, type Work } from '../work';

/** The side of a quarter, which holds near models, in metres. A multiple of `TREE_CELL`. */
const QUARTER = 96;
/** The side of a tile, which holds impostors. */
const TILE = QUARTER * 2;
/** How much further than they are seen things are kept ready, in metres. */
const SPARE = 30;
/** How far the focus can move before `follow` is called again, and a little more. */
const SLACK = 8;
/** Models lower than this, in metres, cast no shadow. */
const SHADOWLESS = 0.5;
/** Squares planted between two pauses. */
const STEP = 12;

const UP = new Vector3(0, 1, 0);

/** The impostors of one tile, and its trees by quarter. */
interface Tile {
  readonly i: number;
  readonly j: number;
  readonly trees: readonly (readonly Planted[])[];
  readonly far: Mesh | undefined;
}

/** The near models of one quarter. */
interface Quarter {
  readonly i: number;
  readonly j: number;
  readonly group: Group;
}

/** How far each kind of thing must be ready, in metres. */
export interface Reaches {
  full: number;
  far: number;
  scrub: number;
}

/** Trees, rocks, and undergrowth. */
export class Forest implements Layer {
  readonly group = new Group();
  readonly #planter: Planter;
  readonly #set: ModelSet;
  readonly #impostors: ImpostorSet;
  readonly #skins: { readonly tree: Skin; readonly scrub: Skin; readonly far: Skin };
  readonly #reaches: Reaches;
  readonly #tiles = new Map<string, Tile>();
  readonly #trees = new Map<string, Quarter>();
  readonly #scrub = new Map<string, Quarter>();
  /** What must be made anew. The old stays until then. */
  readonly #stale = {
    tiles: new Set<string>(),
    trees: new Set<string>(),
    scrub: new Set<string>(),
  };
  readonly #card = new BufferGeometry();
  #x = 0;
  #z = 0;

  constructor(
    planter: Planter,
    set: ModelSet,
    impostors: ImpostorSet,
    skins: { readonly tree: Skin; readonly scrub: Skin; readonly far: Skin },
    reaches: Reaches,
  ) {
    this.#planter = planter;
    this.#set = set;
    this.#impostors = impostors;
    this.#skins = skins;
    this.#reaches = reaches;
    const flat = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
    this.#card.setAttribute('position', new Float32BufferAttribute(flat, 3));
    this.#card.setAttribute(
      'normal',
      new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
    );
    this.#card.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    this.#card.setIndex([0, 1, 2, 0, 2, 3]);
  }

  follow(x: number, z: number): void {
    this.#x = x;
    this.#z = z;
    const { full, far, scrub } = this.#reaches;
    for (const [key, tile] of this.#tiles) {
      if (awayFrom(x, z, tile.i, tile.j, TILE) < Math.max(far, full) + SPARE * 3) continue;
      if (tile.far) {
        this.group.remove(tile.far);
        tile.far.geometry.dispose();
      }
      this.#tiles.delete(key);
    }
    this.#drop(this.#trees, full > 0 ? full : -Infinity);
    this.#drop(this.#scrub, scrub > 0 ? scrub : -Infinity);
  }

  /** Has everything within some metres of a spot made anew, after a plan was changed. */
  renew(x: number, z: number, reach: number): void {
    const { tiles, trees, scrub } = this.#stale;
    const mark = (stale: Set<string>, side: number): void => {
      for (const { i, j } of squaresAround(x, z, reach, side)) stale.add(`${i}:${j}`);
    };
    mark(tiles, TILE);
    mark(trees, QUARTER);
    mark(scrub, QUARTER);
  }

  next(): Work | undefined {
    const anew = this.#nextStale();
    if (anew) return anew;
    const { full, far, scrub } = this.#reaches;
    const [x, z] = [this.#x, this.#z];
    // What is near and missing comes first: real trees, undergrowth, then far trees.
    if (full > 0) {
      for (const { i, j } of squaresAround(x, z, full + SPARE, QUARTER)) {
        if (this.#trees.has(`${i}:${j}`)) continue;
        const tile = this.#tiles.get(`${i >> 1}:${j >> 1}`);
        if (!tile) return this.#makeTile(i >> 1, j >> 1);
        return this.#makeQuarter(this.#trees, i, j, tile.trees[(i & 1) + (j & 1) * 2] ?? []);
      }
    }
    if (scrub > 0) {
      for (const { i, j } of squaresAround(x, z, scrub + SPARE * 0.7, QUARTER)) {
        if (!this.#scrub.has(`${i}:${j}`)) return this.#makeScrub(i, j);
      }
    }
    if (far > 0) {
      for (const { i, j } of squaresAround(x, z, far + SPARE, TILE)) {
        if (!this.#tiles.has(`${i}:${j}`)) return this.#makeTile(i, j);
      }
    }
    return undefined;
  }

  dispose(): void {
    for (const tile of this.#tiles.values()) tile.far?.geometry.dispose();
    this.#drop(this.#trees, -Infinity);
    this.#drop(this.#scrub, -Infinity);
    this.#card.dispose();
  }

  /** The next thing that must be made anew, if any. */
  #nextStale(): Work | undefined {
    const { tiles, trees, scrub } = this.#stale;
    // Tiles come first, because the quarters take their trees from them.
    for (const key of tiles) {
      const tile = this.#tiles.get(key);
      if (tile) return this.#makeTile(tile.i, tile.j);
      tiles.delete(key);
    }
    for (const key of trees) {
      const old = this.#trees.get(key);
      const tile = old && this.#tiles.get(`${old.i >> 1}:${old.j >> 1}`);
      if (tile) {
        const own = tile.trees[(old.i & 1) + (old.j & 1) * 2] ?? [];
        return this.#makeQuarter(this.#trees, old.i, old.j, own);
      }
      trees.delete(key);
    }
    for (const key of scrub) {
      const old = this.#scrub.get(key);
      if (old) return this.#makeScrub(old.i, old.j);
      scrub.delete(key);
    }
    return undefined;
  }

  #drop(quarters: Map<string, Quarter>, range: number): void {
    for (const [key, quarter] of quarters) {
      const away = awayFrom(this.#x, this.#z, quarter.i, quarter.j, QUARTER);
      // Beyond the range everything in it has faded, so it need not be drawn.
      quarter.group.visible = away < range + SLACK;
      if (away < range + SPARE * 2) continue;
      this.#free(quarter);
      quarters.delete(key);
    }
  }

  #free({ group }: Quarter): void {
    this.group.remove(group);
    for (const mesh of group.children) (mesh as InstancedMesh).dispose();
  }

  /** Plants a tile and shows it as impostors. */
  *#makeTile(i: number, j: number): Work {
    const trees: [Planted[], Planted[], Planted[], Planted[]] = [[], [], [], []];
    const cells = TILE / TREE_CELL;
    let done = 0;
    for (let a = 0; a < cells; a++) {
      for (let b = 0; b < cells; b++) {
        const tree = this.#planter.tree(i * cells + a, j * cells + b);
        if (tree) trees[(a * 2 < cells ? 0 : 1) + (b * 2 < cells ? 0 : 2)]?.push(tree);
        if (++done % STEP === 0) yield;
      }
    }
    for (const tree of this.#planter.handPlantsIn(i * TILE, j * TILE, TILE, 'tree')) {
      const [a, b] = [tree.x - i * TILE, tree.z - j * TILE];
      trees[(a * 2 < TILE ? 0 : 1) + (b * 2 < TILE ? 0 : 2)]?.push(tree);
    }
    const all = trees.flat();
    const far = all.length > 0 ? this.#farMesh(i, j, all) : undefined;
    if (far) this.group.add(far);
    const key = `${i}:${j}`;
    const old = this.#tiles.get(key)?.far;
    if (old) {
      this.group.remove(old);
      old.geometry.dispose();
    }
    this.#stale.tiles.delete(key);
    this.#tiles.set(key, { i, j, trees, far });
  }

  *#makeScrub(i: number, j: number): Work {
    const cells = QUARTER / SCRUB_CELL;
    const found: Planted[] = [];
    let done = 0;
    for (let a = 0; a < cells; a++) {
      for (let b = 0; b < cells; b++) {
        const plant = this.#planter.scrub(i * cells + a, j * cells + b);
        if (plant) found.push(plant);
        if (++done % STEP === 0) yield;
      }
    }
    found.push(...this.#planter.handPlantsIn(i * QUARTER, j * QUARTER, QUARTER, 'scrub'));
    yield* this.#makeQuarter(this.#scrub, i, j, found);
  }

  /** Shows real models: one drawing for each shape in the quarter. */
  *#makeQuarter(
    into: Map<string, Quarter>,
    i: number,
    j: number,
    plants: readonly Planted[],
  ): Work {
    const group = new Group();
    const originX = (i + 0.5) * QUARTER;
    const originZ = (j + 0.5) * QUARTER;
    group.position.set(originX, 0, originZ);
    const skin = into === this.#trees ? this.#skins.tree : this.#skins.scrub;
    const byModel = new Map<number, Planted[]>();
    for (const plant of plants) {
      const same = byModel.get(plant.model);
      if (same) same.push(plant);
      else byModel.set(plant.model, [plant]);
    }
    const matrix = new Matrix4();
    const at = new Vector3();
    const turn = new Quaternion();
    const size = new Vector3();
    const tint = new Color();
    for (const [number, same] of byModel) {
      const model = this.#set.models[number];
      if (!model) continue;
      const mesh = new InstancedMesh(model.geometry, skin.material, same.length);
      same.forEach((plant, n) => {
        at.set(plant.x - originX, plant.y, plant.z - originZ);
        turn.setFromAxisAngle(UP, plant.turn);
        size.setScalar(plant.size);
        mesh.setMatrixAt(n, matrix.compose(at, turn, size));
        mesh.setColorAt(n, tint.setRGB(...plant.tint));
      });
      mesh.boundingSphere = sphereAround(same, originX, originZ, model.height * 1.7);
      mesh.customDepthMaterial = skin.shadow;
      mesh.castShadow = model.height > SHADOWLESS;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      yield;
    }
    const range = into === this.#trees ? this.#reaches.full : this.#reaches.scrub;
    group.visible = awayFrom(this.#x, this.#z, i, j, QUARTER) < range + SLACK;
    this.group.add(group);
    const key = `${i}:${j}`;
    const old = into.get(key);
    if (old) this.#free(old);
    (into === this.#trees ? this.#stale.trees : this.#stale.scrub).delete(key);
    into.set(key, { i, j, group });
  }

  #farMesh(i: number, j: number, trees: readonly Planted[]): Mesh {
    const originX = (i + 0.5) * TILE;
    const originZ = (j + 0.5) * TILE;
    const spots = new Float32Array(trees.length * 4);
    const frames = new Float32Array(trees.length * 4);
    const tints = new Float32Array(trees.length * 4);
    trees.forEach((tree, n) => {
      // Safe: every model has an impostor.
      const { u, v, reach, middle } = this.#impostors.of[tree.model] as Impostor;
      spots.set([tree.x - originX, tree.y, tree.z - originZ, tree.size], n * 4);
      frames.set([u, v, reach, middle], n * 4);
      tints.set([...tree.tint, tree.turn > Math.PI ? 1 : -1], n * 4);
    });
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', this.#card.getAttribute('position'));
    geometry.setAttribute('normal', this.#card.getAttribute('normal'));
    geometry.setAttribute('uv', this.#card.getAttribute('uv'));
    geometry.setIndex(this.#card.getIndex());
    geometry.setAttribute('aSpot', new InstancedBufferAttribute(spots, 4));
    geometry.setAttribute('aFrame', new InstancedBufferAttribute(frames, 4));
    geometry.setAttribute('aTint', new InstancedBufferAttribute(tints, 4));
    geometry.instanceCount = trees.length;
    geometry.boundingSphere = sphereAround(trees, originX, originZ, 24);
    const mesh = new Mesh(geometry, this.#skins.far.material);
    mesh.position.set(originX, 0, originZ);
    mesh.customDepthMaterial = this.#skins.far.shadow;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** A ball that holds all the plants, measured from an origin on the ground. */
function sphereAround(
  plants: readonly Planted[],
  originX: number,
  originZ: number,
  tall: number,
): Sphere {
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  const at = new Vector3();
  for (const { x, y, z } of plants) {
    at.set(x - originX, y, z - originZ);
    low.min(at);
    high.max(at);
  }
  const centre = low.clone().add(high).multiplyScalar(0.5);
  centre.y += tall / 2;
  return new Sphere(centre, low.distanceTo(high) / 2 + tall);
}
