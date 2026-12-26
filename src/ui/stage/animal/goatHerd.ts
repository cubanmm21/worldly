/**
 * Goats in the 3D world: as many as wanted, in two meshes, one for those near
 * the camera and one for those farther off, and a third for their ropes. They
 * stand in their places and live there (goatMind.ts), or run for it.
 *
 * The shape is sculpted once, bit by bit, the first time any goat is needed,
 * and kept. In each frame the stance of every goat that is near enough to be
 * seen moving is worked out and written into the herd's rows (goatCoat.ts).
 *
 * Depends on: three.js, look.ts, random.ts, work.ts, goatCoat.ts, goatMind.ts,
 * goatModel.ts, goatPose.ts, goatRig.ts.
 */
import {
  BufferGeometry,
  CylinderGeometry,
  Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Sphere,
  Vector3,
  type Material,
  type PerspectiveCamera,
} from 'three';
import type { Look } from '../look';
import { hash } from '../random';
import { finishNow, type Work } from '../work';
import { GOAT_COATS, goatMaterials, GoatRows, type GoatMaterials } from './goatCoat';
import { GoatMind } from './goatMind';
import { raiseGoatModel, type GoatModel } from './goatModel';
import { atEase, bend, feetAtRest, type Foot, type Stance } from './goatPose';
import { GOAT, GOAT_LEGS, type GoatLeg } from './goatRig';

/** Within this many metres of the camera a goat has all its points; beyond the next it is not drawn. */
const FINE_WITHIN = 21;
const DRAW_WITHIN = 170;
/** Goats farther than this from the camera are moved every third frame, and beyond the next not at all. */
const SMOOTH_WITHIN = 48;
const MOVE_WITHIN = 95;
/** How many are kids and how many billies, and how large each sort is, from least to most. */
const KIDS = 0.24;
const BILLIES = 0.13;
const SIZES = { kid: [0.5, 0.62], nanny: [0.88, 1.02], billy: [1.06, 1.16] } as const;
/** How large some bones of each sort are. */
const BUILDS = {
  kid: { head: 1.3, horns: 0.2, beard: 0.001, udder: 0.001 },
  nanny: { head: 1, horns: 0.86, beard: 0.7, udder: 1 },
  billy: { head: 1.07, horns: 1.55, beard: 1.35, udder: 0.001 },
} as const;
type Sort = keyof typeof BUILDS;
/** A step: how far off its place a foot may be before it is lifted, how long it takes, and how high it goes, for a full-grown goat. */
const STEP = { off: 0.06, settle: 0.018, takes: 0.27, high: 0.055 } as const;
/** A gallop: strides a second, how far feet reach, how high they are lifted, and how the body bounds. */
const GALLOP = { strides: 2.7, reach: 0.2, lift: 0.15, bound: 0.1, tips: 0.13 } as const;
/** Where the peg of a goat stands out of the ground, and where the rope is tied to its collar. */
const PEG_HIGH = 0.24;
const TIED = new Vector3(0, 0.68, 0.432);
/** How long a goat is, in metres: what is left between two of them is shared for their steps. */
const LONG = 0.85;

/** The height of the ground at a spot of the world. */
type Heights = (x: number, z: number) => number;

/** Where a goat belongs. */
export interface GoatPlace {
  readonly x: number;
  readonly z: number;
  /** The way it faces, as an angle around the upright axis. */
  readonly facing: number;
  /** A number that makes it who it is: its coat, size, horns, and habits. */
  readonly seed: number;
  /** Where the peg is that it is tied to, if it is. */
  readonly peg?: { readonly x: number; readonly z: number };
  /** What sort it is, if the story knows. */
  readonly sort?: Sort;
}

/** The one shape all goats have, once it is made, and the work on it until then. */
let model: GoatModel | undefined;
let making: Work<GoatModel> | undefined;

/** Sculpts the shape of goats if there is none yet, bit by bit. */
function* goatModel(): Work<GoatModel> {
  // Two herds may wait for it at once, and each does some of the work.
  while (!model) {
    making ??= raiseGoatModel();
    const step = making.next();
    if (step.done) model = step.value;
    else yield;
  }
  return model;
}

/** Makes a herd, pausing often. */
export function* raiseHerd(
  places: readonly GoatPlace[],
  look: Look,
  heightAt: Heights,
): Work<Herd> {
  return new Herd(places, look, heightAt, yield* goatModel());
}

/** Makes a herd at once. */
export const herdNow = (places: readonly GoatPlace[], look: Look, heightAt: Heights): Herd =>
  finishNow(raiseHerd(places, look, heightAt));

/** A foot on its way from one spot of the ground to the next. */
interface Tread {
  x: number;
  z: number;
  y: number;
  /** Where it was lifted, where it will come down, and how far it has come, from 0 to 1. At 1 it stands. */
  fromX: number;
  fromZ: number;
  way: number;
}

interface Goat {
  readonly place: GoatPlace;
  readonly mind: GoatMind;
  readonly sort: Sort;
  readonly size: number;
  readonly treads: Record<GoatLeg, Tread>;
  readonly feet: Record<GoatLeg, Foot>;
  readonly matrix: Matrix4;
  /** Where it is in the world. */
  x: number;
  y: number;
  z: number;
  facing: number;
  /** Whether it is drawn at all: whoever has run away is not. */
  isThere: boolean;
  isFresh: boolean;
}

/** Where a running goat is, or nothing if it is not to be seen. */
export type Course =
  { readonly x: number; readonly z: number; readonly facing: number } | undefined;

const UP = new Vector3(0, 1, 0);
const turning = new Quaternion();
const at = new Vector3();
const scale = new Vector3();
const local = new Matrix4();
const view = new Frustum();
const sight = new Matrix4();
const nearest = new Vector3();

/** Some goats that belong together. */
export class Herd {
  /** Put this in the scene, at the middle of the world. */
  readonly group = new Group();
  readonly #model: GoatModel;
  readonly #look: Look;
  readonly #heightAt: Heights;
  readonly #goats: Goat[];
  readonly #rows: GoatRows;
  readonly #materials: GoatMaterials;
  readonly #near: InstancedMesh;
  readonly #far: InstancedMesh;
  readonly #ropes: InstancedMesh | undefined;
  readonly #ball = new Sphere();
  /** The matrices of the bones that are being worked out, and of the bones at rest, turned back. */
  readonly #bones: readonly Matrix4[];
  readonly #unbind: readonly Matrix4[];
  #frame = 0;
  #age = 0;

  constructor(places: readonly GoatPlace[], look: Look, heightAt: Heights, made: GoatModel) {
    this.#model = made;
    this.#look = look;
    this.#heightAt = heightAt;
    const { rig } = made;
    this.#bones = rig.list.map(() => new Matrix4());
    this.#unbind = rig.bind.map((one) => one.clone().invert());
    this.#goats = places.map((place) => this.#raise(place, roomAround(place, places)));
    const many = Math.max(1, places.length);
    this.#rows = new GoatRows(rig.list.length, many);
    this.#goats.forEach(({ place: { seed } }, i) => {
      const coat = GOAT_COATS[Math.floor(hash(seed, 3) * GOAT_COATS.length)] ?? GOAT_COATS[0];
      if (coat) this.#rows.dye(i, coat, hash(seed, 4));
    });
    this.#materials = goatMaterials(
      look,
      this.#rows.texture,
      made.texture,
      made.relief,
      rig.list.length,
    );
    const mesh = (shape: BufferGeometry, material: Material, shadow: boolean): InstancedMesh => {
      const own = new InstancedMesh(rowed(shape, many), material, many);
      own.count = 0;
      own.castShadow = shadow;
      own.receiveShadow = true;
      own.customDepthMaterial = this.#materials.shadow;
      own.boundingSphere = this.#ball;
      this.group.add(own);
      return own;
    };
    this.#near = mesh(made.near, this.#materials.coat, true);
    this.#far = mesh(made.far, this.#materials.coat, true);
    if (places.some(({ peg }) => peg)) {
      this.#ropes = mesh(ropeShape(), this.#materials.rope, false);
    }
    this.#bound();
  }

  /** How many goats there are. */
  get size(): number {
    return this.#goats.length;
  }

  /** Whether each lives in its place, for tests. */
  get minds(): readonly GoatMind[] {
    return this.#goats.map(({ mind }) => mind);
  }

  /** Lets them live for some seconds. `camera` decides how finely each is shown; without it all are. */
  live(seconds: number, camera?: PerspectiveCamera): void {
    if (!this.#isSeen(camera)) return;
    this.#frame += 1;
    const hero = this.#look.uPlayer.value;
    const night = this.#look.uNight.value;
    this.#goats.forEach((goat, i) => {
      const away = camera ? camera.position.distanceTo(nearest.set(goat.x, goat.y, goat.z)) : 0;
      const isStill = away > MOVE_WITHIN || (away > SMOOTH_WITHIN && (this.#frame + i) % 3 !== 0);
      if (isStill && !goat.isFresh) return;
      const { place, mind } = goat;
      const [dx, dz] = [hero.x - goat.x, hero.z - goat.z];
      mind.update(away > SMOOTH_WITHIN ? seconds * 3 : seconds, {
        away: Math.hypot(dx, dz),
        toward: Math.atan2(dx, dz),
        night,
      });
      goat.x = place.x + mind.x;
      goat.z = place.z + mind.z;
      goat.facing = mind.facing;
      const slope = this.#stand(goat, seconds);
      const pitch = mind.stance.pitch;
      mind.stance.pitch += slope;
      this.#write(i, goat, mind.stance);
      mind.stance.pitch = pitch;
    });
    this.#deal(camera);
  }

  /** Has them run. `course` says where each is now. False once nobody is to be seen. */
  run(seconds: number, course: (goat: number) => Course): boolean {
    this.#age += seconds;
    let isAny = false;
    const stance = atEase();
    this.#goats.forEach((goat, i) => {
      const now = course(i);
      goat.isThere = now !== undefined;
      if (!now) return;
      isAny = true;
      Object.assign(goat, now);
      const beat =
        (this.#age * GALLOP.strides * (1.3 - goat.size * 0.3) + hash(goat.place.seed, 6)) *
        Math.PI *
        2;
      goat.y = this.#heightAt(now.x, now.z);
      stance.rise = Math.max(0, Math.sin(beat)) * GALLOP.bound;
      stance.pitch = Math.cos(beat) * GALLOP.tips;
      stance.neck = 0.2 + Math.sin(beat) * 0.1;
      stance.nod = Math.cos(beat) * -0.12;
      stance.earL = stance.earR = -0.8;
      stance.tail = 1;
      stance.open = 0.8;
      for (const leg of GOAT_LEGS) {
        // Front and hind legs gather and stretch in turn; of a pair one leads a little.
        const own = beat + (leg.startsWith('F') ? 0 : 2.5) + (leg.endsWith('L') ? 0 : 0.55);
        const swing = Math.max(0, Math.cos(own));
        Object.assign(goat.feet[leg], {
          x: 0,
          y: swing * GALLOP.lift + stance.rise,
          z: Math.sin(own) * GALLOP.reach,
          fold: swing * 1.3,
        });
      }
      this.#write(i, goat, stance);
    });
    this.#bound();
    this.#deal();
    return isAny;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of [this.#near, this.#far, this.#ropes]) {
      if (!mesh) continue;
      // What it shares with other herds must stay on the graphics card.
      const { geometry } = mesh;
      if (mesh !== this.#ropes) {
        for (const name of Object.keys(geometry.attributes))
          if (name !== 'aGoat') geometry.deleteAttribute(name);
        geometry.setIndex(null);
      }
      geometry.dispose();
      mesh.dispose();
    }
    this.#materials.coat.dispose();
    this.#materials.shadow.dispose();
    this.#materials.rope.dispose();
    this.#rows.texture.dispose();
  }

  #raise(place: GoatPlace, roams: number): Goat {
    const { seed, x, z, facing } = place;
    const roll = hash(seed, 1);
    const sort = place.sort ?? (roll < KIDS ? 'kid' : roll > 1 - BILLIES ? 'billy' : 'nanny');
    const [least, most] = SIZES[sort];
    const lies = hash(seed, 5) < 0.27;
    const goat: Goat = {
      place,
      sort,
      mind: new GoatMind(facing, { seed, kid: sort === 'kid', lies, roams }),
      size: least + (most - least) * hash(seed, 2),
      treads: { HL: tread(), FL: tread(), HR: tread(), FR: tread() },
      feet: feetAtRest(),
      matrix: new Matrix4(),
      x,
      y: this.#heightAt(x, z),
      z,
      facing,
      isThere: true,
      isFresh: true,
    };
    return goat;
  }

  /** Puts its feet on the ground, one step at a time. Gives how far the ground tips it. */
  #stand(goat: Goat, seconds: number): number {
    const { size, facing, mind, treads, feet } = goat;
    const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
    const lies = mind.stance.lieFront + mind.stance.lieHind > 0.2;
    const inAir = mind.air * size;
    let lifted = 0;
    for (const leg of GOAT_LEGS) if (treads[leg].way < 1) lifted += 1;
    for (const leg of GOAT_LEGS) {
      const isFront = leg.startsWith('F');
      const side = leg.endsWith('L') ? 1 : -1;
      const [ox, oz] = isFront
        ? [side * GOAT.apart.front, GOAT.front[2][1]]
        : [side * GOAT.apart.hind, GOAT.hind[3][1]];
      const own = treads[leg];
      // Where the foot would stand if the goat stood at ease here.
      const homeX = goat.x + (cos * ox + sin * oz) * size;
      const homeZ = goat.z + (cos * oz - sin * ox) * size;
      if (goat.isFresh || lies || inAir > 0) {
        Object.assign(own, { x: homeX, z: homeZ, way: 1 });
        own.y = this.#heightAt(homeX, homeZ);
      } else if (own.way >= 1) {
        const off = Math.hypot(own.x - homeX, own.z - homeZ);
        const most = mind.deed === 'step' ? STEP.off * size : STEP.settle;
        if (off > most && lifted < 2) {
          Object.assign(own, { fromX: own.x, fromZ: own.z, way: 0 });
          lifted += 1;
        }
      }
      let up = 0;
      let fold = 0;
      let [x, z] = [own.x, own.z];
      if (own.way < 1) {
        own.way = Math.min(1, own.way + seconds / STEP.takes);
        const t = own.way * own.way * (3 - 2 * own.way);
        // It reaches a little past its place, because the goat walks on meanwhile.
        const past = mind.deed === 'step' ? 0.55 : 0;
        const [toX, toZ] = [homeX + (homeX - own.fromX) * past, homeZ + (homeZ - own.fromZ) * past];
        x = own.fromX + (toX - own.fromX) * t;
        z = own.fromZ + (toZ - own.fromZ) * t;
        up = Math.sin(own.way * Math.PI) * STEP.high;
        fold = Math.sin(own.way * Math.PI) * 0.9;
        if (own.way >= 1) {
          Object.assign(own, { x: toX, z: toZ });
          own.y = this.#heightAt(toX, toZ);
        }
      }
      const [dx, dz] = [x - homeX, z - homeZ];
      const foot = feet[leg];
      foot.x = (dx * cos - dz * sin) / size;
      foot.z = (dx * sin + dz * cos) / size;
      foot.y = up;
      foot.fold = fold + (inAir > 0 ? 1.2 : 0);
      // In a hop the legs are drawn up a little.
      if (inAir > 0) foot.y += 0.07;
    }
    const front = (treads.FL.y + treads.FR.y) / 2;
    const hind = (treads.HL.y + treads.HR.y) / 2;
    goat.y = (front + hind) / 2;
    for (const leg of GOAT_LEGS) feet[leg].y += (treads[leg].y - goat.y) / size;
    goat.y += inAir;
    goat.isFresh = false;
    return -Math.atan2(front - hind, 0.52 * size);
  }

  /** Bends the skeleton for one goat, and writes it into its row. */
  #write(i: number, goat: Goat, stance: Stance): void {
    const { rig } = this.#model;
    bend(rig, stance, goat.feet);
    const build = BUILDS[goat.sort];
    const numbers = this.#rows.numbers;
    rig.list.forEach((bone, b) => {
      const { name } = bone;
      if (name === 'head' || name === 'horns' || name === 'beard' || name === 'udder')
        bone.scale.setScalar(build[name]);
      else if (name === 'collar') bone.scale.setScalar(goat.place.peg ? 1 : 0.001);
      bone.updateMatrix();
      const mine = this.#bones[b];
      const above = this.#bones[rig.parents[b] ?? -1];
      const back = this.#unbind[b];
      if (!mine || !back) return;
      if (above) mine.multiplyMatrices(above, bone.matrix);
      else mine.copy(bone.matrix);
      const { elements: e } = local.multiplyMatrices(mine, back);
      let to = this.#rows.boneAt(i, b);
      for (let row = 0; row < 3; row++) {
        numbers[to++] = e[row] ?? 0;
        numbers[to++] = e[row + 4] ?? 0;
        numbers[to++] = e[row + 8] ?? 0;
        numbers[to++] = e[row + 12] ?? 0;
      }
    });
    goat.matrix.compose(
      at.set(goat.x, goat.y, goat.z),
      turning.setFromAxisAngle(UP, goat.facing),
      scale.setScalar(goat.size),
    );
    if (goat.place.peg) this.#tie(i, goat, goat.place.peg);
  }

  /** Lays its rope from the peg to the collar. */
  #tie(i: number, goat: Goat, peg: { readonly x: number; readonly z: number }): void {
    const neck = this.#bones[this.#model.rig.index['neck2'] ?? 0];
    const back = this.#unbind[this.#model.rig.index['neck2'] ?? 0];
    if (!neck || !back) return;
    at.copy(TIED).applyMatrix4(back).applyMatrix4(neck);
    const [dx, dz] = [peg.x - goat.x, peg.z - goat.z];
    const [sin, cos] = [Math.sin(goat.facing), Math.cos(goat.facing)];
    const ground = (this.#heightAt(peg.x, peg.z) - goat.y) / goat.size;
    this.#rows.tie(
      i,
      [
        (dx * cos - dz * sin) / goat.size,
        ground + PEG_HIGH / goat.size,
        (dx * sin + dz * cos) / goat.size,
        ground,
      ],
      [at.x, at.y, at.z, 0],
    );
  }

  /** Gives every goat to the mesh that suits how far away it is. */
  #deal(camera?: PerspectiveCamera): void {
    let [near, far, ropes] = [0, 0, 0];
    const give = (mesh: InstancedMesh, place: number, i: number, matrix: Matrix4): void => {
      mesh.setMatrixAt(place, matrix);
      (mesh.geometry.getAttribute('aGoat') as InstancedBufferAttribute).setX(place, i);
    };
    this.#goats.forEach((goat, i) => {
      if (!goat.isThere) return;
      const away = camera ? camera.position.distanceTo(nearest.set(goat.x, goat.y, goat.z)) : 0;
      if (away > DRAW_WITHIN) return;
      if (away < FINE_WITHIN) give(this.#near, near++, i, goat.matrix);
      else give(this.#far, far++, i, goat.matrix);
      if (this.#ropes && goat.place.peg && away < MOVE_WITHIN)
        give(this.#ropes, ropes++, i, goat.matrix);
    });
    for (const [mesh, count] of [
      [this.#near, near],
      [this.#far, far],
      [this.#ropes, ropes],
    ] as const) {
      if (!mesh) continue;
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.getAttribute('aGoat').needsUpdate = true;
    }
    this.#rows.changed();
  }

  /** A ball around all of them, so that a herd out of view costs nothing. */
  #bound(): void {
    const there = this.#goats.filter(({ isThere }) => isThere);
    if (there.length === 0) return;
    const sum = there.reduce((all, { x, y, z }) => all.add(at.set(x, y, z)), new Vector3());
    this.#ball.center.copy(sum.divideScalar(there.length));
    this.#ball.radius =
      2 +
      there.reduce(
        (far, { x, y, z }) => Math.max(far, this.#ball.center.distanceTo(at.set(x, y, z))),
        0,
      );
  }

  #isSeen(camera?: PerspectiveCamera): boolean {
    if (!camera || this.#goats.some(({ isFresh }) => isFresh)) return true;
    view.setFromProjectionMatrix(
      sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    return view.intersectsSphere(this.#ball);
  }
}

const tread = (): Tread => ({ x: 0, y: 0, z: 0, fromX: 0, fromZ: 0, way: 1 });

/** How far a goat may go without walking into the next one, in metres. */
function roomAround(place: GoatPlace, places: readonly GoatPlace[]): number {
  const next = Math.min(
    ...places.map((one) =>
      one === place ? Infinity : Math.hypot(one.x - place.x, one.z - place.z),
    ),
  );
  return Math.max(0.05, (next - LONG) / 2);
}

/** The same shape with a list of its own that says which goat each copy is. */
function rowed(shape: BufferGeometry, many: number): BufferGeometry {
  const own = new BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.attributes))
    own.setAttribute(name, attribute);
  own.setIndex(shape.index);
  own.setAttribute('aGoat', new InstancedBufferAttribute(new Float32Array(many), 1));
  return own;
}

/** A thin tube from 0 to 1 along +Z, which the shader lays out as a rope. */
function ropeShape(): BufferGeometry {
  return new CylinderGeometry(0.011, 0.011, 1, 5, 12, true)
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0.5);
}
