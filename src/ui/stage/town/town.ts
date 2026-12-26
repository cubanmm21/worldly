/**
 * Towns: turns a town plan into one 3D model. All buildings, fixtures, fields,
 * and camps are joined, then cut into blocks of ground, so that what is out
 * of view is not drawn. What is only worth seeing up close (flowers, hens,
 * hinges), numbers in chalk, crops, goats, and the sails of windmills are apart, so
 * that they can come and go or move.
 *
 * Depends on: three.js, core/townPlan.ts (the layout), core/interior.ts,
 * look.ts, animal/goatHerd.ts, and the building kit in this folder.
 */
import { Group, Mesh, Vector3, type BufferGeometry, type PerspectiveCamera } from 'three';
import { isWithin, type Inside } from '../../../core/interior';
import type { Building, BuildingUse, FixtureKind, Spot, TownPlan } from '../../../core/townPlan';
import { TAGS } from '../blaze/fire';
import { raiseHerd } from '../animal/goatHerd';
import type { Look } from '../look';
import { hash, sequence } from '../random';
import type { Work } from '../work';
import { cropOf, isLarge, layPlot, NearCrops, type Plot } from './crops';
import {
  buildCellar,
  buildGranary,
  buildSails,
  buildShed,
  buildSilo,
  buildWatchtower,
  buildWindmill,
} from './farmstead';
import { fenceField, layField } from './fields';
import { placeFixture } from './fixtures';
import { Mason } from './mason';
import { buildBarn, buildStable } from './outbuildings';
import { Site, type Marks, type Rooms } from './site';
import type { Style } from './style';
import { styleOf } from './styles';
import { OPENED, townMaterials } from './surface';
import { buildOldTower, buildOldWall } from './oldGate';
import { buildTower, buildWall } from './walls';

/** Small things built between two pauses. */
const FIXTURES_AT_ONCE = 12;
/** How far from the camera small things are drawn, in metres from the edge of their block. */
const DETAIL_WITHIN = 85;
/** How fast sails turn, in radians a second. */
const SAIL_SPEED = 0.42;
/** The longest time goats live through between two pictures, in seconds. */
const LONGEST_STEP = 0.1;
/** How much higher than the ground around it a building's floor lies, in metres. */
const FLOOR_ABOVE = 0.12;

/** Buildings that look alike in every culture, but for their wood, stone, and roofing. */
const PLAIN: Partial<Record<BuildingUse, (site: Site, style: Style) => void>> = {
  tower: buildTower,
  barn: buildBarn,
  stable: buildStable,
  granary: buildGranary,
  silo: buildSilo,
  windmill: buildWindmill,
  watchtower: buildWatchtower,
  shed: buildShed,
  cellar: buildCellar,
};

/** A settlement, ready to be put in the scene. */
export interface TownModel {
  /** Stands at the plan's place; add it to the scene as it is. */
  readonly group: Group;
  /** Where light comes from, in the world: lamps, forges, lanterns. */
  readonly lamps: Vector3[];
  /** The tops of chimneys, in the world. */
  readonly smoke: Vector3[];
  /** How many triangles it is made of. */
  readonly triangles: number;
  /** Whether the doors have their numbers in chalk. */
  chalked: boolean;
  /** Moves the sails and the goats, and draws what is small or grows only near the camera. */
  update(camera: PerspectiveCamera, cropRange: number): void;
  /** How high the floor of a building is that lies over a spot, in the world, if one can walk in there. */
  floorAt(x: number, z: number): number | undefined;
  /** Cuts open the building that lies over a spot, if one can walk in there. */
  open(x: number, z: number): boolean;
  dispose(): void;
}

/** Any spot that faces a way. */
type Facing = Pick<Building, 'x' | 'z' | 'faceX' | 'faceZ'>;

/** A building one can walk into, as it stands. */
interface Hall extends Building {
  readonly inside: Inside;
  readonly floor: number;
  readonly number: number;
}

/** The rooms of a building in its own frame: x to the right of whoever looks at its front. */
function roomsOf(b: Building & { readonly inside: Inside }): Rooms {
  return {
    door: b.inside.door,
    partitions: b.inside.partitions.map((p) => {
      const [dx, dz] = [p.x - b.x, p.z - b.z];
      const [x, z] = [dx * b.faceZ - dz * b.faceX, dx * b.faceX + dz * b.faceZ];
      // Its long side runs square to the way it faces.
      const [ax, az] = [
        p.faceZ * b.faceZ + p.faceX * b.faceX,
        p.faceZ * b.faceX - p.faceX * b.faceZ,
      ];
      const half = p.width / 2;
      return [x - ax * half, z - az * half, x + ax * half, z + az * half] as const;
    }),
  };
}

/** Builds a settlement in the style of a culture, a building at a time. */
export function* raiseTown(
  plan: TownPlan,
  cultureId: string,
  heightAt: (x: number, z: number) => number,
  look: Look,
): Work<TownModel> {
  const style = styleOf(plan.cultureId ?? cultureId);
  const mason = new Mason();
  const marks: Marks = { lamps: [], smoke: [], sails: [], goats: [] };
  const halls: Hall[] = [];
  const plots: Plot[] = [];
  const level = heightAt(plan.x, plan.z);
  // What was laid out by hand looks the same in every world, and wherever it is moved to;
  // elsewhere the place adds to the variety.
  const { isFixed } = plan;

  /** The height of the ground around a spot, in that spot's own frame, from its height `y`. */
  const groundAround =
    (f: Facing, y: number) =>
    (x: number, z: number): number =>
      heightAt(f.x + f.faceZ * x + f.faceX * z, f.z - f.faceX * x + f.faceZ * z) - y;
  const inFrame = (f: Facing, y: number, build: () => void): void =>
    mason.at(f.x - plan.x, y - level, f.z - plan.z, Math.atan2(f.faceX, f.faceZ), build);

  for (const [i, b] of plan.buildings.entries()) {
    yield;
    // Numbers go round after 255, which is far more than are ever near each other.
    mason.building = (i % 255) + 1;
    const ground = groundAround(b, 0);
    const [w, d] = [b.width / 2, b.depth / 2];
    const seed = isFixed
      ? b.variety
      : Math.floor(hash(Math.round(b.x * 10), Math.round(b.z * 10)) * 100000);
    // Textures shift by whole pixels, so neighbours do not match.
    mason.shiftU = Math.floor(hash(seed, 1) * 64) * 0.05;
    mason.shiftV = 0;
    if (b.use === 'wall') {
      // Pieces overlap a little; their true ends are the spots they share.
      const end = w - 0.15;
      const ends = [ground(-end, 0) - level, ground(end, 0) - level] as const;
      const site = new Site(mason, marks, b, seed, groundAround(b, level));
      inFrame(b, level, () => {
        if (b.worn === undefined) buildWall(site, style, ends, b.variety);
        else buildOldWall(site, ends, b.worn);
      });
      continue;
    }
    const corners = [ground(-w, d), ground(w, d), ground(w, -d), ground(-w, -d)];
    const mean = corners.reduce((sum, h) => sum + h, 0) / 4;
    const floor = Math.max(mean, ground(0, d + 0.6), Math.max(...corners) - 0.6) + FLOOR_ABOVE;
    const { inside } = b;
    const rooms = inside && roomsOf({ ...b, inside });
    if (inside) halls.push({ ...b, inside, floor, number: mason.building });
    const site = new Site(mason, marks, b, seed, groundAround(b, floor), rooms);
    const { worn } = b;
    const build =
      b.use === 'tower' && worn !== undefined
        ? (at: Site): void => buildOldTower(at, worn)
        : (PLAIN[b.use] ?? style.build);
    inFrame(b, floor, () => mason.as('wall', () => build(site, style)));
  }
  mason.building = 0;
  const hallAt = (spot: Spot): Hall | undefined => halls.find((h) => isWithin(h, spot));

  yield;
  const fixtures = [...plan.fixtures, ...plan.camps.flatMap((c) => c.fixtures)];
  // Some of them go with the story, and are told apart by a number.
  const tagOf = (i: number, kind: FixtureKind): number => {
    if (i >= plan.fixtures.length) return TAGS.camp;
    return kind === 'board' ? TAGS.felled : 0;
  };
  for (const [i, f] of fixtures.entries()) {
    if (i % FIXTURES_AT_ONCE === FIXTURES_AT_ONCE - 1) yield;
    const y = hallAt(f)?.floor ?? heightAt(f.x, f.z);
    const site = new Site(
      mason,
      marks,
      { use: 'house', width: 1, depth: 1, floors: 1, variety: f.variety },
      1,
      groundAround(f, y),
    );
    mason.shiftU = 0;
    mason.building = isFixed ? tagOf(i, f.kind) : 0;
    inFrame(f, y, () => placeFixture(site, f.kind, style));
  }
  mason.building = 0;
  for (const f of plan.fields) {
    yield;
    const y = heightAt(f.x, f.z);
    mason.shiftU = 0;
    const ground = groundAround(f, y);
    const crop = cropOf(f, style);
    inFrame(f, y, () => {
      if (!crop) fenceField(mason, f, style, ground, sequence(f.variety * 31 + 7));
      else if (isLarge(f, crop)) plots.push(layPlot(mason, f, crop, style, ground, y));
      else layField(mason, f, style, ground);
    });
  }

  const shapes = yield* raiseShapes(mason, look);
  const { group } = shapes;
  group.name = `town-${cultureId}`;
  group.position.set(plan.x, level, plan.z);

  const mills = new Group();
  const turning: { readonly hub: Group; readonly dispose: () => void }[] = [];
  for (const { at, turn, size } of marks.sails) {
    const sails = new Mason();
    buildSails(sails, size);
    const { group: hub, dispose } = yield* raiseShapes(sails, look);
    const stand = new Group();
    stand.position.copy(at);
    stand.rotation.y = turn;
    stand.add(hub);
    mills.add(stand);
    turning.push({ hub, dispose });
  }
  group.add(mills);

  // Goats stand in the world itself, like the near rows of crops.
  const herd =
    marks.goats.length > 0
      ? yield* raiseHerd(
          marks.goats.map((goat) => ({
            ...goat,
            x: goat.x + plan.x,
            z: goat.z + plan.z,
            ...(goat.peg && { peg: { x: goat.peg.x + plan.x, z: goat.peg.z + plan.z } }),
          })),
          look,
          heightAt,
        )
      : undefined;
  if (herd) {
    herd.group.position.copy(group.position).negate();
    group.add(herd.group);
  }
  let lived = look.uTime.value;

  const crops = new NearCrops(plots);
  yield* crops.build(look);
  // The near rows are laid in the world itself, not in the town's frame.
  crops.group.position.copy(group.position).negate();
  group.add(crops.group);

  const inWorld = (p: Vector3): Vector3 => p.clone().add(group.position);
  return {
    group,
    lamps: marks.lamps.map(inWorld),
    smoke: marks.smoke.map(inWorld),
    triangles: shapes.triangles,
    get chalked() {
      return shapes.chalk.visible;
    },
    set chalked(chalked) {
      shapes.chalk.visible = chalked;
    },
    update: (camera, cropRange) => {
      for (const { hub } of turning) hub.rotation.z = -look.uTime.value * SAIL_SPEED;
      shapes.showNear(camera);
      const now = look.uTime.value;
      herd?.live(Math.min(LONGEST_STEP, Math.max(0, now - lived)), camera);
      lived = now;
      crops.update(camera, cropRange);
    },
    floorAt: (x, z) => hallAt({ x, z })?.floor,
    open: (x, z) => {
      const hall = hallAt({ x, z });
      if (!hall) return false;
      OPENED.uOpenAt.value.set(hall.x, hall.floor, hall.z, hall.number);
      OPENED.uOpenSize.value.set(hall.width / 2, hall.depth / 2, 0, 0);
      OPENED.uOpenWay.value.set(hall.faceX, hall.faceZ);
      return true;
    },
    dispose: () => {
      crops.dispose();
      herd?.dispose();
      for (const { dispose } of turning) dispose();
      shapes.dispose();
    },
  };
}

/** A mason's work as meshes. */
export interface RaisedShapes extends Pick<TownModel, 'group' | 'triangles' | 'dispose'> {
  /** Numbers in chalk. Hidden until they are written. */
  readonly chalk: Group;
  /** Draws the small things only near the camera. */
  showNear(camera: PerspectiveCamera): void;
}

/** Turns everything a mason has built into meshes that wear the materials of towns. */
export function* raiseShapes(mason: Mason, look: Look): Work<RaisedShapes> {
  const shapes = yield* mason.finish();
  const group = new Group();
  const chalk = new Group();
  chalk.visible = false;
  group.add(chalk);
  const materials = townMaterials(look);
  const add = (
    blocks: readonly BufferGeometry[],
    material: (typeof materials)['solid'],
    into: Group,
    shadow: boolean,
  ): Mesh[] =>
    blocks.map((block) => {
      const mesh = new Mesh(block, material);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      into.add(mesh);
      return mesh;
    });
  const small = [
    ...add(shapes.solidDetail, materials.solid, group, true),
    ...add(shapes.thinDetail, materials.thin, group, true),
  ];
  const meshes = [
    ...small,
    ...add(shapes.solid, materials.solid, group, true),
    ...add(shapes.thin, materials.thin, group, true),
    ...add(shapes.crops, materials.solid, group, false),
    ...add(shapes.chalk, materials.thin, chalk, false),
  ];
  const middle = new Vector3();
  return {
    group,
    chalk,
    triangles: shapes.triangles,
    showNear: (camera) => {
      for (const mesh of small) {
        // Safe: every block's sphere is worked out when it is cut.
        const { center, radius } = mesh.geometry.boundingSphere as NonNullable<
          BufferGeometry['boundingSphere']
        >;
        middle.copy(center).applyMatrix4(mesh.matrixWorld);
        mesh.visible = middle.distanceTo(camera.position) - radius < DETAIL_WITHIN;
      }
    },
    dispose: () => {
      for (const { geometry } of meshes) geometry.dispose();
      group.removeFromParent();
    },
  };
}
