/**
 * Town models for the gallery: a row of every kind of building, the small
 * fixtures and fields, and whole settlements from a real world. For
 * development only.
 *
 * Address options: culture=aldermark, and for towns kind=village|town|city
 * and nth=0 to see others. Houses stand in a second row, at z=-40.
 * show=town&place=home is the first village with its camps, its road in coming
 * from the front of the picture; camp=staging-field (or north-camp, east-camp,
 * west-camp, checkpoint, cold-camp) puts that camp in the middle.
 *
 * Depends on: three.js, core (worlds and plans), content (cultures), town.ts.
 */
import {
  BufferAttribute,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Vector3,
} from 'three';
import { firstLayout, Land } from '../../../core/land';
import type {
  Building,
  BuildingUse,
  Field,
  Fixture,
  FixtureKind,
  TownPlan,
} from '../../../core/townPlan';
import { countryOf } from '../../../core/world';
import { generateWorld } from '../../../core/worldgen';
import type { Exhibit } from '../gallery';
import { dress, type Look } from '../look';
import { skinTexture } from './skins';
import { raiseTown, type TownModel } from './town';
import { finishNow } from '../work';

// Tests read this file without a page around it.
const query = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const culture = query.get('culture') ?? 'aldermark';

const UP = new Vector3(0, 1, 0);

/** Real lights at the lamps nearest the view, since only the game's stage has its own. */
function light(model: TownModel, look: Look, away = new Vector3(), turn = 0): Exhibit {
  const group = new Group();
  group.rotation.y = turn;
  group.add(model.group);
  const at = new Vector3(Number(query.get('x') ?? 0), 1, Number(query.get('z') ?? 0));
  const turned = (p: Vector3): Vector3 => p.clone().applyAxisAngle(UP, turn);
  const near = [...model.lamps]
    .map((p) => p.clone().sub(away))
    .sort((a, b) => turned(a).distanceTo(at) - turned(b).distanceTo(at))
    .slice(0, 10);
  const lights = near.map((p) => {
    const lamp = new PointLight('#ff9d4a', 0, 13, 1.8);
    lamp.position.copy(p);
    group.add(lamp);
    return lamp;
  });
  return {
    group,
    update: () => {
      for (const lamp of lights) lamp.intensity = 22 * look.uNight.value;
    },
  };
}

/** A made-up plan with these things on level ground. */
export function planOf(
  buildings: Building[],
  fixtures: Fixture[] = [],
  fields: Field[] = [],
): TownPlan {
  return {
    x: 0,
    z: 0,
    radius: 60,
    isFixed: false,
    squareRadius: 9,
    streets: [],
    yards: [],
    buildings,
    fixtures,
    fields,
    spots: [],
    camps: [],
    plants: [],
    cleared: [],
    covers: () => false,
    blocks: () => false,
  };
}

/** Builds and reports what it cost. */
function timed(plan: TownPlan, heightAt: (x: number, z: number) => number, look: Look): TownModel {
  const before = performance.now();
  skinTexture();
  const start = performance.now();
  const model = finishNow(raiseTown(plan, culture, heightAt, look));
  const took = (performance.now() - start).toFixed(0);
  const report = `${culture}: ${model.triangles} triangles, ${took} ms (and ${(start - before).toFixed(0)} ms once for textures), ${plan.buildings.length} buildings, ${model.lamps.length} lamps`;
  document.title = report;
  console.info(report);
  return model;
}

/**
 * Each use in a row through the middle, and behind it houses at z = -40, walls at -80, trades at
 * -120, and what a farming town builds at -160.
 */
export function houses(look: Look): Promise<Exhibit> {
  const buildings: Building[] = [];
  const row = (
    z: number,
    list: readonly (readonly [BuildingUse, number, number, number])[],
  ): void => {
    let x = -list.reduce((sum, [, w]) => sum + w + 3, 0) / 2;
    list.forEach(([use, width, depth, floors], i) => {
      const place = { x: x + width / 2 + 1.5, z: z - depth / 2, faceX: 0, faceZ: 1 };
      buildings.push({
        id: `${use}-${z}-${i}`,
        use,
        ...place,
        width,
        depth,
        floors,
        variety: (i * 137 + 11) % 1000,
      });
      x += width + 3;
    });
  };
  row(0, [
    ['healer', 8, 7, 2],
    ['store', 9, 8, 2],
    ['inn', 12, 9, 2],
    ['smith', 9, 7, 1],
    ['shrine', 7, 11, 1],
    ['hall', 14, 10, 2],
  ]);
  row(
    -40,
    [
      [6.2, 5.8, 1],
      [8, 6.5, 1],
      [5.6, 7.2, 2],
      [7.5, 6, 2],
      [6.6, 7.4, 1],
      [8.4, 7, 2],
      [6, 6.8, 2],
      [7, 5.6, 1],
    ].map(([w = 6, d = 6, f = 1]) => ['house', w, d, f] as const),
  );
  row(-80, [
    ['tower', 4.4, 4.4, 3],
    ['wall', 7.3, 1.6, 2],
    ['tower', 4.4, 4.4, 3],
  ]);
  row(-120, [
    ['baker', 9, 7, 2],
    ['brewer', 11, 8, 2],
    ['tailor', 8, 7, 2],
    ['carpenter', 10, 7, 1],
    ['butcher', 8, 7, 2],
    ['tanner', 9, 7, 1],
    ['alchemist', 8, 7, 2],
    ['chapter', 10, 8, 2],
  ]);
  row(-160, [
    ['barn', 14, 20, 1],
    ['granary', 12, 18, 2],
    ['silo', 6.4, 6.4, 3],
    ['windmill', 8.4, 8.4, 1],
    ['watchtower', 4.6, 4.6, 1],
    ['stable', 12, 7, 1],
    ['shed', 6, 4.6, 1],
    ['cellar', 4.4, 4.6, 1],
  ]);
  return Promise.resolve(
    light(
      timed(planOf(buildings), () => 0, look),
      look,
    ),
  );
}

/**
 * Every fixture in a row, with those of yards, trades, and rooms in rows before it, and one field
 * of each crop the culture grows behind them.
 */
export function fixtures(look: Look): Promise<Exhibit> {
  const kinds: readonly FixtureKind[] = [
    'well',
    'stall',
    'stall',
    'stall',
    'lamp',
    'barrels',
    'cart',
    'cart',
    'woodpile',
    'board',
    'trough',
    'fence',
  ];
  const more: readonly (readonly FixtureKind[])[] = [
    ['hedge', 'ditch', 'gate', 'scarecrow', 'haystack', 'stooks', 'washing-line', 'garden'],
    ['coop', 'sty', 'beehives', 'bench', 'signpost', 'gravestones', 'hides', 'sawhorse', 'vats'],
    ['bare-stall', 'grain-scales', 'fish-rack', 'boat', 'goat', 'empty-peg', 'new-turf', 'bucket'],
    ['elder-table', 'hearth', 'kitchen-table', 'shelves', 'desk', 'chair', 'bed', 'dresser'],
    ['name-board', 'trestle-table', 'harvest-prizes', 'chest', 'candle-stand', 'elder-seat'],
  ];
  const inRow = (row: readonly FixtureKind[], z: number, gap: number): Fixture[] =>
    row.map((kind, i) => ({
      kind,
      x: (i - (row.length - 1) / 2) * gap,
      z,
      faceX: 0,
      faceZ: 1,
      variety: (i * 311 + 40) % 1000,
    }));
  const list = [...inRow(kinds, 0, 3.6), ...more.flatMap((row, i) => inRow(row, 7 + i * 6, 5.4))];
  const fields = [0, 1, 2, 3].map((i): Field => ({
    x: (i - 1.5) * 21,
    z: -18,
    faceX: 0,
    faceZ: 1,
    width: 17,
    depth: 13,
    variety: i,
  }));
  return Promise.resolve(
    light(
      timed(planOf([], list, fields), () => 0, look),
      look,
    ),
  );
}

/** Everything an army or a hideout brings, in rows, with room between. */
export function army(look: Look): Promise<Exhibit> {
  const rows: readonly (readonly FixtureKind[])[] = [
    ['lean-to', 'bedrolls', 'drystone', 'stakes', 'barrier', 'seal', 'rack', 'pell'],
    ['cook-fire', 'brazier', 'table', 'map-table', 'stores', 'horse-line'],
    ['tent', 'tent', 'standard', 'bell-tent', 'fly', 'pavilion'],
  ];
  const list = rows.flatMap((kinds, row) => {
    const gap = row === 2 ? 8 : row === 1 ? 5.5 : 4.2;
    return kinds.map((kind, i): Fixture => ({
      kind,
      x: (i - (kinds.length - 1) / 2) * gap,
      z: 7 - row * 8,
      faceX: 0,
      faceZ: 1,
      variety: (i * 311 + row * 77) % 1000,
    }));
  });
  return Promise.resolve(
    light(
      timed(planOf([], list), () => 0, look),
      look,
    ),
  );
}

/** What stands in the wild land, in rows: small things before, large ones behind. */
export function wild(look: Look): Promise<Exhibit> {
  const rows: readonly (readonly [gap: number, z: number, kinds: readonly FixtureKind[]])[] = [
    [3.6, 12, ['cairn', 'hat-fire', 'buried-embers', 'tailboard', 'turf', 'prints', 'boot-prints']],
    [3.6, 6, ['goat-stake', 'cold-hearth', 'den', 'flat-stone', 'log-seat', 'brace', 'bone-cord']],
    [4, 0, ['milestone', 'wayside-shrine', 'turnip-lantern', 'coin-well', 'blaze', 'tied-branch']],
    [5.5, -7, ['standing-stone', 'fallen-stone', 'barrow-door', 'herb-beds', 'charcoal-stack']],
    [
      6.5,
      -15,
      ['wagon', 'rowing-boat', 'barred-way', 'drowned-posts', 'plank-walk', 'charred-tree'],
    ],
    [13, -25, ['broken-tower', 'fallen-giant', 'rope-line', 'sacking-scrap']],
  ];
  const list = rows.flatMap(([gap, z, kinds]) =>
    kinds.map((kind, i): Fixture => ({
      kind,
      x: (i - (kinds.length - 1) / 2) * gap,
      z,
      faceX: 0,
      faceZ: 1,
      variety: (i * 311 + 77) % 1000,
    })),
  );
  return Promise.resolve(
    light(
      timed(planOf([], list), () => 0, look),
      look,
    ),
  );
}

/** A whole settlement from a real world, moved to the middle. */
export async function town(look: Look): Promise<Exhibit> {
  // Loaded only here, so the other exhibits work while game data is being changed.
  const { gameData } = await import('../../../content/gameData');
  const kind = query.get('kind') ?? 'village';
  const seed = query.get('seed') ?? 'gallery';
  const layout = firstLayout(gameData.layouts);
  const world = generateWorld(seed, Object.values(gameData.cultures), layout.name);
  const land = new Land(seed, world, layout);
  const isHome = query.get('place') === 'home';
  const all = world.settlements.filter((s) => s.kind === kind);
  const own = all.filter((s) => countryOf(world, s).cultureId === culture);
  const list = own.length > 0 ? own : all;
  const settlement = isHome
    ? all.find((s) => s.id === world.startId)
    : list[Number(query.get('nth') ?? 0) % list.length];
  if (!settlement) throw new Error(`This world has no ${kind}.`);
  const plan = land.planOf(settlement.id);
  const heightAt = (x: number, z: number): number => land.heightAt(x, z);
  const model = timed(plan, heightAt, look);
  const level = model.group.position.y;

  // The first camp stands on the road in and faces the village.
  const [first] = plan.camps;
  const turn = isHome && first ? Math.atan2(first.faceX, -first.faceZ) : 0;
  const focus = plan.camps.find((c) => c.id === query.get('camp')) ?? plan;

  const size = plan.radius * 5;
  const cells = Math.min(220, Math.round(size / 1.5));
  const ground = new PlaneGeometry(size, size, cells, cells).rotateX(-Math.PI / 2);
  const place = ground.getAttribute('position') as BufferAttribute;
  const colours = new Float32Array(place.count * 3);
  const colour = new Color();
  const ways = [...plan.streets, ...plan.camps.flatMap((c) => c.lanes)];
  for (let i = 0; i < place.count; i++) {
    const [x, z] = [place.getX(i) + focus.x, place.getZ(i) + focus.z];
    const { height, road } = land.groundAt(x, z);
    place.setY(i, height - level - 0.03);
    const inSquare = Math.hypot(x - plan.x, z - plan.z) < plan.squareRadius;
    const onStreet = ways.some((s) => s.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6));
    colour.set(height < 0 ? '#54788a' : road < 0 || inSquare || onStreet ? '#b09a72' : '#8d9a58');
    colour.toArray(colours, i * 3);
  }
  ground.setAttribute('color', new BufferAttribute(colours, 3));
  ground.computeVertexNormals();
  const floor = new Mesh(
    ground,
    dress(new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), look),
  );
  floor.receiveShadow = true;
  model.group.position.set(plan.x - focus.x, 0, plan.z - focus.z);
  const shown = light(model, look, new Vector3(focus.x, level, focus.z), turn);
  shown.group.add(floor);
  return {
    ...shown,
    update: (seconds, time) => {
      // The gallery's own flat ground would cut through the hills.
      for (const other of shown.group.parent?.children ?? []) {
        if (other instanceof Mesh && other.geometry instanceof PlaneGeometry) other.visible = false;
      }
      shown.update?.(seconds, time);
    },
  };
}
