/**
 * Flames, smoke, sparks, and ash. All flames of a village are one drawing, and
 * so is all of its smoke, however many houses burn: each flame knows when it
 * catches and how long it lasts, and the graphics card does the rest.
 *
 * Depends on: three.js, look.ts, fire.ts, light.ts (how heat comes and goes), random.ts.
 */
import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  Vector2,
} from 'three';
import { LOOK_GLSL, type Look } from '../look';
import { hash } from '../random';
import { FIRE } from './fire';
import { HEAT_GLSL } from './light';

/** One flame. */
export interface Flame {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Where it burns on once what carried it has fallen in. */
  readonly low: number;
  /** How wide it is at most, in metres. */
  readonly size: number;
  readonly from: number;
  /** How much of the clock it burns. Below 0: it stands at full height for so long, and then goes. */
  readonly lasts: number;
}

/** The smoke of one place, near or far. */
export interface SmokeSource {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** How wide it is where it rises, and how high it goes, in metres. */
  readonly wide: number;
  readonly high: number;
  readonly from: number;
  readonly lasts: number;
  /** How many puffs it has. */
  readonly puffs: number;
  /** How hard it is to see through, from 0 to 1. */
  readonly thick: number;
}

/** The way the smoke leans, shared by all of it. */
export const LEAN = { value: new Vector2(0.8, 0.45) };

/** Clouds of colour laid over what is behind them, bright ones without hiding all of it. */
const LAID_OVER = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

/** Four corners, from -1 to 1 across and 0 to 1 up. */
function card(): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

const perInstance = (values: readonly number[], size: number): InstancedBufferAttribute =>
  new InstancedBufferAttribute(new Float32Array(values), size);

/** All flames. Give them in any order: the first of them are those that lower settings draw. */
export function buildFlames(flames: readonly Flame[], look: Look): Mesh<InstancedBufferGeometry> {
  const geometry = card();
  geometry.setAttribute(
    'aAt',
    perInstance(
      flames.flatMap((f) => [f.x, f.y, f.z, f.low]),
      4,
    ),
  );
  geometry.setAttribute(
    'aBurn',
    perInstance(
      flames.flatMap((f, i) => [f.from, f.lasts, f.size, hash(i, 5)]),
      4,
    ),
  );
  geometry.instanceCount = flames.length;
  const material = new ShaderMaterial({
    ...LAID_OVER,
    uniforms: { ...look, ...FIRE, uLean: LEAN },
    vertexShader: /* glsl */ `
      attribute vec4 aAt; attribute vec4 aBurn;
      uniform float uTime; uniform float uFireClock; uniform float uFireAlive; uniform vec2 uLean;
      varying vec2 vAt; varying float vSeed; varying float vHeat; varying vec3 vWorld; varying vec2 vPixels;
      ${HEAT_GLSL}
      void main() {
        float seed = aBurn.w;
        float burnt = (uFireClock - aBurn.x - seed * 0.09 * abs(aBurn.y)) / abs(aBurn.y);
        float heat = aBurn.y > 0.0 ? heatOf(burnt)
          : smoothstep(0.0, 0.04, burnt) * (1.0 - smoothstep(0.96, 1.0, burnt));
        // It leaps and sinks in its own time.
        float leap = 0.8 + 0.2 * sin(uTime * (1.7 + seed * 1.9) + seed * 50.0)
                   + 0.14 * sin(uTime * (4.3 + seed * 3.0) + seed * 90.0);
        heat *= uFireAlive;
        vHeat = heat;
        float wide = aBurn.z * (0.35 + 0.65 * heat);
        float tall = aBurn.z * (1.25 + seed * 1.0) * heat * leap;
        vec3 root = vec3(aAt.x, mix(aAt.y, aAt.w, aBurn.y > 0.0 ? smoothstep(0.42, 0.78, burnt) : 1.0), aAt.z);
        vec3 right = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]);
        right /= max(length(right), 0.001);
        vec3 seenUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 up = normalize(vec3(0.0, 1.0, 0.0) + seenUp * 0.45);
        vec3 p = root + right * position.x * wide + up * (position.y * tall - 0.12 * aBurn.z);
        p.xz += uLean * position.y * position.y * tall * 0.38;
        vAt = position.xy;
        vSeed = seed;
        vWorld = p;
        // Flames are made of pixels as large as those of the walls.
        vPixels = vec2(wide * 2.0, max(tall, 0.5)) * 11.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        if (heat < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt; varying float vSeed; varying float vHeat; varying vec3 vWorld; varying vec2 vPixels;
      ${LOOK_GLSL}
      void main() {
        vec2 at = vec2(vAt.x * 0.5 + 0.5, vAt.y);
        // From afar the pixels would only shimmer.
        vec2 grid = max(floor(vPixels), 5.0);
        if (fwidth(at.y) * grid.y < 0.7) at = (floor(at * grid) + 0.5) / grid;
        float x = at.x * 2.0 - 1.0, y = at.y;
        float t = uTime * (1.3 + vSeed * 0.6) + vSeed * 37.0;
        float shape = vPixels.y / vPixels.x;
        // It bends more the higher it is.
        x += (lookNoise(vec2(y * 1.9 - t * 1.1, vSeed * 70.0)) - 0.5) * 0.9 * y;
        // Several tongues leap up from one bed, each in its own time.
        float tongues = lookNoise(vec2(x * 2.7 + vSeed * 91.0, t * 0.62)) * 0.62
                      + lookNoise(vec2(x * 6.1 - vSeed * 33.0, t * 1.15)) * 0.38;
        float top = (1.0 - x * x) * (0.12 + 1.08 * tongues * tongues * 1.5);
        vec2 cloud = vec2(x * 1.9 + vSeed * 17.0, y * shape * 1.9 - t * 2.0);
        float n = lookNoise(cloud) * 0.6 + lookNoise(cloud * 2.4 + 7.0) * 0.4;
        float body = (top - y) * 1.15 + (n - 0.55) * (0.35 + 1.1 * y);
        body *= smoothstep(0.0, 0.15, y + (n - 0.62) * 0.16) * smoothstep(1.0, 0.8, abs(x));
        if (body < 0.03) discard;
        float hot = body * (1.25 - y * 0.6);
        // Every pixel wavers a little, so that no colour lies flat.
        hot += (lookNoise(at * grid * 0.5 + vec2(0.0, -t * 5.0)) - 0.5) * 0.22;
        vec3 colour = vec3(0.50, 0.034, 0.004);
        colour = mix(colour, vec3(1.0, 0.125, 0.008), step(0.10, hot));
        colour = mix(colour, vec3(1.45, 0.29, 0.018), step(0.24, hot));
        colour = mix(colour, vec3(1.9, 0.62, 0.06), step(0.42, hot));
        colour = mix(colour, vec3(2.5, 1.3, 0.28), step(0.68, hot));
        float cover = smoothstep(0.03, 0.16, body) * smoothstep(0.02, 0.25, vHeat);
        // Before the camera it would hide everything.
        cover *= smoothstep(4.0, 15.0, distance(vWorld, cameraPosition));
        gl_FragColor = vec4(colour * cover, cover * 0.9);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** All smoke of some places. Each puff rises, swells, leans over with the wind, and goes. */
export function buildFireSmoke(
  sources: readonly SmokeSource[],
  look: Look,
): Mesh<InstancedBufferGeometry> {
  const puffs = sources
    .flatMap((s, k) => Array.from({ length: s.puffs }, (_, i) => ({ s, i, k })))
    // Mixed, so that lower settings can leave out the last of them.
    .sort((a, b) => hash(a.i, a.k, 3) - hash(b.i, b.k, 3));
  const geometry = card();
  geometry.setAttribute(
    'aAt',
    perInstance(
      puffs.flatMap(({ s }) => [s.x, s.y, s.z, s.wide]),
      4,
    ),
  );
  geometry.setAttribute(
    'aBurn',
    perInstance(
      puffs.flatMap(({ s, i }) => [s.from, s.lasts, s.high, (i + hash(i, 11) * 0.6) / s.puffs]),
      4,
    ),
  );
  geometry.setAttribute(
    'aKind',
    perInstance(
      puffs.flatMap(({ s, i, k }) => [hash(i, k, 1), hash(i, k, 2), s.thick]),
      3,
    ),
  );
  geometry.instanceCount = puffs.length;
  const material = new ShaderMaterial({
    ...LAID_OVER,
    uniforms: { ...look, ...FIRE, uLean: LEAN },
    vertexShader: /* glsl */ `
      attribute vec4 aAt; attribute vec4 aBurn; attribute vec3 aKind;
      uniform float uTime; uniform float uFireClock; uniform float uFireAlive; uniform vec2 uLean;
      varying vec2 vAt; varying float vSeed; varying float vCover; varying float vLit; varying vec3 vWorld;
      ${HEAT_GLSL}
      void main() {
        float high = aBurn.z;
        float rise = 7.0 / pow(high, 0.62) * 0.16;
        float age = fract(uTime * rise + aBurn.w);
        float heat = aBurn.y > 0.0 ? heatOf((uFireClock - aBurn.x) / aBurn.y) : 1.0;
        float up = pow(age, 0.86) * high;
        float swell = aAt.w * (0.55 + age * (1.6 + high * 0.02)) * (0.8 + aKind.x * 0.5);
        vec3 p = aAt.xyz + vec3(0.0, up, 0.0);
        p.xz += uLean * high * 0.5 * pow(age, 1.45);
        vec2 aside = (aKind.xy - 0.5) * 2.0;
        float turn = uTime * 0.12 + aKind.y * 6.28;
        p.xz += aside * aAt.w * (0.35 + age * 0.95) + vec2(sin(turn), cos(turn)) * swell * 0.12;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 above = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        p += (right * position.x + above * (position.y * 2.0 - 1.0)) * swell;
        vAt = vec2(position.x, position.y * 2.0 - 1.0);
        vSeed = aKind.x;
        // The fire shines into it from beneath.
        vLit = exp(-up / (9.0 + aAt.w * 1.1)) * heat;
        vCover = smoothstep(0.0, 0.06, age) * smoothstep(1.0, 0.45, age) * aKind.z * heat;
        // As long as little burns, all that is seen of it is the thin lines from afar.
        if (aBurn.y > 0.0) vCover *= smoothstep(0.16, 0.5, uFireClock);
        vWorld = p;
        vec4 seen = viewMatrix * vec4(p, 1.0);
        vCover *= smoothstep(8.0, 26.0, -seen.z - swell * 0.4);
        gl_Position = projectionMatrix * seen;
        if (vCover < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt; varying float vSeed; varying float vCover; varying float vLit; varying vec3 vWorld;
      ${LOOK_GLSL}
      void main() {
        float round = length(vAt);
        if (round > 1.0) discard;
        vec2 curl = vAt * 1.9 + vec2(vSeed * 60.0, vSeed * 23.0 - uTime * 0.16);
        float n = lookNoise(curl) * 0.6 + lookNoise(curl * 2.3 + 5.0) * 0.4;
        float body = smoothstep(0.0, 0.55, 1.0 - round - (1.0 - n) * 0.62);
        // Billows: their undersides catch the light, their tops the sky.
        float under = clamp(0.42 - vAt.y * 0.5 + (n - 0.5) * 2.4, 0.0, 1.0);
        under *= under;
        vec3 sky = mix(vec3(0.17, 0.158, 0.15), vec3(0.018, 0.016, 0.018), uNight);
        vec3 colour = sky * (0.62 + 0.6 * (1.0 - under));
        float lit = vLit * uFireAlive * uFireBox.w * mix(0.35, 1.0, uNight);
        colour += mix(vec3(0.50, 0.075, 0.008), vec3(1.25, 0.36, 0.05), under * lit) * under * lit * 1.5;
        float away = distance(vWorld, cameraPosition);
        colour = mix(colour, uHaze, (1.0 - exp(-away * uHazeDensity * 0.5)) * mix(0.7, 0.4, uNight));
        float cover = body * vCover;
        gl_FragColor = vec4(colour * cover, cover);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

/** Sparks that rise from the flames, as many as asked for. */
export function buildSparks(flames: readonly Flame[], count: number, look: Look): Points {
  const from = flames.length;
  const chosen = Array.from(
    { length: from > 0 ? count : 0 },
    (_, i) => flames[Math.floor(hash(i, 91) * from)] as Flame,
  );
  const geometry = new BufferGeometry();
  const put = (name: string, values: number[], size: number): void => {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  };
  put(
    'position',
    chosen.flatMap((f) => [f.x, f.y, f.z]),
    3,
  );
  put(
    'aBurn',
    chosen.flatMap((f) => [f.from, f.lasts]),
    2,
  );
  put(
    'aRandom',
    chosen.flatMap((_, i) => [hash(i, 1), hash(i, 2), hash(i, 3)]),
    3,
  );
  const points = new Points(
    geometry,
    new ShaderMaterial({
      ...LAID_OVER,
      uniforms: { ...look, ...FIRE, uLean: LEAN },
      vertexShader: /* glsl */ `
        attribute vec2 aBurn; attribute vec3 aRandom;
        uniform float uTime; uniform float uHeight; uniform float uFireClock; uniform float uFireAlive; uniform vec2 uLean;
        varying float vLight;
        ${HEAT_GLSL}
        void main() {
          float age = fract(uTime * (0.10 + aRandom.y * 0.10) + aRandom.x);
          float heat = aBurn.y > 0.0 ? heatOf((uFireClock - aBurn.x) / aBurn.y) : 1.0;
          vec3 p = position;
          p.y += age * (12.0 + aRandom.z * 34.0);
          float curl = uTime * (0.9 + aRandom.y) + aRandom.z * 40.0;
          p.xz += uLean * age * age * 26.0 + vec2(sin(curl), cos(curl * 1.3)) * (0.5 + age * 2.6);
          vLight = heat * uFireAlive * (1.0 - age) * (0.55 + 0.45 * sin(uTime * 11.0 + aRandom.x * 60.0));
          vec4 seen = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * seen;
          gl_PointSize = clamp((0.05 + aRandom.y * 0.07) * projectionMatrix[1][1] * uHeight * 0.69 / -seen.z, 1.3, uHeight * 0.011);
          if (vLight < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vLight;
        void main() { gl_FragColor = vec4(vec3(3.4, 1.15, 0.16) * vLight, vLight * 0.4); }`,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 4;
  return points;
}

/** Flakes in the air around the hero: embers while it burns, and ash that goes on falling afterwards. */
export function buildFlakes(count: number, look: Look): Points {
  const geometry = new BufferGeometry();
  const values = Array.from({ length: count * 3 }, (_, i) => hash(i, 17));
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(values), 3));
  const points = new Points(
    geometry,
    new ShaderMaterial({
      ...LAID_OVER,
      uniforms: { ...look, ...FIRE, uLean: LEAN },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uHeight; uniform vec3 uPlayer; uniform vec2 uLean;
        uniform vec4 uBlazeAt; uniform float uFireAlive; uniform float uAsh; uniform float uNight;
        varying vec4 vColour;
        void main() {
          vec3 p = position * vec3(46.0, 17.0, 46.0);
          p.xz += uLean * uTime * (0.7 + position.x);
          p.y -= uTime * (0.35 + position.z * 0.4);
          p.xz += vec2(sin(uTime * 0.9 + position.y * 40.0), cos(uTime * 0.7 + position.x * 40.0)) * 0.6;
          p.xz = uPlayer.xz + mod(p.xz - uPlayer.xz, 46.0) - 23.0;
          p.y = uPlayer.y + mod(p.y, 17.0) - 0.5;
          float near = 1.0 - smoothstep(120.0, 210.0, distance(uPlayer.xz, uBlazeAt.xy));
          bool ember = fract(position.x * 7.0) < 0.3;
          float beat = 0.5 + 0.5 * sin(uTime * 6.0 + position.z * 60.0);
          float cover = near * (ember ? uFireAlive * beat : max(uAsh, uFireAlive * 0.6) * 0.75) * uBlazeAt.w;
          vec3 ash = vec3(0.34, 0.33, 0.32) * mix(1.0, 0.3, uNight);
          vColour = ember ? vec4(vec3(3.0, 0.8, 0.1) * cover, cover * 0.4) : vec4(ash * cover, cover);
          vec4 seen = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * seen;
          gl_PointSize = clamp((0.035 + position.y * 0.05) * projectionMatrix[1][1] * uHeight * 0.69 / -seen.z, 1.0, uHeight * 0.009);
          if (cover < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vColour;
        void main() { gl_FragColor = vColour; }`,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}

/** Frees one of the drawings of this file. */
export function disposeOf(drawing: Mesh | Points): void {
  drawing.removeFromParent();
  drawing.geometry.dispose();
  (drawing.material as ShaderMaterial).dispose();
}
