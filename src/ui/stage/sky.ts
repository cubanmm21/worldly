/**
 * Light: the sun, the moon, the sky, and how they change through the day. It
 * decides the colours of haze and shade, and moves the shadows.
 *
 * Depends on: three.js, look.ts.
 */
import {
  AmbientLight,
  BackSide,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
} from 'three';
import type { Look } from './look';
import type { Quality } from './quality';

/** The light at one time of day. */
interface Light {
  readonly hour: number;
  readonly sun: string;
  readonly sunStrength: number;
  readonly sky: string;
  readonly ground: string;
  readonly fill: number;
  readonly zenith: string;
  readonly horizon: string;
}

/** How much of the sun and of the sky's light the thick of a wood keeps out, from 0 to 1. */
const GLOOM = { sun: 0.5, fill: 0.3 } as const;
/** How much more of the sky's light there is in the thick of a wood by night, to see the path by. */
const NIGHT_WOOD = 0.55;

/** The day in colours, from midnight to midnight. Times between are blended. */
const DAY_LIGHTS: readonly Light[] = [
  {
    hour: 0,
    sun: '#8fa8e0',
    sunStrength: 1.7,
    sky: '#4a5f9c',
    ground: '#262a44',
    fill: 1.75,
    zenith: '#0b1230',
    horizon: '#26335c',
  },
  {
    hour: 4.6,
    sun: '#8fa8e0',
    sunStrength: 1.4,
    sky: '#4d5f98',
    ground: '#2a2a42',
    fill: 1.7,
    zenith: '#111a3c',
    horizon: '#4a4a74',
  },
  {
    hour: 5.8,
    sun: '#ffc6a2',
    sunStrength: 3.0,
    sky: '#b3b3da',
    ground: '#6e5c58',
    fill: 2.2,
    zenith: '#3e4f84',
    horizon: '#f0a878',
  },
  {
    hour: 7.5,
    sun: '#ffdeb4',
    sunStrength: 4.0,
    sky: '#a9bcd8',
    ground: '#75654c',
    fill: 1.5,
    zenith: '#5f86bc',
    horizon: '#f3d2a2',
  },
  {
    hour: 11,
    sun: '#fff0cf',
    sunStrength: 4.1,
    sky: '#b9d0e6',
    ground: '#80745a',
    fill: 1.2,
    zenith: '#5a8fcb',
    horizon: '#d6e0da',
  },
  {
    hour: 15,
    sun: '#ffe6b4',
    sunStrength: 4.1,
    sky: '#b4c8de',
    ground: '#80704f',
    fill: 1.15,
    zenith: '#5a8ac2',
    horizon: '#e6dcc0',
  },
  {
    hour: 17.6,
    sun: '#ffd9a8',
    sunStrength: 4.2,
    sky: '#a9b4d2',
    ground: '#7c5f42',
    fill: 1.6,
    zenith: '#5a78ae',
    horizon: '#f6c486',
  },
  {
    hour: 19.4,
    sun: '#ffbd90',
    sunStrength: 3.9,
    sky: '#b0acd8',
    ground: '#6e5552',
    fill: 2.2,
    zenith: '#3f4c82',
    horizon: '#ee9464',
  },
  {
    hour: 20.6,
    sun: '#a08cc0',
    sunStrength: 1.6,
    sky: '#5f6aa4',
    ground: '#34304a',
    fill: 2.1,
    zenith: '#1b2450',
    horizon: '#6a5a86',
  },
  {
    hour: 22,
    sun: '#8fa8e0',
    sunStrength: 1.7,
    sky: '#4a5f9c',
    ground: '#262a44',
    fill: 1.75,
    zenith: '#0b1230',
    horizon: '#26335c',
  },
  {
    hour: 24,
    sun: '#8fa8e0',
    sunStrength: 1.7,
    sky: '#4a5f9c',
    ground: '#262a44',
    fill: 1.75,
    zenith: '#0b1230',
    horizon: '#26335c',
  },
];

/** The hours at which the sun rises and sets. */
const SUNRISE = 5.2;
const SUNSET = 20.4;
/**
 * The sun moves in steps of this many hours (a quarter of a degree). Between
 * steps its shadows stay exactly where they are, instead of crawling.
 */
const SUN_STEP = 1 / 60;

/** The sky dome and every light that reaches the whole world. */
export class Sky {
  readonly group = new Group();
  /** Where the sunlight, or by night the moonlight, comes from. */
  readonly direction = new Vector3(0.5, 0.7, 0.4);
  /** Shadows are drawn anew every so many frames. */
  #every = 1;
  #frame = 0;
  #wide = false;
  readonly #look: Look;
  readonly #sun = new DirectionalLight('#ffffff', 3);
  readonly #fill = new HemisphereLight('#ffffff', '#806040', 1);
  readonly #base = new AmbientLight('#ffffff', 0.12);
  /** How grey the sky is after a fire, from 0 to 1. */
  #pall = 0;
  /** How much a fire near by darkens everything that it does not light itself, from 0 to 1. */
  #smother = 0;
  readonly #dome: Mesh<SphereGeometry, ShaderMaterial>;

  constructor(look: Look) {
    this.#look = look;
    const { shadow } = this.#sun;
    this.#sun.castShadow = true;
    shadow.mapSize.set(2048, 2048);
    shadow.radius = 2.2;
    shadow.bias = -0.0004;
    shadow.normalBias = 0.05;
    this.#dome = new Mesh(
      new SphereGeometry(1, 32, 20),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uZenith: { value: new Color() },
          uHorizon: { value: new Color() },
          uSunColour: { value: new Color() },
          uSunDirection: { value: this.direction },
          uNight: look.uNight,
          uTime: look.uTime,
          uFireWay: { value: new Vector4() },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWay;
          void main() {
            vWay = position;
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0);
            gl_Position.z = gl_Position.w * 0.99999;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vWay;
          uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunColour;
          uniform vec3 uSunDirection; uniform float uNight; uniform float uTime; uniform vec4 uFireWay;
          float h(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          void main() {
            vec3 way = normalize(vWay);
            float up = clamp(way.y, 0.0, 1.0);
            vec3 colour = mix(uHorizon, uZenith, pow(up, 0.55));
            float glow = max(dot(way, normalize(uSunDirection)), 0.0);
            colour += uSunColour * (pow(glow, 12.0) * 0.22 + smoothstep(0.9993, 0.9997, glow) * 1.4) * mix(1.0, 0.5, uNight);
            // A great fire shines on the underside of the clouds over it.
            float toward = max(dot(normalize(way.xz + 0.0001), uFireWay.xy), 0.0);
            float under = exp(-max(way.y, 0.0) * uFireWay.w) * pow(toward, 9.0) * uFireWay.z;
            float pulse = 0.9 + 0.1 * sin(uTime * 2.3) * sin(uTime * 1.1);
            colour += vec3(0.62, 0.17, 0.028) * under * pulse * mix(0.25, 1.0, uNight);
            // Stars sit in little cells of the sky and twinkle.
            vec3 cell = floor(way * 190.0);
            float star = step(0.9975, h(cell)) * smoothstep(0.05, 0.35, way.y);
            colour += star * uNight * (1.0 - min(1.0, under * 2.0)) * (0.55 + 0.45 * sin(uTime * 2.0 + h(cell + 3.0) * 40.0));
            gl_FragColor = vec4(colour, 1.0);
          }`,
      }),
    );
    this.#dome.frustumCulled = false;
    this.#dome.renderOrder = -10;
    this.group.add(this.#sun, this.#sun.target, this.#fill, this.#base, this.#dome);
  }

  /**
   * Sets the light for a time of day (0 to 24), with shadows around `focus`
   * reaching `reach` metres. `gloom` is how much the trees keep out, from 0 to 1.
   */
  update(hour: number, focus: Vector3, reach: number, gloom = 0): void {
    const next = Math.max(
      1,
      DAY_LIGHTS.findIndex((l) => l.hour > hour),
    );
    // Safe: the list covers 0 to 24, and `next` is at least 1.
    const a = DAY_LIGHTS[next - 1] as Light;
    const b = DAY_LIGHTS[next] as Light;
    const t = (hour - a.hour) / (b.hour - a.hour);
    const blend = (key: 'sun' | 'sky' | 'ground' | 'zenith' | 'horizon', into: Color): Color =>
      into.set(a[key]).lerp(SCRATCH.set(b[key]), t);
    const number = (key: 'sunStrength' | 'fill'): number => a[key] + (b[key] - a[key]) * t;

    const night = nightAt(hour);
    // By night a wood is dark enough without its gloom: the path must still be seen.
    const dim = gloom * (1 - night);

    const day = hour > SUNRISE && hour < SUNSET;
    const stepped = Math.min(SUNSET, Math.round(hour / SUN_STEP) * SUN_STEP);
    const moon = Math.round(hour / SUN_STEP) * SUN_STEP;
    // The sun crosses the southern sky; the moon follows the same way by night.
    const across = day
      ? (Math.max(SUNRISE, stepped) - SUNRISE) / (SUNSET - SUNRISE)
      : ((moon + 24 - SUNSET) % 24) / (24 - SUNSET + SUNRISE);
    const angle = Math.PI * across;
    // It never climbs high, so shadows are always long enough to give shape.
    this.direction.set(-Math.cos(angle) * 0.95, 0.34 + Math.sin(angle) * 0.66, 0.42).normalize();

    blend('sun', this.#sun.color);
    // Light fades to nothing as the sun and moon change places.
    const edge = Math.min(Math.abs(hour - SUNRISE), Math.abs(hour - SUNSET));
    this.#sun.intensity = number('sunStrength') * Math.min(1, edge / 0.5) * (1 - dim * GLOOM.sun);
    blend('sky', this.#fill.color);
    blend('ground', this.#fill.groundColor);
    this.#fill.intensity =
      number('fill') * (1 - dim * GLOOM.fill) * (1 + gloom * night * NIGHT_WOOD);

    const { uniforms } = this.#dome.material;
    blend('zenith', uniforms['uZenith']?.value as Color);
    blend('horizon', uniforms['uHorizon']?.value as Color);
    (uniforms['uSunColour']?.value as Color).copy(this.#sun.color);

    if (this.#pall > 0) {
      // Low cloud and smoke: no sun to speak of, and everything one grey.
      const { pall } = EMBERS;
      const light = 1 - 0.62 * night;
      const much = this.#pall * 0.86;
      this.#sun.intensity *= 1 - 0.8 * this.#pall;
      this.#fill.intensity *= 1 + 0.75 * this.#pall;
      this.#sun.color.lerp(SCRATCH.set(pall), much);
      this.#fill.color.lerp(SCRATCH.set(pall), much);
      this.#fill.groundColor.lerp(SCRATCH.set('#5c5a5a'), much);
      for (const [name, dim] of [
        ['uZenith', 0.62],
        ['uHorizon', 0.86],
      ] as const) {
        const colour = uniforms[name]?.value as Color;
        colour.lerp(SCRATCH.set(pall).multiplyScalar(dim * light), much);
      }
    }

    const smother = this.#smother * night;
    if (smother > 0) {
      // Eyes that look into a fire see nothing else, and its smoke covers moon and sky.
      const { night: left, dims } = EMBERS;
      this.#sun.intensity *= 1 - dims.sun * smother;
      this.#fill.intensity *= 1 - dims.fill * smother;
      this.#fill.color.lerp(SCRATCH.set(left), smother * 0.4);
      for (const name of ['uZenith', 'uHorizon']) {
        const colour = uniforms[name]?.value as Color;
        colour.lerp(SCRATCH.set(left).multiplyScalar(0.05), smother * dims.sky);
      }
    }

    const look = this.#look;
    look.uHaze.value.copy(uniforms['uHorizon']?.value as Color);
    look.uHaze.value.lerp(SCRATCH.copy(look.uHaze.value).multiply(UNDER_TREES), dim);
    look.uGloom.value = gloom;
    look.uNight.value = night;
    look.uMist.value.set('#d9c79c').lerp(SCRATCH.set('#3c4568'), look.uNight.value * 0.85);

    // The shadow camera moves in whole pixels, or shadow edges would shimmer.
    const { camera } = this.#sun.shadow;
    if (camera.right !== reach) {
      camera.left = -reach;
      camera.right = reach;
      camera.top = reach;
      camera.bottom = -reach;
      camera.near = 1;
      camera.far = reach * 4 + 400;
      camera.updateProjectionMatrix();
    }
    // Whole pixels as the light sees them: along its own right and up.
    const texel = (2 * reach) / this.#sun.shadow.mapSize.x;
    const right = AXES.right.set(this.direction.z, 0, -this.direction.x).normalize();
    const up = AXES.up.crossVectors(this.direction, right);
    const snap = (axis: Vector3): number => {
      const at = focus.dot(axis);
      return Math.round(at / texel) * texel - at;
    };
    this.#sun.target.position
      .copy(focus)
      .addScaledVector(right, snap(right))
      .addScaledVector(up, snap(up));
    this.#sun.position
      .copy(this.direction)
      .multiplyScalar(reach * 2 + 200)
      .add(this.#sun.target.position);
    this.#frame += 1;
    const { shadow } = this.#sun;
    // The moon behind smoke throws no shadow worth drawing, which pays for much of the fire.
    const faint = smooth(0.35, 0.7, smother);
    shadow.intensity = this.#wide ? 0 : 1 - faint;
    shadow.autoUpdate = shadow.intensity > 0 && this.#frame % this.#every === 0;
  }

  /** Takes what a great fire does to the sky: its glow from where `eye` is, and the grey of the morning after. */
  burn(
    fire: {
      readonly strength: number;
      readonly ash: number;
      readonly middle: { readonly x: number; readonly z: number } | undefined;
    },
    eye: Vector3,
  ): void {
    this.#pall = fire.middle ? smooth(0, 1, fire.ash) : 0;
    const way = this.#dome.material.uniforms['uFireWay']?.value as Vector4;
    if (!fire.middle) {
      this.#smother = 0;
      way.set(0, 0, 0, 1);
      return;
    }
    const [dx, dz] = [fire.middle.x - eye.x, fire.middle.z - eye.z];
    const far = Math.max(1, Math.hypot(dx, dz));
    // From near by it stands high in the sky, from far away it is a low glow.
    const near = 1 / (1 + (far / 420) ** 2);
    this.#smother = fire.strength * (1 - smooth(260, 700, far));
    way.set(
      dx / far,
      dz / far,
      fire.strength * (1.9 - 0.9 * near) * EMBERS.glow,
      6 + 7 * (1 - near),
    );
  }

  /** Takes the settings that concern shadows. */
  configure({ shadowPixels, shadowEvery }: Quality): void {
    this.#every = shadowEvery;
    const { shadow } = this.#sun;
    if (shadow.mapSize.x === shadowPixels) return;
    shadow.mapSize.set(shadowPixels, shadowPixels);
    shadow.map?.dispose();
    shadow.map = null;
    shadow.needsUpdate = true;
  }

  /**
   * Turns shadows off when the view is so wide that none would show. The light
   * still counts as casting them, or every material would have to be compiled again.
   */
  set shadows(on: boolean) {
    this.#wide = !on;
  }
}

/** What a great fire leaves in the sky: the strength of its glow, and the grey of its smoke by day. */
const EMBERS = {
  glow: 0.2,
  pall: '#a9a7a6',
  /** What is left of the night around it: the colour, and how much of each light goes. */
  night: '#6b6474',
  dims: { sun: 0.84, fill: 0.84, sky: 1 },
} as const;
const SCRATCH = new Color();
/** What the colour of the haze is multiplied by in the thick of a wood. */
const UNDER_TREES = new Color(0.42, 0.52, 0.5);
const AXES = { right: new Vector3(), up: new Vector3() };

/** 0 by day, 1 at night, by the hour. */
const nightAt = (hour: number): number =>
  1 - smooth(4.8, 6.4, hour) * (1 - smooth(18.8, 20.6, hour));

/** 0 below `from`, 1 above `to`, and a smooth curve between. */
function smooth(from: number, to: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
