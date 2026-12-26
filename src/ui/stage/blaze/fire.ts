/**
 * What a great fire does to everything else, as values shared by every surface
 * of the world: the light it throws, the ground it has scorched, and how far
 * each building has burnt. One village burns at a time.
 *
 * The light of hundreds of flames is not made of lamps. It is worked out for a
 * net of spots on the ground (light.ts) and kept in a small picture that all
 * surfaces read, so it costs the same however many houses burn.
 *
 * `FIRE_GLSL` goes into the shader of every dressed material (look.ts);
 * `BURN_GLSL` into those of towns (town/surface.ts). blaze.ts sets the values.
 *
 * Depends on: three.js, town/mason.ts (the parts of a building).
 */
import {
  DataTexture,
  FloatType,
  LinearFilter,
  NearestFilter,
  RGBAFormat,
  RGFormat,
  Vector4,
} from 'three';
import { PARTS } from '../town/mason';

/** Spots along each side of the net of light, and metres between them. */
export const LIGHT_NET = { spots: 96, step: 5 } as const;
/** The same for the scorched ground. */
export const SCORCH_NET = { spots: 256, step: 2.2 } as const;
/** The most light the net can hold. Its square root is kept, so that faint light stays smooth. */
export const MOST_LIGHT = 4;

/**
 * Numbers that things of a burning village carry instead of that of a building
 * (`aSkin.w`), so that they can go with the story. Real buildings have lower ones.
 */
export const TAGS = {
  /** What the army takes along when it leaves. */
  camp: 255,
  /** What stands until the fire, and then lies on the ground as a ruin. */
  felled: 254,
  /** What people put there on the morning after. */
  after: 253,
  /** The first of the numbers of the barriers of fire. */
  barrier: 230,
} as const;

function net(spots: number, channels: 2 | 4): DataTexture {
  const texture = new DataTexture(
    new Uint8Array(spots * spots * channels),
    spots,
    spots,
    channels === 2 ? RGFormat : RGBAFormat,
  );
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const burnt = new DataTexture(new Float32Array(256 * 4), 256, 1, RGBAFormat, FloatType);
burnt.magFilter = NearestFilter;
burnt.minFilter = NearestFilter;
burnt.needsUpdate = true;

/** The values of the fire. Change `.value`; it applies everywhere at once. */
export const FIRE = {
  /** For each spot of the net: the root of the light, and the way it comes from (x, z). */
  uFireMap: { value: net(LIGHT_NET.spots, 4) },
  /** The corner of the net (x, z), one over its side, and how strong the fire is: 0 is none. */
  uFireBox: { value: new Vector4() },
  /** The middle of the fire (x, z), all of its light together, and its colour's warmth. */
  uFireMiddle: { value: new Vector4() },
  /** How badly each spot is scorched, and when on the clock of the fire. */
  uScorch: { value: net(SCORCH_NET.spots, 2) },
  /** Its corner (x, z), one over its side, and 1 if anything is scorched. */
  uScorchBox: { value: new Vector4() },
  /** For each number of a building: how far it has burnt, its heat, its floor, and 1 if its lights are out. */
  uBurnt: { value: burnt },
  /** Where those numbers count: the middle (x, z), the radius, and 1 if at all. */
  uBlazeAt: { value: new Vector4() },
  /** The clock of the fire (core/blaze.ts), how alive the flames are, and how much ash has settled. */
  uFireClock: { value: 0 },
  uFireAlive: { value: 0 },
  uAsh: { value: 0 },
};

/** GLSL: how scorched a spot is, from 0 to 1, and the light of the fire on a surface. Needs `lookNoise`. */
export const FIRE_GLSL = /* glsl */ `
uniform sampler2D uFireMap;
uniform vec4 uFireBox;
uniform vec4 uFireMiddle;
uniform sampler2D uScorch;
uniform vec4 uScorchBox;
uniform float uFireClock;
uniform float uFireAlive;
uniform float uAsh;

float scorchAt(vec2 at) {
  if (uScorchBox.w < 0.5) return 0.0;
  vec2 uv = (at - uScorchBox.xy) * uScorchBox.z;
  if (min(uv.x, uv.y) < 0.0 || max(uv.x, uv.y) > 1.0) return 0.0;
  vec2 found = textureLod(uScorch, uv, 0.0).rg;
  return found.r * smoothstep(found.g, found.g + 0.07, uFireClock);
}

/** What fire leaves of a colour: black, with grey ash drifting over it once it has settled. */
vec3 scorched(vec3 colour, vec3 world, float much) {
  float fine = lookNoise(floor(world.xz * 9.0) * 0.37);
  float broad = lookNoise(world.xz * 0.23 + 11.0);
  vec3 coal = vec3(0.021, 0.018, 0.017) * (0.7 + fine);
  vec3 ash = vec3(0.30, 0.29, 0.28) * (0.62 + 0.5 * fine);
  float lies = smoothstep(0.38, 0.72, broad * 0.7 + fine * 0.4) * (0.22 + 0.5 * uAsh);
  float edge = smoothstep(0.18, 0.62, much + (fine - 0.5) * 0.45 + (broad - 0.5) * 0.3);
  return mix(colour, mix(coal, ash, lies), edge * 0.94);
}

/** A colour as firelight shows it: green and blue are all but lost in it. */
vec3 litByFire(vec3 colour) {
  return mix(colour, vec3(dot(colour, vec3(0.5, 0.42, 0.08))), 0.62);
}

/** The light of the fire that falls on a surface looking the way \`normal\` does. */
vec3 fireLight(vec3 world, vec3 normal) {
  if (uFireBox.w <= 0.0) return vec3(0.0);
  vec2 uv = (world.xz - uFireBox.xy) * uFireBox.z;
  vec2 to = uFireMiddle.xy - world.xz;
  float away = length(to);
  // Outside the net, all of the fire together is one light far away.
  float light = uFireMiddle.z / (away * away + 900.0);
  vec2 way = to / max(away, 1.0);
  float inside = smoothstep(0.0, 0.12, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
  if (inside > 0.0) {
    vec4 found = textureLod(uFireMap, uv, 0.0);
    light = mix(light, found.r * found.r * ${MOST_LIGHT.toFixed(1)}, inside);
    way = mix(way, found.gb * 2.0 - 1.0, inside);
  }
  // Flames never stand still, and their light runs over the walls in waves.
  float beat = lookNoise(world.xz * 0.045 + vec2(uTime * 1.9, -uTime * 1.3)) * 0.6
             + lookNoise(world.xz * 0.16 + vec2(-uTime * 3.1, uTime * 2.3)) * 0.4;
  light *= 0.62 + 0.76 * beat;
  float faces = dot(normal, normalize(vec3(way.x, 0.42, way.y)));
  float around = 1.0 - clamp(length(way), 0.0, 1.0) * 0.8;
  light *= 0.12 + 0.3 * around + 0.95 * max(faces, 0.0);
  vec3 near = vec3(1.0, 0.36, 0.085), far = vec3(1.0, 0.22, 0.035);
  return mix(far, near, smoothstep(0.1, 1.6, light)) * light * uFireBox.w;
}
`;

/** GLSL for the vertex shader of towns: how far this building has burnt, and its roof as it sinks. */
export const BURN_VERTEX_HEAD = /* glsl */ `
uniform sampler2D uBurnt;
uniform vec4 uBlazeAt;
flat varying vec4 vBurnt;`;
/** Goes where `transformed` can still be moved. */
export const BURN_VERTEX = /* glsl */ `
vBurnt = vec4(0.0);
if (uBlazeAt.w > 0.5) {
  vec3 stood = (modelMatrix * vec4(transformed, 1.0)).xyz;
  if (distance(stood.xz, uBlazeAt.xy) < uBlazeAt.z) {
    vBurnt = texelFetch(uBurnt, ivec2(int(aSkin.w + 0.5), 0), 0);
    if (abs(aSkin.z - ${PARTS.roof}.0) < 0.5) {
      // The rafters give way in the middle first.
      float falls = smoothstep(0.24, 0.7, vBurnt.x);
      transformed.y -= falls * falls * max(0.0, stood.y - vBurnt.z) * 0.34;
    }
  }
}`;

/**
 * GLSL for the fragment shader of towns. `burnDown` leaves out what has burnt
 * away; `charred` and `emberEdge` say what is left to paint and to glow.
 */
export const BURN_GLSL = /* glsl */ `
flat varying vec4 vBurnt;
uniform vec4 uBlazeAt;
float charred = 0.0;
float emberEdge = 0.0;
/** The way the surface faces in the world. Shadows do without it. */
vec3 faces = vec3(0.0, 1.0, 0.0);
/** Flat coordinates on walls, roofs, and floors, whichever way they face. */
vec2 faceOf(vec3 at) {
  // Near zero, or the numbers would be too large to turn exactly.
  at.xz -= uBlazeAt.xy;
  if (abs(faces.y) < 0.9) return vec2(dot(at.xz, normalize(vec2(-faces.z, faces.x))), at.y * 1.3);
  return at.xz + at.y;
}
void burnDown(float board) {
  float burnt = vBurnt.x;
  if (abs(vPart.x - ${PARTS.ruin}.0) < 0.5) {
    if (burnt < 0.6) discard;
    charred = 0.0;
    return;
  }
  if (vPart.y > ${TAGS.barrier}.0 - 0.5) {
    if (burnt > 0.5) discard;
    return;
  }
  if (burnt <= 0.0 || vPart.y < 0.5) return;
  float up = vWorld.y - vBurnt.z;
  // Pieces go, not a smooth front: the noise is asked in little steps.
  vec2 bit = floor(faceOf(vWorld) * 7.0) / 7.0;
  float broad = lookNoise(bit * 0.6);
  float ragged = broad * 0.62 + lookNoise(bit * 2.3 + 9.0) * 0.38;
  if (abs(vPart.x - ${PARTS.roof}.0) < 0.5) {
    float gone = smoothstep(0.16, 0.66, burnt) * 1.12 - 0.08;
    if (ragged < gone) discard;
    emberEdge = 1.0 - smoothstep(0.0, 0.11, ragged - gone);
    charred = smoothstep(0.0, 0.2, burnt);
    return;
  }
  if (abs(vPart.x - ${PARTS.thing}.0) < 0.5) {
    charred = smoothstep(0.1, 0.5, burnt) * 0.72;
    return;
  }
  float late = smoothstep(0.42, 0.96, burnt);
  // Above 1 it falls in altogether.
  float razed = max(burnt - 1.0, 0.0);
  bool wood = abs(vPart.x - ${PARTS.frame}.0) < 0.5;
  float tall = lookNoise(vWorld.xz * 0.31 + 40.0);
  if (board > 0.5) {
    // Doors, shutters, floors, and the iron on them.
    float gone = smoothstep(0.35, 0.85, burnt) * 1.05 - 0.05;
    if (ragged < gone) discard;
    emberEdge = 1.0 - smoothstep(0.0, 0.1, ragged - gone);
  }
  if (wood) {
    if (board < 0.5 && late > 0.0) {
      // Posts outlast the walls between them.
      float stands = mix(14.0, max(0.35 + ragged, 1.9 + tall * 5.2 + ragged - razed * 8.0), late);
      if (up > stands) discard;
      emberEdge = 1.0 - smoothstep(0.0, 0.35, stands - up);
    }
    charred = smoothstep(0.04, 0.32, burnt);
  } else {
    if (late > 0.0) {
      float stands = mix(14.0, max(0.3 + ragged, 0.5 + smoothstep(0.25, 0.8, tall) * 4.6 + ragged * 1.3 - razed * 6.0), late);
      if (up > stands) discard;
      emberEdge = (1.0 - smoothstep(0.0, 0.12, stands - up)) * 0.5;
    }
    // Soot climbs from the ground and out of the openings.
    float soot = smoothstep(0.3, 0.75, ragged + up * 0.09 + burnt * 0.35 - 0.12);
    charred = smoothstep(0.08, 0.55, burnt) * mix(0.35, 0.86, soot);
  }
}`;
