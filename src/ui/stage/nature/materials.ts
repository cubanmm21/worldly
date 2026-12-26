/**
 * The materials of living things. All are dressed in the shared look, and
 * add what leaves need: light that wraps around a crown and shines through
 * it, fluttering, and changes of detail that cannot be seen happening.
 *
 * Near trees dissolve into their impostors, dot by dot, around `uFull` metres
 * from the player. Leaves between the camera and the player thin out, so the
 * player is never lost behind a tree.
 *
 * Depends on: three.js, look.ts, impostors.ts.
 */
import {
  DoubleSide,
  MeshDepthMaterial,
  MeshLambertMaterial,
  type Material,
  type Texture,
} from 'three';
import { TRAIL_SPAN, type Trail } from './trail';
import { dress, type DressOptions, type Look } from '../look';
import { VIEWS, type ImpostorSet } from './impostors';

/** How far each kind of thing is drawn. Shared by all the materials here. */
export interface Ranges {
  /** Metres to which trees are real models. */
  readonly uFull: { value: number };
  /** Metres to which their impostors are drawn. */
  readonly uFar: { value: number };
  /** Metres to which bushes and logs are drawn. */
  readonly uScrub: { value: number };
  /** Metres to which grass is drawn. */
  readonly uGrass: { value: number };
}

/** A material and the one that draws its shadow. */
export interface Skin {
  readonly material: Material;
  readonly shadow: Material;
}

/** Light shining through leaves toward the camera, and wrapping round a crown. */
const LEAF_THROUGH = 0.5;
const LEAF_WRAP = 0.34;

const RANGES_GLSL = /* glsl */ `
uniform vec3 uPlayer;
uniform float uFull;
uniform float uFar;
uniform float uScrub;
uniform float uGrass;
`;

/** An even scatter of thresholds over the screen, for dissolving. */
const DOTS_GLSL = /* glsl */ `
float dots() {
  return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
}
`;

/** Keeps leaves full when seen from far away, where their gaps blur together. */
const FULLER_GLSL = /* glsl */ `
{
  vec2 texels = fwidth(vMapUv) * vec2(textureSize(map, 0));
  diffuseColor.a *= 1.0 + max(0.0, log2(max(texels.x, texels.y))) * 0.3;
}
`;

/** Fades cards seen edge-on, which would show as flat blades. */
const EDGE_ON_GLSL = /* glsl */ `
{
  vec3 flatTo = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float facing = abs(dot(flatTo, normalize(cameraPosition - vWorld)));
  diffuseColor.a *= smoothstep(0.18, 0.62, facing);
}
`;

/** Light through leaves. Uses `leafy`, from 0 to 1. */
const THROUGH_GLSL = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
  {
    vec3 toSun = directionalLights[0].direction;
    float through = pow(max(dot(normalize(vViewPosition), -toSun), 0.0), 2.0);
    float wrap = clamp(0.55 - 0.45 * dot(normal, toSun), 0.0, 1.0);
    totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * leafy * 0.3183
      * (through * ${LEAF_THROUGH.toFixed(2)} + wrap * ${LEAF_WRAP.toFixed(2)}) * vec3(1.0, 1.05, 0.78);
  }
#endif
`;

/**
 * Dresses a material whose normals were chosen by hand: they are used as they
 * are on both sides of a card, instead of being turned over on the back.
 */
function dressCards<M extends Material>(
  material: M,
  look: Look,
  options: DressOptions,
  normal = 'normalize(vNormal)',
): M {
  dress(material, look, options);
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `vec3 normal = ${normal};
      vec3 nonPerturbedNormal = normal;`,
    );
  };
  material.customProgramCacheKey = () => `${key()}|${normal}`;
  return material;
}

/** GLSL: trees and bushes in a village that burns lose their leaves, and what is left is black. Needs `leaf`. */
const SINGED_GLSL = /* glsl */ `{
  float much = scorchAt(vWorld.xz);
  if (much > 0.02) {
    float bit = lookHash(floor(vMapUv * vec2(textureSize(map, 0)) / 3.0) + 5.0);
    if (bit < much * 0.8 * leaf) discard;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.032, 0.026, 0.022) * (0.6 + bit), min(1.0, much * 1.3) * 0.88);
  }
}`;

/** Makes a lit material for cut-out cards, and its shadow material. */
function cutOut(map: Texture, vertexColors: boolean): [MeshLambertMaterial, MeshDepthMaterial] {
  const shared = { map, side: DoubleSide, alphaTest: 0.42 };
  const material = new MeshLambertMaterial({ ...shared, vertexColors });
  material.alphaToCoverage = true;
  return [material, new MeshDepthMaterial(shared)];
}

/** The skin of whole models: trees, or with `scrub` bushes, logs, and stones. */
export function modelSkin(look: Look, ranges: Ranges, map: Texture, scrub: boolean): Skin {
  const [material, depth] = cutOut(map, true);
  const uniforms = { ...ranges };
  const grow = scrub
    ? /* glsl */ `transformed *= 1.0 - smoothstep(uScrub * 0.72, uScrub, away);`
    : '';
  const flutter = /* glsl */ `
    vec3 rootAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float away = distance(rootAt.xz, uPlayer.xz);
    float leaf = step(0.25, aKind.x);
    float beat = aKind.x * 40.0 + rootAt.x * 0.7 + rootAt.z;
    transformed += normal * leaf * (sin(uTime * 2.1 + beat) + sin(uTime * 3.7 + beat * 1.7) * 0.5) * 0.045;
    ${grow}`;
  dressCards(material, look, {
    sway: 0.007,
    uniforms,
    vertexHead: `${RANGES_GLSL}
      attribute vec2 aKind;
      varying float vLeaf; varying float vMoss; varying float vFade; varying float vUpward;`,
    vertex: /* glsl */ `${flutter}
      // 1 for leaves, 0 for wood, -1 for stone.
      vLeaf = leaf - step(0.05, aKind.x) * (1.0 - leaf);
      vMoss = aKind.y;
      vUpward = normalize(mat3(instanceMatrix) * normal).y;
      vFade = ${scrub ? '0.0' : 'smoothstep(uFull * 0.86, uFull, away)'};
      vColor.rgb = color * mix(vec3(1.0), instanceColor, leaf);`,
    fragmentHead: `${DOTS_GLSL}
      varying float vLeaf; varying float vMoss; varying float vFade; varying float vUpward;`,
    paint: /* glsl */ `${FULLER_GLSL}
      if (vFade > 0.0 && dots() < vFade) discard;
      if (vLeaf > 0.5 || (vLeaf > -0.5 && vWorld.y > uPlayer.y + 2.6)) {
        // What is in the way of the player thins out.
        vec3 line = uPlayer + vec3(0.0, 1.0, 0.0) - cameraPosition;
        float along = dot(vWorld - cameraPosition, line) / dot(line, line);
        float off = length(vWorld - cameraPosition - line * along) / max(along, 0.05);
        // Whatever is close to the camera goes altogether.
        float reach = 4.8 + 40.0 * (1.0 - smoothstep(0.25, 0.6, along));
        float hides = (1.0 - smoothstep(reach * 0.55, reach, off)) * (1.0 - smoothstep(0.88, 0.96, along));
        // Whole leaves go at a time, so the edge of the gap looks like foliage.
        if (hides * 1.02 > lookHash(floor(vMapUv * vec2(textureSize(map, 0)) / 3.0))) discard;
      }
      if (vLeaf > 0.5) {
        ${EDGE_ON_GLSL}
      } else {
        // Moss settles on what faces up, in ragged pixel patches.
        vec3 cell = floor(vWorld * 14.0);
        vec2 grain = mod(cell.xz + cell.y * vec2(17.0, 31.0), 512.0);
        float ragged = lookNoise(cell.xz * 0.13 + cell.y * 0.09) * 0.75 + lookHash(grain) * 0.25;
        float mossy = smoothstep(0.42, 0.5, vUpward * vMoss * 0.7 + ragged * 0.6 - 0.36);
        vec3 moss = mix(vec3(0.055, 0.085, 0.018), vec3(0.16, 0.2, 0.05), lookHash(grain + 7.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, moss, mossy * 0.88);
      }
      float leaf = max(vLeaf, 0.0);
      ${SINGED_GLSL}`,
    glow: `float leafy = max(vLeaf, 0.0); ${THROUGH_GLSL}`,
  });
  dress(depth, look, {
    sway: 0.007,
    uniforms,
    vertexHead: `${RANGES_GLSL} attribute vec2 aKind;`,
    vertex: `${flutter} ${scrub ? '' : 'transformed *= step(away, uFull * 0.93);'}`,
  });
  return { material, shadow: depth };
}

/** The skin of impostors: cards that turn to the camera and show the nearest view. */
export function impostorSkin(look: Look, ranges: Ranges, set: ImpostorSet): Skin {
  const [material, depth] = cutOut(set.colours, false);
  const uniforms = { ...ranges, uNormals: { value: set.normals } };
  const head = `${RANGES_GLSL}
    attribute vec4 aSpot; attribute vec4 aFrame; attribute vec4 aTint;`;
  /** Places the card. In the shadow pass it is seen from the sun. */
  const place = (shadow: boolean): string => /* glsl */ `
    vec3 rootAt = (modelMatrix * vec4(aSpot.xyz, 1.0)).xyz;
    float away = distance(rootAt.xz, uPlayer.xz);
    float grown = aSpot.w * (1.0 - smoothstep(uFar * 0.84, uFar, away));
    vec3 middle = vec3(0.0, aFrame.w * grown, 0.0);
    mat3 turned = transpose(mat3(viewMatrix));
    vec3 toward = ${
      shadow ? 'turned[2]' : 'normalize(-(turned * viewMatrix[3].xyz) - rootAt - middle)'
    };
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), toward) + turned[0] * 0.001);
    vec3 upward = cross(toward, across);
    float view = floor(clamp(asin(clamp(toward.y, 0.0, 1.0)) / 1.5708 * ${VIEWS}.0, 0.0, ${VIEWS}.0 - 0.01));
    transformed = aSpot.xyz + middle + (across * position.x + upward * position.y) * aFrame.z * grown;
    vMapUv = aFrame.xy + vec2(view + 0.5 + position.x * aTint.w * 0.49, 0.5 + position.y * 0.49)
      * vec2(${set.frame[0]}, ${set.frame[1]});`;
  dressCards(
    material,
    look,
    {
      uniforms,
      vertexHead: `${head}
        varying vec4 vTint; varying vec3 vAcross; varying vec3 vUpright; varying vec3 vToward; varying float vFade;`,
      vertex: /* glsl */ `${place(false)}
        vFade = smoothstep(uFull * 0.86, uFull, away);
        if (vFade <= 0.0) transformed = aSpot.xyz;
        vTint = aTint; vAcross = across; vUpright = upward; vToward = toward;
        transformedNormal = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);`,
      fragmentHead: `${DOTS_GLSL}
        uniform sampler2D uNormals;
        varying vec4 vTint; varying vec3 vAcross; varying vec3 vUpright; varying vec3 vToward; varying float vFade;`,
      paint: /* glsl */ `${FULLER_GLSL}
        if (vFade < 1.0 && dots() >= vFade) discard;
        vec4 facing = texture2D(uNormals, vMapUv);
        float leafy = smoothstep(0.3, 0.9, facing.a);
        diffuseColor.rgb *= mix(vec3(1.0), vTint.rgb, leafy);
        vec3 bent = facing.rgb * 2.0 - 1.0;
        float leaf = leafy;
        ${SINGED_GLSL}`,
      glow: THROUGH_GLSL,
    },
    'normalize(mat3(viewMatrix) * (vAcross * bent.x * vTint.w + vUpright * bent.y + vToward * bent.z))',
  );
  dress(depth, look, {
    uniforms,
    vertexHead: head,
    // The shadow card stands behind the tree, so a tree does not darken itself.
    vertex: `${place(true)}
      transformed -= toward * aFrame.z * grown;
      if (away < uFull * 0.93) transformed = aSpot.xyz;`,
  });
  return { material, shadow: depth };
}

/** The skin of grass, flowers, ferns, and reeds. They cast no shadows. */
export function grassSkin(
  look: Look,
  ranges: Ranges,
  trail: Trail,
  map: Texture,
  columns: number,
  rows: number,
): Material {
  const [material] = cutOut(map, false);
  return dressCards(material, look, {
    uniforms: {
      ...ranges,
      uWind: look.uWind,
      uTrail: { value: trail.texture },
      uTrailAt: { value: trail.middle },
    },
    vertexHead: `${RANGES_GLSL}
      uniform sampler2D uTrail; uniform vec2 uTrailAt;
      attribute vec4 aSpot; attribute vec4 aShape; attribute vec3 aRoot; attribute vec3 aTip; attribute vec2 aSlope;
      varying vec3 vRoot; varying vec3 vTip; varying float vHigh;`,
    vertex: /* glsl */ `
      vec3 rootAt = (modelMatrix * vec4(aSpot.xyz, 1.0)).xyz;
      float away = distance(rootAt.xz, uPlayer.xz);
      // Each tuft gives up at its own distance, so the edge is never a line.
      float edge = uGrass * (0.4 + 0.6 * sqrt(aShape.w));
      float grown = 1.0 - smoothstep(edge * 0.7, edge, away);
      float c = cos(aSpot.w), s = sin(aSpot.w);
      vec3 blade = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c);
      blade *= vec3(aShape.x, aShape.y, aShape.x) * vec3(0.4 + 0.6 * grown, grown, 0.4 + 0.6 * grown);
      // Gusts cross the grass in long waves.
      vec2 wind = normalize(uWind);
      float front = dot(rootAt.xz, wind);
      float side = dot(rootAt.xz, vec2(-wind.y, wind.x));
      float gust = sin(front * 0.22 - uTime * 1.7 + sin(side * 0.11 + uTime * 0.2) * 1.6) * 0.5 + 0.5;
      gust = gust * gust;
      float shiver = sin(uTime * 5.0 + aShape.w * 40.0) * 0.12;
      float bend = blade.y * (0.1 + gust * 0.42 + shiver * (0.4 + gust));
      blade.xz += uWind * bend;
      blade.y -= bend * bend * 0.4;
      // It bends away from feet, and a trail stays behind them for a while.
      vec2 off = abs(rootAt.xz - uTrailAt);
      if (max(off.x, off.y) < ${(TRAIL_SPAN / 2 - 0.5).toFixed(1)}) {
        vec3 trodden = textureLod(uTrail, rootAt.xz / ${TRAIL_SPAN.toFixed(1)}, 0.0).rgb;
        vec2 push = (trodden.rg * 255.0 - 128.0) / 127.0;
        float press = min(1.0, length(push));
        blade.xz += push * blade.y * 1.1;
        blade.y *= 1.0 - press * 0.5 - trodden.b * 0.22;
      }
      transformed = aSpot.xyz + blade;
      vHigh = position.y;
      vRoot = aRoot;
      // Far tufts take on the ground's own colour, so the meadow has no visible end.
      vTip = mix(aRoot * 1.12, aTip * (1.0 + gust * 0.22 * position.y), 1.0 - smoothstep(0.3, 0.85, away / uGrass));
      vMapUv = vec2((mod(aShape.z, ${columns}.0) + 0.5 + (uv.x - 0.5) * 0.96) / ${columns}.0,
        (floor(aShape.z / ${columns}.0) + 0.02 + uv.y * 0.96) / ${rows}.0);
      // Lit like the ground it stands on.
      transformedNormal = mat3(viewMatrix) * normalize(vec3(aSlope.x, 1.0, aSlope.y));
      vNormal = transformedNormal;`,
    fragmentHead: 'varying vec3 vRoot; varying vec3 vTip; varying float vHigh;',
    paint: /* glsl */ `${FULLER_GLSL}
      {
        // Grey pixels take the colour of the ground; coloured ones, such as petals, keep their own.
        float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float least = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float own = smoothstep(0.12, 0.26, (most - least) / max(most, 0.02));
        vec3 grown = mix(vRoot, vTip, smoothstep(0.0, 0.75, vHigh)) * mix(1.0, most * 1.5, smoothstep(0.0, 0.45, vHigh));
        diffuseColor.rgb = mix(grown, diffuseColor.rgb, own);
        float much = scorchAt(vWorld.xz);
        if (much > 0.3 + 0.5 * lookHash(floor(vWorld.xz * 3.0))) discard;
        diffuseColor.rgb = scorched(diffuseColor.rgb, vWorld, much);
      }`,
    glow: `float leafy = 0.25 * vHigh; ${THROUGH_GLSL}`,
  });
}
