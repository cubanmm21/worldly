/**
 * The two materials every town is made of: one for solid shapes and one for
 * thin things seen from both sides. They read the skins, add light and shade
 * to each texture pixel, make windows glow at night, and move cloth and crops
 * in the wind. They also leave things out: the roof and the near walls of the
 * building the hero is in (`OPENED`), and crops where their other shape stands
 * in for them (`CROPS_NEAR`), and whatever a fire has taken (blaze/fire.ts).
 *
 * Every corner carries its part (`PARTS`) and the number of its building in
 * `aSkin.z` and `aSkin.w`, so one building can be changed without touching the
 * model.
 *
 * Depends on: three.js, look.ts, skins.ts, mason.ts (the attributes it
 * writes), blaze/fire.ts, indoors.ts (where walls are cut), core/interior.ts.
 */
import { DoubleSide, FrontSide, MeshStandardMaterial, Vector2, Vector4 } from 'three';
import { WALL } from '../../../core/interior';
import { BURN_GLSL, BURN_VERTEX, BURN_VERTEX_HEAD } from '../blaze/fire';
import { dress, type DressOptions, type Look } from '../look';
import { CUT, LOW_CUT, PARTITION_CUT } from './indoors';
import { PARTS } from './mason';
import { SKIN_PIXELS, skinLayer, skinTexture } from './skins';

const VERTEX_HEAD = /* glsl */ `
attribute vec2 aSkinUv;
attribute vec4 aTint;
attribute vec4 aSkin;
varying vec2 vSkinUv;
varying vec4 vTint;
flat varying float vLayer;
flat varying vec2 vPart;
${BURN_VERTEX_HEAD}`;

const VERTEX = /* glsl */ `
vSkinUv = aSkinUv;
vTint = aTint;
vLayer = aSkin.x;
vPart = aSkin.zw;
${BURN_VERTEX}
if (aSkin.y > 0.0) {
  vec4 root = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    root = instanceMatrix * root;
  #endif
  vec3 stands = (modelMatrix * root).xyz;
  float gust = sin(uTime * 1.4 + stands.x * 0.35 + stands.z * 0.21) * 0.6
             + sin(uTime * 3.1 + stands.x * 0.9 - stands.z * 0.7 + stands.y) * 0.4;
  transformed.xz += uWind * (gust * 0.6 + 0.3) * aSkin.y / 255.0;
}`;

const FRAGMENT_HEAD = /* glsl */ `
uniform highp sampler2DArray uSkins;
varying vec2 vSkinUv;
varying vec4 vTint;
flat varying float vLayer;
flat varying vec2 vPart;
uniform vec4 uOpenAt;
uniform vec4 uOpenSize;
uniform vec2 uOpenWay;
uniform float uCropsNear;

/** Leaves out the roof of the building the hero is in, and the walls in front of the camera. */
void lookInside(vec3 eye) {
  if (uOpenAt.w < 0.5 || abs(vPart.y - uOpenAt.w) > 0.5) return;
  vec2 from = vWorld.xz - uOpenAt.xz;
  if (dot(from, from) > 1600.0) return;
  if (abs(vPart.x - ${PARTS.roof}.0) < 0.5) discard;
  float up = vWorld.y - uOpenAt.y;
  if (up > ${CUT.toFixed(2)}) discard;
  if (abs(vPart.x - ${PARTS.partition}.0) < 0.5) {
    if (up > ${PARTITION_CUT.toFixed(2)}) discard;
    return;
  }
  // Right and forward, as on the building's map.
  vec2 right = vec2(-uOpenWay.y, uOpenWay.x);
  vec2 at = vec2(dot(from, right), dot(from, uOpenWay));
  vec2 look = eye.xz - uOpenAt.xz;
  vec2 seen = vec2(dot(look, right), dot(look, uOpenWay));
  vec2 within = uOpenSize.xy - ${(WALL + 0.12).toFixed(2)};
  // Only walls the camera is well outside of are cut: the others show the room.
  bool cut = (at.x > within.x && seen.x > uOpenSize.x * 0.35) || (at.x < -within.x && seen.x < -uOpenSize.x * 0.35)
          || (at.y > within.y && seen.y > uOpenSize.y * 0.35) || (at.y < -within.y && seen.y < -uOpenSize.y * 0.35);
  if (cut && up > ${LOW_CUT.toFixed(2)}) discard;
}

bool isCrop() { return vPart.x > ${PARTS.farCrop}.0 - 0.5 && vPart.x < ${PARTS.nearCrop}.0 + 0.5; }

/** Lets crops up close and crops from afar take turns, pixel by pixel. */
void changeCrops() {
  if (!isCrop()) return;
  float far = smoothstep(uCropsNear * 0.72, uCropsNear, length(vViewPosition));
  float dots = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  bool isFar = vPart.x < ${PARTS.farCrop}.0 + 0.5;
  if (isFar ? dots >= far : dots < far) discard;
}
${BURN_GLSL}`;

/** Colour: the skin, times its tint, a little uneven from place to place. */
const PAINT = /* glsl */ `
lookInside(cameraPosition);
changeCrops();
faces = (vec4(vNormal, 0.0) * viewMatrix).xyz;
burnDown(max(step(abs(vLayer - ${skinLayer('planks').toFixed(1)}), 0.5),
  max(step(abs(vLayer - ${skinLayer('painted').toFixed(1)}), 0.5), step(abs(vLayer - ${skinLayer('iron').toFixed(1)}), 0.5))));
vec3 skinAt = vec3(vSkinUv, floor(vLayer + 0.5));
vec4 texel = texture(uSkins, skinAt);
float weather = lookNoise(vWorld.xz * 0.45 + vWorld.y * 0.6) * 0.6
              + lookNoise(vWorld.xz * 1.7 - vWorld.y * 1.3) * 0.4;
vec3 tint = pow(vTint.rgb, vec3(2.2));
if (abs(vLayer - ${skinLayer('banners').toFixed(1)}) < 0.5) {
  // Only the cloth of a banner is dyed; its picture keeps its own colours.
  float inked = max(texel.r, max(texel.g, texel.b)) - min(texel.r, min(texel.g, texel.b));
  tint = mix(tint, vec3(1.0), smoothstep(0.1, 0.25, inked + step(texel.g, 0.3)));
}
vec3 worn = texel.rgb * tint * (0.84 + 0.3 * weather);
// Skin and tint multiply, which deepens colours; this brings them back to painted earth tones.
diffuseColor.rgb = mix(vec3(dot(worn, vec3(0.3, 0.55, 0.15))), worn, 0.84) * 1.22;
if (charred > 0.0) {
  vec3 coal = vec3(0.022, 0.019, 0.018) * (0.55 + 1.3 * texel.a);
  diffuseColor.rgb = mix(diffuseColor.rgb, coal + diffuseColor.rgb * 0.05, charred);
}
// Fences, hay, crops, and whatever else stood about. Joined to the \`if\` above with an
// \`else\`, this crashes the shader compiler of Direct3D, and all graphics with it.
if (charred <= 0.0 && vPart.y < 0.5) {
  float much = scorchAt(vWorld.xz);
  if (isCrop() && vPart.x > ${PARTS.nearCrop}.0 - 0.5 && much > 0.25 + 0.5 * lookHash(floor(vWorld.xz * 5.0))) discard;
  // Awnings and flags go before the wood that holds them.
  bool cloth = abs(vLayer - ${skinLayer('cloth').toFixed(1)}) < 0.5 || abs(vLayer - ${skinLayer('banners').toFixed(1)}) < 0.5;
  if (cloth && lookNoise(floor(faceOf(vWorld) * 7.0) * 0.11 + 3.0) < much * 1.9) discard;
  if (vPart.x < ${PARTS.ruin}.0 - 0.5) diffuseColor.rgb = scorched(diffuseColor.rgb, vWorld, much * 0.9);
}
// Whoever looks into a fire at night sees what is right before their eyes as black.
if (uFireAlive > 0.0) diffuseColor.rgb *= mix(1.0, 0.16, uFireAlive * uNight * (1.0 - smoothstep(5.0, 14.0, distance(vWorld, cameraPosition))) * step(vPart.y, 0.5) * smoothstep(120.0, 170.0, distance(vWorld.xz, uFireMiddle.xy)));`;

/** Relief from the skin's alpha, then light from glass and fire. */
const GLOW = /* glsl */ `
if (vTint.a > 0.01 && vBurnt.w > 0.5) {
  // Nobody lights a lamp any more. Behind the windows of a burning house there is fire.
  float glass = smoothstep(0.3, 0.9, texel.a) * step(0.5, vPart.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), smoothstep(0.05, 0.3, vBurnt.x) * glass);
  float licks = lookNoise(vWorld.xz * 1.7 + vec2(vWorld.y * 1.4 - uTime * 3.4, uTime));
  totalEmissiveRadiance += mix(vec3(1.0, 0.16, 0.012), vec3(2.3, 0.95, 0.16), smoothstep(0.25, 0.8, licks)) * glass * vBurnt.y * uFireAlive * (0.2 + licks);
} else if (vTint.a > 0.01) {
  roughnessFactor = 0.32;
  float flicker = 0.9 + 0.1 * sin(uTime * 9.0 + vWorld.x * 3.0) * sin(uTime * 5.3 + vWorld.z * 2.0);
  bool always = vTint.a > 0.95;
  vec3 light = mix(vec3(1.0, 0.40, 0.09), vec3(1.0, 0.60, 0.24), fract(vTint.a * 7.3));
  if (always) light = texel.rgb * tint * 1.6;
  if (abs(vLayer - ${skinLayer('stained').toFixed(1)}) < 0.5) light = texel.rgb * 2.2;
  float strength = always ? 1.5 * flicker * (1.0 - 0.96 * smoothstep(0.1, 0.3, scorchAt(vWorld.xz))) : uNight * vTint.a * 2.1;
  totalEmissiveRadiance += light * strength * smoothstep(0.3, 0.9, texel.a);
} else {
  float right = texture(uSkins, skinAt + vec3(${(1 / SKIN_PIXELS).toFixed(6)}, 0.0, 0.0)).a;
  float above = texture(uSkins, skinAt + vec3(0.0, ${(1 / SKIN_PIXELS).toFixed(6)}, 0.0)).a;
  vec2 fall = vec2(texel.a - right, texel.a - above);
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec2 ux = dFdx(vSkinUv), uy = dFdy(vSkinUv);
  float way = sign(ux.x * uy.y - uy.x * ux.y);
  vec3 along = (px * uy.y - py * ux.y) * way;
  vec3 up = (py * ux.x - px * uy.x) * way;
  normal = normalize(normal + (normalize(along + 1e-9) * fall.x + normalize(up + 1e-9) * fall.y) * 0.8);
  // Rooms have a roof that casts its shadow, but light finds its way in all the same.
  if (uOpenAt.w > 0.5 && (abs(vPart.x - ${PARTS.room}.0) < 0.5 || abs(vPart.x - ${PARTS.partition}.0) < 0.5)) {
    totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.46, 0.42, 0.36), vec3(0.2, 0.14, 0.08), uNight);
  }
  // A sliver of a face can have no direction at all, which would leave a black dot.
  if (!(dot(normal, normal) > 0.5)) normal = vec3(0.0, 0.0, 1.0);
  // Blades catch the light as the whole field does, not each by itself.
  if (isCrop()) normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.75));
}
if (emberEdge > 0.0 || charred > 0.2) {
  // Wood goes on glowing in its cracks, more where the fire is eating.
  float alive = lookNoise(vWorld.xz * 0.8 + vec2(uTime * 0.35, vWorld.y * 0.9 - uTime * 0.5));
  float crack = smoothstep(0.7, 0.94, lookNoise(floor(faceOf(vWorld) * 15.0) * 0.37));
  // From afar the single cracks would only flicker, so they become one even glow.
  float near = 1.0 - smoothstep(0.03, 0.12, length(fwidth(vWorld)));
  // They gather where it still eats, and wood holds them longer than daub.
  float wood = abs(vPart.x - ${PARTS.wall}.0) < 0.5 ? 0.35 : 1.0;
  crack = mix(0.04, crack, near) * wood * smoothstep(0.42, 0.75, lookNoise(faceOf(vWorld) * 0.55 + 31.0));
  float hot = max(emberEdge * mix(0.5, 1.5, near), crack * charred * 0.7) * vBurnt.y * (0.35 + alive);
  totalEmissiveRadiance += vec3(1.9, 0.26, 0.02) * hot;
}`;

/** How the shadows of a burning town are drawn: what has burnt away throws none. */
export const BURN_SHADOW: DressOptions = {
  vertexHead: `attribute vec4 aSkin; flat varying vec2 vPart; ${BURN_VERTEX_HEAD}`,
  vertex: `vPart = aSkin.zw; ${BURN_VERTEX}`,
  fragmentHead: `flat varying vec2 vPart; ${BURN_GLSL}`,
  cut: 'burnDown(0.0);',
};

/** The building that is cut open, if any: where its middle and floor are, and its number (0 is none). */
export const OPENED = {
  uOpenAt: { value: new Vector4() },
  /** Half its width and half its depth. */
  uOpenSize: { value: new Vector4() },
  /** The way its front faces. */
  uOpenWay: { value: new Vector2(0, 1) },
};
/** How far from the camera crops are planted for real, in metres. 0 shows only their far shape. */
export const CROPS_NEAR = { value: 0 };

/** The materials of all towns under one look: for closed shapes, and for what is seen from both sides. */
export interface TownMaterials {
  readonly solid: MeshStandardMaterial;
  readonly thin: MeshStandardMaterial;
}

const MADE = new WeakMap<Look, TownMaterials>();

/**
 * Gives the materials of towns. They are shared and kept for as long as the
 * look is: if the last town took them along, the next would have to wait for
 * its shaders to be compiled again.
 */
export function townMaterials(look: Look): TownMaterials {
  let made = MADE.get(look);
  if (!made) {
    made = { solid: townMaterial(look, false), thin: townMaterial(look, true) };
    MADE.set(look, made);
  }
  return made;
}

/** The material of a town's shapes. `thin` is for what is seen from both sides. */
function townMaterial(look: Look, thin: boolean): MeshStandardMaterial {
  return dress(
    new MeshStandardMaterial({ roughness: 0.93, side: thin ? DoubleSide : FrontSide }),
    look,
    {
      vertexHead: VERTEX_HEAD,
      vertex: VERTEX,
      fragmentHead: FRAGMENT_HEAD,
      paint: PAINT,
      glow: GLOW,
      uniforms: { uSkins: { value: skinTexture() }, ...OPENED, uCropsNear: CROPS_NEAR },
    },
  );
}
