/**
 * Relief and shine for figures. Painters may say how high, how metallic, and
 * how rough each pixel is (`Touch` in paint.ts). Here that becomes a second
 * picture beside the coloured one, and the shader code that reads it: light
 * falls on every link, stitch, and rivet as if it were really there, and metal
 * mirrors a simple sky.
 *
 * In the picture, red and green are how a pixel leans across and up, blue is
 * how metallic it is, and alpha how rough. Rough 0 stands for "nothing here".
 *
 * Depends on: three.js, content/model.ts, pixels.ts, paint.ts, sculpt.ts
 * (types), work.ts.
 */
import type { DataTexture } from 'three';
import { STEEPEST } from '../../../content/model';
import { Painting } from '../pixels';
import type { Work } from '../work';
import type { Dab, Touch } from './paint';
import type { Packed, Patch } from './sculpt';

/** How many pixels are worked out before pausing: about a millisecond's worth. */
const STEP = 1000;
/** How rough cloth and skin are, and polished metal. */
const ROUGH = { cloth: 0.94, metal: 0.36 } as const;

/**
 * How metallic painted metal is, which has its gleams painted in. Metal with a
 * shine of its own goes up to 1, and only that mirrors the sky.
 */
const PAINTED = 0.4;

/** Stands in for the picture of a figure that has no relief anywhere. */
export const NO_RELIEF: DataTexture = (() => {
  const nothing = new Painting(1, 1);
  nothing.set(0, 0, [128, 128, 0], 0);
  return nothing.toTexture(true);
})();

/** How each pixel of a patch leans, from how high its neighbours stand. */
function leansOf(touches: readonly Touch[], { width, height }: Patch, x: number, y: number) {
  const own = touches[y * width + x];
  if (own?.lean) return own.lean;
  const high = (px: number, py: number): number => {
    const cx = Math.max(0, Math.min(width - 1, px));
    const cy = Math.max(0, Math.min(height - 1, py));
    return touches[cy * width + cx]?.high ?? 0;
  };
  return [(high(x + 1, y) - high(x - 1, y)) / 2, (high(x, y + 1) - high(x, y - 1)) / 2] as const;
}

/** Paints the relief of every patch in its place; null if there is none at all. */
export function* paintRelief(
  { places, width, height }: Packed,
  gutter: number,
): Work<DataTexture | null> {
  if (![...places.keys()].some(({ painter }) => painter.touch)) return null;
  const painting = new Painting(width, height);
  const byte = (lean: number): number =>
    128 + Math.round(Math.max(-1, Math.min(1, lean / STEEPEST)) * 127);
  for (const [patch, place] of places) {
    const { painter, finish, width: w, height: h } = patch;
    const metal = finish.metal ?? 0;
    const touches: Touch[] = [];
    const rows = Math.max(1, Math.round(STEP / w));
    if (painter.touch) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const at: Dab = { x, y, w, h, u: (x + 0.5) / w, v: (y + 0.5) / h };
          touches.push(painter.touch(at));
        }
        if ((y + 1) % rows === 0) yield;
      }
    }
    for (let py = -gutter; py < h + gutter; py++) {
      for (let px = -gutter; px < w + gutter; px++) {
        const x = Math.max(0, Math.min(w - 1, px));
        const y = Math.max(0, Math.min(h - 1, py));
        const touch = touches[y * w + x];
        const [across, up] = touch ? leansOf(touches, patch, x, y) : [0, 0];
        const shiny = touch?.metal ?? metal * PAINTED;
        const rough = touch?.rough ?? ROUGH.cloth + (ROUGH.metal - ROUGH.cloth) * metal;
        painting.set(
          place.x + px,
          place.y + py,
          [byte(across), byte(up), Math.round(shiny * 255)],
          Math.max(1, Math.round(rough * 255)),
        );
      }
      if ((py + gutter + 1) % rows === 0) yield;
    }
    yield;
  }
  return painting.toTexture(true);
}

/** Shader code that reads the relief: `readRelief`, `lean`, and `mirrored`. */
export const RELIEF_GLSL = /* glsl */ `
uniform sampler2D uRelief;

/** How a pixel leans (xy), how metallic it is (z), and how rough (w). */
vec4 readRelief(vec2 uv, float metal) {
  vec4 raw = texture2D(uRelief, uv);
  if (raw.a == 0.0) return vec4(0.0, 0.0, metal * ${PAINTED.toFixed(1)}, mix(${ROUGH.cloth.toFixed(2)}, ${ROUGH.metal.toFixed(2)}, metal));
  return vec4((raw.xy * 255.0 - 128.0) / 127.0 * ${STEEPEST.toFixed(1)}, raw.zw);
}

/** Turns a normal by how a pixel leans along the picture's own directions. */
vec3 lean(vec3 normal, vec2 by, vec2 uv, float facing) {
  if (by == vec2(0.0)) return normal;
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec2 ux = dFdx(uv);
  vec2 uy = dFdy(uv);
  vec3 sideX = cross(py, normal);
  vec3 sideY = cross(normal, px);
  vec3 across = sideX * ux.x + sideY * uy.x;
  vec3 up = sideX * ux.y + sideY * uy.y;
  float size = max(dot(across, across), dot(up, up));
  if (size == 0.0) return normal;
  return normalize(normal - (across * by.x + up * by.y) * facing * inversesqrt(size));
}

/** What metal mirrors: dark ground, a bright line where the sky begins, and a paler sky above. */
vec3 mirrored(vec3 normal, vec4 touch) {
  float shine = smoothstep(${PAINTED.toFixed(1)}, 1.0, touch.z - 0.02) * (1.0 - touch.w);
  if (shine <= 0.0) return vec3(0.0);
  vec3 back = reflect(-normalize(vViewPosition), normal);
  float height = dot((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, back);
  float blur = 0.08 + touch.w * 0.5;
  vec3 ground = vec3(0.10, 0.085, 0.07);
  vec3 sky = mix(uHaze * 1.25, vec3(0.42, 0.52, 0.66), smoothstep(0.05, 0.9, height));
  return mix(ground, sky, smoothstep(-blur, blur, height)) * shine;
}
`;
