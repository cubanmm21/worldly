/**
 * Holes in a town: whatever stands on certain rectangles of ground is not
 * drawn. A settlement is one model, which takes a moment to build anew; so
 * what was moved or taken away is hidden like this until that is done.
 *
 * Depends on: three.js, look.ts, town/surface.ts (the materials of towns).
 */
import { Vector4, type Material } from 'three';
import type { Box } from '../../../core/townPlan';
import type { Look } from '../../stage/look';
import { townMaterials } from '../../stage/town/surface';

/** The most rectangles at once. With more, the rest stays until the town is built. */
const MOST = 48;
/** Roofs and the like reach this far past the ground a thing covers, in metres. */
const EAVES = 0.75;

const HEAD = /* glsl */ `
uniform int uHoleCount;
uniform vec4 uHoles[${MOST}];
uniform vec4 uHoleWays[${MOST}];`;
const CUT = /* glsl */ `
for (int i = 0; i < uHoleCount; i++) {
  vec2 off = vWorld.xz - uHoles[i].xy;
  vec2 way = uHoleWays[i].xy;
  if (abs(dot(off, way)) < uHoles[i].w && abs(dot(off, vec2(-way.y, way.x))) < uHoles[i].z) discard;
}`;

/** Holes in the towns of one look. */
export class Holes {
  readonly #count = { value: 0 };
  readonly #places = { value: Array.from({ length: MOST }, () => new Vector4()) };
  readonly #ways = { value: Array.from({ length: MOST }, () => new Vector4()) };

  /** Prepares the materials of the towns. Must come before anything is drawn with them. */
  constructor(look: Look) {
    const { solid, thin } = townMaterials(look);
    for (const material of [solid, thin]) this.#prepare(material);
  }

  /** Hides what stands on these rectangles, and shows everything else again. */
  set(boxes: readonly Box[]): void {
    const shown = boxes.slice(0, MOST);
    this.#count.value = shown.length;
    shown.forEach(({ x, z, width, depth, faceX, faceZ }, i) => {
      this.#places.value[i]?.set(x, z, width / 2 + EAVES, depth / 2 + EAVES);
      this.#ways.value[i]?.set(faceX, faceZ, 0, 0);
    });
  }

  #prepare(material: Material): void {
    const compile = material.onBeforeCompile.bind(material);
    const key = material.customProgramCacheKey.bind(material);
    material.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer);
      Object.assign(shader.uniforms, {
        uHoleCount: this.#count,
        uHoles: this.#places,
        uHoleWays: this.#ways,
      });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <color_fragment>', `${CUT}\n#include <color_fragment>`);
    };
    material.customProgramCacheKey = () => `${key()}|holes`;
  }
}
