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
} from 'three';
import type { Look } from './look';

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
/** Pixels along each side of the shadow map. */
const SHADOW_PIXELS = 4096;

/** The sky dome and every light that reaches the whole world. */
export class Sky {
  readonly group = new Group();
  /** Where the sunlight, or by night the moonlight, comes from. */
  readonly direction = new Vector3(0.5, 0.7, 0.4);
  readonly #look: Look;
  readonly #sun = new DirectionalLight('#ffffff', 3);
  readonly #fill = new HemisphereLight('#ffffff', '#806040', 1);
  readonly #base = new AmbientLight('#ffffff', 0.12);
  readonly #dome: Mesh<SphereGeometry, ShaderMaterial>;

  constructor(look: Look) {
    this.#look = look;
    const { shadow } = this.#sun;
    this.#sun.castShadow = true;
    shadow.mapSize.set(SHADOW_PIXELS, SHADOW_PIXELS);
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
          uniform vec3 uSunDirection; uniform float uNight; uniform float uTime;
          float h(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          void main() {
            vec3 way = normalize(vWay);
            float up = clamp(way.y, 0.0, 1.0);
            vec3 colour = mix(uHorizon, uZenith, pow(up, 0.55));
            float glow = max(dot(way, normalize(uSunDirection)), 0.0);
            colour += uSunColour * (pow(glow, 12.0) * 0.22 + smoothstep(0.9993, 0.9997, glow) * 1.4) * mix(1.0, 0.5, uNight);
            // Stars sit in little cells of the sky and twinkle.
            vec3 cell = floor(way * 190.0);
            float star = step(0.9975, h(cell)) * smoothstep(0.05, 0.35, way.y);
            colour += star * uNight * (0.55 + 0.45 * sin(uTime * 2.0 + h(cell + 3.0) * 40.0));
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
   * reaching `reach` metres.
   */
  update(hour: number, focus: Vector3, reach: number): void {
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

    const day = hour > SUNRISE && hour < SUNSET;
    // The sun crosses the southern sky; the moon follows the same way by night.
    const across = day
      ? (hour - SUNRISE) / (SUNSET - SUNRISE)
      : ((hour + 24 - SUNSET) % 24) / (24 - SUNSET + SUNRISE);
    const angle = Math.PI * across;
    // It never climbs high, so shadows are always long enough to give shape.
    this.direction.set(-Math.cos(angle) * 0.95, 0.34 + Math.sin(angle) * 0.66, 0.42).normalize();

    blend('sun', this.#sun.color);
    // Light fades to nothing as the sun and moon change places.
    const edge = Math.min(Math.abs(hour - SUNRISE), Math.abs(hour - SUNSET));
    this.#sun.intensity = number('sunStrength') * Math.min(1, edge / 0.5);
    blend('sky', this.#fill.color);
    blend('ground', this.#fill.groundColor);
    this.#fill.intensity = number('fill');

    const { uniforms } = this.#dome.material;
    blend('zenith', uniforms['uZenith']?.value as Color);
    blend('horizon', uniforms['uHorizon']?.value as Color);
    (uniforms['uSunColour']?.value as Color).copy(this.#sun.color);

    const look = this.#look;
    look.uHaze.value.copy(uniforms['uHorizon']?.value as Color);
    look.uNight.value = 1 - smooth(4.8, 6.4, hour) * (1 - smooth(18.8, 20.6, hour));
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
    const texel = (2 * reach) / SHADOW_PIXELS;
    this.#sun.target.position.set(
      Math.round(focus.x / texel) * texel,
      focus.y,
      Math.round(focus.z / texel) * texel,
    );
    this.#sun.position
      .copy(this.direction)
      .multiplyScalar(reach * 2 + 200)
      .add(this.#sun.target.position);
  }

  /** Turns shadows off when the view is so wide that none would show. */
  set shadows(on: boolean) {
    this.#sun.castShadow = on;
  }
}

const SCRATCH = new Color();

/** 0 below `from`, 1 above `to`, and a smooth curve between. */
function smooth(from: number, to: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
