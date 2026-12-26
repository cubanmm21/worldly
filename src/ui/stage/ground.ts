/**
 * The ground and the water on it, from the player's feet to the far coast.
 * The world is cut into squares: small and fine near the camera, large and
 * coarse far away (a quadtree). Squares are built a few at a time, and a
 * coarse one stays until all the finer ones that replace it are ready, so
 * zooming never shows a hole.
 *
 * Depends on: three.js, core/land.ts, look.ts, groundColour.ts,
 * groundTextures.ts, places.ts.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import type { Land } from '../../core/land';
import type { Box, Building } from '../../core/townPlan';
import { groundColour, litterAt } from './groundColour';
import { paintGround, TILE_METRES } from './groundTextures';
import { CAVE_GLSL, dress, type Look } from './look';
import { placesOf, type Place } from './places';
import { finishNow, type Work } from './work';

/** The square that covers the whole world and the sea around it, in metres. */
export const GROUND = { x: -1400, z: -3200, size: 12800 };
/** How many times it is halved for the finest squares. */
const DEEPEST = 8;
/** Pieces along each side of a square. */
const PIECES = 40;
/** The same by a cave, whose walls are steep and seen from close by. */
const DEEPEST_BY_ROCK = 10;
/** Metres around the rooms and passages of a cave where the ground is that fine. */
const ROCK_REACH = 2;
/** Such ground is built when the camera is nearer than this, in metres. */
const ROCK_WITHIN = 80;
/** The usual finest spacing of points, and that by a cave, in metres. */
const FINEST = GROUND.size / 2 ** DEEPEST / PIECES;
export const ROCK_STEP = GROUND.size / 2 ** DEEPEST_BY_ROCK / PIECES;
/** A square is split when the camera is nearer than this many times its size. */
const SPLIT = 1.7;
/** Frames a square may go unused before it is thrown away. */
const KEEP_FRAMES = 600;
/** Squares wider than this, in metres, are too coarse to show streets. */
const STREETS_WITHIN = 420;

/** One square of ground. */
interface Square {
  readonly level: number;
  readonly x: number;
  readonly z: number;
  readonly size: number;
  /** The heights of its lowest and highest points, once built. */
  readonly bounds: { low: number; high: number };
  parts?: Group;
  children?: Square[];
  lastUsed: number;
  /** Whether it is by the rooms of a cave, once asked. */
  isRocky?: boolean;
  /** Whether it must be built anew. What it shows stays until then. */
  stale?: boolean;
}

/** GLSL that paints the ground from its textures. */
const PAINT = /* glsl */ `
{
  // How near a path is, how strewn with leaves (or, below 0, how muddy), how paved, how tilled. Far from the hero none of it is known.
  vec4 place = uAway > 0.5 ? vec4(9.0, 0.0, 0.0, 0.0) : vPlace;
  vec2 at = vWorld.xz / ${TILE_METRES.toFixed(1)};
  // Up close pixels are crisp; far away the jitter would only shimmer.
  float near = 1.0 - smoothstep(60.0, 220.0, distance(vWorld, cameraPosition));
  vec2 dot2 = floor(vWorld.xz * 18.0);
  float grain = (lookHash(dot2) - 0.5) * near;
  float lump = lookNoise(vWorld.xz * 1.35) - 0.5;
  float broad = lookNoise(vWorld.xz * 0.11);
  vec2 turned = vec2(at.y, -at.x) * 0.83 + 0.37;
  bool other = broad + grain * 0.35 > 0.5;
  #define LAYER(i) (other ? texture(uGround, vec3(turned, i)) : texture(uGround, vec3(at, i))).rgb

  vec3 tint = vColor.rgb;
  // Far away the texture's own pattern would show, so it fades to its average.
  vec3 blades = mix(vec3(0.225), LAYER(0.0), mix(0.25, 1.0, 1.0 - smoothstep(70.0, 330.0, distance(vWorld, cameraPosition))));
  vec3 grass = blades * tint * 2.35;
  vec3 litter = LAYER(6.0) * mix(tint * 3.0, vec3(0.62, 0.5, 0.34), 0.45) * 1.25;
  vec3 colour = mix(grass, litter, step(0.5, place.y * (0.75 + broad * 0.6) + grain * 0.5 + lump * 0.3));

  float steep = 1.0 - normalize(vSlope).y;
  float dirtEdge = place.x + lump * 1.1 + grain * 0.55;
  vec3 dirt = LAYER(1.0);
  // Trodden grass beside the path, then the path, then wheel ruts.
  colour = mix(colour, mix(dirt, colour, 0.45), smoothstep(1.7, 0.4, dirtEdge) * 0.75);
  float path = near > 0.01 ? step(dirtEdge, 0.0) : smoothstep(0.8, -0.8, dirtEdge);
  vec3 paving = mix(dirt, LAYER(2.0), step(0.5, place.z + grain * 0.25 + lump * 0.25));
  colour = mix(colour, paving, mix(smoothstep(0.8, -0.8, dirtEdge), path, near));
  colour = mix(colour, LAYER(7.0), step(0.5, place.w + grain * 0.3));

  float sandy = smoothstep(1.3, 0.9, vWorld.y + (lookNoise(vWorld.xz * 0.31) - 0.5) * 0.35 + grain * 0.2) * step(place.x, 90.0);
  vec3 shore = LAYER(4.0);
  // Creeks in a wood have mud for a shore, and gravel under the water.
  float muddy = smoothstep(0.15, 0.7, -place.y);
  if (muddy > 0.0) {
    vec3 gravel = texture(uGround, vec3(at * 2.7, 3.0)).rgb * vec3(0.95, 0.88, 0.74);
    vec3 mud = dirt * vec3(0.66, 0.68, 0.66);
    float stony = smoothstep(0.42, 0.1, vWorld.y + lump * 0.5 + grain * 0.15);
    shore = mix(shore, mix(mud, gravel, step(0.5, stony)), step(0.5, muddy + grain * 0.4));
  }
  colour = mix(colour, shore, step(0.5, sandy) * (1.0 - path));
  // Wet at the waterline, darker below it.
  colour *= mix(1.0, 0.66, smoothstep(0.28, 0.02, vWorld.y));

  // Cliffs show rock, seen from the side they face so it does not stretch.
  vec3 face = abs(normalize(vSlope));
  vec2 side = (face.x > face.z ? vWorld.zy : vWorld.xy) / ${TILE_METRES.toFixed(1)};
  vec3 rock = texture(uGround, vec3(steep > 0.22 ? side : at, 3.0)).rgb;
  float rocky = smoothstep(0.14, 0.27, steep + lump * 0.07 + grain * 0.05 + smoothstep(48.0, 90.0, vWorld.y) * 0.12);
  colour = mix(colour, rock * mix(vec3(1.0), tint * 2.6, 0.22), mix(rocky, step(0.5, rocky), near));
float drift = lookNoise(vWorld.xz * 0.045) * 0.7 + lookNoise(vWorld.xz * 0.21) * 0.3;
  float snowy = smoothstep(96.0, 122.0, vWorld.y + drift * 26.0 + grain * 5.0) * smoothstep(0.42, 0.2, steep + grain * 0.1);
  // Feet and carts keep streets clear.
  snowy *= smoothstep(0.6, 2.6, place.x + drift * 1.5);
  colour = mix(colour, LAYER(5.0), mix(snowy, step(0.5, snowy), near));

  colour = scorched(colour, vWorld, scorchAt(vWorld.xz));

  // Broad light and dark patches keep large fields from looking flat.
  colour *= 0.88 + 0.24 * lookNoise(vWorld.xz * 0.021);
  // Far from the hero only the shape of the land is known: bare earth, and rock where it is steep.
  if (uAway > 0.5) {
    vec3 earth = vec3(0.34) * (0.86 + 0.28 * lookNoise(vWorld.xz * 0.06)) * (0.94 + 0.12 * lookNoise(vWorld.xz * 0.9));
    // Slopes are shaded as if they were much steeper, with light from the upper left.
    vec3 leaning = normalize(vec3(vSlope.x * 6.0, vSlope.y, vSlope.z * 6.0));
    earth *= 0.42 + 0.95 * clamp(dot(leaning, vec3(-0.53, 0.66, -0.53)), 0.0, 1.0);
    colour = mix(earth, rock * 1.15, rocky);
    colour = mix(colour, vec3(0.62), snowy * 0.7);
    // Faint lines join what is equally high, as on a surveyor's sheet.
    float rise = vWorld.y / 5.0, line = abs(fract(rise) - 0.5), thin = fwidth(rise);
    colour *= 1.0 - 0.3 * smoothstep(thin * 1.4, thin * 0.5, 0.5 - line) * smoothstep(0.5, 0.2, thin) * step(1.0, vWorld.y);
    colour *= mix(1.0, 0.7, smoothstep(0.28, 0.02, vWorld.y));
  }
  diffuseColor.rgb = colour;
}
`;

/** GLSL for embers that go on glowing in burnt ground. */
const EMBERS = /* glsl */ `
if (uScorchBox.w > 0.5) {
  float much = scorchAt(vWorld.xz);
  float bits = lookNoise(floor(vWorld.xz * 9.0) * 0.43);
  float beat = lookNoise(vWorld.xz * 0.5 + uTime * 0.35);
  // From afar they become one faint glow, or they would only flicker.
  bits = mix(0.05, smoothstep(0.76, 0.97, bits), 1.0 - smoothstep(0.03, 0.12, length(fwidth(vWorld.xz))));
  totalEmissiveRadiance += vec3(0.75, 0.11, 0.008) * bits * smoothstep(0.55, 0.95, much)
    * beat * (uFireAlive + 0.05 * uAsh);
}`;

/** GLSL that cuts off the rock around an open cave a little above the hero's head. */
const CUT_OFF = /* glsl */ `
vCut = 0.0;
if (uCaveOpen > 0.0) {
  vec3 spot = (modelMatrix * vec4(transformed, 1.0)).xyz;
  // Rock between the hero and the camera is cut off at the knee, or a passage would hide them.
  vec2 off = spot.xz - uPlayer.xz;
  vec2 view = normalize(cameraPosition.xz - uPlayer.xz + vec2(0.0001));
  float along = dot(off, view);
  float aside = abs(dot(off, vec2(-view.y, view.x)));
  float nearer = smoothstep(0.4, 1.4, along) * (1.0 - smoothstep(5.0, 8.0, along))
    * (1.0 - smoothstep(2.0, 4.5, aside));
  float above = spot.y - min(caveAt(spot.xz).x, hillCut(spot.xz, uPlayer)) + 1.5 * nearer;
  if (above > 0.0) {
    float opening = caveOpening(spot.xz, uPlayer.xz);
    transformed.y -= above * opening;
    vCut = opening * smoothstep(0.0, 0.25, above);
  }
}`;
/** GLSL that leaves the rock black where it was cut through, whatever shines on it. */
const CUT_THROUGH =
  'diffuseColor.rgb *= 1.0 - 0.97 * vCut; underRoof = max(underRoof, vCut); overRoof = overRoof || vCut > 0.5;';
/** GLSL that takes the roof of a cave away dot by dot. */
const OPEN_UP = /* glsl */ `
{
  float dots = fract(dot(floor(gl_FragCoord.xy / 2.0), vec2(0.5, 0.25))) * 0.9 + 0.05;
  if (caveOpening(vWorld.xz, uPlayer.xz) > dots) discard;
}`;

/** GLSL for ripples: tilts the water's surface. */
const RIPPLES = /* glsl */ `
{
  vec2 p = floor(vWorld.xz * 7.0) / 7.0;
  float t = uTime * 0.7;
  float a = lookNoise(p * 0.55 + vec2(t, t * 0.6)) - lookNoise(p * 0.55 + vec2(0.7 + t, t * 0.6));
  float b = lookNoise(p * 0.55 - vec2(t * 0.5, t)) - lookNoise(p * 0.55 + vec2(-t * 0.5, 0.7 - t));
  float calm = exp(-distance(vWorld, cameraPosition) * 0.004);
  normal = normalize(normal + mat3(viewMatrix) * vec3(a, 0.0, b) * 0.55 * calm);
}
`;

/** GLSL that colours water by its depth, with foam along the shore. */
const WATER = /* glsl */ `
{
  float depth = vDepth.x;
  // Creeks in a wood are brown and quiet: no surf breaks on their shores.
  float still = vDepth.y;
  vec3 shallow = vec3(0.20, 0.42, 0.40);
  vec3 deep = vec3(0.045, 0.15, 0.22);
  vec3 colour = mix(shallow, deep, smoothstep(0.1, 5.0, depth));
  colour = mix(colour, mix(vec3(0.17, 0.2, 0.12), vec3(0.05, 0.075, 0.055), smoothstep(0.1, 1.6, depth)), still);
  float opacity = mix(0.42, 0.95, smoothstep(0.0, mix(2.2, 1.3, still), depth));
  vec2 p = floor(vWorld.xz * 9.0) / 9.0;
  float lap = sin(uTime * 0.9 + lookNoise(p * 0.3) * 9.0) * 0.07;
  float foam = step(depth + lookNoise(p * 2.2 + uTime * 0.12) * 0.22 + lap, 0.21) * step(0.0, depth) * (1.0 - still);
  float streak = step(0.80, lookNoise(vec2(p.x * 0.35 + uTime * 0.18, p.y * 1.9))) * smoothstep(0.4, 1.4, depth) * 0.13;
  float detail = 1.0 - smoothstep(90.0, 320.0, distance(vWorld, cameraPosition));
  colour = mix(colour, vec3(0.86, 0.9, 0.84), clamp(foam * 0.8 + streak, 0.0, 1.0) * detail);
  opacity = mix(opacity, 0.92, foam * detail);
  diffuseColor = vec4(colour, opacity);
}
`;

/** GLSL for the sky's light on water, stronger at a low angle. */
const SHEEN = /* glsl */ `
{
  float glancing = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
  totalEmissiveRadiance += uHaze * glancing * 0.5;
}
`;

/** The ground and water of the whole world. */
export class Ground {
  readonly group = new Group();
  readonly #land: Land;
  readonly #places: readonly Place[];
  readonly #root: Square;
  readonly #look: Look;
  readonly #groundMaterial: MeshStandardMaterial;
  readonly #waterMaterial: MeshStandardMaterial;
  readonly #index: BufferAttribute;
  readonly #textures = paintGround();
  #frame = 0;
  #shown = new Set<Square>();
  /** Whether something in view is still to be built. */
  busy = false;
  /** The square being built, if any. */
  #building: { readonly square: Square; readonly work: Work } | undefined;

  constructor(land: Land, look: Look) {
    this.#land = land;
    this.#places = placesOf(land);
    this.#root = square(0, GROUND.x, GROUND.z, GROUND.size);
    this.#index = triangles();
    this.#look = look;
    this.#groundMaterial = this.#earth(CUT_OFF, `${PAINT}\n${CUT_THROUGH}`);
    this.#waterMaterial = dress(
      new MeshStandardMaterial({ transparent: true, roughness: 0.22, metalness: 0.05 }),
      look,
      {
        neverHides: true,
        vertexHead: 'attribute vec2 aDepth; varying vec2 vDepth;',
        vertex: 'vDepth = aDepth;',
        fragmentHead: 'varying vec2 vDepth;',
        paint: WATER,
        normals: RIPPLES,
        glow: SHEEN,
      },
    );
  }

  /** What the ground is made of, which is cut off over an open cave. */
  get material(): MeshStandardMaterial {
    return this.#groundMaterial;
  }

  /** What the roof of a cave is made of: like the ground, but it opens around the hero. */
  roofMaterial(): MeshStandardMaterial {
    return this.#earth('vCut = 0.0;', `${OPEN_UP}\n${PAINT}`);
  }

  #earth(vertex: string, paint: string): MeshStandardMaterial {
    const passed = 'varying vec4 vPlace; varying vec3 vSlope; varying float vCut;';
    return dress(new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), this.#look, {
      neverHides: true,
      uniforms: { uGround: { value: this.#textures } },
      vertexHead: `attribute vec4 aPlace; ${passed} uniform vec3 uPlayer; ${CAVE_GLSL}`,
      vertex: `vPlace = aPlace; vSlope = normal; ${vertex}`,
      fragmentHead: `precision highp sampler2DArray; uniform sampler2DArray uGround; ${passed}`,
      paint,
      glow: EMBERS,
    });
  }

  /**
   * Shows the right squares for where the camera is, and builds missing ones
   * until `deadline` (as `performance.now()` counts).
   */
  update(camera: Vector3, deadline: number): void {
    this.#frame += 1;
    const wanted: { square: Square; urgency: number }[] = [];
    const show = new Set<Square>();
    this.#choose(this.#root, camera, show, wanted);
    for (const old of this.#shown) if (!show.has(old) && old.parts) old.parts.visible = false;
    for (const now of show) if (now.parts) now.parts.visible = true;
    this.#shown = show;

    if (wanted.length > 1) wanted.sort((a, b) => a.urgency - b.urgency);
    for (let next = 0; performance.now() < deadline;) {
      if (!this.#building) {
        const square = wanted[next++]?.square;
        if (!square) break;
        // It may have been finished a moment ago, in this very frame.
        if (square.parts && !square.stale) continue;
        this.#building = { square, work: this.#build(square) };
      }
      if (this.#building.work.next().done) this.#building = undefined;
    }
    this.busy = wanted.length > 0;
    if (this.#frame % 120 === 0) this.#forget(this.#root);
  }

  /** Builds everything needed for a view at once, for the first frame. */
  settle(camera: Vector3): void {
    this.#building = undefined;
    for (let round = 0; round <= DEEPEST_BY_ROCK + 1; round++) {
      const wanted: { square: Square; urgency: number }[] = [];
      this.#choose(this.#root, camera, new Set(), wanted);
      if (wanted.length === 0) break;
      for (const { square } of wanted) finishNow(this.#build(square));
    }
    this.update(camera, 0);
  }

  /**
   * Has the ground within some metres of a spot painted anew, after the plan
   * of a settlement was changed. Its shape must be the same. For the world editor.
   */
  renew(x: number, z: number, reach: number): void {
    this.#building = undefined;
    const mark = (node: Square): void => {
      const dx = Math.max(node.x - x, 0, x - node.x - node.size);
      const dz = Math.max(node.z - z, 0, z - node.z - node.size);
      if (Math.hypot(dx, dz) > reach) return;
      if (node.parts && node.size <= STREETS_WITHIN) node.stale = true;
      for (const child of node.children ?? []) mark(child);
    };
    mark(this.#root);
  }

  /** The height of the drawn ground at a spot. Walkers stand on this, not on the exact land. */
  surfaceAt(x: number, z: number): number {
    const road = this.#land.roadAt(x, z);
    if (road?.bridge && road.distance < 2.9) return this.#land.heightAt(x, z);
    const spacing = this.#isRocky(x, z) ? ROCK_STEP : FINEST;
    const u = (x - GROUND.x) / spacing;
    const v = (z - GROUND.z) / spacing;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const fv = v - j;
    const at = (a: number, b: number): number =>
      this.#land.bedAt(GROUND.x + a * spacing, GROUND.z + b * spacing);
    // The same two triangles as in `triangles`.
    if (fu + fv <= 1) {
      const corner = at(i, j);
      return corner + (at(i + 1, j) - corner) * fu + (at(i, j + 1) - corner) * fv;
    }
    const corner = at(i + 1, j + 1);
    return corner + (at(i, j + 1) - corner) * (1 - fu) + (at(i + 1, j) - corner) * (1 - fv);
  }

  dispose(): void {
    this.#drop(this.#root);
    this.#groundMaterial.dispose();
    this.#waterMaterial.dispose();
    this.#textures.dispose();
  }

  /** Decides which squares to show, going from coarse to fine. */
  #choose(
    node: Square,
    camera: Vector3,
    show: Set<Square>,
    wanted: { square: Square; urgency: number }[],
  ): void {
    node.lastUsed = this.#frame;
    const away = distanceTo(node, camera);
    if (!node.parts) {
      wanted.push({ square: node, urgency: away - node.size });
      return;
    }
    if (this.#isSplit(node, away)) {
      node.children ??= split(node);
      if (node.children.every((c) => c.parts)) {
        for (const child of node.children) this.#choose(child, camera, show, wanted);
        return;
      }
      for (const child of node.children) {
        child.lastUsed = this.#frame;
        if (!child.parts) wanted.push({ square: child, urgency: distanceTo(child, camera) });
      }
    }
    if (node.stale) wanted.push({ square: node, urgency: away });
    show.add(node);
  }

  /** Whether a square is shown as four finer ones, with the camera some metres away. */
  #isSplit(node: Square, away: number): boolean {
    if (node.level < DEEPEST) return away < node.size * SPLIT;
    if (node.level >= DEEPEST_BY_ROCK || away > ROCK_WITHIN) return false;
    const half = node.size / 2;
    node.isRocky ??= this.#isRocky(node.x + half, node.z + half, half * Math.SQRT2);
    return node.isRocky;
  }

  /** Whether a finest square by a cave covers a spot, or anything within some metres of it does. */
  #isRocky(x: number, z: number, within = 0): boolean {
    if (!this.#land.sites.near(x, z)) return false;
    if (within === 0) {
      // Whether the square that the spot is in was split as far as it goes.
      for (let level = DEEPEST; level < DEEPEST_BY_ROCK; level++) {
        const size = GROUND.size / 2 ** level;
        const middle = (at: number, from: number): number =>
          from + (Math.floor((at - from) / size) + 0.5) * size;
        if (!this.#isRocky(middle(x, GROUND.x), middle(z, GROUND.z), size * Math.SQRT1_2))
          return false;
      }
      return true;
    }
    const hollow = this.#land.sites.caveAt(x, z)?.hollow;
    return hollow !== undefined && Math.min(hollow.roofed, hollow.open) < within + ROCK_REACH;
  }

  /** Makes the meshes of a square, a row at a time. */
  *#build(node: Square): Work {
    const land = this.#land;
    const parts = new Group();
    parts.position.set(node.x, 0, node.z);
    parts.visible = false;

    const side = PIECES + 1;
    const step = node.size / PIECES;
    // One more ring of heights than points, to find the slope at the edges.
    const wide = side + 2;
    const heights = new Float32Array(wide * wide);
    for (let j = 0; j < wide; j++) {
      for (let i = 0; i < wide; i++) {
        heights[j * wide + i] = land.bedAt(node.x + (i - 1) * step, node.z + (j - 1) * step);
      }
      if (j % 4 === 3) yield;
    }
    const count = side * side + side * 4;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colours = new Float32Array(count * 3);
    const places = new Float32Array(count * 4);
    // How deep water is, and how still.
    const depths = new Float32Array(count * 2);
    const colour = new Color();
    const towns = this.#townsNear(node);
    // Coarse squares are never seen from inside.
    const isByCave = node.level >= DEEPEST;
    let low = Infinity;
    let high = -Infinity;

    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        const n = j * side + i;
        const at = (di: number, dj: number): number =>
          heights[(j + 1 + dj) * wide + i + 1 + di] as number;
        const height = at(0, 0);
        low = Math.min(low, height);
        high = Math.max(high, height);
        positions.set([i * step, height, j * step], n * 3);
        const dx = at(-1, 0) - at(1, 0);
        const dz = at(0, -1) - at(0, 1);
        const length = Math.sqrt(dx * dx + 4 * step * step + dz * dz);
        normals.set([dx / length, (2 * step) / length, dz / length], n * 3);

        const x = node.x + i * step;
        const z = node.z + j * step;
        const ground = land.groundAt(x, z);
        groundColour(ground, x, z, colour);
        colours.set([colour.r, colour.g, colour.b], n * 3);
        const road = land.roadAt(x, z);
        const place = { path: road?.bridge ? 9 : Math.min(9, ground.road), paved: 0, soil: 0 };
        for (const town of towns) shapeStreets(town, x, z, place);
        // The floors of caves are bare earth, up to their walls.
        const hollow = isByCave ? land.sites.caveAt(x, z)?.hollow : undefined;
        if (hollow) place.path = Math.min(place.path, hollow.roofed, hollow.open + 0.4);
        // Forest floors are strewn with leaves, and creeks run through mud.
        const litter = litterAt(ground);
        places.set([place.path, litter, place.paved, place.soil], n * 4);
        depths.set([-height, Math.max(0, -litter)], n * 2);
      }
      yield;
    }
    // Skirts: the edges hang down a little, hiding gaps beside coarser squares.
    const drop = step * 1.6 + 0.4;
    for (let edge = 0; edge < 4; edge++) {
      for (let i = 0; i < side; i++) {
        const from = edgePoint(edge, i);
        const n = side * side + edge * side + i;
        for (const [array, width] of [
          [positions, 3],
          [normals, 3],
          [colours, 3],
          [places, 4],
          [depths, 2],
        ] as const) {
          array.copyWithin(n * width, from * width, (from + 1) * width);
        }
        positions[n * 3 + 1] = (positions[n * 3 + 1] as number) - drop;
      }
    }
    yield;
    Object.assign(node.bounds, { low, high });

    const geometry = new BufferGeometry();
    geometry.setIndex(this.#index);
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setAttribute('color', new BufferAttribute(colours, 3));
    geometry.setAttribute('aPlace', new BufferAttribute(places, 4));
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, this.#groundMaterial);
    mesh.receiveShadow = true;
    mesh.castShadow = node.size < 500;
    parts.add(mesh);

    if (low < 0.35) {
      const flat = positions.slice();
      const up = new Float32Array(count * 3);
      for (let n = 0; n < count; n++) {
        flat[n * 3 + 1] = n < side * side ? 0 : -0.01;
        up[n * 3 + 1] = 1;
      }
      const water = new BufferGeometry();
      water.setIndex(this.#index);
      water.setAttribute('position', new BufferAttribute(flat, 3));
      water.setAttribute('normal', new BufferAttribute(up, 3));
      water.setAttribute('aDepth', new BufferAttribute(depths, 2));
      water.computeBoundingSphere();
      const surface = new Mesh(water, this.#waterMaterial);
      surface.receiveShadow = true;
      parts.add(surface);
    }
    if (node.parts) {
      parts.visible = node.parts.visible;
      this.#free(node.parts);
    }
    node.stale = false;
    node.parts = parts;
    this.group.add(parts);
  }

  /** The settlements and sites whose streets or fields could cross a square. */
  #townsNear(node: Square): TownGround[] {
    // Coarse squares are too rough to show streets.
    if (node.size > STREETS_WITHIN) return [];
    const middle = node.size / 2;
    const near = this.#places.filter((t) => {
      const reach = t.extent + middle;
      return Math.abs(t.x - node.x - middle) < reach && Math.abs(t.z - node.z - middle) < reach;
    });
    return near.map((t) => {
      const plan = t.plan();
      // Only what can touch this square, or a city would be gone through for every point.
      const close = (reach: number) => (p: { readonly x: number; readonly z: number }) =>
        Math.abs(p.x - node.x - middle) < middle + reach &&
        Math.abs(p.z - node.z - middle) < middle + reach;
      const closeBox = (reach: number) => (b: Box) => close(sizeOf(b) + reach)(b);
      return {
        ...t,
        squareRadius: plan.squareRadius,
        streets: [...plan.streets, ...plan.camps.flatMap((c) => c.lanes)]
          .flat()
          .filter(close(STREET_REACH)),
        yards: [...plan.yards, ...plan.camps.flatMap((c) => c.yards)].filter(closeBox(EDGE)),
        doors: plan.buildings
          .filter((b) => !DOORLESS.has(b.use))
          .map((b) => ({
            x: b.x + b.faceX * (b.depth / 2 + 1),
            z: b.z + b.faceZ * (b.depth / 2 + 1),
            faceX: b.faceX,
            faceZ: b.faceZ,
          }))
          .filter(close(DOOR_REACH)),
        // Grass goes on growing where animals graze.
        fields: plan.fields.filter((f) => f.crop !== 'pasture').filter(closeBox(1)),
      };
    });
  }

  /** Throws away squares that have not been needed for a while. */
  #forget(node: Square): void {
    if (!node.children) return;
    if (node.children.every((c) => this.#frame - c.lastUsed > KEEP_FRAMES)) {
      for (const child of node.children) this.#drop(child);
      delete node.children;
      return;
    }
    for (const child of node.children) this.#forget(child);
  }

  /** Frees a square and everything below it. */
  #drop(node: Square): void {
    for (const child of node.children ?? []) this.#drop(child);
    if (this.#building?.square === node) this.#building = undefined;
    if (!node.parts) return;
    this.#free(node.parts);
    delete node.parts;
  }

  /** Takes the meshes of a square away. */
  #free(parts: Group): void {
    this.group.remove(parts);
    parts.traverse((part) => {
      if (part instanceof Mesh) {
        // The index is shared by all squares, so it must outlive this one.
        const geometry = part.geometry as BufferGeometry;
        geometry.setIndex(null);
        geometry.dispose();
      }
    });
  }
}

/** A settlement as the ground sees it. */
interface TownGround {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly extent: number;
  readonly paved: number;
  readonly squareRadius: number;
  /** Spots along the streets, the worn ground before doors, and the fields, near the square. */
  readonly streets: readonly { readonly x: number; readonly z: number }[];
  /** The bare ground of camps. */
  readonly yards: readonly Box[];
  readonly doors: readonly Pick<Building, 'x' | 'z' | 'faceX' | 'faceZ'>[];
  readonly fields: ReturnType<Land['planOf']>['fields'];
}

/** How far streets, doorsteps, and fields change the ground around them, in metres. */
const STREET_REACH = 12;
const DOOR_REACH = 8;
/** How far past its edge the bare ground of a yard still thins the grass. */
const EDGE = 9;
/** Buildings nobody goes in and out of. */
const DOORLESS: ReadonlySet<Building['use']> = new Set(['wall', 'tower', 'silo', 'watchtower']);

/** How far the corners of a box are from its middle. */
const sizeOf = (b: Box): number => (b.width + b.depth) / 2;

/** Adds the square, streets, yards, and fields of a settlement at a spot. */
function shapeStreets(
  town: TownGround,
  x: number,
  z: number,
  place: { path: number; paved: number; soil: number },
): void {
  const away = Math.hypot(x - town.x, z - town.z);
  if (away < town.extent) {
    place.path = Math.min(place.path, away - town.squareRadius);
    for (const p of town.streets) {
      const d = Math.hypot(p.x - x, p.z - z) - 2.1;
      if (d < place.path) place.path = d;
    }
    for (const yard of town.yards) {
      const dx = x - yard.x;
      const dz = z - yard.z;
      const ahead = Math.abs(dx * yard.faceX + dz * yard.faceZ) - yard.depth / 2;
      const aside = Math.abs(dx * yard.faceZ - dz * yard.faceX) - yard.width / 2;
      place.path = Math.min(place.path, Math.max(ahead, aside));
    }
    // Feet have worn the grass away around the houses.
    for (const b of town.doors) {
      const dx = x - b.x;
      const dz = z - b.z;
      if (Math.abs(dx) > DOOR_REACH || Math.abs(dz) > DOOR_REACH) continue;
      const ahead = Math.abs(dx * b.faceX + dz * b.faceZ) - 1.6;
      const aside = Math.abs(dx * b.faceZ - dz * b.faceX) - 1;
      place.path = Math.min(place.path, Math.max(ahead, aside) + 0.2);
    }
    const inner = Math.max(0, Math.min(1, (town.radius * 1.02 - away) / 6));
    place.paved = town.paved * inner;
  }
  for (const field of town.fields) {
    const dx = x - field.x;
    const dz = z - field.z;
    const ahead = field.depth / 2 - Math.abs(dx * field.faceX + dz * field.faceZ);
    const aside = field.width / 2 - Math.abs(dx * field.faceZ - dz * field.faceX);
    place.soil = Math.max(place.soil, Math.min(1, Math.max(0, Math.min(ahead, aside) + 0.5)));
  }
}

/** Creates a square that is not built yet. */
function square(level: number, x: number, z: number, size: number): Square {
  return { level, x, z, size, bounds: { low: 0, high: 0 }, lastUsed: 0 };
}

/** The four squares inside a square. */
function split(node: Square): Square[] {
  const half = node.size / 2;
  return [
    square(node.level + 1, node.x, node.z, half),
    square(node.level + 1, node.x + half, node.z, half),
    square(node.level + 1, node.x, node.z + half, half),
    square(node.level + 1, node.x + half, node.z + half, half),
  ].map((child) => Object.assign(child, { bounds: { ...node.bounds } }));
}

/** Metres from the camera to the nearest part of a square. */
function distanceTo(node: Square, camera: Vector3): number {
  const dx = Math.max(node.x - camera.x, 0, camera.x - node.x - node.size);
  const dz = Math.max(node.z - camera.z, 0, camera.z - node.z - node.size);
  const dy = Math.max(0, camera.y - node.bounds.high);
  return Math.hypot(dx, dy, dz);
}

/** The number of the point `i` steps along one of the four edges. */
function edgePoint(edge: number, i: number): number {
  const side = PIECES + 1;
  if (edge === 0) return i;
  if (edge === 1) return (side - 1) * side + i;
  if (edge === 2) return i * side;
  return i * side + side - 1;
}

/** The triangles that join the points of any square, with its skirts. */
function triangles(): BufferAttribute {
  const side = PIECES + 1;
  const list: number[] = [];
  for (let j = 0; j < PIECES; j++) {
    for (let i = 0; i < PIECES; i++) {
      const a = j * side + i;
      list.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
    }
  }
  for (let edge = 0; edge < 4; edge++) {
    const skirt = side * side + edge * side;
    for (let i = 0; i < PIECES; i++) {
      const a = edgePoint(edge, i);
      const b = edgePoint(edge, i + 1);
      const [c, d] = [skirt + i, skirt + i + 1];
      // Opposite edges turn opposite ways, so that both face outward.
      if (edge === 0 || edge === 3) list.push(a, b, c, b, d, c);
      else list.push(a, c, b, b, c, d);
    }
  }
  return new BufferAttribute(new Uint16Array(list), 1);
}
