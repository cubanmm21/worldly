/**
 * What the model gallery shows of nature: every tree in rows, the rocks, and
 * a patch of real land. For development only.
 *
 * Depends on: three.js, look.ts, groundColour.ts, gallery.ts (its Exhibit type), core
 * (worldgen.ts, land.ts, world.ts), content/gameData.ts, and the files here.
 */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  type WebGLInfo,
} from 'three';
import { gameData } from '../../../content/gameData';
import { TERRAINS, type Terrain } from '../../../core/culture';
import { firstLayout, Land, LAND_HEIGHT, LAND_WIDTH, METRES } from '../../../core/land';
import { smoothstep } from '../../../core/noise';
import { regionOf } from '../../../core/world';
import { generateWorld } from '../../../core/worldgen';
import type { Exhibit } from '../gallery';
import { PRESETS } from '../quality';
import { groundColour } from '../groundColour';
import { dress, type Look } from '../look';
import { hash } from '../random';
import { modelSkin } from './materials';
import { Nature } from './nature';
import { makeModels, SPECIES, type SpeciesId } from './species';

const ROCKS: readonly SpeciesId[] = ['boulder', 'stones', 'crag', 'log'];

/** Models in rows, one row for each species, in each of its colours. */
function rows(look: Look, ids: readonly SpeciesId[], gapX: number, gapZ: number): Exhibit {
  const set = makeModels();
  const still = (value: number): { value: number } => ({ value });
  const ranges = {
    uFull: still(1e5),
    uFar: still(1e5),
    uScrub: still(1e5),
    uGrass: still(1e5),
  };
  const skin = modelSkin(look, ranges, set.atlas.toTexture(), false);
  const group = new Group();
  ids.forEach((id, row) => {
    const { first, count } = set.of[id];
    const { tones } = SPECIES[id];
    const across = Math.max(count, tones.length);
    for (let n = 0; n < across; n++) {
      const model = set.models[first + (n % count)];
      if (!model) continue;
      const mesh = new InstancedMesh(model.geometry, skin.material, 1);
      const x = (n - (across - 1) / 2) * gapX;
      const z = (row - (ids.length - 1) / 2) * gapZ;
      mesh.setMatrixAt(0, new Matrix4().makeRotationY(n * 1.3).setPosition(x, 0, z));
      const [r, g, b] = tones[n % tones.length] ?? [1, 1, 1];
      mesh.setColorAt(0, new Color(r, g, b));
      mesh.customDepthMaterial = skin.shadow;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  });
  return { group };
}

/** Every kind of tree and bush. Add `species=oak` to the address to see only one. */
export function showTrees(look: Look): Promise<Exhibit> {
  const all = (Object.keys(SPECIES) as SpeciesId[]).filter((id) => !ROCKS.includes(id));
  const wanted = new URLSearchParams(location.search).get('species');
  const ids = wanted ? all.filter((id) => id === wanted) : all;
  return Promise.resolve(rows(look, ids, 12, 15));
}

/** Every rock, log, and stump. */
export function showRocks(look: Look): Promise<Exhibit> {
  return Promise.resolve(rows(look, ROCKS, 9, 7));
}

/**
 * A patch of real land. The address chooses which: `terrain=forest`,
 * `culture=kaihara`, `seed=...`, `nth=2` for another spot, and `town=1` for
 * the edge of a settlement.
 */
export function showNature(look: Look): Promise<Exhibit> {
  const query = new URLSearchParams(location.search);
  const seed = query.get('seed') ?? 'gallery';
  const terrain = TERRAINS.find((t) => t === query.get('terrain')) ?? 'forest';
  const world = generateWorld(
    seed,
    Object.values(gameData.cultures),
    firstLayout(gameData.layouts).name,
  );
  const land = new Land(seed, world);
  const homes = land.towns.map(({ settlement, x, z }) => {
    const region = regionOf(world, settlement);
    const country = world.countries.find((c) => c.id === region.countryId);
    return { x, z, culture: country?.cultureId ?? '' };
  });
  const cultureAt = (x: number, z: number): string => {
    let best = Infinity;
    let culture = '';
    for (const home of homes) {
      const away = (home.x - x) ** 2 + (home.z - z) ** 2;
      if (away < best) [best, culture] = [away, home.culture];
    }
    return culture;
  };

  const spot = findSpot(land, terrain, query, cultureAt);
  const natureColour = (x: number, z: number, into: Color): Color =>
    groundColour(land.groundAt(x, z), x, z, into);
  const colourAt = (x: number, z: number, into: Color): Color => {
    const ground = land.groundAt(x, z);
    groundColour(ground, x, z, into);
    into.lerp(DIRT, smoothstep(0.9, -0.3, ground.road) * 0.85);
    return into.lerp(SAND, smoothstep(0.9, 0.2, ground.height));
  };

  const nature = new Nature(
    land,
    look,
    cultureAt,
    natureColour,
    (x, z) => land.heightAt(x, z),
    PRESETS.high,
  );
  const group = new Group();
  group.position.set(-spot.x, -land.heightAt(spot.x, spot.z), -spot.z);
  const wide = Number(query.get('distance') ?? 12) > 80;
  group.add(nature.group, groundPatch(land, look, colourAt, spot, 160, 80));
  group.add(groundPatch(land, look, colourAt, spot, wide ? 2000 : 1400, 200, 0.4));
  const distance = Number(query.get('distance') ?? 12);
  if (query.has('ready')) nature.prepare(spot.x, spot.z, distance);
  const stats = watchDrawing(nature.group);
  let frames = 0;
  return Promise.resolve({
    group,
    update: () => {
      // The gallery's own flat floor would cut through the hills.
      for (const thing of group.parent?.children ?? []) {
        if (thing instanceof Mesh && thing.geometry instanceof PlaneGeometry) thing.visible = false;
      }
      const start = performance.now();
      nature.update(spot.x, spot.z, distance, start + 3);
      if (frames++ > 5) stats.slowest = Math.max(stats.slowest, performance.now() - start);
      stats.next();
    },
  });
}

/** Counts what each frame draws. Read `natureStats` in the browser's console. */
function watchDrawing(group: Group): { slowest: number; next: () => void } {
  const stats = { calls: 0, triangles: 0, slowest: 0, frame: 0, next };
  let info: WebGLInfo | undefined;
  let last = performance.now();
  const probe = new Mesh(new BufferGeometry(), new MeshLambertMaterial());
  probe.geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3),
  );
  probe.frustumCulled = false;
  probe.onBeforeRender = (renderer) => {
    info = renderer.info;
    info.autoReset = false;
  };
  group.add(probe);
  function next(): void {
    const now = performance.now();
    stats.frame = stats.frame * 0.95 + (now - last) * 0.05;
    last = now;
    if (!info) return;
    stats.calls = info.render.calls;
    stats.triangles = info.render.triangles;
    info.reset();
  }
  Object.assign(window, { natureStats: stats });
  return stats;
}

const DIRT = new Color('#8d744d');
const SAND = new Color('#b8a878');

/** Finds a spot deep in one kind of land, away from settlements. */
function findSpot(
  land: Land,
  terrain: Terrain,
  query: URLSearchParams,
  cultureAt: (x: number, z: number) => string,
): { x: number; z: number } {
  const culture = query.get('culture');
  const nearTown = query.has('town');
  let left = Number(query.get('nth') ?? 0);
  const index = TERRAINS.indexOf(terrain);
  if (nearTown) {
    const towns = land.towns.filter(
      (t) => land.terrainAt(t.x, t.z) === terrain && (!culture || cultureAt(t.x, t.z) === culture),
    );
    const town = towns[left % Math.max(1, towns.length)];
    if (town) return { x: town.x + town.radius * 0.5, z: town.z + town.radius * 0.5 };
  }
  for (let n = 0; n < 60000; n++) {
    const x = (0.05 + hash(n, 1) * 0.9) * LAND_WIDTH;
    const z = (0.05 + hash(n, 2) * 0.9) * LAND_HEIGHT;
    const ground = land.groundAt(x, z);
    if ((ground.terrain[index] ?? 0) < 0.93 || land.shoreAt(x, z) < 150) continue;
    if (ground.height < 0.7 || ground.height > 70) continue;
    if (terrain === 'mountains' && ground.height < 30) continue;
    if (land.towns.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius + 25 * METRES)) continue;
    if (culture && cultureAt(x, z) !== culture) continue;
    if (query.has('road') && ground.road > 3) continue;
    if (left-- === 0) return { x, z };
  }
  return { x: LAND_WIDTH / 3, z: LAND_HEIGHT / 2 };
}

/** A square of ground around a spot, `lower` metres lower than it should be. */
function groundPatch(
  land: Land,
  look: Look,
  colourAt: (x: number, z: number, into: Color) => Color,
  { x: midX, z: midZ }: { x: number; z: number },
  side: number,
  parts: number,
  lower = 0,
): Mesh {
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const colour = new Color();
  for (let b = 0; b <= parts; b++) {
    for (let a = 0; a <= parts; a++) {
      const x = midX + (a / parts - 0.5) * side;
      const z = midZ + (b / parts - 0.5) * side;
      positions.push(x - midX, land.heightAt(x, z) - lower, z - midZ);
      colourAt(x, z, colour);
      colours.push(colour.r, colour.g, colour.b);
      if (a === parts || b === parts) continue;
      const k = b * (parts + 1) + a;
      index.push(k, k + parts + 1, k + 1, k + 1, k + parts + 1, k + parts + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new MeshLambertMaterial({ vertexColors: true });
  dress(material, look, {
    paint: `diffuseColor.rgb *= 0.86 + 0.28 * lookHash(floor(vWorld.xz * 14.0));
      if (vWorld.y < WATER) diffuseColor.rgb = vec3(0.06, 0.12, 0.13);`.replace(
      'WATER',
      (-land.heightAt(midX, midZ)).toFixed(2),
    ),
  });
  const mesh = new Mesh(geometry, material);
  mesh.position.set(midX, 0, midZ);
  mesh.receiveShadow = true;
  return mesh;
}
