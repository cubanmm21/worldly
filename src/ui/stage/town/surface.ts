/**
 * The two materials every town is made of: one for solid shapes and one for
 * thin things seen from both sides. They read the skins, add light and shade
 * to each texture pixel, make windows glow at night, and move cloth and crops
 * in the wind.
 *
 * Depends on: three.js, look.ts, skins.ts, mason.ts (the attributes it writes).
 */
import { DoubleSide, FrontSide, MeshStandardMaterial } from 'three';
import { dress, type Look } from '../look';
import { SKIN_PIXELS, skinLayer, skinTexture } from './skins';

const VERTEX_HEAD = /* glsl */ `
attribute vec2 aSkinUv;
attribute vec4 aTint;
attribute vec4 aSkin;
varying vec2 vSkinUv;
varying vec4 vTint;
flat varying float vLayer;`;

const VERTEX = /* glsl */ `
vSkinUv = aSkinUv;
vTint = aTint;
vLayer = aSkin.x;
if (aSkin.y > 0.0) {
  vec3 stands = (modelMatrix * vec4(transformed, 1.0)).xyz;
  float gust = sin(uTime * 1.4 + stands.x * 0.35 + stands.z * 0.21) * 0.6
             + sin(uTime * 3.1 + stands.x * 0.9 - stands.z * 0.7 + stands.y) * 0.4;
  transformed.xz += uWind * (gust * 0.6 + 0.3) * aSkin.y / 255.0;
}`;

const FRAGMENT_HEAD = /* glsl */ `
uniform highp sampler2DArray uSkins;
varying vec2 vSkinUv;
varying vec4 vTint;
flat varying float vLayer;`;

/** Colour: the skin, times its tint, a little uneven from place to place. */
const PAINT = /* glsl */ `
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
diffuseColor.rgb = mix(vec3(dot(worn, vec3(0.3, 0.55, 0.15))), worn, 0.84) * 1.22;`;

/** Relief from the skin's alpha, then light from glass and fire. */
const GLOW = /* glsl */ `
if (vTint.a > 0.01) {
  roughnessFactor = 0.32;
  float flicker = 0.9 + 0.1 * sin(uTime * 9.0 + vWorld.x * 3.0) * sin(uTime * 5.3 + vWorld.z * 2.0);
  bool always = vTint.a > 0.95;
  vec3 light = mix(vec3(1.0, 0.40, 0.09), vec3(1.0, 0.60, 0.24), fract(vTint.a * 7.3));
  if (always) light = texel.rgb * tint * 1.6;
  if (abs(vLayer - ${skinLayer('stained').toFixed(1)}) < 0.5) light = texel.rgb * 2.2;
  float strength = always ? 1.5 * flicker : uNight * vTint.a * 2.1;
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
  // A sliver of a face can have no direction at all, which would leave a black dot.
  if (!(dot(normal, normal) > 0.5)) normal = vec3(0.0, 0.0, 1.0);
}`;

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
      uniforms: { uSkins: { value: skinTexture() } },
    },
  );
}
