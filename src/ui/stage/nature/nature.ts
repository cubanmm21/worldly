/**
 * Nature: every plant and rock of the world. It keeps the land around the
 * focus planted, building a little each frame and dropping what is left
 * behind. This is the only file here that the rest of the stage uses.
 *
 * Depends on: three.js, core/land.ts, look.ts, and the other files here:
 * species.ts (what there is), planter.ts (where it stands), forest.ts and
 * grass.ts (drawing it), impostors.ts, materials.ts, trail.ts (trodden
 * grass), pebbles.ts (loose stones). Also quality.ts and work.ts.
 */
import { Color, Group, InstancedMesh, Matrix4 } from 'three';
import type { Land } from '../../../core/land';
import type { HandPlant } from '../../../core/townPlan';
import type { Thing } from '../../../core/fights';
import type { Look } from '../look';
import type { Quality } from '../quality';
import { Forest, type Reaches } from './forest';
import { Grass } from './grass';
import { GRASS_COLUMNS, GRASS_ROWS, paintSmallPlants } from './grassSprites';
import { bakeImpostors, type ImpostorSet } from './impostors';
import { grassSkin, impostorSkin, modelSkin, type Ranges, type Skin } from './materials';
import { Pebbles, type Kicker } from './pebbles';
import { Planter, type Planted } from './planter';
import type { Model } from './model';
import { makeModels, SPECIES, type ModelSet, type SpeciesId } from './species';
import { Trail } from './trail';
import type { Layer, Work } from '../work';

/** How far bushes and logs are drawn, as a share of how far whole trees are. */
const SCRUB_SHARE = 0.63;
/** Camera distances over which real trees give way to impostors. */
const FULL_FADE = [30, 220] as const;
/** The same for bushes and logs, and for grass. */
const SCRUB_FADE = [110, 300] as const;
const GRASS_FADE = [100, 240] as const;
/** How far the focus moves before the land around it is looked at again, in metres. */
const STRIDE = 5;
/** Ranges for what is seen from any distance. */
const NEVER_FADES: Ranges = {
  uFull: { value: 1e6 },
  uFar: { value: 1e6 },
  uScrub: { value: 1e6 },
  uGrass: { value: 1e6 },
};

/** The models and pictures, which are the same for every world. */
let kit: { readonly set: ModelSet; readonly impostors: ImpostorSet } | undefined;

/** Something that grew by chance, as the world editor needs to know it. */
export interface Grown {
  readonly species: SpeciesId;
  /** The variety that looks like it, for a plant put by hand. */
  readonly variety: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** 1 is the usual size of its kind. */
  readonly size: number;
  /** In radians. */
  readonly turn: number;
  /** In metres. */
  readonly height: number;
  readonly reach: number;
}

/** One plant by itself, to carry about in the world editor. */
export interface PlantModel {
  readonly mesh: InstancedMesh;
  readonly height: number;
  readonly reach: number;
}

/** Every plant and rock around the player. */
export class Nature {
  readonly group = new Group();
  readonly #ranges: Ranges = {
    uFull: { value: 1 },
    uFar: { value: 1 },
    uScrub: { value: 1 },
    uGrass: { value: 1 },
  };
  readonly #reaches: Reaches = { full: 0, far: 0, scrub: 0 };
  #quality: Quality;
  readonly #planter: Planter;
  readonly #forest: Forest;
  readonly #grass: Grass;
  readonly #layers: readonly Layer[];
  readonly #skins: Skin[];
  /** Makes the skin of what is carried about, which never fades. Only the world editor needs it. */
  readonly #makeCarried: () => Skin;
  #carried: Skin | undefined;
  readonly #owned: { dispose(): void }[] = [];
  readonly #trail = new Trail();
  readonly #makePebbles: (most: number) => Pebbles;
  #pebbles: Pebbles;
  #work: Work | undefined;
  /** The layer that was built last. */
  #turn = 0;
  /** Whether everything wanted has been built. */
  #settled = false;
  #x = Infinity;
  #z = Infinity;
  #distance = -1;

  /**
   * `cultureAt` gives the culture whose land a spot is in; it chooses the
   * trees. `groundColour` gives the colour of the bare ground; grass takes it.
   * `surfaceAt` gives the height of the ground as it is drawn.
   */
  constructor(
    land: Land,
    look: Look,
    cultureAt: (x: number, z: number) => string,
    groundColour: (x: number, z: number, into: Color) => Color,
    surfaceAt: (x: number, z: number) => number,
    quality: Quality,
  ) {
    this.#quality = quality;
    if (!kit) {
      const set = makeModels();
      kit = { set, impostors: bakeImpostors(set.models, set.atlas) };
    }
    const { set, impostors } = kit;
    const sheet = set.atlas.toTexture();
    const plants = paintSmallPlants().toTexture();
    const tree = modelSkin(look, this.#ranges, sheet, false);
    const scrub = modelSkin(look, this.#ranges, sheet, true);
    const far = impostorSkin(look, this.#ranges, impostors);
    const grass = grassSkin(look, this.#ranges, this.#trail, plants, GRASS_COLUMNS, GRASS_ROWS);
    this.#skins = [tree, scrub, far];
    this.#makeCarried = () => modelSkin(look, NEVER_FADES, sheet, false);
    this.#owned.push(sheet, plants, grass, this.#trail);

    this.#planter = new Planter(land, cultureAt, set);
    this.#forest = new Forest(this.#planter, set, impostors, { tree, scrub, far }, this.#reaches);
    this.#grass = new Grass(land, this.#planter, groundColour, grass);
    const open = (x: number, z: number): boolean => this.#planter.townUse(x, z, 0.3) !== 'used';
    this.#makePebbles = (most) => new Pebbles(land, look, surfaceAt, open, most);
    this.#pebbles = this.#makePebbles(quality.stones);
    this.group.add(this.#pebbles.mesh);
    this.configure(quality);
    this.#layers = [this.#grass, this.#forest];
    this.group.add(this.#forest.group, this.#grass.group);
  }

  /** Whether something in reach is still to be planted. */
  get busy(): boolean {
    return !this.#settled;
  }

  /** Takes the settings that concern plants. */
  configure(quality: Quality): void {
    if (quality.stones !== this.#quality.stones) {
      this.#pebbles.mesh.removeFromParent();
      this.#pebbles.dispose();
      this.#pebbles = this.#makePebbles(quality.stones);
      this.group.add(this.#pebbles.mesh);
    }
    this.#quality = quality;
    this.#grass.density = quality.grass;
    this.#ranges.uFar.value = quality.farTreeRange;
    this.#reaches.far = quality.farTreeRange;
    // Has the ranges set again in the next frame.
    this.#distance = -1;
  }

  /**
   * Call every frame, with the spot in focus and how far the camera is from
   * it. Builds what is missing until `deadline` (as `performance.now()` counts).
   */
  update(focusX: number, focusZ: number, cameraDistance: number, deadline: number): void {
    this.#follow(focusX, focusZ, cameraDistance);
    this.#build(deadline);
  }

  /** Bends the grass and kicks the stones that walkers near the hero run into. */
  tread(seconds: number, x: number, z: number, walkers: readonly Kicker[]): void {
    this.#trail.update(seconds, x, z, walkers);
    this.#pebbles.update(seconds, x, z, walkers);
  }

  /**
   * Builds everything around a spot at once. It takes a second or more, so
   * call it only behind a loading screen or a fade, such as after fast travel.
   */
  prepare(focusX: number, focusZ: number, cameraDistance: number): void {
    this.#follow(focusX, focusZ, cameraDistance);
    this.#build(Infinity);
  }

  /** Whether a spot is inside a tree trunk or a big rock, give or take `margin` metres. */
  trunkNear(x: number, z: number, margin = 0): boolean {
    return this.#planter.trunkNear(x, z, margin);
  }

  /** The trunks and big rocks near a spot, for the rules of a fight. */
  thingsNear(x: number, z: number, reach: number): Thing[] {
    return this.#planter.solidsNear(x, z, reach).map((t) => ({
      kind: this.#planter.rockAmong(t) ?? 'tree',
      x: t.x,
      z: t.z,
      radius: t.solid,
    }));
  }

  /**
   * Has the land within some metres of a spot planted anew, after a plan was
   * changed. What stands there stays until then. For the world editor.
   */
  renew(x: number, z: number, reach: number): void {
    this.#planter.forget();
    // Half-finished work may hold what is no longer true. It is begun again.
    this.#work = undefined;
    this.#forest.renew(x, z, reach);
    this.#grass.renew(x, z, reach);
    this.#settled = false;
  }

  /** Everything that grew by chance near a spot. For the world editor. */
  grownNear(x: number, z: number, reach: number): Grown[] {
    return this.#planter.grownNear(x, z, reach).map((p) => {
      const { height, reach: wide } = this.#modelOf(p);
      const { x, y, z, size, turn } = p;
      const { species, variety } = this.#planter.kindOf(p);
      const [least, most] = SPECIES[species].size;
      const measures = {
        size: (size * 2) / (least + most),
        height: height * size,
        reach: wide * size,
      };
      return { species, variety, x, y, z, turn, ...measures };
    });
  }

  /**
   * A model of one plant, not turned and with its foot at the origin, to carry about in the
   * world editor. Remove it from the scene and call `dispose` when done.
   */
  modelOf(plant: HandPlant): PlantModel | undefined {
    const planted = this.#planter.plantByHand(plant);
    if (!planted) return undefined;
    const { geometry, height, reach } = this.#modelOf(planted);
    if (!this.#carried) this.#skins.push((this.#carried = this.#makeCarried()));
    const mesh = new InstancedMesh(geometry, this.#carried.material, 1);
    mesh.customDepthMaterial = this.#carried.shadow;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.setMatrixAt(0, new Matrix4().makeScale(planted.size, planted.size, planted.size));
    mesh.setColorAt(0, new Color(...planted.tint));
    mesh.frustumCulled = false;
    return { mesh, height: height * planted.size, reach: reach * planted.size };
  }

  #modelOf({ model }: Planted): Model {
    const made = kit?.set.models[model];
    if (!made) throw new Error(`There is no model ${model}.`);
    return made;
  }

  /** Keeps trees and bushes out of places, for pictures. Set it before anything there is built. */
  set clearing(isClear: (x: number, z: number) => boolean) {
    this.#planter.clearing = isClear;
  }

  /** Frees everything. The object cannot be used afterwards. */
  dispose(): void {
    this.#forest.dispose();
    this.#grass.dispose();
    this.#pebbles.dispose();
    for (const { material, shadow } of this.#skins) {
      material.dispose();
      shadow.dispose();
    }
    for (const thing of this.#owned) thing.dispose();
    this.group.clear();
  }

  #follow(x: number, z: number, distance: number): void {
    if (this.#distance < 0 || Math.abs(distance - this.#distance) > this.#distance * 0.01) {
      this.#distance = distance;
      this.#setRanges(distance);
      this.#settled = false;
    }
    if (Math.hypot(x - this.#x, z - this.#z) > STRIDE) {
      this.#x = x;
      this.#z = z;
      for (const layer of this.#layers) layer.follow(x, z);
      this.#settled = false;
    }
  }

  #setRanges(distance: number): void {
    const { uFull, uScrub, uGrass } = this.#ranges;
    const { treeRange, grassRange } = this.#quality;
    uFull.value = treeRange * (1 - ramp(FULL_FADE, distance));
    uScrub.value = treeRange * SCRUB_SHARE * (1 - ramp(SCRUB_FADE, distance));
    uGrass.value = grassRange * (1 - ramp(GRASS_FADE, distance));
    // A range near 0 would still draw a few things around the focus.
    this.#reaches.full = uFull.value > 15 ? uFull.value : 0;
    this.#reaches.scrub = uScrub.value > 8 ? uScrub.value : 0;
    if (this.#reaches.full === 0) uFull.value = 0.001;
    if (this.#reaches.scrub === 0) uScrub.value = 0.001;
    this.#grass.reach = uGrass.value > 5 ? uGrass.value : 0;
    if (this.#grass.reach === 0) uGrass.value = 0.001;
    this.#grass.group.visible = this.#grass.reach > 0;
    // Real models cost much more than impostors, so they go when not needed.
    if (Number.isFinite(this.#x)) for (const l of this.#layers) l.follow(this.#x, this.#z);
  }

  #build(deadline: number): void {
    if (this.#settled) return;
    while (performance.now() < deadline) {
      if (!this.#work) {
        // The layers take turns, so trees do not wait for the last of the grass.
        for (let k = 0; k < this.#layers.length && !this.#work; k++) {
          this.#turn = (this.#turn + 1) % this.#layers.length;
          this.#work = this.#layers[this.#turn]?.next();
        }
        if (!this.#work) {
          this.#settled = true;
          return;
        }
      }
      if (this.#work.next().done) this.#work = undefined;
    }
  }
}

/** 0 up to the first distance, 1 from the second, and a smooth change between. */
function ramp([from, to]: readonly [number, number], value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
