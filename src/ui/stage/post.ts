/**
 * The finish: what happens to the whole picture after it is drawn. Bright
 * things glow, near and far ground fall out of focus like a photographed
 * model, and the colours are graded warm in the light and cool in the shade.
 *
 * The world is drawn once, with smooth edges. A half-size copy of it is made
 * for the glow and the blur, which are soft anyway, and one last step puts
 * everything together on the screen.
 *
 * Depends on: three.js and its glow pass; quality.ts.
 */
import {
  HalfFloatType,
  NoBlending,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type IUniform,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Quality } from './quality';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * Reads the drawn world, replacing broken pixels (results of dividing by zero
 * at the edges of thin triangles) with a neighbour. Left in, blur would
 * spread each into a black square.
 */
const MEND = /* glsl */ `
uniform sampler2D tWorld; uniform vec2 uPixel;
bool broken(vec3 c) { return any(isnan(c)) || any(isinf(c)); }
vec3 world(vec2 at) {
  vec3 c = texture2D(tWorld, at).rgb;
  for (int i = 1; i <= 4 && broken(c); i++) {
    c = texture2D(tWorld, at + uPixel * vec2(float(i), float(i % 2))).rgb;
  }
  return broken(c) ? vec3(0.05) : max(c, 0.0);
}`;

/** How far out of focus a row of the picture is, from 0 to 1. */
const FOCUS = /* glsl */ `
uniform float uAmount;
uniform float uCentre;
float blurAt(float row) {
  float away = row - uCentre + 0.04;
  // The far side blurs sooner than the near side.
  return smoothstep(0.13, 0.62, away > 0.0 ? away * 1.15 : -away * 1.05) * uAmount;
}`;

/** Makes the half-size copy: the average of the four pixels under each. */
const HALVE = /* glsl */ `
varying vec2 vUv;
${MEND}
void main() {
  vec2 d = uPixel * 0.5;
  gl_FragColor = vec4((world(vUv + d) + world(vUv - d)
    + world(vUv + vec2(d.x, -d.y)) + world(vUv + vec2(-d.x, d.y))) / 4.0, 1.0);
}`;

/** Blurs one way, more the farther a row is from the line in focus. */
const BLUR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tHalf; uniform vec2 uStep;
${FOCUS}
void main() {
  float blur = blurAt(vUv.y);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -6; i <= 6; i++) {
    float f = float(i) / 6.0;
    float weight = exp(-3.0 * f * f);
    sum += texture2D(tHalf, vUv + uStep * f * blur).rgb * weight;
    total += weight;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}`;

/** Puts it together: warm lights, cool shades, and a soft dark edge. */
const FINISH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tGlow; uniform sampler2D tBlurred;
uniform float uNight; uniform float uGlow; uniform float uHeat; uniform float uClock;
${MEND}
${FOCUS}
void main() {
  vec2 at = vUv;
  if (uHeat > 0.0) {
    // Hot air wavers, more toward the edges of what one sees.
    float edge = smoothstep(0.1, 0.62, length(vUv - 0.5));
    at += vec2(sin(vUv.y * 46.0 + uClock * 7.0) + sin(vUv.y * 91.0 + uClock * 11.0) * 0.5, 0.0) * 0.0016 * uHeat * edge;
  }
  vec3 c = world(at) + texture2D(tGlow, at).rgb * uGlow;
  // The half-size picture takes over as soon as the blur would hide that it is.
  c = mix(c, texture2D(tBlurred, at).rgb, smoothstep(0.02, 0.16, blurAt(vUv.y)));
  float light = dot(c, vec3(0.3, 0.55, 0.15));
  vec3 cool = vec3(0.93, 0.98, 1.1);
  vec3 warm = vec3(1.04, 1.0, 0.94);
  c *= mix(cool, warm, smoothstep(0.02, 0.6, light));
  c = mix(vec3(light), c, 1.14);
  vec2 d = (vUv - 0.5) * vec2(1.1, 1.0);
  c *= 1.0 - smoothstep(0.35, 0.95, length(d)) * 0.42;
  // It glows in from the sides the nearer one comes to a fire that would burn.
  float beat = 0.88 + 0.12 * sin(uClock * 5.0) * sin(uClock * 2.3);
  c += vec3(0.62, 0.115, 0.012) * uHeat * uHeat * beat * smoothstep(0.24, 0.78, length(d));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * The glow around bright things. Only what is brighter than white paper in the
 * sun glows, starting gently: lamps, fire, windows by night, glints. It is a
 * halo around them and must never hide what is next to them.
 */
const GLOW = {
  /** Strength by day, and how much the night adds. */
  day: 0.1,
  night: 0.16,
  /** How far it reaches, from 0 to 1. */
  reach: 0.55,
  /** The brightness at which it begins, and over how much more it grows to full. */
  from: 1.15,
  over: 0.6,
};

type Uniforms = Record<string, IUniform>;

/** A material that covers the whole picture. */
function step(fragmentShader: string, uniforms: Uniforms, toneMapped = false): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader,
    uniforms,
    toneMapped,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  });
}

const soft = (samples = 0): WebGLRenderTarget =>
  new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples, depthBuffer: samples > 0 });

/** Draws the scene and finishes the picture. */
export class Finish {
  /** How strongly near and far ground blur, from 0 to 1. */
  tilt = 1;
  /** How hot it is where the hero stands, from 0 to 1. */
  heat = 0;
  /** The row of the picture that is in focus, from 0 at the bottom to 1. */
  centre = 0.5;
  readonly #renderer: WebGLRenderer;
  readonly #scene: Scene;
  readonly #camera: Camera;
  readonly #quad = new FullScreenQuad();
  readonly #bloom = new UnrealBloomPass(new Vector2(1, 1), GLOW.day, GLOW.reach, GLOW.from);
  /** The world as drawn, and the half-size copies. */
  #world = soft(4);
  readonly #half = soft();
  readonly #across = soft();
  readonly #down = soft();
  // Shared by the steps, so that each is set in one place.
  readonly #tWorld: IUniform<Texture> = { value: this.#world.texture };
  readonly #pixel = { value: new Vector2(1, 1) };
  readonly #amount = { value: 1 };
  readonly #row = { value: 0.5 };
  readonly #night = { value: 0 };
  readonly #glow = { value: 1 };
  readonly #heat = { value: 0 };
  readonly #clock = { value: 0 };
  readonly #stepAcross = { value: new Vector2() };
  readonly #stepDown = { value: new Vector2() };
  readonly #halve = step(HALVE, { tWorld: this.#tWorld, uPixel: this.#pixel });
  readonly #blurAcross = step(BLUR, {
    tHalf: { value: this.#half.texture },
    uStep: this.#stepAcross,
    uAmount: this.#amount,
    uCentre: this.#row,
  });
  readonly #blurDown = step(BLUR, {
    tHalf: { value: this.#across.texture },
    uStep: this.#stepDown,
    uAmount: this.#amount,
    uCentre: this.#row,
  });
  readonly #finish: ShaderMaterial;
  #hasGlow = true;
  #hasBlur = true;
  #width = 1;
  #height = 1;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    this.#renderer = renderer;
    this.#scene = scene;
    this.#camera = camera;
    const { smoothWidth } = this.#bloom.highPassUniforms as { smoothWidth: IUniform<number> };
    smoothWidth.value = GLOW.over;
    this.#finish = step(
      FINISH,
      {
        tWorld: this.#tWorld,
        uPixel: this.#pixel,
        // The glow pass leaves all its sizes of glow, added up, here.
        tGlow: { value: this.#bloom.renderTargetsHorizontal[0]?.texture ?? null },
        tBlurred: { value: this.#down.texture },
        uAmount: this.#amount,
        uCentre: this.#row,
        uNight: this.#night,
        uGlow: this.#glow,
        uHeat: this.#heat,
        uClock: this.#clock,
      },
      true,
    );
  }

  /** Takes the settings that concern the finish. */
  configure({ samples, glow, focusBlur }: Quality): void {
    this.#hasGlow = glow;
    this.#hasBlur = focusBlur;
    if (this.#world.samples === samples) return;
    this.#world.dispose();
    this.#world = soft(samples);
    this.#world.setSize(this.#width, this.#height);
    this.#tWorld.value = this.#world.texture;
  }

  /** Fits the picture to a size in pixels. It is stretched to the size of the canvas. */
  resize(width: number, height: number): void {
    this.#width = Math.max(2, Math.round(width));
    this.#height = Math.max(2, Math.round(height));
    const [w, h] = [Math.ceil(this.#width / 2), Math.ceil(this.#height / 2)];
    this.#world.setSize(this.#width, this.#height);
    for (const target of [this.#half, this.#across, this.#down]) target.setSize(w, h);
    this.#bloom.setSize(this.#width, this.#height);
    this.#pixel.value.set(1 / this.#width, 1 / this.#height);
  }

  /**
   * Compiles the shaders of everything in the scene, also of what is hidden
   * now, so that nothing waits for them when it first appears.
   */
  warmUp(): void {
    this.#renderer.setRenderTarget(this.#world);
    this.#renderer.compile(this.#scene, this.#camera);
    this.#renderer.setRenderTarget(null);
  }

  /** Draws one frame. `time` in seconds lets hot air waver. */
  render(night: number, time = 0): void {
    this.#heat.value = this.heat;
    this.#clock.value = time;
    const renderer = this.#renderer;
    const blurred = this.#hasBlur && this.tilt > 0.01;
    const radius = 0.0135 * this.tilt;
    this.#stepAcross.value.set((radius * this.#height) / this.#width, 0);
    this.#stepDown.value.set(0, radius);
    this.#amount.value = blurred ? this.tilt : 0;
    this.#row.value = this.centre;
    this.#night.value = night;
    this.#glow.value = this.#hasGlow ? 1 : 0;

    renderer.setRenderTarget(this.#world);
    renderer.render(this.#scene, this.#camera);
    if (this.#hasGlow || blurred) this.#draw(this.#halve, this.#half);
    if (this.#hasGlow) {
      this.#bloom.strength = GLOW.day + night * GLOW.night;
      // Adds the glow to the half-size copy, so that the blurred parts glow too.
      this.#bloom.render(renderer, this.#half, this.#half, 0, false);
    }
    if (blurred) {
      this.#draw(this.#blurAcross, this.#across);
      this.#draw(this.#blurDown, this.#down);
    }
    this.#draw(this.#finish, null);
  }

  dispose(): void {
    for (const target of [this.#world, this.#half, this.#across, this.#down]) target.dispose();
    for (const material of [this.#halve, this.#blurAcross, this.#blurDown, this.#finish]) {
      material.dispose();
    }
    this.#bloom.dispose();
    this.#quad.dispose();
  }

  #draw(material: ShaderMaterial, into: WebGLRenderTarget | null): void {
    this.#quad.material = material;
    this.#renderer.setRenderTarget(into);
    this.#quad.render(this.#renderer);
  }
}
