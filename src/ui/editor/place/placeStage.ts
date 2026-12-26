/**
 * The picture of the World room: the template world as the game draws it,
 * without fog of war and without people. It shows a plan, says what is under
 * the pointer, and carries things about. It holds no draft and decides nothing.
 *
 * When the plan changes, what is gone is hidden and what is new is built by
 * itself at once; the whole settlement is built anew in the background.
 *
 * Depends on: three.js, core (land, layout, townPlan), the stage's own parts
 * (ground, look, nature, post, quality, settlements, sky, town), and the
 * files beside this one.
 */
import {
  ACESFilmicToneMapping,
  Group,
  PCFShadowMap,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { reaches, type Box, type HandPlant, type TownPlan } from '../../../core/townPlan';
import { offMap } from '../../../core/layout';
import { countryOf, settlementById } from '../../../core/world';
import { Ground } from '../../stage/ground';
import { groundColour } from '../../stage/groundColour';
import { createLook } from '../../stage/look';
import { Nature } from '../../stage/nature/nature';
import { Finish } from '../../stage/post';
import { PRESETS } from '../../stage/quality';
import { buildBridges } from '../../stage/roads';
import { Settlements } from '../../stage/settlements';
import { Sky } from '../../stage/sky';
import { cultureAt } from '../../stage/stage';
import { raiseTown, type TownModel } from '../../stage/town/town';
import { finishNow } from '../../stage/work';
import { differenceOf, type DraftLand } from './draftLand';
import { Eye } from './eye';
import { Holes } from './holes';
import { heightOf, sizeOfThing, type At, type Item, type Placed } from './items';
import { Outlines, type Outline } from './outlines';

/** Milliseconds of each frame for building: usually, and while something was just changed. */
const BUILDING = 5;
const BUILDING_ANEW = 11;
/** How far the camera is at first, in metres. */
const FIRST_DISTANCE = 105;
const QUALITY = PRESETS.high;
/** Near and far ground is only a little out of focus, so that all can be worked on. */
const HAZE = 0.0005;
/** Things that grow by chance are looked for this near to the pointer, in metres. */
const GROWN_WITHIN = 13;
/** From farther away than this they are not looked for: nobody could hit one. */
const GROWN_FROM = 260;
/** What part of a plant's full width counts as the plant, for clicking it. */
const TRUNK = 0.55;
/** The pointer takes the handle from this near, in pixels. */
const HANDLE_REACH = 16;

/** What is under the pointer. */
export interface Hit {
  readonly item: Item | undefined;
  /** The spot on the ground. Nothing if the pointer is on the sky. */
  readonly ground: Vector3 | undefined;
}

/** What the picture tells the room around it. */
export interface PlaceHooks {
  /** Something went wrong while drawing. */
  readonly onError: (error: unknown) => void;
  /** Before each frame, with the seconds since the last. */
  readonly onFrame: (seconds: number) => void;
}

/** Something that is being carried. */
interface Carried {
  readonly holder: Group;
  /** The angle at which its model was built. */
  readonly from: number;
  readonly dispose: () => void;
}

/** The template world on the screen. */
export class PlaceStage {
  /** The time of day, from 0 to 24. */
  hour = 15;
  readonly eye: Eye;
  /** How long it last took to show a change, and to build the settlement anew, in milliseconds. */
  readonly times = { shown: 0, rebuilt: 0 };
  readonly #host: HTMLElement;
  readonly #land: DraftLand;
  readonly #hooks: PlaceHooks;
  readonly #look = createLook();
  /** The same look for what is built by itself: its materials have no holes. */
  readonly #whole = { ...this.#look };
  readonly #holes = new Holes(this.#look);
  readonly #renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  readonly #scene = new Scene();
  readonly #sky = new Sky(this.#look);
  readonly #ground: Ground;
  readonly #settlements: Settlements;
  readonly #nature: Nature;
  readonly #finish: Finish;
  readonly #outlines: Outlines;
  readonly #resized: ResizeObserver;
  readonly #caster = new Raycaster();
  /** The plan that is shown, and the one that the settlement was last built from. */
  #plan: TownPlan;
  #built: TownPlan;
  /** What was built by itself, until the settlement has it. */
  #patch: TownModel | undefined;
  /** When building the settlement anew began, if it is being done. */
  #began: number | undefined;
  #carried: Carried | undefined;
  /** What was put down, but has yet to be planted. */
  #settling: Carried | undefined;
  #placed: readonly Placed[] = [];
  readonly #plantSizes = new Map<string, { readonly height: number; readonly reach: number }>();
  #last = 0;

  constructor(host: HTMLElement, land: DraftLand, hooks: PlaceHooks) {
    this.#host = host;
    this.#land = land;
    this.#hooks = hooks;
    this.#plan = this.#built = land.planOf(land.world.startId);
    const look = this.#look;
    look.uShroud.value = 0;
    look.uHazeDensity.value = HAZE;

    const renderer = this.#renderer;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    host.append(renderer.domElement);

    this.#ground = new Ground(land, look);
    const surface = this.surfaceAt;
    this.#settlements = new Settlements(land, look, surface);
    this.#nature = new Nature(
      land,
      look,
      (x, z) => cultureAt(land, x, z),
      (x, z, into) => groundColour(land.groundAt(x, z), x, z, into),
      surface,
      QUALITY,
    );
    const { village } = land.mapsOf(this.#plan);
    // Looks north, so that the map and the picture lie the same way.
    this.eye = new Eye(
      village,
      Math.atan2(-village.northX, -village.northZ),
      FIRST_DISTANCE,
      surface,
    );
    this.#outlines = new Outlines(surface);
    this.#scene.add(
      this.#sky.group,
      this.#ground.group,
      this.#settlements.group,
      this.#nature.group,
      buildBridges(land, look),
    );
    this.#finish = new Finish(renderer, this.#scene, this.eye.camera);
    this.#finish.configure({ ...QUALITY, focusBlur: false });
    this.#sky.configure(QUALITY);
    this.#settlements.configure(QUALITY);

    const { target, distance, camera } = this.eye;
    this.#ground.settle(camera.position);
    this.#settlements.settle(target.x, target.z);
    this.#nature.prepare(target.x, target.z, distance);
    this.#warmUp();
    this.#resized = new ResizeObserver(() => {
      this.#resize();
    });
    this.#resized.observe(host);
    this.#resize();
    renderer.setAnimationLoop((now) => {
      try {
        this.draw(now);
      } catch (error) {
        // Stop instead of failing sixty times a second.
        renderer.setAnimationLoop(null);
        hooks.onError(error);
      }
    });
  }

  /** The height of the ground as it is drawn. */
  readonly surfaceAt = (x: number, z: number): number => this.#ground.surfaceAt(x, z);

  /** What it draws with, for measuring. */
  get gl(): WebGLRenderingContext | WebGL2RenderingContext {
    return this.#renderer.getContext();
  }

  /** What was drawn in the last frame, for measuring. */
  get info(): WebGLRenderer['info'] {
    return this.#renderer.info;
  }

  /** Whether part of what is in view is still being built. */
  get busy(): boolean {
    return this.#began !== undefined || this.#nature.busy || this.#ground.busy;
  }

  /** Moves everything on to a moment, in milliseconds, and draws it. Called every frame. */
  draw(now: number): void {
    const seconds = Math.max(0, Math.min(0.1, (now - this.#last) / 1000));
    this.#last = now;
    this.#hooks.onFrame(seconds);
    const { eye } = this;
    eye.update(seconds);
    const { target, distance, camera } = eye;
    const look = this.#look;
    look.uTime.value += seconds;
    // Plants are drawn around this spot. It lies far up, so that no leaves open up in front of it.
    look.uPlayer.value.set(target.x, 1e5, target.z);

    const start = performance.now();
    const allowed = this.#began === undefined && !this.#settling ? BUILDING : BUILDING_ANEW;
    this.#ground.update(camera.position, start + allowed * 0.4);
    this.#nature.update(target.x, target.z, distance, start + allowed * 0.7);
    this.#settlements.update(seconds, target.x, target.z, start + allowed);
    if (this.#began !== undefined && !this.#settlements.busy) this.#join(this.#began);
    if (this.#settling && !this.#nature.busy) this.#settling = drop(this.#settling);

    this.#sky.update(this.hour, target, Math.min(420, Math.max(26, distance * 1.15)));
    this.#finish.render(look.uNight.value);
    this.#outlines.render(this.#renderer, camera);
  }

  /**
   * Shows a plan with everything in it. `waits` if it lacks what is being
   * carried: then the settlement is not built anew yet.
   */
  show(plan: TownPlan, placed: readonly Placed[], waits = false): void {
    const start = performance.now();
    this.#placed = placed;
    const { around } = differenceOf(this.#plan, plan, sizeOfThing);
    this.#plan = plan;
    this.#land.lay(plan);
    for (const { x, z, reach } of around) {
      this.#ground.renew(x, z, reach);
      this.#nature.renew(x, z, reach);
    }
    this.#outlines.clear(
      placed.filter(({ item }) => item.kind === 'clearing').map((one) => this.#outlineOf(one)),
    );
    // Against what stands there, not against what was shown last: that may never have been built.
    const { gone, added, isBuilt } = differenceOf(this.#built, plan, sizeOfThing);
    this.#patch?.dispose();
    this.#patch = isBuilt ? this.#raise(added) : undefined;
    if (this.#patch) this.#scene.add(this.#patch.group);
    this.#holes.set(gone);
    // If it is already being built, it begins again, so that it is always built from what is shown.
    if ((isBuilt && !waits) || this.#began !== undefined) {
      this.#began = start;
      this.#settlements.renew(this.#land.world.startId);
    }
    this.times.shown = performance.now() - start;
  }

  /** Takes something up to carry it. `move` then says where it is. */
  carry({ item, box }: Placed): void {
    this.putDown(false);
    if (item.kind === 'clearing') return;
    const holder = new Group();
    this.#scene.add(holder);
    if (item.kind === 'plant') {
      const plant = this.#nature.modelOf(handPlant(item, box));
      if (plant) holder.add(plant.mesh);
      const from = 0;
      const dispose = (): void => void plant?.mesh.dispose();
      this.#carried = { holder, from, dispose };
    } else {
      const model = this.#raise({ ...this.#partsOf(item, box), x: box.x, z: box.z });
      model.group.position.set(0, 0, 0);
      holder.add(model.group);
      const from = Math.atan2(box.faceX, box.faceZ);
      this.#carried = { holder, from, dispose: () => model.dispose() };
    }
    this.move(box);
  }

  /** Moves what is carried to a place. */
  move(box: Box): void {
    if (!this.#carried) return;
    const { holder, from } = this.#carried;
    holder.position.set(box.x, this.surfaceAt(box.x, box.z), box.z);
    holder.rotation.y = Math.atan2(box.faceX, box.faceZ) - from;
  }

  /** Lets go of what is carried. `stays` if it was planted: then it is shown until it has been. */
  putDown(stays: boolean): void {
    if (this.#settling) this.#settling = drop(this.#settling);
    if (stays) this.#settling = this.#carried;
    else if (this.#carried) drop(this.#carried);
    this.#carried = undefined;
  }

  /** Draws around what is picked. */
  outline(one: Placed | undefined, canTurn: boolean, warns: boolean): void {
    this.#outlines.pick(one && this.#outlineOf(one), canTurn, warns);
  }

  /** Draws around what the pointer is on. */
  hover(one: Placed | undefined): void {
    this.#outlines.hover(one && this.#outlineOf(one));
  }

  /** The line of sight through a point of the picture, in pixels of the page. */
  #aim(x: number, y: number): Raycaster['ray'] {
    const { left, top, width, height } = this.#host.getBoundingClientRect();
    const at = new Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2);
    this.#caster.setFromCamera(at, this.eye.camera);
    return this.#caster.ray;
  }

  /** The spot on the ground under a point of the picture. */
  groundUnder(x: number, y: number): Vector3 | undefined {
    const { origin, direction } = this.#aim(x, y);
    const at = new Vector3();
    let [above, below] = [0, 0];
    for (let along = 0.5; along < 2500;) {
      at.copy(origin).addScaledVector(direction, along);
      const height = at.y - Math.max(0, this.surfaceAt(at.x, at.z));
      if (height < 0) {
        below = along;
        break;
      }
      above = along;
      // Steps grow with the height above the ground, so that no hill is missed close by.
      along += Math.max(0.4, height * 0.6);
      if (direction.y > 0 && height > 200) return undefined;
    }
    if (below === 0) return undefined;
    for (let i = 0; i < 12; i++) {
      const middle = (above + below) / 2;
      at.copy(origin).addScaledVector(direction, middle);
      if (at.y < Math.max(0, this.surfaceAt(at.x, at.z))) below = middle;
      else above = middle;
    }
    return at.copy(origin).addScaledVector(direction, below);
  }

  /** Pulls the ground along with the pointer. */
  pull(held: Vector3, x: number, y: number): void {
    this.eye.pull(held, this.#aim(x, y));
  }

  /** Whether a point of the picture is on the handle for turning. */
  onHandle(x: number, y: number): boolean {
    const { handle } = this.#outlines;
    if (!handle) return false;
    const { left, top, width, height } = this.#host.getBoundingClientRect();
    const at = handle.clone().project(this.eye.camera);
    const dx = left + ((at.x + 1) / 2) * width - x;
    const dy = top + ((1 - at.y) / 2) * height - y;
    return Math.hypot(dx, dy) < HANDLE_REACH;
  }

  /** What is under a point of the picture. Whatever is upright comes before what lies flat. */
  hit(x: number, y: number): Hit {
    const ground = this.groundUnder(x, y);
    const { origin, direction } = this.#aim(x, y);
    const end = ground ? ground.distanceTo(origin) + 0.5 : Infinity;
    let nearest = end;
    let item: Item | undefined;
    const consider = (candidate: Item, box: Box, height: number): void => {
      const foot = this.surfaceAt(box.x, box.z);
      const along = throughBox({ origin, direction }, box, foot - 0.3, foot + height);
      if (along !== undefined && along < nearest) [nearest, item] = [along, candidate];
    };
    for (const one of this.#placed) {
      const { height, box } = this.#outlineOf(one);
      if (height > 0) consider(one.item, box, height);
    }
    if (ground && this.eye.distance < GROWN_FROM) {
      for (const grown of this.#grownNear(ground)) consider(grown.item, grown.box, grown.height);
    }
    if (item || !ground) return { item, ground };
    const flat = this.#placed
      .filter(({ item: { kind }, box }) =>
        kind === 'clearing'
          ? Math.hypot(box.x - ground.x, box.z - ground.z) < box.width / 2
          : (kind === 'field' || kind === 'camp') && reaches(box, ground, 0),
      )
      .sort((a, b) => a.box.width * a.box.depth - b.box.width * b.box.depth);
    return { item: flat[0]?.item, ground };
  }

  /** Stops drawing and frees everything. */
  dispose(): void {
    this.#renderer.setAnimationLoop(null);
    this.#resized.disconnect();
    this.putDown(false);
    this.#patch?.dispose();
    this.#outlines.dispose();
    this.#ground.dispose();
    this.#settlements.dispose();
    this.#nature.dispose();
    this.#finish.dispose();
    this.#renderer.dispose();
    // Browsers allow only a few of these at once, and free them late by themselves.
    this.#renderer.forceContextLoss();
    this.#renderer.domElement.remove();
  }

  /** The settlement is built: what stood in for it goes. */
  #join(began: number): void {
    this.#began = undefined;
    this.times.rebuilt = performance.now() - began;
    this.#built = this.#plan;
    this.#patch?.dispose();
    this.#patch = undefined;
    this.#holes.set([]);
  }

  /** Builds part of the settlement by itself. */
  #raise(plan: TownPlan): TownModel {
    const { world } = this.#land;
    const { cultureId } = countryOf(world, settlementById(world, world.startId));
    return finishNow(raiseTown(plan, cultureId, this.surfaceAt, this.#whole));
  }

  /** A plan of nothing but one item. */
  #partsOf(item: Item, box: Box): TownPlan {
    const { kind, what, variety } = item;
    const none = { ...this.#plan, buildings: [], fixtures: [], fields: [], camps: [] };
    if (kind === 'building') {
      const { id = what, floors = 1 } = item;
      const use = what as TownPlan['buildings'][number]['use'];
      return { ...none, buildings: [{ id, use, ...box, floors, variety }] };
    }
    if (kind === 'thing') {
      const own = what as TownPlan['fixtures'][number]['kind'];
      return { ...none, fixtures: [{ kind: own, ...box, variety }] };
    }
    if (kind === 'field') {
      const scorched = (item.scorched ?? []).map(([x, z, radius]) => ({ x: -x, z, radius }));
      return { ...none, fields: [{ ...box, variety, scorched }] };
    }
    const camp = this.#plan.camps.find((c) => c.id === what);
    return { ...none, fixtures: camp?.fixtures ?? [] };
  }

  /** Builds one of everything that is not in view yet, so that nothing waits for its shaders later. */
  #warmUp(): void {
    const { x, z } = this.#plan;
    const box = { x, z, faceX: 0, faceZ: 1, width: 1, depth: 1 };
    const [first] = this.#plan.fixtures;
    const sample = this.#raise({ ...this.#partsOf(BLANK, box), fixtures: first ? [first] : [] });
    const plant = this.#nature.modelOf(handPlant({ ...BLANK, what: 'oak' }, box));
    this.#scene.add(sample.group, ...(plant ? [plant.mesh] : []));
    this.#finish.warmUp();
    sample.dispose();
    plant?.mesh.removeFromParent();
    plant?.mesh.dispose();
  }

  #outlineOf({ item, box }: Placed): Outline {
    if (item.kind === 'clearing') return { box, height: 0, isRound: true };
    if (item.kind !== 'plant') return { box, height: heightOf(item), isRound: false };
    const { height, reach } = this.#plantSize(item, box);
    const side = Math.max(1, reach * 2 * TRUNK);
    return {
      box: { ...box, width: side, depth: side },
      height: Math.max(0.6, height),
      isRound: true,
    };
  }

  #plantSize(item: Item, box: Box): { readonly height: number; readonly reach: number } {
    const key = `${item.what}:${item.variety}:${item.scale ?? 1}`;
    let size = this.#plantSizes.get(key);
    if (!size) {
      const model = this.#nature.modelOf(handPlant(item, box));
      model?.mesh.dispose();
      size = { height: model?.height ?? 1, reach: model?.reach ?? 1 };
      this.#plantSizes.set(key, size);
    }
    return size;
  }

  /** What grew by chance near a spot, as items on the map of the village. */
  #grownNear({
    x,
    z,
  }: Vector3): { readonly item: Item; readonly box: Box; readonly height: number }[] {
    const { village } = this.#land.mapsOf(this.#plan);
    const north = Math.atan2(village.northX, village.northZ);
    return this.#nature.grownNear(x, z, GROWN_WITHIN).map((g) => {
      const at: At = offMap(village, g);
      const turn = north - g.turn;
      const side = Math.max(1, g.reach * 2 * TRUNK);
      const item: Item = {
        ref: { grown: at },
        kind: 'plant',
        what: g.species,
        at,
        faces: [Math.sin(turn), Math.cos(turn)],
        variety: g.variety,
        size: [1, 1],
        scale: g.size,
      };
      const box = { x: g.x, z: g.z, faceX: village.northX, faceZ: village.northZ };
      return { item, box: { ...box, width: side, depth: side }, height: Math.max(0.6, g.height) };
    });
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#host;
    if (width === 0 || height === 0) return;
    const ratio = Math.min(devicePixelRatio, QUALITY.sharpness);
    this.#renderer.setPixelRatio(ratio);
    this.#renderer.setSize(width, height);
    this.#look.uHeight.value = height * ratio;
    this.#finish.resize(width * ratio, height * ratio);
    this.eye.camera.aspect = width / height;
    this.eye.camera.updateProjectionMatrix();
  }
}

/** An item of no kind in particular. */
const BLANK: Item = {
  ref: { own: 'things', index: -1 },
  kind: 'camp',
  what: '',
  at: [0, 0],
  faces: [0, 1],
  variety: 0,
  size: [1, 1],
};

/** Takes something carried out of the scene. */
function drop({ holder, dispose }: Carried): undefined {
  dispose();
  holder.removeFromParent();
}

/** A plant as a plan has it. Its box already faces the way it is turned. */
const handPlant = ({ what, variety, scale = 1 }: Item, box: Box): HandPlant => ({
  species: what,
  x: box.x,
  z: box.z,
  faceX: box.faceX,
  faceZ: box.faceZ,
  turn: 0,
  size: scale,
  variety,
});

/** How far along a line of sight an upright box is, if it goes through it. */
function throughBox(
  { origin, direction }: { readonly origin: Vector3; readonly direction: Vector3 },
  box: Box,
  low: number,
  high: number,
): number | undefined {
  const [dx, dz] = [origin.x - box.x, origin.z - box.z];
  const { faceX, faceZ } = box;
  let [enter, leave] = [0, Infinity];
  for (const [from, way, least, most] of [
    [
      dx * faceX + dz * faceZ,
      direction.x * faceX + direction.z * faceZ,
      -box.depth / 2,
      box.depth / 2,
    ],
    [
      dz * faceX - dx * faceZ,
      direction.z * faceX - direction.x * faceZ,
      -box.width / 2,
      box.width / 2,
    ],
    [origin.y, direction.y, low, high],
  ] as const) {
    if (Math.abs(way) < 1e-9) {
      if (from < least || from > most) return undefined;
      continue;
    }
    const [a, b] = [(least - from) / way, (most - from) / way];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter <= leave ? enter : undefined;
}
