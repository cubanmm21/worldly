/**
 * Small moving things in the air: chimney smoke, fireflies, and drifting
 * pollen. Each is a cloud of little squares moved entirely by the graphics
 * card from the time, so nothing is kept track of here.
 *
 * Depends on: three.js, look.ts, random.ts.
 */
import { FIRE } from './blaze/fire';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  NormalBlending,
  Points,
  ShaderMaterial,
  type Vector3,
} from 'three';
import { LOOK_GLSL, type Look } from './look';
import { hash } from './random';

/** Puffs of smoke above each chimney. */
const PUFFS = 14;
/** Motes in the air around the player. */
const MOTES = 170;

/** Points that take three random numbers each. */
function cloud(
  places: readonly (readonly [number, number, number])[],
  material: ShaderMaterial,
): Points {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places.flat()), 3));
  const random = new Float32Array(places.length * 3).map((_, i) => hash(i, 77));
  geometry.setAttribute('aRandom', new BufferAttribute(random, 3));
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

const SMOKE = new WeakMap<Look, ShaderMaterial>();

/** The material of all smoke under one look, kept as long as the look is. */
function smokeMaterial(look: Look): ShaderMaterial {
  const known = SMOKE.get(look);
  if (known) return known;
  const made = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    uniforms: { ...look, ...FIRE },
    vertexShader: /* glsl */ `
        attribute vec3 aRandom;
        uniform float uTime; uniform float uHeight; uniform vec2 uWind;
        varying float vAge; varying vec3 vWorld; varying float vNear;
        void main() {
          vAge = fract(uTime * 0.085 + aRandom.x);
          vec3 p = position;
          p.y += vAge * 7.5;
          p.xz += uWind * vAge * vAge * 6.0 + (aRandom.yz - 0.5) * vAge * 2.2;
          vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
          vec4 seen = viewMatrix * vec4(vWorld, 1.0);
          // Smoke right before the camera would hide everything.
          vNear = smoothstep(9.0, 24.0, -seen.z);
          gl_Position = projectionMatrix * seen;
          gl_PointSize = (0.32 + vAge * 1.15) * projectionMatrix[1][1] * uHeight * 0.69 / -seen.z;
        }`,
    fragmentShader: /* glsl */ `
        varying float vAge; varying vec3 vWorld; varying float vNear;
        ${LOOK_GLSL}
        void main() {
          vec2 p = floor((gl_PointCoord - 0.5) * 9.0) / 9.0;
          if (length(p) > 0.46) discard;
          float fade = smoothstep(0.0, 0.12, vAge) * (1.0 - vAge) * 0.42 * vNear;
          vec3 colour = mix(vec3(0.62, 0.6, 0.57), vec3(0.16, 0.18, 0.27), uNight);
          gl_FragColor = vec4(applyLook(colour * (0.85 - p.y * 0.4), vWorld, cameraPosition), fade);
        }`,
  });
  SMOKE.set(look, made);
  return made;
}

/** Smoke rising from some spots, given in metres from the parent's origin. */
export function buildSmoke(chimneys: readonly Vector3[], look: Look): Points {
  const places = chimneys.flatMap((c) =>
    Array.from({ length: PUFFS }, () => [c.x, c.y, c.z] as const),
  );
  return cloud(places, smokeMaterial(look));
}

/** Pollen that catches the light by day, and fireflies by night, around the player. */
export function buildMotes(look: Look): Points {
  const places = Array.from(
    { length: MOTES },
    (_, i) => [hash(i, 1) * 44, hash(i, 2) * 5, hash(i, 3) * 44] as const,
  );
  return cloud(
    places,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { ...look, ...FIRE },
      vertexShader: /* glsl */ `
        attribute vec3 aRandom;
        uniform float uTime; uniform float uHeight; uniform float uNight; uniform vec3 uPlayer; uniform vec2 uWind;
        uniform float uCaveOpen; uniform vec4 uBlazeAt; uniform float uFireAlive; uniform float uAsh;
        varying float vLight;
        void main() {
          vec3 p = position;
          p.xz += uWind * uTime * 0.35 * (0.5 + aRandom.x);
          p += vec3(sin(uTime * 0.7 + aRandom.x * 40.0), sin(uTime * 0.5 + aRandom.y * 40.0), cos(uTime * 0.6 + aRandom.z * 40.0)) * 0.7;
          // The cloud wraps around the player, so it never runs out.
          p.xz = uPlayer.xz + mod(p.xz - uPlayer.xz, 44.0) - 22.0;
          p.y += uPlayer.y + 0.2;
          float blink = smoothstep(0.35, 1.0, sin(uTime * (1.0 + aRandom.y) + aRandom.z * 50.0));
          vLight = mix(0.16, blink * step(aRandom.x, 0.42), uNight);
          // Neither is found in a cave.
          vLight *= 1.0 - uCaveOpen;
          // Nor near a great fire, nor where one was.
          vLight *= 1.0 - max(uFireAlive, uAsh) * step(distance(uPlayer.xz, uBlazeAt.xy), uBlazeAt.z * 1.4);
          vec4 seen = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * seen;
          gl_PointSize = mix(0.035, 0.085, uNight) * projectionMatrix[1][1] * uHeight * 0.69 / -seen.z;
        }`,
      fragmentShader: /* glsl */ `
        varying float vLight;
        uniform float uNight;
        void main() {
          vec3 colour = mix(vec3(1.0, 0.86, 0.6), vec3(0.85, 1.6, 0.35) * 1.7, uNight);
          gl_FragColor = vec4(colour, vLight);
        }`,
    }),
  );
}
