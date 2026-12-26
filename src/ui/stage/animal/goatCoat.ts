/**
 * Whose coat it is: the colours and patterns of goats, and the material that
 * draws a whole herd at once. The shape and its picture are the same for all
 * of them. Each goat has one row in a small picture of numbers, which holds
 * where its bones are, its two colours, and its pattern; the shader bends the
 * shape and dyes the coat by it.
 *
 * Chosen over a skinned mesh for each goat, as dogs have, because a pen holds
 * thirty-one of them, and every mesh is drawn twice, once for its shadow.
 *
 * Depends on: three.js, look.ts, figure/relief.ts, random.ts.
 */
import {
  Color,
  DataTexture,
  DoubleSide,
  FloatType,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NearestFilter,
  RGBAFormat,
} from 'three';
import { NO_RELIEF, RELIEF_GLSL } from '../figure/relief';
import { dress, type Look } from '../look';

/** How the second colour lies on the first. */
const PATTERNS = ['plain', 'pied', 'points', 'saddle'] as const;
type Pattern = (typeof PATTERNS)[number];

/** One kind of coat. */
export interface GoatCoat {
  readonly main: string;
  readonly second: string;
  readonly pattern: Pattern;
  /** How much of it the second colour covers, 0 to 1. */
  readonly cover: number;
}

/** The coats there are. Old village breeds: whites and creams, browns with dark points, greys, and pied ones. */
export const GOAT_COATS: readonly GoatCoat[] = [
  { main: '#e9e0cc', second: '#cdbb98', pattern: 'pied', cover: 0.3 },
  { main: '#9a6a42', second: '#2e2522', pattern: 'points', cover: 0.9 },
  { main: '#e6dcc6', second: '#7c5133', pattern: 'pied', cover: 0.46 },
  { main: '#4a3d37', second: '#d9cdb6', pattern: 'pied', cover: 0.34 },
  { main: '#b98e5e', second: '#e8dcc2', pattern: 'points', cover: 0.75 },
  { main: '#8d857a', second: '#3a3432', pattern: 'points', cover: 0.7 },
  { main: '#ddd2bb', second: '#4b3a30', pattern: 'saddle', cover: 0.5 },
  { main: '#c9a877', second: '#8a5f3c', pattern: 'plain', cover: 0 },
  { main: '#5d4030', second: '#e4d8c0', pattern: 'saddle', cover: 0.5 },
];

/** Numbers of a row after its bones: the first colour, the second, the pattern, and the two ends of its rope. */
const EXTRA = 5;
/** Pixels of the coat's pattern in a metre. */
const PATTERN_PIXELS = 105;

/** The numbers of a herd: one row for each goat. */
export class GoatRows {
  readonly texture: DataTexture;
  readonly #data: Float32Array;
  readonly #wide: number;
  readonly #bones: number;

  constructor(bones: number, goats: number) {
    this.#bones = bones;
    this.#wide = bones * 3 + EXTRA;
    this.#data = new Float32Array(this.#wide * goats * 4);
    this.texture = new DataTexture(this.#data, this.#wide, goats, RGBAFormat, FloatType);
    this.texture.magFilter = this.texture.minFilter = NearestFilter;
  }

  /** Where the numbers of a bone begin. They are the upper three rows of a matrix. */
  boneAt(goat: number, bone: number): number {
    return (goat * this.#wide + bone * 3) * 4;
  }

  /** The numbers themselves. Call `changed` after writing any. */
  get numbers(): Float32Array {
    return this.#data;
  }

  /** Gives a goat its coat. `seed` makes its patches its own. */
  dye(goat: number, coat: GoatCoat, seed: number): void {
    const at = this.boneAt(goat, this.#bones);
    const [main, second] = [new Color(coat.main), new Color(coat.second)];
    this.#data.set([main.r, main.g, main.b, seed], at);
    this.#data.set([second.r, second.g, second.b, coat.cover], at + 4);
    this.#data.set([PATTERNS.indexOf(coat.pattern), 0, 0, 0], at + 8);
  }

  /** Where the rope of a goat runs in its own space: from the peg to the collar, and how high the ground is at each. */
  tie(goat: number, peg: ArrayLike<number>, collar: ArrayLike<number>): void {
    const at = this.boneAt(goat, this.#bones) + 12;
    for (let i = 0; i < 4; i++) {
      this.#data[at + i] = peg[i] ?? 0;
      this.#data[at + 4 + i] = collar[i] ?? 0;
    }
  }

  changed(): void {
    this.texture.needsUpdate = true;
  }
}

/** Reads the numbers of the goat that is being drawn. */
const ROW_GLSL = /* glsl */ `
attribute float aGoat;
uniform highp sampler2D uGoats;
vec4 goatNumber(int at) { return texelFetch(uGoats, ivec2(at, int(aGoat + 0.5)), 0); }`;

/** Bends a point by the bones of the goat that is being drawn. */
const BONES_GLSL = /* glsl */ `
${ROW_GLSL}
attribute vec4 skinIndex;
attribute vec4 skinWeight;
mat4 goatBone(float bone) {
  int at = int(bone + 0.5) * 3;
  return transpose(mat4(goatNumber(at), goatNumber(at + 1), goatNumber(at + 2), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 goatBend() {
  mat4 bend = goatBone(skinIndex.x) * skinWeight.x;
  if (skinWeight.y > 0.0) bend += goatBone(skinIndex.y) * skinWeight.y;
  if (skinWeight.z > 0.0) bend += goatBone(skinIndex.z) * skinWeight.z;
  if (skinWeight.w > 0.0) bend += goatBone(skinIndex.w) * skinWeight.w;
  return bend;
}`;

/** The coat: a grey pixel takes the goat's colours, and any other keeps its own. */
const COAT_GLSL = /* glsl */ `
varying vec2 vFinish;
varying vec3 vRest;
flat varying vec4 vMain;
flat varying vec4 vSecond;
flat varying float vPattern;
${RELIEF_GLSL}
float goatNoise(vec3 p) {
  float low = floor(p.z);
  float t = fract(p.z);
  t = t * t * (3.0 - 2.0 * t);
  return mix(lookNoise(p.xy + low * 17.3), lookNoise(p.xy + (low + 1.0) * 17.3), t);
}
vec3 goatCoat(vec3 grey) {
  if (max(grey.r, max(grey.g, grey.b)) - min(grey.r, min(grey.g, grey.b)) > 0.004) return grey;
  vec3 at = (floor(vRest * ${PATTERN_PIXELS.toFixed(1)}) + 0.5) / ${PATTERN_PIXELS.toFixed(1)};
  float rough = goatNoise(at * 42.0 + vMain.w * 31.0) - 0.5;
  float share = 0.0;
  if (vPattern < 0.5) share = 0.0;
  else if (vPattern < 1.5) {
    float patches = goatNoise(at * vec3(5.5, 6.5, 6.5) + vMain.w * 73.0) + rough * 0.12;
    share = step(1.0 - vSecond.w * 0.95, patches * 0.86 + 0.07);
  } else if (vPattern < 2.5) {
    // Dark or pale points: the lower legs, a line along the back, the face, and the belly.
    float edge = rough * 0.05;
    float legs = step(at.y + edge, 0.33 * vSecond.w + 0.03);
    float back = step(abs(at.x) + edge * 0.5, 0.017) * step(0.6, at.y) * step(at.z, 0.4);
    float cheek = step(0.44, at.z) * step(abs(abs(at.x) - 0.031) + edge * 0.3, 0.0105) * step(0.7, at.y);
    float belly = step(at.y + edge, 0.41) * step(0.33, at.y);
    share = max(max(legs, back), max(cheek, belly * step(0.8, vSecond.w)));
  } else {
    // One half of another colour than the other, with a wandering seam.
    share = step(vSecond.w * 0.2 - 0.02 + rough * 0.07 + sin(at.y * 11.0 + vMain.w * 9.0) * 0.035, at.z);
  }
  return grey * mix(vMain.rgb, vSecond.rgb, share) * 1.3;
}`;

/** The materials of a herd: for its near and its far shape alike, and for its shadow. */
export interface GoatMaterials {
  readonly coat: MeshStandardMaterial;
  readonly shadow: MeshDepthMaterial;
  readonly rope: MeshStandardMaterial;
}

/** How far the middle of a rope hangs below the line between its ends, in metres, if the ground does not hold it. */
const SAG = 0.42;

/** Makes the materials that draw the goats of these rows. All herds share one compiled program. */
export function goatMaterials(
  look: Look,
  rows: DataTexture,
  picture: DataTexture,
  relief: DataTexture | null,
  bones: number,
): GoatMaterials {
  const uniforms = { uGoats: { value: rows }, uRelief: { value: relief ?? NO_RELIEF } };
  const coat = dress(
    new MeshStandardMaterial({ map: picture, roughness: 1, side: DoubleSide, alphaTest: 0.5 }),
    look,
    {
      neverHides: true,
      uniforms,
      vertexHead: `${BONES_GLSL}
        attribute vec2 aFinish;
        varying vec2 vFinish;
        varying vec3 vRest;
        flat varying vec4 vMain;
        flat varying vec4 vSecond;
        flat varying float vPattern;`,
      vertex: /* glsl */ `
        vFinish = aFinish;
        vRest = position;
        vMain = goatNumber(${bones * 3});
        vSecond = goatNumber(${bones * 3 + 1});
        vPattern = goatNumber(${bones * 3 + 2}).x;
        {
          mat4 bend = goatBend();
          transformed = (bend * vec4(position, 1.0)).xyz;
          transformedNormal = normalMatrix * (mat3(instanceMatrix) * (mat3(bend) * normal));
          vNormal = normalize(transformedNormal);
        }`,
      fragmentHead: COAT_GLSL,
      paint: 'diffuseColor.rgb = goatCoat(diffuseColor.rgb);',
      normals:
        'vec4 touch = readRelief(vMapUv, vFinish.x);\nnormal = lean(normal, touch.xy, vMapUv, faceDirection);',
      glow: /* glsl */ `
        roughnessFactor = touch.w;
        metalnessFactor = touch.z;
        {
          float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          float above = 0.35 + 0.65 * clamp(dot((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, normal), 0.0, 1.0);
          totalEmissiveRadiance += uHaze * (diffuseColor.rgb + 0.04) * edge * above * mix(0.42, 0.2, uNight);
        }`,
    },
  );
  const shadow = new MeshDepthMaterial({ side: DoubleSide });
  shadow.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${BONES_GLSL}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed = (goatBend() * vec4(position, 1.0)).xyz;',
      );
  };
  shadow.customProgramCacheKey = () => 'goat-shadow';
  const rope = dress(new MeshStandardMaterial({ color: '#a58d62', roughness: 1 }), look, {
    neverHides: true,
    uniforms,
    vertexHead: `${ROW_GLSL}\nvarying float vAlongRope;`,
    // The shape is a thin straight tube of length 1; here it is laid from the peg to the collar.
    vertex: /* glsl */ `{
      vec4 from = goatNumber(${bones * 3 + 3});
      vec4 to = goatNumber(${bones * 3 + 4});
      float t = position.z;
      vec3 middle = mix(from.xyz, to.xyz, t);
      float ground = mix(from.w, to.w, t) + 0.012;
      middle.y = max(ground, middle.y - ${SAG.toFixed(2)} * 4.0 * t * (1.0 - t));
      middle.x += sin(t * 9.0 + aGoat) * 0.03 * t * (1.0 - t) * 4.0;
      vec2 way = normalize(to.xz - from.xz + 1e-5);
      transformed = middle + vec3(way.y, 0.0, -way.x) * position.x + vec3(0.0, position.y, 0.0);
      vAlongRope = t * distance(from.xz, to.xz);
    }`,
    fragmentHead: 'varying float vAlongRope;',
    paint: 'diffuseColor.rgb *= 0.72 + 0.4 * step(0.5, fract(vAlongRope * 26.0));',
  });
  return { coat, shadow, rope };
}
