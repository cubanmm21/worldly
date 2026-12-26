/**
 * How the map is painted: the parchment, the known land in ink and thin
 * washes of colour, and the pictures and lines that lie on it.
 *
 * Signs for woods and mountains are not things in the world. For each point of
 * the screen the shader looks at the few squares around it, asks the survey
 * what the land there is, and draws that sign. They stay the same size on the
 * screen: zooming blends from one grid of squares into the next.
 *
 * Depends on: three.js, look.ts (noise and the fog of war), sheet.ts, survey.ts.
 */
import { CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor } from 'three';
import { LAND_HEIGHT, LAND_WIDTH } from '../../../core/land';
import { LOOK_GLSL } from '../look';
import { SHEET } from './sheet';
import { BUSY, DOT, SHORE, SURVEY_COLUMNS, SURVEY_ROWS } from './survey';

/** A pair of numbers as GLSL. */
const vec = (x: number, y: number): string => `vec2(${x.toFixed(1)}, ${y.toFixed(1)})`;

const GROUND = /* glsl */ `
varying vec3 vWorld;
void main() { vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

/** How well a spot is known, from 0 to 1. The edge is torn, like a wash of colour that ran dry. */
const KNOWN = /* glsl */ `
float known(vec2 p) {
  vec2 rough = vec2(lookNoise(p * 0.021), lookNoise(p * 0.021 + 60.0)) - 0.5;
  float seen = texture2D(uSeen, (p + rough * 34.0) / ${vec(LAND_WIDTH, LAND_HEIGHT)}).r;
  // The outermost sea is never drawn to its end: the mapmaker's knowledge just runs out.
  vec2 edge = min(p, ${vec(LAND_WIDTH, LAND_HEIGHT)} - p);
  float within = smoothstep(40.0, 420.0, min(edge.x, edge.y) + (lookNoise(p * 0.004) - 0.5) * 320.0);
  return smoothstep(0.42, 0.78, seen + (lookNoise(p * 0.09) - 0.5) * 0.2) * within * uShroud;
}`;

/** The parchment, and everything the party knows of the land. */
export const PAPER = {
  vertexShader: GROUND,
  fragmentShader: /* glsl */ `
precision highp sampler2D;
varying vec3 vWorld;
uniform sampler2D uSurvey; uniform sampler2D uSigns; uniform vec2 uHalf; uniform float uScale; uniform float uFine;
${LOOK_GLSL}
${KNOWN}
const vec3 INK = vec3(0.19, 0.125, 0.08);

/** Noise that looks the same however far the map is zoomed. */
float even(vec2 p, float size) {
  float level = log2(uScale * size), low = floor(level), part = level - low;
  return mix(lookNoise(p / exp2(low)), lookNoise(p / exp2(low + 1.0) + 17.0), part);
}
vec4 dot4(vec2 p) { return texelFetch(uSurvey, clamp(ivec2(p / ${DOT.toFixed(1)}), ivec2(0), ivec2(${SURVEY_COLUMNS - 1}, ${SURVEY_ROWS - 1})), 0); }

/** The colour washed over each kind of land: plains, forest, hills, mountains, marsh, steppe. */
vec3 wash(float kind) {
  if (kind < 0.5) return vec3(0.955, 0.965, 0.83);
  if (kind < 1.5) return vec3(0.80, 0.88, 0.73);
  if (kind < 2.5) return vec3(0.945, 0.90, 0.78);
  if (kind < 3.5) return vec3(0.875, 0.83, 0.79);
  if (kind < 4.5) return vec3(0.77, 0.88, 0.85);
  return vec3(0.985, 0.91, 0.74);
}

/** Lays the signs of one grid over a colour. */
vec3 signs(vec3 under, vec2 p, float grid, float strength) {
  vec2 cell = floor(p / grid);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = cell + vec2(float(i), float(j));
    float luck = lookHash(id + 0.5), other = lookHash(id + 31.5);
    vec2 middle = (id + 0.5 + (vec2(lookHash(id + 7.5), lookHash(id + 19.5)) - 0.5) * 0.5) * grid;
    if (middle.x < 0.0 || middle.y < 0.0 || middle.x > ${LAND_WIDTH.toFixed(1)} || middle.y > ${LAND_HEIGHT.toFixed(1)}) continue;
    vec4 there = dot4(middle);
    if (there.a < 0.5) continue;
    float shore = there.r * 2.0 - 1.0, kind = floor(there.b * 255.0 + 0.5), sign = -1.0, size = 1.5;
    if (shore < -0.9) { if (luck < 0.3) sign = other < 0.5 ? 14.0 : 15.0; }
    else if (shore > 0.12 && kind < ${BUSY.toFixed(1)}) {
      if (kind < 0.5) { if (luck < 0.26) sign = other < 0.5 ? 12.0 : 13.0; else if (luck < 0.33) sign = 9.0; }
      else if (kind < 1.5) { if (luck < 0.93) { bool pine = lookNoise(middle * 0.0016) + there.g * 0.5 > 0.52; sign = pine ? (other < 0.6 ? 5.0 : 6.0) : (other < 0.6 ? 8.0 : 9.0); size = 1.62; } }
      else if (kind < 2.5) { if (luck < 0.62) sign = other < 0.5 ? 3.0 : 4.0; else if (luck < 0.78) sign = 6.0; }
      else if (kind < 3.5) { if (luck < 0.9) { sign = floor(other * 2.99); size = 1.8; } }
      else if (kind < 4.5) { if (luck < 0.55) sign = other < 0.5 ? 10.0 : 11.0; }
      else if (luck < 0.3) sign = other < 0.6 ? 12.0 : 13.0;
    }
    if (sign < -0.5) continue;
    size *= grid * (0.88 + 0.24 * other);
    vec2 at = (p - middle) / size + vec2(0.5, 0.62);
    if (min(at.x, at.y) < 0.02 || max(at.x, at.y) > 0.98) continue;
    vec2 place = (vec2(mod(sign, 8.0), floor(sign / 8.0)) + at) / vec2(8.0, 4.0);
    vec4 c = textureLod(uSigns, place, max(0.0, log2(256.0 * uScale * uFine / size))) * strength * smoothstep(0.55, 0.8, known(middle));
    under = c.rgb + under * (1.0 - c.a);
  }
  return under;
}

void main() {
  vec2 p = vWorld.xz, from = p - ${vec(SHEET.x + SHEET.width / 2, SHEET.z + SHEET.height / 2)};
  vec2 past = abs(from) - uHalf;
  float inside = -max(past.x, past.y);
  // The edge of the skin is uneven and a little torn.
  float torn = inside - 46.0 + (lookNoise(p * 0.006) - 0.5) * 62.0 + (lookNoise(p * 0.027) - 0.5) * 24.0 + (lookNoise(p * 0.11) - 0.5) * 8.0;

  // Old skin: mottled, stained, darker toward the edges, and once folded.
  float fibre = even(p, 3.0) * 0.5 + even(p.yx + 91.0, 9.0) * 0.3 + even(p, 1.4) * 0.2;
  float blot = lookNoise(p * 0.0011) * 0.6 + lookNoise(p * 0.0043 + 5.0) * 0.4;
  vec3 paper = mix(vec3(0.86, 0.76, 0.56), vec3(0.955, 0.885, 0.72), smoothstep(0.12, 0.78, blot * 0.6 + fibre * 0.4));
  paper *= 0.955 + 0.075 * fibre;
  paper *= mix(vec3(0.70, 0.55, 0.36), vec3(1.0), smoothstep(-30.0, 780.0, torn + (blot - 0.5) * 300.0));
  vec2 fold = abs(vec2(mod(from.x + uHalf.x * 0.5, uHalf.x) - uHalf.x * 0.5, mod(from.y, uHalf.y * 2.0 / 3.0 * 2.0) - uHalf.y * 2.0 / 3.0)) + (lookNoise(p * 0.02) - 0.5) * 7.0;
  float crease = min(fold.x, fold.y); paper *= 1.0 - 0.1 * smoothstep(max(9.0, uScale * 1.6), 0.0, crease) - 0.045 * smoothstep(120.0, 0.0, crease);

  float k = known(p);
  vec3 colour = paper;
  if (k > 0.004) {
    // The pen shakes a little, so nothing is drawn with a ruler.
    vec2 q = p + (vec2(even(p, 26.0), even(p + 400.0, 26.0)) - 0.5) * uScale * 5.0;
    vec2 at = q / ${vec(LAND_WIDTH, LAND_HEIGHT)}, dots = ${vec(1 / 1, 1)} * ${DOT.toFixed(1)} / ${vec(LAND_WIDTH, LAND_HEIGHT)};
    vec4 here = textureLod(uSurvey, at, 0.0);
    float shore = (here.r * 2.0 - 1.0) * ${SHORE.toFixed(1)};
    vec2 reach = max(dots * 0.5, uScale * 0.7 / ${vec(LAND_WIDTH, LAND_HEIGHT)});
    vec2 slope = vec2(textureLod(uSurvey, at + vec2(reach.x, 0.0), 0.0).r - textureLod(uSurvey, at - vec2(reach.x, 0.0), 0.0).r,
                      textureLod(uSurvey, at + vec2(0.0, reach.y), 0.0).r - textureLod(uSurvey, at - vec2(0.0, reach.y), 0.0).r) * ${SHORE.toFixed(1)} / (reach * ${vec(LAND_WIDTH, LAND_HEIGHT)});
    // Pixels to the shore.
    float away = shore / max(length(slope) * uScale, 1e-4);
    vec3 drawn;
    if (shore < 0.0) {
      vec3 sea = mix(vec3(0.63, 0.78, 0.84), vec3(0.78, 0.87, 0.90), smoothstep(0.0, -7.5, shore));
      drawn = paper * sea * (1.0 + 0.05 * (even(p, 40.0) - 0.5));
      // Fine lines lie along the coast, fainter farther out.
      float ring = abs(fract(-shore * 0.62) - 0.5) * 2.0, wide = 0.62 / max(length(slope) * uScale, 1e-3);
      drawn = mix(drawn, INK, smoothstep(1.0 - min(0.8, 1.5 / wide), 1.0, ring) * 0.42 * smoothstep(-6.4, -0.6, shore) * smoothstep(1.6, 4.0, wide));
    } else {
      // Washes of colour that meet unevenly, and pool darker at their edges.
      vec2 w = q + (vec2(lookNoise(p * 0.013), lookNoise(p * 0.013 + 80.0)) - 0.5) * 90.0;
      vec4 a = dot4(w); vec3 tone = wash(mod(floor(a.b * 255.0 + 0.5), ${BUSY.toFixed(1)}));
      if (a.a < 0.5) tone = wash(mod(floor(dot4(q).b * 255.0 + 0.5), ${BUSY.toFixed(1)}));
      drawn = paper * mix(vec3(1.0), tone, 0.86) * (0.97 + 0.07 * even(p, 60.0));
      // Hills are shaded from the upper left.
      vec2 far = max(dots * 1.6, uScale * 2.0 / ${vec(LAND_WIDTH, LAND_HEIGHT)});
      float rise = textureLod(uSurvey, at + far, 0.0).g - textureLod(uSurvey, at - far, 0.0).g;
      drawn *= 1.0 - clamp(-rise * 2.3, -0.10, 0.24);
      drawn = mix(drawn, paper * vec3(0.72, 0.78, 0.72), 0.35 * smoothstep(1.0, 0.0, shore));
    }
    drawn = mix(drawn, INK, 0.88 * smoothstep(1.35, 0.45, abs(away)) * step(0.02, length(slope)));

    float level = log2(uScale * 46.0), low = floor(level), part = smoothstep(0.455, 0.545, level - low);
    if (part < 1.0) drawn = signs(drawn, p, exp2(low + 0.45), 1.0 - part);
    if (part > 0.0) drawn = signs(drawn, p, exp2(low + 1.45), part);
    colour = mix(paper, drawn, k);
    colour *= 1.0 - 0.11 * k * (1.0 - k) * 4.0;
  }

  // A mapmaker's border, ruled and checked.
  float rule = inside - 150.0, line = max(5.0, uScale * 0.9), soft2 = uScale * 0.8;
  float ruled = max(smoothstep(line + soft2, line, abs(rule)), smoothstep(line * 0.6 + soft2, line * 0.6, abs(rule - 62.0)));
  float run = past.x > past.y ? from.y : from.x;
  ruled = max(ruled, step(0.0, rule) * step(rule, 62.0) * step(0.5, fract(run / 500.0)) * 0.8);
  colour = mix(colour, INK, ruled * (0.62 + 0.3 * fibre));

  // The table it lies on.
  float plank = floor(p.y / 640.0); vec2 g = vec2(p.x * 0.0012 + lookHash(vec2(plank, 3.0)) * 9.0, p.y * 0.02);
  vec3 wood = mix(vec3(0.075, 0.05, 0.036), vec3(0.15, 0.10, 0.068), lookNoise(g * vec2(3.0, 1.0)) * 0.6 + lookNoise(g * vec2(11.0, 4.0)) * 0.4);
  wood *= 0.45 + 0.55 * smoothstep(0.0, 14.0, abs(fract(p.y / 640.0) - 0.5) * 640.0 * -1.0 + 320.0);
  wood *= 1.0 - 0.72 * smoothstep(-420.0, 0.0, torn);
  float edge = clamp(torn / max(uScale, 1.0) + 0.5, 0.0, 1.0);
  colour = mix(wood, colour * mix(0.72, 1.0, smoothstep(0.0, 26.0, torn)), edge);
  gl_FragColor = vec4(colour, 1.0);
}`,
};

/** How things in ink lie over the paper: their colours already hold their strength. */
export const INK = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  side: DoubleSide,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

/** The beasts. They fade where the party gets to know the land. */
export const BEAST = {
  vertexShader: /* glsl */ `
attribute vec4 aCorner; varying vec2 vPlace; varying vec3 vWorld;
void main() {
  vPlace = (vec2(mod(aCorner.w, 4.0), floor(aCorner.w / 4.0)) + 0.5 + aCorner.xy * vec2(sign(aCorner.z), 1.0) * 0.498 * vec2(sign(aCorner.z), 1.0)) / vec2(4.0, 2.0);
  vWorld = position + vec3(aCorner.x * aCorner.z, 0.0, aCorner.y * abs(aCorner.z)) * 0.5 * vec3(1.0, 1.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`,
  fragmentShader: /* glsl */ `
varying vec2 vPlace; varying vec3 vWorld; uniform sampler2D uSheet;
${LOOK_GLSL}
${KNOWN}
void main() {
  vec4 c = texture2D(uSheet, vPlace);
  // Under the ink the paper shows, so its body is only hinted at.
  float dark = 1.0 - smoothstep(0.25, 0.85, c.r / max(c.a, 0.01));
  float strength = c.a * mix(0.3, 0.86, dark) * (1.0 - known(vWorld.xz));
  gl_FragColor = vec4(c.rgb / max(c.a, 0.01) * strength, strength);
}`,
};

/** The signs for settlements, which keep their size on the screen. */
export const SIGN = {
  vertexShader: /* glsl */ `
attribute vec4 aCorner; attribute float aShown; uniform float uScale; uniform vec2 uSize; varying vec2 vPlace;
void main() {
  vPlace = (vec2(mod(aCorner.w, 8.0), floor(aCorner.w / 8.0)) + 0.5 + aCorner.xy * 0.49) / vec2(8.0, 4.0);
  vec3 at = position + vec3(aCorner.x, 0.0, aCorner.y - 0.2) * aCorner.z * 0.5 * uScale * aShown * (aCorner.w < 16.5 ? uSize.x : uSize.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`,
  fragmentShader: /* glsl */ `
varying vec2 vPlace; uniform sampler2D uSheet;
void main() { gl_FragColor = texture2D(uSheet, vPlace); }`,
};

/** Roads: solid, or dashed for tracks. */
export const ROAD_LINE = {
  vertexShader: /* glsl */ `
attribute vec4 aSide; uniform float uScale; varying vec3 vWorld; varying vec3 vLine;
void main() {
  float half2 = abs(aSide.w) > 1.5 ? 1.3 : 1.7;
  vWorld = position + vec3(aSide.x, 0.0, aSide.y) * uScale * half2;
  vLine = vec3(aSide.z / uScale, sign(aSide.w) * half2, half2);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`,
  fragmentShader: /* glsl */ `
varying vec3 vWorld; varying vec3 vLine;
${LOOK_GLSL}
${KNOWN}
void main() {
  float strength = smoothstep(vLine.z, vLine.z - 0.9, abs(vLine.y)) * 0.8 * known(vWorld.xz);
  if (vLine.z < 1.5) strength *= smoothstep(0.0, 0.1, fract(vLine.x / 11.0)) * smoothstep(0.68, 0.58, fract(vLine.x / 11.0));
  gl_FragColor = vec4(vec3(0.42, 0.17, 0.09) * strength, strength);
}`,
};
