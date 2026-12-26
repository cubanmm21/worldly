/**
 * Towns: turns a town plan into one 3D model. All buildings, fixtures, fields,
 * and camps are joined, then cut into blocks of ground, so that what is out
 * of view is not drawn.
 *
 * Depends on: three.js, core/townPlan.ts (the layout), look.ts, and the
 * building kit in this folder.
 */
import { Group, Mesh, Vector3 } from 'three';
import type { Building, TownPlan } from '../../../core/townPlan';
import type { Look } from '../look';
import { hash } from '../random';
import type { Work } from '../work';
import { layField } from './fields';
import { placeFixture } from './fixtures';
import { Mason } from './mason';
import { buildBarn, buildStable } from './outbuildings';
import { Site, type Marks } from './site';
import { styleOf } from './styles';
import { townMaterials } from './surface';
import { buildTower, buildWall } from './walls';

/** Small things built between two pauses. */
const FIXTURES_AT_ONCE = 12;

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
  update?(seconds: number): void;
  dispose(): void;
}

/** Any spot that faces a way. */
type Facing = Pick<Building, 'x' | 'z' | 'faceX' | 'faceZ'>;

/** Builds a settlement in the style of a culture, a building at a time. */
export function* raiseTown(
  plan: TownPlan,
  cultureId: string,
  heightAt: (x: number, z: number) => number,
  look: Look,
): Work<TownModel> {
  const style = styleOf(cultureId);
  const mason = new Mason();
  const marks: Marks = { lamps: [], smoke: [] };
  const level = heightAt(plan.x, plan.z);
  // Only a fixed layout keeps spots for people. Its buildings look the same in every world, and
  // wherever they are moved to; elsewhere the place adds to the variety.
  const isFixed = plan.spots.length > 0;

  /** The height of the ground around a spot, in that spot's own frame, from its height `y`. */
  const groundAround =
    (f: Facing, y: number) =>
    (x: number, z: number): number =>
      heightAt(f.x + f.faceZ * x + f.faceX * z, f.z - f.faceX * x + f.faceZ * z) - y;
  const inFrame = (f: Facing, y: number, build: () => void): void =>
    mason.at(f.x - plan.x, y - level, f.z - plan.z, Math.atan2(f.faceX, f.faceZ), build);

  for (const b of plan.buildings) {
    yield;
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
      inFrame(b, level, () => buildWall(site, style, ends, b.variety));
      continue;
    }
    const corners = [ground(-w, d), ground(w, d), ground(w, -d), ground(-w, -d)];
    const mean = corners.reduce((sum, h) => sum + h, 0) / 4;
    const floor = Math.max(mean, ground(0, d + 0.6), Math.max(...corners) - 0.6) + 0.12;
    const site = new Site(mason, marks, b, seed, groundAround(b, floor));
    inFrame(b, floor, () => {
      if (b.use === 'tower') buildTower(site, style);
      else if (b.use === 'barn') buildBarn(site, style);
      else if (b.use === 'stable') buildStable(site, style);
      else style.build(site);
    });
  }

  yield;
  const fixtures = [...plan.fixtures, ...plan.camps.flatMap((c) => c.fixtures)];
  for (const [i, f] of fixtures.entries()) {
    if (i % FIXTURES_AT_ONCE === FIXTURES_AT_ONCE - 1) yield;
    const y = heightAt(f.x, f.z);
    const site = new Site(
      mason,
      marks,
      { use: 'house', width: 1, depth: 1, floors: 1, variety: f.variety },
      1,
      groundAround(f, y),
    );
    mason.shiftU = 0;
    inFrame(f, y, () => placeFixture(site, f.kind, style));
  }
  for (const f of plan.fields) {
    yield;
    const y = heightAt(f.x, f.z);
    mason.shiftU = 0;
    inFrame(f, y, () => layField(mason, f, style, groundAround(f, y)));
  }

  const { group, triangles, dispose } = yield* raiseShapes(mason, look);
  group.name = `town-${cultureId}`;
  group.position.set(plan.x, level, plan.z);
  const inWorld = (p: Vector3): Vector3 => p.clone().add(group.position);
  return {
    group,
    lamps: marks.lamps.map(inWorld),
    smoke: marks.smoke.map(inWorld),
    triangles,
    dispose,
  };
}

/** Turns everything a mason has built into meshes that wear the materials of towns. */
export function* raiseShapes(
  mason: Mason,
  look: Look,
): Work<Pick<TownModel, 'group' | 'triangles' | 'dispose'>> {
  const { solid, thin, triangles } = yield* mason.finish();
  const group = new Group();
  const materials = townMaterials(look);
  const meshes = [
    ...solid.map((block) => new Mesh(block, materials.solid)),
    ...thin.map((block) => new Mesh(block, materials.thin)),
  ];
  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return {
    group,
    triangles,
    dispose: () => {
      for (const { geometry } of meshes) geometry.dispose();
      group.removeFromParent();
    },
  };
}
