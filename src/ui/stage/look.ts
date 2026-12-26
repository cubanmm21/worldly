/**
 * The look: what every surface in the 3D world has in common. `dress` adds it
 * to a three.js material: haze in the distance, fog of war, muted colours
 * where the player is not looking, wind for things that sway, and the light of a
 * great fire (blaze/fire.ts).
 *
 * All dressed materials share one set of values (`Look`), so the sky, the
 * fog, and the wind change everywhere at once.
 *
 * Depends on: three.js, core/fog.ts and core/land.ts (sizes), blaze/fire.ts.
 */
import {
  Color,
  DataTexture,
  LinearFilter,
  RedFormat,
  ShaderChunk,
  Vector2,
  Vector3,
  Vector4,
  type Material,
} from 'three';
import { FOG_COLUMNS, FOG_ROWS, isSeen, SIGHT } from '../../core/fog';
import { LAND_HEIGHT, LAND_WIDTH } from '../../core/land';
import { FIRE, FIRE_GLSL } from './blaze/fire';

/** Values shared by every dressed material. Change `.value`; it applies at once. */
export interface Look {
  /** Seconds since the stage opened. */
  readonly uTime: { value: number };
  /** The height of the drawn picture in pixels, for things sized in pixels. */
  readonly uHeight: { value: number };
  /** Where the player stands. */
  readonly uPlayer: { value: Vector3 };
  /** Which squares have been seen: 1 seen, 0 not, with soft edges. */
  readonly uSeen: { value: DataTexture };
  /** 1 while looking at land far from the hero: only its bare shape is seen, in grey. */
  readonly uAway: { value: number };
  /** 0 by day, 1 at night. Windows and lamps glow by it. */
  readonly uNight: { value: number };
  /** The colour far things fade into, and how thick the haze is per metre. */
  readonly uHaze: { value: Color };
  readonly uHazeDensity: { value: number };
  /** How dim and misty it is under the trees where the hero is, from 0 to 1. */
  readonly uGloom: { value: number };
  /** The colour of land nobody has seen. */
  readonly uMist: { value: Color };
  /** The direction and strength of the wind. */
  readonly uWind: { value: Vector2 };
  /** 1 to open a gap in things that stand between the camera and the player, 2 for a narrow one before each of `uFaces`. */
  readonly uReveal: { value: number };
  /** The faces of the two who talk. */
  readonly uFaces: { value: readonly [Vector3, Vector3] };
  /**
   * The nearest cave, seen from above: how high it is cut open, how dark it is
   * there, and how high its roof is, for each spot (caveView.ts).
   */
  readonly uCave: { value: DataTexture };
  /** Its corner (x, z), one over the length of its side, and the height its numbers count from. */
  readonly uCaveBox: { value: Vector4 };
  /** How far it is open around the hero, from 0 to 1. */
  readonly uCaveOpen: { value: number };
  /** 1 to use fog of war; 0 shows everything (the gallery). */
  readonly uShroud: { value: number };
}

/** Creates the shared values, for a world nobody has seen any of. */
export function createLook(): Look {
  const seen = new DataTexture(
    new Uint8Array(FOG_COLUMNS * FOG_ROWS),
    FOG_COLUMNS,
    FOG_ROWS,
    RedFormat,
  );
  seen.magFilter = LinearFilter;
  seen.minFilter = LinearFilter;
  seen.unpackAlignment = 1;
  seen.needsUpdate = true;
  return {
    uTime: { value: 0 },
    uHeight: { value: 900 },
    uPlayer: { value: new Vector3() },
    uSeen: { value: seen },
    uAway: { value: 0 },
    uNight: { value: 0 },
    uHaze: { value: new Color('#c9cdbf') },
    uHazeDensity: { value: 0.0016 },
    uGloom: { value: 0 },
    uMist: { value: new Color('#d9cba6') },
    uWind: { value: new Vector2(0.8, 0.45) },
    uReveal: { value: 0 },
    uFaces: { value: [new Vector3(), new Vector3()] },
    uShroud: { value: 1 },
    uCave: { value: new DataTexture(new Uint8Array(4), 1, 1) },
    uCaveBox: { value: new Vector4() },
    uCaveOpen: { value: 0 },
  };
}

/** Copies the explored squares from the game state into the look. */
export function showExplored(look: Look, explored: readonly number[]): void {
  const { image } = look.uSeen.value;
  const data = image.data as Uint8Array;
  for (let row = 0; row < FOG_ROWS; row++) {
    for (let column = 0; column < FOG_COLUMNS; column++) {
      data[row * FOG_COLUMNS + column] = isSeen(explored, column, row) ? 255 : 0;
    }
  }
  look.uSeen.value.needsUpdate = true;
}

/**
 * GLSL for caves. `caveAt` gives how high the ground is cut (above the sea),
 * how dark it is, and how high the roof is; `caveOpening` how far the cave is
 * open at a spot, which is only around the hero and toward the camera.
 */
export const CAVE_GLSL = /* glsl */ `
uniform sampler2D uCave;
uniform vec4 uCaveBox;
uniform float uCaveOpen;
vec3 caveAt(vec2 at) {
  vec2 uv = (at - uCaveBox.xy) * uCaveBox.z;
  if (uCaveBox.z <= 0.0 || min(uv.x, uv.y) < 0.0 || max(uv.x, uv.y) > 1.0) return vec3(9999.0, 0.0, 9999.0);
  vec4 found = texture2D(uCave, uv);
  return vec3(found.r + uCaveBox.w, found.g, found.b + uCaveBox.w);
}
float caveOpening(vec2 at, vec2 hero) {
  // Around the way from the hero to the camera too, or the hill it hangs over would be in the picture.
  vec2 way = cameraPosition.xz - hero;
  float along = clamp(dot(at - hero, way) / max(dot(way, way), 0.01), 0.0, 1.0);
  return uCaveOpen * (1.0 - smoothstep(20.0, 27.0, distance(at, hero + way * along)));
}
/** How high the hill before an open cave may reach without standing in the picture. */
float hillCut(vec2 at, vec3 hero) {
  float along = dot(at - hero.xz, normalize(cameraPosition.xz - hero.xz + vec2(0.0001)));
  return along < 4.0 ? 9999.0 : hero.y + 2.0 + 0.1 * along;
}
`;

/** GLSL shared by every dressed material: values and helper functions. */
export const LOOK_GLSL = /* glsl */ `
uniform float uTime;
uniform vec3 uPlayer;
uniform sampler2D uSeen;
uniform float uAway;
uniform float uNight;
uniform vec3 uHaze;
uniform float uHazeDensity;
uniform float uGloom;
uniform vec3 uMist;
uniform float uShroud;
uniform float uReveal;
uniform vec3 uFaces[2];
${CAVE_GLSL}
/** How dark the roof of a cave keeps this pixel, from 0 to 1. Set before it is painted. */
float underRoof = 0.0;
/** Whether it is rock above a cave, which the lamps below do not reach. */
bool overRoof = false;

float lookHash(vec2 p) {
  // Far from the world's corner, large numbers would lose their fine digits.
  p = mod(p, 977.0);
  p = fract(p * vec2(0.12334, 0.45621) * 7.3);
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float lookNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(lookHash(i), lookHash(i + vec2(1.0, 0.0)), u.x),
             mix(lookHash(i + vec2(0.0, 1.0)), lookHash(i + vec2(1.0, 1.0)), u.x), u.y);
}

${FIRE_GLSL}
/** Opens a dotted gap around the line from the camera to the player. */
void reveal(vec3 world, vec3 eye) {
  if (uReveal < 0.5) return;
  if (uReveal > 1.5) {
    // The camera of a conversation stands where no wall is in the way. Only leaves, signs,
    // and the like can be, and only just before a face do they open.
    for (int i = 0; i < 2; i++) {
      vec3 sight = uFaces[i] - eye;
      float reach = length(sight);
      float at = dot(world - eye, sight / reach);
      if (at > reach - 0.7) continue;
      float beside = length(world - eye - sight / reach * at) - 0.22 * at / reach;
      float dot2 = fract(dot(floor(gl_FragCoord.xy / 2.0), vec2(0.5, 0.25))) + 0.12;
      if (beside < dot2 * 0.12) discard;
    }
    return;
  }
  vec3 line = uPlayer + vec3(0.0, 1.0, 0.0) - eye;
  float far = length(line);
  line /= far;
  float along = dot(world - eye, line);
  // What grows on a hill goes with it when it is cut off over an open cave.
  if (uCaveOpen > 0.5 && world.y > hillCut(world.xz, uPlayer) && caveOpening(world.xz, uPlayer.xz) > 0.5) discard;
  // Tables and low walls hide no more than feet.
  if (along > far - 1.6 || world.y < uPlayer.y + 0.9) return;
  // A cone and not a tube: as wide on the screen wherever the wall is. Near the camera a tube
  // would take away half the picture.
  float aside = length(world - eye - line * along) * far / max(along, 0.5) - 1.15;
  float dots = fract(dot(floor(gl_FragCoord.xy / 2.0), vec2(0.5, 0.25))) + 0.12;
  if (aside < dots * 0.9) discard;
}

/** Haze, then fog of war, on a finished colour. */
vec3 applyLook(vec3 colour, vec3 world, vec3 eye) {
  float away = distance(world, eye);
  float haze = 1.0 - exp(-away * uHazeDensity);
  if (uAway > 0.5) {
    // Nobody is there to see it: the bare shape of the land, under a drifting gloom.
    float light = dot(colour, vec3(0.3, 0.55, 0.15));
    float gloom = lookNoise(world.xz * 0.011 + uTime * 0.02) * 0.6 + lookNoise(world.xz * 0.034 - uTime * 0.015) * 0.4;
    vec3 bare = vec3(0.95, 0.97, 1.0) * light * (1.05 + 0.2 * gloom);
    vec3 dark = vec3(0.17, 0.18, 0.19) * (0.8 + 0.4 * gloom);
    // What nobody has explored cannot be made out at all.
    vec2 rough = vec2(lookNoise(world.xz * 0.02 + uTime * 0.03), lookNoise(world.xz * 0.02 + 40.0)) - 0.5;
    float seen = texture2D(uSeen, (world.xz + rough * 60.0) / vec2(${LAND_WIDTH.toFixed(1)}, ${LAND_HEIGHT.toFixed(1)})).r;
    return mix(dark, bare, smoothstep(0.35, 0.95, seen) * (1.0 - haze * 0.92));
  }
  colour = mix(colour, uHaze, haze * 0.92);
  if (uGloom > 0.0) {
    // Mist lies between the trunks. It leaves the hero room, drifts, and thins out toward the crowns.
    float off = max(0.0, distance(world.xz, uPlayer.xz) - 9.0);
    float drift = 0.55 + 0.75 * lookNoise(world.xz * 0.055 + vec2(uTime * 0.05, uTime * 0.03));
    float low = 1.0 - smoothstep(0.0, 11.0, world.y - uPlayer.y);
    float mist = uGloom * (1.0 - exp(-off * 0.02)) * drift * (0.25 + 0.75 * low);
    colour = mix(colour, uHaze, min(0.85, mist));
  }
  if (uShroud > 0.5) {
    vec2 at = world.xz / vec2(${LAND_WIDTH.toFixed(1)}, ${LAND_HEIGHT.toFixed(1)});
    // The edge of the known world wavers and drifts a little.
    vec2 drift = vec2(lookNoise(world.xz * 0.031 + uTime * 0.05),
                      lookNoise(world.xz * 0.031 + 40.0 - uTime * 0.04)) - 0.5;
    float seen = texture2D(uSeen, at + drift * 0.0035).r;
    seen = smoothstep(0.32, 0.72, seen + (lookNoise(world.xz * 0.12) - 0.5) * 0.16);
    // Out of sight, the world is as it is remembered: muted and dim.
    float gone = smoothstep(${(SIGHT * 0.95).toFixed(1)}, ${(SIGHT * 1.5).toFixed(1)}, distance(world.xz, uPlayer.xz));
    // A great fire is seen as it is, from however far.
    gone *= 1.0 - 0.92 * clamp(uFireBox.w, 0.0, 1.0);
    float grey = dot(colour, vec3(0.3, 0.55, 0.15));
    colour = mix(colour, mix(vec3(grey), colour, 0.52) * 0.86 + uMist * 0.05, gone * 0.85);
    float cloud = lookNoise(world.xz * 0.02 + uTime * 0.03) * 0.6 + lookNoise(world.xz * 0.006) * 0.4;
    vec3 mist = uMist * (0.9 + 0.16 * cloud);
    colour = mix(mist, colour, seen);
  }
  return colour;
}
`;

/**
 * The most light that a lamp throws on anything. Without a limit, the wall it
 * hangs on is burnt white, and the glow then spreads that over the picture.
 * Away from the lamp, where its light is weak, this changes next to nothing.
 */
const LAMP_LIMIT = 7;

/** The little light there always is in a cave, so that nobody is lost in the black. */
const GLIMMER = 'vec3(0.10, 0.12, 0.17)';

/**
 * The lights of a material, skipping lamps that are out. Their number never
 * changes, because every material would have to be compiled again; this way
 * the ones that are out cost next to nothing.
 */
const LIGHTS = withLess(ShaderChunk.lights_fragment_begin).replace(
  /(getPointLightInfo\([^;]*;[\s\S]*?)(RE_Direct\([^;]*;)/,
  `$1if (directLight.visible && !overRoof) {
    float lampLight = max(directLight.color.r, max(directLight.color.g, directLight.color.b)) / ${LAMP_LIMIT.toFixed(1)};
    directLight.color /= sqrt(1.0 + lampLight * lampLight);
    $2
  }`,
);

/** Dims the sun and the light of the sky under the roof of a cave. */
function withLess(chunk: string): string {
  const dim = '(1.0 - underRoof)';
  return [
    ['getDirectionalLightInfo( directionalLight, directLight );', `directLight.color *= ${dim};`],
    [
      'getAmbientLightIrradiance( ambientLightColor );',
      `irradiance = irradiance * ${dim} + ${GLIMMER} * (overRoof ? 0.0 : underRoof);`,
    ],
    ['getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', ''],
  ].reduce((code, [find = '', more = '']) => {
    if (!code.includes(find)) throw new Error(`three.js no longer lights with "${find}".`);
    return code.replace(find, more === '' ? `${find} * ${dim}` : `${find} ${more}`);
  }, chunk);
}

/** How a material differs from the usual look. */
export interface DressOptions {
  /** How far things sway, in metres, for each metre of height above their base. */
  readonly sway?: number;
  /** GLSL that changes `diffuseColor` before lighting. */
  readonly paint?: string;
  /** GLSL that leaves out parts of a shadow, for depth materials, which have no `paint`. */
  readonly cut?: string;
  /** GLSL that changes `totalEmissiveRadiance`, such as light from windows. */
  readonly glow?: string;
  /** GLSL that changes `normal`, for ripples and the like. */
  readonly normals?: string;
  /** True for things that never hide the player, such as the ground. */
  readonly neverHides?: boolean;
  /** More GLSL declarations for the vertex and fragment shaders. */
  readonly vertexHead?: string;
  readonly fragmentHead?: string;
  /** GLSL run in the vertex shader, where `transformed` can be changed. */
  readonly vertex?: string;
  /** More uniforms, by name. */
  readonly uniforms?: Record<string, { value: unknown }>;
}

/** What glows by night also glows in a cave by day, and what the sky lights up does not there. */
const inCaves = (glow: string): string =>
  glow
    .replaceAll('uNight', 'max(uNight, underRoof)')
    .replaceAll('uHaze', '(uHaze * (1.0 - underRoof))');

/**
 * Adds the shared look to a built-in three.js material and returns it. In
 * `paint` and `glow`, `vWorld` is the position in the world, in metres.
 */
export function dress<M extends Material>(material: M, look: Look, options: DressOptions = {}): M {
  const {
    sway = 0,
    paint = '',
    glow = '',
    vertexHead = '',
    fragmentHead = '',
    vertex = '',
    normals = '',
    cut = '',
    neverHides = false,
  } = options;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, look, FIRE, options.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorld;
        uniform float uTime;
        uniform vec2 uWind;
        ${vertexHead}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${
          sway > 0
            ? `{
          vec4 root = vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
            root = instanceMatrix * root;
          #endif
          root = modelMatrix * root;
          float gust = sin(uTime * 1.3 + root.x * 0.13 + root.z * 0.09) * 0.6
                     + sin(uTime * 2.9 + root.x * 0.41 + position.y * 0.7) * 0.4;
          transformed.xz += uWind * (gust * 0.5 + 0.35) * max(position.y, 0.0) * ${sway.toFixed(4)};
        }`
            : ''
        }
        ${vertex}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 spot = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            spot = instanceMatrix * spot;
          #endif
          vWorld = (modelMatrix * spot).xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorld;
        ${LOOK_GLSL}
        ${fragmentHead}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 cave = caveAt(vWorld.xz);
          overRoof = vWorld.y > cave.z + 0.5;
          underRoof = overRoof ? 0.0 : cave.y;
        }
${neverHides ? '' : 'reveal(vWorld, cameraPosition);'}\n${paint}`,
      )
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${cut}`)
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normals}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
${inCaves(glow)}
        totalEmissiveRadiance += litByFire(diffuseColor.rgb) * (1.0 - underRoof)
          * fireLight(vWorld, inverseTransformDirection(normal, viewMatrix));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        gl_FragColor.rgb = applyLook(gl_FragColor.rgb, vWorld, cameraPosition);`,
      );
  };
  // Materials with the same code share one compiled program.
  material.customProgramCacheKey = () =>
    [sway, neverHides, cut, paint, normals, glow, vertexHead, fragmentHead, vertex].join('|');
  return material;
}
