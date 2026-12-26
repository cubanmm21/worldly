/**
 * The world map: a flat sheet of old parchment, seen from straight above, on
 * the same scroll of the wheel as the 3D world (cameraRig.ts). What the party
 * has explored is drawn on it in ink and thin colour; the rest is bare, but
 * for the beasts that mapmakers put where they knew nothing.
 *
 * The land is painted for each point of the screen from a small picture of
 * what is known (survey.ts), so it costs the same however much that is.
 *
 * Depends on: three.js, core (land, fog, state), content/assets.ts, look.ts,
 * sheet.ts, survey.ts, random.ts, paper.ts.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  type Texture,
  type Vector3,
  type WebGLRenderer,
} from 'three';
import { FOG_CELL, isSeen } from '../../../core/fog';
import { LAND_HEIGHT, LAND_WIDTH, type Land } from '../../../core/land';
import type { GameState } from '../../../core/state';
import { assetUrl } from '../../../content/assets';
import type { Look } from '../look';
import { hash } from '../random';
import { BEAST, INK, PAPER, ROAD_LINE, SIGN } from './paper';
import { MARGIN, openArea, SHEET, type Area } from './sheet';
import { Survey } from './survey';

/** The beasts that may appear, on the sheet of beasts in this order, four across. */
const BEASTS = ['serpent', 'kraken', 'leviathan', 'boarfish', 'wyrm', 'turtle', 'ship', 'compass'];
const COMPASS = 7;
/** Pixels along each side of one beast on that sheet. */
const BEAST_PIXELS = 1024;
/** How large beasts are in the margins, and inside the world, in metres. */
const IN_MARGIN = [900, 1080] as const;
const INSIDE = [560, 760] as const;
/** Inside the world there is room for one in every square of this many metres, and most stay empty. */
const ROOM = 1700;
const CHANCE = 0.62;
/** The width of the signs for settlements on the screen, in pixels, by size. */
export const SIGN_PIXELS = { village: 58, town: 78, city: 104 } as const;
/** Where each is on the sheet of signs. */
const SIGN_PLACE = { village: 16, town: 17, city: 18 } as const;

/** A picture put somewhere on the sheet. */
interface Stamp {
  readonly x: number;
  readonly z: number;
  /** Metres across, or pixels for signs. */
  readonly size: number;
  /** Which picture of its sheet. */
  readonly picture: number;
  /** -1 to mirror it. */
  readonly facing: 1 | -1;
}

/** A settlement on the map. */
interface Place {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Pixels across. */
  readonly size: number;
}

/** Draws the map. */
export class Chart {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 1000);
  readonly #scene = new Scene();
  readonly #survey: Survey;
  /** Metres to one pixel of the page, and the size of a pixel of the picture in those. */
  readonly #scale = { value: 1 };
  readonly #fine = { value: 1 };
  /** How large the signs of villages, and of towns and cities, are drawn. */
  readonly #size = { value: new Vector2(1, 1) };
  readonly #signs: Mesh<BufferGeometry, ShaderMaterial>;
  readonly #owned: { dispose(): void }[] = [];
  /** The settlements drawn, in the order of their signs. */
  readonly #places: readonly Place[];
  /** Which of them are known. */
  readonly #known = new Set<string>();

  constructor(land: Land, look: Look, seed: string) {
    this.#survey = new Survey(land);
    this.camera.up.set(0, 0, -1);
    const signs = sheetOf(['map.signs'], 1, 2048, 1024);
    const beasts = sheetOf(
      BEASTS.map((name) => `map.${name}`),
      4,
      BEAST_PIXELS,
      BEAST_PIXELS,
    );
    const shared = { ...look, uScale: this.#scale, uFine: this.#fine };

    const paper = new Mesh(
      // Larger than the sheet, for the table it lies on.
      new PlaneGeometry(SHEET.width * 4, SHEET.height * 4)
        .rotateX(-Math.PI / 2)
        .translate(SHEET.x + SHEET.width / 2, 0, SHEET.z + SHEET.height / 2),
      new ShaderMaterial({
        uniforms: {
          ...shared,
          uSurvey: { value: this.#survey.texture },
          uSigns: { value: signs },
          uHalf: { value: new Vector2(SHEET.width / 2, SHEET.height / 2) },
        },
        ...PAPER,
        depthTest: false,
        depthWrite: false,
      }),
    );
    const towns = [...land.towns].sort((a, b) => a.z - b.z);
    this.#places = towns.map(({ settlement, x, z }) => ({
      id: settlement.id,
      x,
      z,
      size: SIGN_PIXELS[settlement.kind],
    }));
    this.#signs = stamps(
      towns.map(({ settlement, x, z }) => ({
        x,
        z,
        size: SIGN_PIXELS[settlement.kind],
        picture: SIGN_PLACE[settlement.kind],
        facing: 1,
      })),
      new ShaderMaterial({
        uniforms: { ...shared, uSheet: { value: signs }, uSize: this.#size },
        ...SIGN,
        ...INK,
      }),
    );
    const parts = [
      paper,
      stamps(
        placeBeasts(seed),
        new ShaderMaterial({
          uniforms: { ...shared, uSheet: { value: beasts } },
          ...BEAST,
          ...INK,
        }),
      ),
      roadLines(land, new ShaderMaterial({ uniforms: shared, ...ROAD_LINE, ...INK })),
      this.#signs,
    ];
    parts.forEach((part, i) => {
      part.renderOrder = i;
      part.frustumCulled = false;
      this.#scene.add(part);
      this.#owned.push(part.geometry, part.material);
    });
    this.#owned.push(signs, beasts, this.#survey);
  }

  /** Whether some explored land is not on the map yet. */
  get busy(): boolean {
    return this.#survey.left > 0;
  }

  /** Whether a settlement is known: seen from near, or the one the story starts at. */
  static knows(game: GameState, id: string, x: number, z: number): boolean {
    return (
      id === game.world.startId ||
      game.visited.includes(id) ||
      isSeen(game.explored, Math.floor(x / FOG_CELL), Math.floor(z / FOG_CELL))
    );
  }

  /** Notes what the party knows now. */
  note(game: GameState): void {
    this.#survey.note(game.explored, game.position.x, game.position.z);
    const shown = this.#signs.geometry.getAttribute('aShown');
    this.#places.forEach(({ id, x, z }, i) => {
      const known = Chart.knows(game, id, x, z);
      if (known) this.#known.add(id);
      for (let k = 0; k < 4; k++) shown.setX(i * 4 + k, known ? 1 : 0);
    });
    shown.needsUpdate = true;
  }

  /** The part of the map that may be looked at now. */
  get open(): Area {
    return openArea(this.#survey.reach);
  }

  /** Whether a spot has been explored. */
  readonly explored = (x: number, z: number): boolean => this.#survey.knows(x, z);

  /** The known settlement whose sign is at a spot, if there is one. */
  signAt(x: number, z: number): string | undefined {
    const near = (p: Place): number => Math.hypot(p.x - x, p.z - z);
    return this.#places
      .filter((p) => this.#known.has(p.id) && near(p) < (p.size / 2) * this.#scale.value)
      .sort((a, b) => near(a) - near(b))[0]?.id;
  }

  /** Looks up explored land until `deadline`. */
  work(deadline: number): void {
    this.#survey.work(deadline);
  }

  /** Draws the map around a spot. `half` is the metres from the middle to the upper edge. */
  render(
    renderer: WebGLRenderer,
    focus: Vector3,
    half: number,
    width: number,
    height: number,
  ): void {
    const { camera } = this;
    const wide = (half * width) / height;
    [camera.left, camera.right, camera.top, camera.bottom] = [-wide, wide, half, -half];
    camera.position.set(focus.x, 500, focus.z);
    camera.lookAt(focus.x, 0, focus.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.#scale.value = (half * 2) / height;
    this.#fine.value = 1 / renderer.getPixelRatio();
    // From far above, villages make way for towns.
    const far = (from: number, to: number): number =>
      Math.min(1, Math.max(0, (this.#scale.value - from) / (to - from)));
    this.#size.value.set(1 - far(5.5, 7), 1 - far(4, 9) * 0.45);
    renderer.setRenderTarget(null);
    renderer.render(this.#scene, camera);
  }

  /** Compiles its shaders, so that the first look at the map does not wait. */
  warmUp(renderer: WebGLRenderer): void {
    renderer.compile(this.#scene, this.camera);
  }

  dispose(): void {
    for (const each of this.#owned) each.dispose();
  }
}

/** Puts pictures side by side on one texture, which is empty until all have loaded. */
function sheetOf(ids: readonly string[], across: number, width: number, height: number): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width * across;
  canvas.height = height * Math.ceil(ids.length / across);
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  texture.premultiplyAlpha = true;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  let left = ids.length;
  ids.forEach((id, i) => {
    const image = new Image();
    image.addEventListener('load', () => {
      const [x, y] = [(i % across) * width, Math.floor(i / across) * height];
      // Fitted into its place without stretching it.
      const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
      canvas.getContext('2d')?.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
      left -= 1;
      if (left === 0) texture.needsUpdate = true;
    });
    image.src = assetUrl(id);
  });
  return texture;
}

/** Many pictures as one mesh. Later ones lie over earlier ones. */
function stamps(
  list: readonly Stamp[],
  material: ShaderMaterial,
): Mesh<BufferGeometry, ShaderMaterial> {
  const at = new Float32Array(list.length * 12);
  const corner = new Float32Array(list.length * 16);
  const index: number[] = [];
  list.forEach(({ x, z, size, picture, facing }, i) => {
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].forEach(([u, v], k) => {
      at.set([x, 0, z], (i * 4 + k) * 3);
      corner.set([(u as number) * facing, v as number, size * facing, picture], (i * 4 + k) * 4);
    });
    index.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('aCorner', new BufferAttribute(corner, 4));
  geometry.setAttribute('aShown', new BufferAttribute(new Float32Array(list.length * 4), 1));
  geometry.setIndex(index);
  return new Mesh(geometry, material);
}

/**
 * Where the beasts are. The margins always have some; inside the world a few
 * more wait on land and sea alike, so that they give nothing away. They come
 * from the seed, so each world has its own.
 */
export function placeBeasts(seed: string): Stamp[] {
  let salt = 7;
  for (const letter of seed) salt = (salt * 31 + letter.charCodeAt(0)) % 9973;
  const list: Stamp[] = [];
  let last = -1;
  const add = (x: number, z: number, [least, most]: readonly [number, number]): void => {
    const n = list.length;
    let picture = Math.floor(hash(n, salt, 1) * COMPASS);
    // Never the same twice in a row.
    if (picture === last) picture = (picture + 1) % COMPASS;
    last = picture;
    list.push({
      x,
      z,
      picture,
      size: least + hash(n, salt, 2) * (most - least),
      facing: hash(n, salt, 3) < 0.5 ? 1 : -1,
    });
  };
  const middle = MARGIN * 0.5;
  // Along the top and the bottom, then up the sides. The corner at the lower left is the compass's.
  for (const [row, z] of [-middle, LAND_HEIGHT + middle].entries()) {
    for (let k = 0; k < 5; k++) {
      if (row === 1 && k === 0) continue;
      add((k + 0.3 + hash(k, row, salt) * 0.4) * (LAND_WIDTH / 5), z, IN_MARGIN);
    }
  }
  for (const [row, x] of [-middle, LAND_WIDTH + middle].entries()) {
    for (let k = 0; k < 3; k++) {
      if (row === 0 && k === 2) continue;
      add(x, (k + 0.35 + hash(k, row + 5, salt) * 0.3) * (LAND_HEIGHT / 3), IN_MARGIN);
    }
  }
  for (let j = 0; (j + 1) * ROOM <= LAND_HEIGHT + ROOM / 2; j++) {
    for (let i = 0; (i + 1) * ROOM <= LAND_WIDTH + ROOM / 2; i++) {
      if (hash(i, j, salt + 11) > CHANCE) continue;
      const x = (i + 0.3 + hash(i, j, salt + 12) * 0.4) * ROOM;
      const z = (j + 0.3 + hash(i, j, salt + 13) * 0.4) * ROOM;
      add(x, z, INSIDE);
    }
  }
  list.push({
    x: -MARGIN * 0.02,
    z: LAND_HEIGHT + MARGIN * 0.02,
    size: 1450,
    picture: COMPASS,
    facing: 1,
  });
  return list;
}

/** Roads as pen lines of a steady width on the screen. */
function roadLines(land: Land, material: ShaderMaterial): Mesh<BufferGeometry, ShaderMaterial> {
  const positions: number[] = [];
  const sides: number[] = [];
  const index: number[] = [];
  for (const road of [...land.roads, ...land.ways]) {
    // Every fourth point is plenty from so far away.
    const points = road.points.filter((_, i) => i % 4 === 0 || i === road.points.length - 1);
    let along = 0;
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)] ?? p;
      const b = points[Math.min(points.length - 1, i + 1)] ?? p;
      const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      along += Math.hypot(p.x - a.x, p.z - a.z);
      const n = positions.length / 3;
      for (const side of [-1, 1]) {
        positions.push(p.x, 0, p.z);
        sides.push((-(b.z - a.z) / length) * side, ((b.x - a.x) / length) * side, along);
        sides.push(road.kind === 'road' ? side : side * 2);
      }
      if (i > 0) index.push(n - 2, n - 1, n, n - 1, n + 1, n);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('aSide', new BufferAttribute(new Float32Array(sides), 4));
  geometry.setIndex(index);
  return new Mesh(geometry, material);
}
