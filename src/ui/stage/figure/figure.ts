/**
 * A person in the 3D world: a painted miniature with a body, a face, hair,
 * and everything they wear and hold. Give it an appearance and an outfit,
 * put its `group` in the scene, tell it what to `play`, and call `update`
 * every frame.
 *
 * The whole figure is one mesh, with one texture for its colours and one for its
 * relief and shine. People who look and dress
 * exactly alike share them.
 *
 * Depends on: three.js, core/appearance.ts, core/looks.ts, look.ts, and this folder.
 */
import {
  Box3,
  DoubleSide,
  Group,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Bone,
  type BufferGeometry,
  type DataTexture,
  type Matrix4,
} from 'three';
import {
  OUTFIT_LAYERS,
  OUTFIT_SLOTS,
  type Appearance,
  type Outfit,
  type OutfitLayer,
  type OutfitSlot,
} from '../../../core/appearance';
import type { Manner } from '../../../core/looks';
import { dress, type Look } from '../look';
import { hash } from '../random';
import { finishNow, type Work } from '../work';
import {
  armSize,
  BARE_NECK,
  BARE_TOP,
  bareArms,
  bareChest,
  bareFeet,
  bareHands,
  bareLegs,
  bustAt,
  feet,
  hands,
  leggings,
  measure,
  torsoAt,
  sleeves,
  torso,
  PRESSED,
  wearing,
} from './body';
import { beard, capped, hair } from './hair';
import { head } from './head';
import type { Hold, Piece, Style, Workshop } from './piece';
import { SHIRT_NECK, undershirt } from './pieces/clothes';
import { PIECES } from './pieces';
import { NO_RELIEF, RELIEF_GLSL } from './relief';
import { fallenAs, movementOf, STILL, type Act, type Gear } from './fightMoves';
import type { Movement } from './keys';
import { cadence, ONCE, POSE_WRITERS, type Pose } from './poses';
import { lowest, outermost } from './rest';
import { Sculpt, type Packed } from './sculpt';
import { graspOf } from './grasp';
import { createRig, gripSpace, type BoneName, type Rig, type Side } from './skeleton';
import { personLimp } from './personLimp';
import { NOTHING_HELD, Solver, type HeldReach } from './solve';
import { groundUnder, Ragdoll, type LastBlow } from '../ragdoll';
import { blendStances, createStance, unwind } from './stance';
import { Sway, type Loose } from './sway';

export type { Pose } from './poses';
export type { Loose } from './sway';

/** Places on the body where other things can be attached. */
export type SocketName =
  | 'head'
  | 'chest'
  | 'back'
  | 'handR'
  | 'handL'
  | 'belt1'
  | 'belt2'
  | 'belt3'
  | 'neck'
  | 'fingerR'
  | 'fingerL';

const SOCKET_BONES: Readonly<Record<SocketName, BoneName>> = {
  head: 'head',
  chest: 'chest',
  back: 'back',
  handR: 'gripR',
  handL: 'gripL',
  belt1: 'belt1',
  belt2: 'belt2',
  belt3: 'belt3',
  neck: 'necklace',
  fingerR: 'fingersR',
  fingerL: 'fingersL',
};

/** How to play a pose. */
export interface PlayOptions {
  /** Starts again even if the pose is already playing. */
  readonly restart?: boolean;
  /** For poses that play once: repeat it, or the pose that follows ("stand" if not given). */
  readonly loop?: boolean;
  readonly then?: Pose;
  /** Seconds to blend from the last pose. */
  readonly blend?: number;
  /** For movements of a fight: which way to do it, and what it answers. */
  readonly act?: Partial<Act>;
}

/** Seconds to blend from one pose to the next, unless told otherwise. */
const BLEND = 0.15;
/** The share of points along each side of a shape that figures far away have. */
const COARSE = 0.5;
/** How thick the shirt is that is worn under everything, in metres. */
const SHIRT = 0.006;
/** How fast people walk and run if nobody sets a speed, in metres a second. */
const USUAL_SPEED = { walk: 1.3, run: 3.6 } as const;

/** A finished mesh and texture, shared by everyone who looks the same. */
interface Model {
  readonly geometry: BufferGeometry;
  /** Fewer points, for far away. Made when first needed. */
  coarse?: BufferGeometry;
  readonly texture: DataTexture;
  readonly relief: DataTexture | null;
  /** Every bone that moves any of it. */
  /** Where everything is in the pictures, for the coarser version. */
  readonly packed: Packed;
  readonly bones: ReadonlySet<BoneName>;
  readonly material: MeshStandardMaterial;
  /** How far what each hand holds reaches from the fist. */
  readonly held: Readonly<Record<Side, HeldReach>>;
  /** The outermost points of the head and what is on it. */
  readonly skull: readonly Vector3[];
  users: number;
}
const MODELS = new WeakMap<Look, Map<string, Model>>();

/** Finds the piece for something worn; unknown ids are ignored. */
function pieceIn(outfit: Outfit, slot: OutfitSlot): { piece: Piece; colours: string[] } | null {
  const worn = outfit[slot];
  if (!worn) return null;
  // Names come from save files: only the pieces themselves count, not what every object has.
  const piece = Object.hasOwn(PIECES[slot], worn.piece) ? PIECES[slot][worn.piece] : undefined;
  if (!piece) return null;
  return { piece, colours: piece.colours.map((usual, i) => worn.colours[i] ?? usual) };
}

const isLayer = (slot: OutfitSlot): slot is OutfitLayer =>
  (OUTFIT_LAYERS as readonly string[]).includes(slot);

/** How thick all the layers worn are together, and how far their skirts spread. */
function layersOf(outfit: Outfit): { bulk: number; flare: number; hips: number } {
  let [bulk, flare, hips] = [0, 0.06, 0];
  let covered = false;
  for (const slot of [...OUTFIT_LAYERS].reverse()) {
    const piece = pieceIn(outfit, slot)?.piece;
    const own = piece ? (piece.bulk ?? 0) : slot === 'body' ? SHIRT : 0;
    bulk += covered ? own * PRESSED : own;
    flare = Math.max(flare, piece?.flare ?? 0);
    hips = Math.max(hips, piece?.hips ?? 0);
    covered ||= piece !== undefined && !piece.open;
  }
  return { bulk, flare, hips };
}

/** Carries on with a piece that is made in several steps. */
function* bitByBit(making: ReturnType<Piece['make']>): Work {
  if (making) yield* making;
}

/** Puts on the layers from the skin outward, each shaped over the ones before. */
function* dressUp(shop: Workshop): Work {
  let { body } = shop;
  for (const [i, slot] of OUTFIT_LAYERS.entries()) {
    const found = pieceIn(shop.outfit, slot);
    if (!found && slot !== 'body') continue;
    const covered = OUTFIT_LAYERS.slice(i + 1).some((above) => {
      const over = pieceIn(shop.outfit, above);
      return over !== null && !over.piece.open;
    });
    const layer = { ...shop, body: { ...body, pressed: covered }, covered };
    if (found) yield* bitByBit(found.piece.make(layer, found.colours));
    else undershirt(layer);
    body = wearing(layer.body, found?.piece ?? { bulk: SHIRT });
    yield;
  }
}

/** Sculpts a whole person. A `share` below 1 uses fewer points. */
function* sculptPerson(rig: Rig, person: Appearance, outfit: Outfit, share = 1): Work<Sculpt> {
  const sculpt = new Sculpt(rig, share);
  const body = measure(person);
  const worn = OUTFIT_SLOTS.map((slot) => ({ slot, found: pieceIn(outfit, slot) }));
  const hidden = new Set(worn.flatMap(({ found }) => found?.piece.hides ?? []));
  const { bulk } = layersOf(outfit);
  const shop: Workshop = {
    sculpt,
    body,
    person,
    outfit,
    bulk,
    covered: false,
    side: 'R',
    hook: 0,
  };

  if (!hidden.has('face')) {
    const shown = pieceIn(outfit, 'head')?.piece.hair ?? 'all';
    const ears = !hidden.has('ears');
    const cover = !ears || capped(person, shown) ? 'hair' : shown === 'all' ? 'none' : 'hat';
    head(sculpt, person, ears, cover);
    yield;
    yield* hair(sculpt, person, shown);
    beard(sculpt, person);
  }
  yield;
  // Bare skin reaches as low as the clothes open; whatever closes over them hides the rest.
  const closed = OUTFIT_LAYERS.slice(1).some((slot) => {
    const piece = pieceIn(outfit, slot)?.piece;
    return piece !== undefined && !piece.open;
  });
  const base = pieceIn(outfit, 'body')?.piece;
  const from = closed ? BARE_NECK : base ? (base.neckline ?? BARE_NECK) : SHIRT_NECK;
  torso(sculpt, body, {
    from,
    to: BARE_TOP,
    painter: bareChest(person.skin, from),
    bare: true,
  });
  if (!hidden.has('arms'))
    sleeves(sculpt, body, { from: 0.2, painter: bareArms(person.skin), rows: 5 });
  if (!hidden.has('hands')) hands(sculpt, body, bareHands(person.skin));
  if (!outfit.legs) leggings(sculpt, body, { painter: bareLegs(person.skin) });
  if (!outfit.feet) feet(sculpt, bareFeet(person.skin), { sole: person.skin, thick: 0 });
  yield;
  yield* dressUp(shop);

  for (const { slot, found } of worn) {
    if (!found || isLayer(slot)) continue;
    const side: Side = slot === 'offHand' || slot === 'ring2' ? 'L' : 'R';
    const hook = slot.startsWith('belt') ? Number(slot.slice(4)) : 0;
    yield* bitByBit(found.piece.make({ ...shop, side, hook }, found.colours));
    yield;
  }
  return sculpt;
}

/**
 * The material all figures share the code of: pixel art, relief, painted metal,
 * and a soft rim of light. `relief` is the second picture from sculpting.
 */
export function figureMaterial(
  texture: DataTexture,
  look: Look,
  relief: DataTexture | null = null,
): MeshStandardMaterial {
  return dress(
    new MeshStandardMaterial({ map: texture, roughness: 1, side: DoubleSide, alphaTest: 0.5 }),
    look,
    {
      // People stay whole: only trees and walls open up before the hero.
      neverHides: true,
      vertexHead: 'attribute vec2 aFinish; varying vec2 vFinish;',
      fragmentHead: `varying vec2 vFinish;\n${RELIEF_GLSL}`,
      vertex: 'vFinish = aFinish;',
      uniforms: { uRelief: { value: relief ?? NO_RELIEF } },
      normals:
        'vec4 touch = readRelief(vMapUv, vFinish.x);\nnormal = lean(normal, touch.xy, vMapUv, faceDirection);',
      glow: /* glsl */ `
        roughnessFactor = touch.w;
        metalnessFactor = touch.z;
        {
          // Light from the sky catches the edges, as a painter would pick them out.
          float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          float above = 0.35 + 0.65 * clamp(dot((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, normal), 0.0, 1.0);
          totalEmissiveRadiance += uHaze * (diffuseColor.rgb + 0.04) * edge * above * mix(0.42, 0.2, uNight);
          totalEmissiveRadiance += diffuseColor.rgb * vFinish.y * mix(1.6, 3.2, uNight);
          totalEmissiveRadiance += diffuseColor.rgb * mirrored(normal, touch) * mix(1.0, 0.25, uNight);
        }`,
    },
  );
}

/** Measures how far what a hand holds reaches along its handle. */
function reachOf(geometry: BufferGeometry, rig: Rig, side: Side, shoulder: number): HeldReach {
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const grip = rig.index[`grip${side}`];
  if (!position || !skinIndex || !skinWeight) return NOTHING_HELD;
  const back = gripSpace(side, shoulder).invert();
  const point = new Vector3();
  let [up, down] = [0, 0];
  const box = new Box3();
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== grip || skinWeight.getX(i) < 0.5) continue;
    const { y } = point.fromBufferAttribute(position, i).applyMatrix4(back);
    up = Math.max(up, y);
    down = Math.max(down, -y);
    box.expandByPoint(point);
  }
  return { up, down, box };
}

/** Finds what a head can lie on. */
function skullOf(geometry: BufferGeometry, rig: Rig): Vector3[] {
  const { position, skinIndex } = geometry.attributes;
  const head = rig.index['head'];
  const at = new Vector3().setFromMatrixPosition(rig.bind[head ?? 0] as Matrix4);
  const points: Vector3[] = [];
  if (!position || !skinIndex) return points;
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== head) continue;
    points.push(new Vector3().fromBufferAttribute(position, i).sub(at));
  }
  return outermost(points);
}

/** Which model someone needs. People who look and dress exactly alike share one. */
const modelKey = (person: Appearance, outfit: Outfit): string => JSON.stringify([person, outfit]);

/** Makes the model for someone, unless there is one. */
function* makeModel(person: Appearance, outfit: Outfit, look: Look): Work<Model> {
  const key = modelKey(person, outfit);
  const shelf = MODELS.get(look) ?? new Map<string, Model>();
  MODELS.set(look, shelf);
  const known = shelf.get(key);
  if (known) return known;
  const { shoulder } = measure(person);
  const rig = createRig(shoulder);
  const sculpt = yield* sculptPerson(rig, person, outfit);
  yield;
  const { geometry, texture, relief, packed } = yield* sculpt.finishSlowly();
  const model = {
    geometry,
    texture,
    relief,
    packed,
    bones: sculpt.bones,
    material: figureMaterial(texture, look, relief),
    skull: skullOf(geometry, rig),
    held: { L: reachOf(geometry, rig, 'L', shoulder), R: reachOf(geometry, rig, 'R', shoulder) },
    users: 0,
  };
  shelf.set(key, model);
  return model;
}

/**
 * Makes a figure bit by bit, for people who appear while someone is playing.
 * `new Figure` does it all at once.
 */
export function* raiseFigure(person: Appearance, outfit: Outfit, look: Look): Work<Figure> {
  yield* makeModel(person, outfit, look);
  return new Figure(person, outfit, look);
}

/** A person in the 3D world. */
export class Figure {
  /** Put this in the scene. Its origin is between the feet, and it faces +Z. */
  readonly group = new Group();
  /** Places where other things can be attached. */
  readonly sockets: Readonly<Record<SocketName, Bone>>;
  /**
   * Speed over the ground in metres a second. Walking and running keep step
   * with it, so feet do not slide; cloth trails by it.
   */
  speed = 0;
  /** How much of the loose things move: less for people further away. */
  loose: Loose = 'all';
  /** How open the mouth is, 0 to 1, while somebody else says when they speak. The pose decides if it is not set. */
  mouth: number | undefined;
  /** The height of the ground of the world, for a limp body. Null for level ground. */
  heightAt: ((x: number, z: number) => number) | null = null;

  /** Whether they pull or push a cart. */
  cart: 'haul' | 'push' | null = null;
  /** How they stand about while they do nothing else. */
  manner: Manner = 'ease';

  readonly #person: Appearance;
  readonly #look: Look;
  readonly #rig: Rig;
  readonly #skeleton: Skeleton;
  readonly #solver: Solver;
  #self: number;
  #key = '';
  #outfit: Outfit | undefined;
  #coarse = false;
  #mesh: SkinnedMesh | null = null;
  #sway!: Sway;
  #holds: Readonly<Record<Side, Hold>> = { L: 'empty', R: 'empty' };
  #styles: Readonly<Record<Side, Style>> = { L: 'fists', R: 'fists' };
  #act: Act = STILL;
  #move: Movement | null = null;
  /** The body as it falls when it is limp, made when it is needed. */
  #doll: Ragdoll | null = null;
  /** What is left of a jerk, 1 at its hardest. */
  #jolt = 0;

  #pose: Pose = 'stand';
  #options: PlayOptions = {};
  #age = 0;
  #time = 0;
  #stride = 0;
  #blend = 1;
  #blendTime = BLEND;
  #facing: number | null = null;
  readonly #from = createStance();
  readonly #to = createStance();
  readonly #now = createStance();

  constructor(appearance: Appearance, outfit: Outfit, look: Look) {
    this.#person = appearance;
    this.#look = look;
    this.#rig = createRig(measure(appearance).shoulder);
    this.#self = hash(
      JSON.stringify(appearance)
        .split('')
        .reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7),
    );
    this.#stride = this.#self;
    this.group.scale.setScalar(appearance.height / 100);
    this.group.add(this.#rig.list[0] as Bone);
    this.#skeleton = new Skeleton(
      [...this.#rig.list],
      this.#rig.bind.map((matrix) => matrix.clone().invert()),
    );
    this.#solver = new Solver(this.#rig);
    const bone = (name: SocketName): Bone =>
      this.#rig.list[this.#rig.index[SOCKET_BONES[name]] ?? 0] as Bone;
    this.sockets = {
      head: bone('head'),
      chest: bone('chest'),
      back: bone('back'),
      handR: bone('handR'),
      handL: bone('handL'),
      belt1: bone('belt1'),
      belt2: bone('belt2'),
      belt3: bone('belt3'),
      neck: bone('neck'),
      fingerR: bone('fingerR'),
      fingerL: bone('fingerL'),
    };
    this.setOutfit(outfit);
    this.#write(this.#now);
    this.update(0);
  }

  /** Sets a moment of its own, 0 to 1, so that people who look exactly alike do not move alike. */
  vary(self: number): void {
    this.#self = self % 1;
    this.#stride = this.#self;
  }

  /** How far through a pair of steps it is, 0 to 1. Set it to walk in step with others. */
  get stride(): number {
    return this.#stride;
  }

  set stride(stride: number) {
    this.#stride = stride % 1;
  }

  /** How many triangles the figure has. */
  get triangles(): number {
    return (this.#mesh?.geometry.index?.count ?? 0) / 3;
  }

  /** Whether the figure is drawn with fewer points, for when it is far away. */
  get coarse(): boolean {
    return this.#coarse;
  }

  set coarse(coarse: boolean) {
    if (coarse === this.#coarse) return;
    this.#coarse = coarse;
    this.#shape();
  }

  /** The pose being played. */
  get pose(): Pose {
    return this.#pose;
  }

  /** The bones, by name, for measuring. */
  get skeleton(): Skeleton {
    return this.#skeleton;
  }

  /** What the hands hold, and how it is fought with. */
  get gear(): Gear {
    const { L, R } = this.#holds;
    return { main: R, off: L, mainStyle: this.#styles.R, offStyle: this.#styles.L };
  }

  /** How far what each hand holds reaches from the fist, in metres. */
  get held(): Readonly<Record<Side, HeldReach>> {
    return this.#solver.held;
  }

  /** Changes everything the person wears and holds. */
  setOutfit(outfit: Outfit): void {
    const key = modelKey(this.#person, outfit);
    if (key === this.#key) return;
    const model = finishNow(makeModel(this.#person, outfit, this.#look));
    model.users++;
    this.#drop();
    this.#key = key;
    this.#outfit = outfit;

    const mesh = new SkinnedMesh(model.geometry, model.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Wide enough for any pose with any weapon, so nobody vanishes at the edge of the view.
    mesh.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 2);
    this.group.add(mesh);
    mesh.bind(this.#skeleton, mesh.matrix.clone().identity());
    this.#mesh = mesh;
    this.#shape();

    this.#holds = {
      R: pieceIn(outfit, 'mainHand')?.piece.hold ?? 'empty',
      L: pieceIn(outfit, 'offHand')?.piece.hold ?? 'empty',
    };
    this.#solver.held = model.held;
    this.#solver.skull = model.skull;
    const [right, left] = [pieceIn(outfit, 'mainHand')?.piece, pieceIn(outfit, 'offHand')?.piece];
    this.#styles = {
      R: (left ? right?.style : (right?.bothHands ?? right?.style)) ?? 'fists',
      L: left?.style ?? 'fists',
    };
    const glove = pieceIn(outfit, 'hands')?.piece.glove;
    const main = pieceIn(outfit, 'mainHand')?.piece.handle;
    // A hand that holds nothing of its own may join the other one.
    this.#solver.grasps = {
      R: graspOf(main, glove),
      L: graspOf(
        this.#holds.L === 'empty' ? main : pieceIn(outfit, 'offHand')?.piece.handle,
        glove,
      ),
    };
    const { bulk, flare, hips } = layersOf(outfit);
    const body = measure(this.#person);
    const chest = torsoAt(body, 1.13);
    this.#solver.room = {
      arm: armSize(body, 0.2) + Math.min(bulk, 0.02) + 0.004,
      reach: (y) => {
        // Skirts and hoops spread below the hips, but give way to a hand.
        const spread = Math.min(0.05, Math.max(0, 0.87 - y) * flare);
        const ring = torsoAt(body, Math.max(0.87, y), bulk + spread);
        const bust = bustAt(body, 0, y, 0.03);
        const hoops = hips * Math.min(1, Math.max(0, (0.93 - y) / 0.06));
        return {
          x: ring.x + hoops,
          front: ring.z + bust + hoops * 0.4,
          back: (ring.back ?? ring.z) + hoops * 0.6,
        };
      },
    };
    this.#sway = new Sway(
      this.#solver,
      (name) =>
        new Vector3().setFromMatrixPosition(this.#rig.bind[this.#rig.index[name] ?? 0] as Matrix4),
      {
        bulk,
        cloak: pieceIn(outfit, 'back')?.piece.cloak ?? null,
        flare,
        chest: { x: chest.x, front: chest.z, back: chest.back ?? chest.z },
        worn: model.bones,
      },
    );
  }

  /** Starts a pose, blending smoothly from the last one. */
  play(pose: Pose, options: PlayOptions = {}): void {
    if (pose !== 'dead' && pose !== 'downed') this.#doll?.stop();
    if (pose === this.#pose && !options.restart) {
      this.#options = options;
      return;
    }
    // Blend from wherever the body is now, even halfway through another blend.
    blendStances(this.#from, this.#now, this.#now, 0);
    unwind(this.#from);
    this.#blend = 0;
    this.#blendTime = Math.max(0.01, options.blend ?? BLEND);
    this.#pose = pose;
    this.#options = options;
    this.#age = 0;
    this.#act = { ...STILL, ...options.act };
    this.#move = movementOf(pose, this.#act, this.gear);
  }

  /**
   * Lets go of the body: it falls from the pose it is in, and what the hands held
   * falls beside it. `already` if it has lain there for a while.
   */
  goLimp(blow: Omit<LastBlow, 'self'>, isDead: boolean, already = false): void {
    // The face knows whether there is life in them.
    this.play(isDead ? 'dead' : 'downed', { blend: 0.2 });
    if (this.#doll?.limp) return;
    const { held, skull, room } = this.#solver;
    this.#doll = new Ragdoll(this.#rig, personLimp({ held, skull, room: room?.reach ?? null }));
    this.#doll.start(this.#solver, { ...blow, self: this.#self });
    if (already) this.#doll.settle(this.#ground(), this.group.scale.y);
  }

  /** Whether the body is limp, and whether it has come to rest. */
  get limp(): 'no' | 'falling' | 'resting' {
    if (!this.#doll?.limp) return 'no';
    return this.#doll.resting ? 'resting' : 'falling';
  }

  /** Whether the chest faces the sky, for somebody who lies. */
  get facesUp(): boolean {
    const { x, y, z, w } = this.#solver.turn('chest');
    // The height of its way forward.
    return 2 * (y * z - w * x) >= 0;
  }

  #ground(): (x: number, z: number) => number {
    return groundUnder(this.group, this.heightAt, this.group.scale.y);
  }

  /** How long a pose would take, and when it lands, for poses made of keys. */
  timing(pose: Pose, act: Partial<Act> = {}): { lasts: number; lands: number | null } {
    const move = movementOf(pose, { ...STILL, ...act }, this.gear);
    return { lasts: move?.lasts ?? ONCE[pose] ?? 0, lands: move?.lands ?? null };
  }

  /** How much of the pose being played is left, in seconds, if it plays once. */
  get left(): number | undefined {
    const { lasts } = this;
    return lasts === undefined ? undefined : Math.max(0, lasts - this.#age);
  }

  /** Jerks the body where it is, as from a blow to somebody who lies. `force` is 0 to 1. */
  jolt(force: number): void {
    this.#jolt = Math.max(this.#jolt, 0.3 + 0.7 * force);
  }

  /** How long the pose being played takes, in seconds, if it plays once. */
  get lasts(): number | undefined {
    return this.#move?.lasts ?? ONCE[this.#pose];
  }

  /** Moves the figure on by some seconds. */
  update(seconds: number): void {
    this.#time += seconds;
    this.#age += seconds;
    const moving = this.#moving();
    this.#stride = (this.#stride + cadence(moving) * seconds) % 1;
    this.#blend = Math.min(1, this.#blend + seconds / this.#blendTime);

    const once = this.lasts;
    if (once !== undefined && this.#age >= once) {
      if (this.#options.loop) this.#age %= once;
      else {
        // Whoever fell stays as they fell.
        const { act, then } = this.#options;
        this.play(fallenAs(this.#pose, this.#act) ?? then ?? 'stand', act ? { act } : {});
      }
    }
    this.#write(this.#to);
    if (this.#blend < 1) {
      const t = this.#blend * this.#blend * (3 - 2 * this.#blend);
      blendStances(this.#now, this.#from, this.#to, t);
    } else {
      blendStances(this.#now, this.#to, this.#to, 0);
    }
    if (this.#jolt > 0) {
      this.#now.twist.x += this.#jolt * 0.45;
      this.#now.look.x += this.#jolt * 0.35;
      this.#jolt = Math.max(0, this.#jolt - seconds / 0.35);
    }
    this.#solver.solve(this.#now, this.#holds);
    const { lying } = this.#now;
    if (this.#doll?.limp) {
      this.#doll.update(seconds, this.#ground(), this.group.scale.y);
      this.#doll.apply(this.#solver);
    } else if (lying > 0) {
      const low = lowest(this.#solver);
      this.#now.hips.y -= low < 0 ? low : low * lying;
      this.#solver.solve(this.#now, this.#holds);
    }

    if (this.#doll?.shows && !this.#doll.limp) {
      this.#doll.update(seconds, this.#ground());
      this.#doll.apply(this.#solver);
    }

    const facing = this.group.rotation.y;
    const turned = this.#facing === null ? 0 : facing - this.#facing;
    this.#facing = facing;
    // The short way round, so passing north does not whip the cloak.
    const short = Math.atan2(Math.sin(turned), Math.cos(turned));
    const { x, y } = this.#look.uWind.value;
    const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
    const air = {
      seconds,
      time: this.#time + this.#self * 10,
      speed: moving,
      turning: seconds > 0 ? Math.max(-6, Math.min(6, short / seconds)) : 0,
      wind: { x: x * cos - y * sin, z: x * sin + y * cos },
    };
    this.#sway.update(air, this.loose);
  }

  /** Frees what the figure uses. Take its group out of the scene as well. */
  dispose(): void {
    this.#drop();
    this.#skeleton.dispose();
  }

  /** Gives the mesh the shape for how far away it is. */
  #shape(): void {
    const model = MODELS.get(this.#look)?.get(this.#key);
    if (!model || !this.#mesh || !this.#outfit) return;
    if (this.#coarse) {
      model.coarse ??= finishNow(sculptPerson(this.#rig, this.#person, this.#outfit, COARSE)).shape(
        model.packed,
      );
    }
    this.#mesh.geometry = this.#coarse && model.coarse ? model.coarse : model.geometry;
  }

  /** How fast the figure is moving, or would be. */
  #moving(): number {
    const pose = this.#pose === 'charge' ? 'run' : this.#pose;
    if (pose !== 'walk' && pose !== 'run') return 0;
    const speed = this.speed > 0 ? this.speed : USUAL_SPEED[pose];
    // Steps are in the figure's own size: short people take more of them.
    return (speed * 100) / this.#person.height;
  }

  /** Writes the pose being played into a stance. */
  #write(stance: ReturnType<typeof createStance>): void {
    const once = this.lasts;
    POSE_WRITERS[this.#pose](stance, {
      age: this.#age,
      time: this.#time,
      progress: once === undefined ? 0 : Math.min(1, this.#age / once),
      stride: this.#stride,
      speed: this.#moving(),
      ...this.gear,
      move: this.#move,
      act: this.#act,
      shoulder: measure(this.#person).shoulder,
      self: this.#self,
      manner: this.manner,
      cart: this.cart,
    });
    if (this.mouth !== undefined) stance.mouth = this.mouth;
    // Everyone blinks every few seconds, now and then twice.
    const beat = this.#time / 3.4 + this.#self * 5;
    const into = (beat % 1) * 3.4;
    const twice = hash(Math.floor(beat), Math.floor(this.#self * 999)) > 0.75;
    if (into < 0.12 || (twice && into > 0.24 && into < 0.35)) stance.lids = 1;
  }

  /** Lets go of the current mesh, and frees it if nobody else uses it. */
  #drop(): void {
    this.#mesh?.removeFromParent();
    this.#mesh = null;
    const shelf = MODELS.get(this.#look);
    const model = shelf?.get(this.#key);
    if (!model || !shelf || --model.users > 0) return;
    model.geometry.dispose();
    model.coarse?.dispose();
    model.texture.dispose();
    model.relief?.dispose();
    model.material.dispose();
    shelf.delete(this.#key);
  }
}
