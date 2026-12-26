/**
 * Makes buildings, things, fields, plants, and ground for the Assets room.
 *
 * Depends on: three.js, content/gameData.ts, core/townPlan.ts (types), the stage's
 * town kit and nature kit, options.ts (what was picked), shown.ts.
 */
import {
  Color,
  DataTexture,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gameData } from '../../../content/gameData';
import type { Building, BuildingUse, FixtureKind } from '../../../core/townPlan';
import { LAYERS, paintGround, TILE_METRES } from '../../stage/groundTextures';
import { dress, type Look } from '../../stage/look';
import {
  GRASS_COLUMNS,
  GRASS_ROWS,
  paintSmallPlants,
  SMALL_PLANTS,
  type SmallPlant,
} from '../../stage/nature/grassSprites';
import { grassSkin, modelSkin, type Skin } from '../../stage/nature/materials';
import { makeModels, SPECIES, type ModelSet, type SpeciesId } from '../../stage/nature/species';
import { Trail } from '../../stage/nature/trail';
import { buildSmoke } from '../../stage/particles';
import { hash } from '../../stage/random';
import type { BannerPicture, SignPicture } from '../../stage/town/emblems';
import { planOf } from '../../stage/town/exhibits';
import { CROPS } from '../../stage/town/fields';
import { Mason, PIXELS_PER_METRE } from '../../stage/town/mason';
import { banner, flag, hangingSign } from '../../stage/town/parts';
import { Site, type Marks } from '../../stage/town/site';
import { SKIN_PIXELS, type Skin as Surface } from '../../stage/town/skins';
import { styleOf } from '../../stage/town/styles';
import { raiseShapes, raiseTown } from '../../stage/town/town';
import type { Work } from '../../stage/work';
import type { Asset } from './catalogue';
import type { Picks } from './options';
import { boxOf, type Make, type Shown, type Workplace } from './shown';

/** Sizes of what no layout has: width, depth, and floors. */
const SIZES: Readonly<Partial<Record<BuildingUse, readonly [number, number, number]>>> = {
  wall: [7.3, 1.6, 2],
  tower: [4.4, 4.4, 3],
  silo: [6.4, 6.4, 3],
  windmill: [8.4, 8.4, 1],
  watchtower: [4.6, 4.6, 1],
  shed: [6, 4.6, 1],
  cellar: [4.4, 4.6, 1],
};
/** Houses of one floor and of two, a few of each, as chance makes them. */
const HOUSES = [
  [
    [6.2, 5.8],
    [8, 6.5],
    [6.6, 7.4],
    [7, 5.6],
  ],
  [
    [5.6, 7.2],
    [7.5, 6],
    [8.4, 7],
    [6, 6.8],
  ],
] as const;

/** How big a building is: as in the first layout that has one, or as listed here. */
function sizeOf(use: BuildingUse, picks: Picks): readonly [number, number, number] {
  if (use === 'house') {
    const floors = Number(picks.floors ?? 0);
    const sizes = HOUSES[floors === 1 ? 1 : 0];
    const [width, depth] = sizes[Number(picks.which ?? 0) % sizes.length] ?? sizes[0];
    return [width, depth, floors + 1];
  }
  const built = Object.values(gameData.layouts)
    .flatMap(({ buildings }) => buildings)
    .find((b) => b.use === use);
  return SIZES[use] ?? (built ? [...built.size, built.floors] : [8, 7, 1]);
}

/** Numbers to vary the looks of a thing by. The first is not special. */
const varietyOf = ({ which }: Picks): number => (Number(which ?? 0) * 137 + 11) % 1000;

/** In the middle, facing the front. */
const HERE = { x: 0, z: 0, faceX: 0, faceZ: 1 } as const;

/** Builds a plan and shows it. */
function* showPlan(
  place: Workplace,
  plan: ReturnType<typeof planOf>,
  culture: string,
  view: Pick<Shown, 'turn' | 'pitch'>,
): Work<Shown> {
  const model = place.own(yield* raiseTown(plan, culture, () => 0, place.look));
  const smoke = buildSmoke(model.smoke, place.look);
  place.own(smoke.geometry);
  const group = new Group();
  group.add(model.group, smoke);
  // Smoke has no size of its own that would be worth framing.
  smoke.geometry.boundingBox = boxOf(0, 0.1, 0.1);
  return { group, lamps: model.lamps, scaled: true, ...view };
}

/** A building in the style of a culture. */
export function buildingMaker({ key, culture = 'aldermark' }: Asset, picks: Picks): Make {
  const use = key as BuildingUse;
  const [width, depth, floors] = sizeOf(use, picks);
  const building: Building = {
    id: 'shown',
    use,
    ...HERE,
    width,
    depth,
    floors,
    variety: varietyOf(picks),
  };
  return (place) => showPlan(place, planOf([building]), culture, { turn: 30, pitch: 14 });
}

/** A thing that stands about. */
export function thingMaker({ key }: Asset, picks: Picks): Make {
  const thing = { kind: key as FixtureKind, ...HERE, variety: varietyOf(picks) };
  const style = picks.style ?? 'aldermark';
  return (place) => showPlan(place, planOf([], [thing]), style, { turn: 30, pitch: 14 });
}

/** A field, as whoever grows the crop lays it out. */
export function cropMaker(asset: Asset, picks: Picks): Make {
  const key = asset.key as keyof typeof CROPS;
  const growers = Object.keys(gameData.cultures).map((id) => ({
    id,
    crops: styleOf(id).crops,
  }));
  const grower = growers.find(({ crops }) => crops.includes(key));
  const { id, crops } = grower ?? { id: 'aldermark', crops: [key] };
  const field = {
    ...HERE,
    width: 9,
    depth: 6,
    // The crop follows from the number, and so does everything left to chance.
    variety: crops.indexOf(key) + crops.length * Number(picks.which ?? 0),
  };
  return function* (place) {
    const shown = yield* showPlan(place, planOf([], [], [field]), id, { turn: 25, pitch: 20 });
    const { rows } = CROPS[key];
    const facts = grower
      ? [`Grown in ${gameData.cultures[id]?.name ?? id}, in rows ${rows} m apart`]
      : ['Nobody grows it'];
    return { ...shown, facts };
  };
}

/** Builds a few shapes in the materials of towns. */
function* showShapes(
  place: Workplace,
  build: (site: Site) => void,
  view: Omit<Shown, 'group' | 'lamps'>,
): Work<Shown> {
  const mason = new Mason();
  const marks: Marks = { lamps: [], smoke: [], sails: [], goats: [] };
  const small = { use: 'house', width: 1, depth: 1, floors: 1, variety: 1 } as const;
  build(new Site(mason, marks, small, 1, () => 0));
  const { group } = place.own(yield* raiseShapes(mason, place.look));
  return { group, scaled: true, ...view };
}

/** A shop sign on a post. */
export function signMaker({ key }: Asset): Make {
  const { wood } = styleOf('aldermark');
  return (place) =>
    showShapes(
      place,
      (site) => {
        site.mason.box(0, 0, -0.1, 0.2, 3, 0.2, wood);
        hangingSign(site, 0, 2.8, key as SignPicture, wood);
      },
      { turn: 90, pitch: 0, box: boxOf(1.5, 2.85, 0.6, 1.3) },
    );
}

/** A banner on a wall, and the same as a flag. */
export function bannerMaker({ key }: Asset): Make {
  const picture = key as BannerPicture;
  const own = styleOf(key).banner;
  const tint = own.picture === picture ? own.tint : '#a8362c';
  return (place) =>
    showShapes(
      place,
      ({ mason }) => {
        for (const x of [-0.75, 0.75])
          mason.box(x, 0, 0, 0.12, 3.2, 0.12, { skin: 'timber', tint: '#a58a6a' });
        banner(mason, 0, 3.1, 1.1, 2.2, picture, tint);
        flag(mason, 1.6, 0, 0, 3.2, picture, tint);
      },
      { turn: 0, pitch: 2, facts: own.picture === picture ? [] : ['The colour is a guess'] },
    );
}

/** A block of wall in one surface: exactly one square of its picture on each side. */
export function surfaceMaker({ key }: Asset, picks: Picks): Make {
  const side = SKIN_PIXELS / PIXELS_PER_METRE;
  const coat = { skin: key as Surface, tint: picks.tint ?? '#ffffff', lit: 0 };
  return (place) =>
    showShapes(
      place,
      ({ mason }) => {
        mason.box(0, 0, 0, side, side, side, coat);
      },
      { turn: 25, pitch: 12, facts: [`One square of it is ${side} m wide`] },
    );
}

/** Never far enough for anything to fade. */
const ENDLESS = 1e5;
const ranges = {
  uFull: { value: ENDLESS },
  uFar: { value: ENDLESS },
  uScrub: { value: ENDLESS },
  uGrass: { value: ENDLESS },
};

/** All trees and rocks. Painting them takes a moment, so they are kept. */
interface Grove {
  readonly set: ModelSet;
  readonly skin: Skin;
}
const GROVES = new WeakMap<Look, Grove>();

function groveOf(look: Look): Grove {
  let grove = GROVES.get(look);
  if (!grove) {
    const set = makeModels();
    grove = { set, skin: modelSkin(look, ranges, set.atlas.toTexture(), false) };
    GROVES.set(look, grove);
  }
  return grove;
}

/** A species: all its shapes side by side, or one of them. */
export function plantMaker({ key }: Asset, picks: Picks): Make {
  const id = key as SpeciesId;
  const { size, tones, solid } = SPECIES[id];
  const scale = picks.size === 'least' ? size[0] : picks.size === 'most' ? size[1] : 1;
  return function* (place) {
    yield;
    const { set, skin } = groveOf(place.look);
    yield;
    const { first, count } = set.of[id];
    const every = Array.from({ length: count }, (_, i) => i);
    const { shape = 'all', tone = 'mixed' } = picks;
    const shapes = shape === 'all' ? every : [Number(shape) % count];
    const group = new Group();
    let x = 0;
    for (const n of shapes) {
      const model = set.models[first + n];
      if (!model) continue;
      const reach = model.reach * scale;
      const mesh = place.own(new InstancedMesh(model.geometry, skin.material, 1));
      const at = new Matrix4().makeRotationY(n * 1.3).scale(new Vector3(scale, scale, scale));
      x += reach;
      mesh.setMatrixAt(0, at.setPosition(x, 0, 0));
      x += reach + 0.4;
      const [r, g, b] = tones[(tone === 'mixed' ? n : Number(tone)) % tones.length] ?? [1, 1, 1];
      mesh.setColorAt(0, new Color(r, g, b));
      mesh.customDepthMaterial = skin.shadow;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    for (const mesh of group.children) mesh.position.x = -(x - 0.4) / 2;
    const which = shape === 'all' ? '' : `Shape ${(shapes[0] ?? 0) + 1} of ${count}. `;
    const grows = `Grows ${size[0]} to ${size[1]} times this size`;
    const blocks = solid > 0 ? `nobody walks within ${solid} m` : 'can be walked through';
    return { group, scaled: true, turn: 0, pitch: 8, facts: [`${which}${grows}; ${blocks}`] };
  };
}

/** How tall small plants are shown, in metres. In the game it follows from where they grow. */
const TALL = 0.6;
/** How many stand together. */
const CLUMP = 40;
const MEADOWS = new WeakMap<Look, ReturnType<typeof grassSkin>>();

/** A small plant: one in front, and more behind it. */
export function smallPlantMaker({ key }: Asset): Make {
  return function* (place) {
    const { look } = place;
    yield;
    let skin = MEADOWS.get(look);
    if (!skin) {
      const sheet = paintSmallPlants().toTexture();
      skin = grassSkin(look, ranges, new Trail(), sheet, GRASS_COLUMNS, GRASS_ROWS);
      MEADOWS.set(look, skin);
    }
    // Three upright cards crossing in the middle, as in the game (nature/grass.ts).
    const cards = mergeGeometries(
      [0, 1, 2].map((i) => new PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY((i * Math.PI) / 3)),
    );
    const geometry = place.own(new InstancedBufferGeometry());
    for (const name of ['position', 'normal', 'uv']) {
      geometry.setAttribute(name, cards.getAttribute(name));
    }
    geometry.setIndex(cards.getIndex());
    const spots: number[] = [];
    const shapes: number[] = [];
    for (let i = 0; i < CLUMP; i++) {
      // The first stands alone in front of the others.
      const [x, z] = i === 0 ? [0, 0] : [(hash(i, 1) - 0.5) * 3, -0.9 - hash(i, 2) * 1.6];
      const size = i === 0 ? 1 : 0.8 + hash(i, 3) * 0.4;
      spots.push(x, 0, z, hash(i, 4) * Math.PI);
      shapes.push(TALL * size, TALL * size, SMALL_PLANTS[key as SmallPlant], hash(i, 5));
    }
    const root = new Color('#7f8c4e');
    const tip = new Color('#b3bd6c');
    const each = <T>(values: readonly T[]): T[] =>
      Array.from({ length: CLUMP }, () => values).flat();
    const add = (name: string, values: number[], size: number): void => {
      geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size));
    };
    add('aSpot', spots, 4);
    add('aShape', shapes, 4);
    add('aRoot', each(root.toArray()), 3);
    add('aTip', each(tip.toArray()), 3);
    add('aSlope', each([0, 0]), 2);
    const mesh = new Mesh(geometry, skin);
    mesh.frustumCulled = false;
    return {
      group: mesh,
      box: boxOf(0, TALL * 1.15, TALL * 0.75),
      turn: 0,
      pitch: 12,
      scaled: true,
      facts: ['Shown 60 cm tall. In the game that follows from the plant and the land'],
    };
  };
}

const LAND = new WeakMap<Look, ReturnType<typeof paintGround>>();

/** Ground: a wide patch of one of its pictures. */
export function groundMaker({ key }: Asset): Make {
  return function* (place) {
    yield;
    const all = LAND.get(place.look) ?? paintGround();
    LAND.set(place.look, all);
    const { data, width, height } = all.image;
    const layer = LAYERS.findIndex((name) => name === key) * width * height * 4;
    const pixels = new Uint8Array((data as Uint8Array).slice(layer, layer + width * height * 4));
    const texture = place.own(new DataTexture(pixels, width, height));
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.magFilter = NearestFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    const tiles = 60;
    texture.repeat.set(tiles, tiles);
    texture.needsUpdate = true;
    const side = tiles * TILE_METRES;
    const mesh = new Mesh(
      place.own(new PlaneGeometry(side, side).rotateX(-Math.PI / 2)),
      place.own(dress(new MeshStandardMaterial({ map: texture, roughness: 1 }), place.look)),
    );
    mesh.receiveShadow = true;
    return {
      group: mesh,
      box: boxOf(0, 0.5, TILE_METRES / 2),
      turn: 20,
      pitch: 35,
      scaled: true,
      isGround: true,
      facts: [
        `One square of it is ${TILE_METRES} m wide`,
        'The game blends it with its neighbours and with the colour of the land',
      ],
    };
  };
}
