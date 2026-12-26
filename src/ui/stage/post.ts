/**
 * The finish: what happens to the whole picture after it is drawn. Bright
 * things glow, near and far ground fall out of focus like a photographed
 * model, and the colours are graded warm in the light and cool in the shade.
 *
 * Depends on: three.js and its post-processing passes.
 */
import {
  HalfFloatType,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/**
 * Replaces broken pixels (results of dividing by zero at the edges of thin
 * triangles) with a neighbour. Left in, blur would spread each into a black
 * square.
 */
const MEND = {
  uniforms: { tDiffuse: { value: null }, uPixel: { value: new Vector2() } },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tDiffuse; uniform vec2 uPixel;
    bool broken(vec3 c) { return any(isnan(c)) || any(isinf(c)); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      for (int i = 1; i <= 4 && broken(c); i++) {
        c = texture2D(tDiffuse, vUv + uPixel * vec2(float(i), float(i % 2))).rgb;
      }
      if (broken(c)) c = vec3(0.05);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

/** Blurs one way, more the farther a row is from the line in focus. */
const TILT = {
  uniforms: {
    tDiffuse: { value: null },
    uStep: { value: new Vector2() },
    uFocus: { value: 0.46 },
    uAmount: { value: 1 },
  },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tDiffuse; uniform vec2 uStep; uniform float uFocus; uniform float uAmount;
    void main() {
      float away = vUv.y - uFocus;
      // The far side blurs sooner than the near side.
      float blur = smoothstep(0.13, 0.62, away > 0.0 ? away * 1.15 : -away * 1.05) * uAmount;
      vec3 sum = vec3(0.0);
      float total = 0.0;
      for (int i = -6; i <= 6; i++) {
        float f = float(i) / 6.0;
        float weight = exp(-3.0 * f * f);
        sum += texture2D(tDiffuse, vUv + uStep * f * blur).rgb * weight;
        total += weight;
      }
      gl_FragColor = vec4(sum / total, 1.0);
    }`,
};

/** Warm lights, cool shades, and a soft dark edge. */
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uNight: { value: 0 }, uMap: { value: 0 } },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tDiffuse; uniform float uNight; uniform float uMap;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float light = dot(c, vec3(0.3, 0.55, 0.15));
      vec3 cool = vec3(0.93, 0.98, 1.1);
      vec3 warm = vec3(1.04, 1.0, 0.94);
      c *= mix(mix(cool, warm, smoothstep(0.02, 0.6, light)), vec3(1.0), uMap * 0.7);
      c = mix(vec3(light), c, 1.14);
      vec2 d = (vUv - 0.5) * vec2(1.1, 1.0);
      c *= 1.0 - smoothstep(0.35, 0.95, length(d)) * mix(0.42, 0.28, uMap);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Draws the scene and finishes the picture. */
export class Finish {
  /** How strongly near and far ground blur, from 0 to 1. */
  tilt = 1;
  readonly #composer: EffectComposer;
  readonly #across = new ShaderPass(TILT);
  readonly #down = new ShaderPass(TILT);
  readonly #mend = new ShaderPass(MEND);
  readonly #grade = new ShaderPass(GRADE);
  readonly #bloom = new UnrealBloomPass(new Vector2(1, 1), 0.32, 0.7, 0.9);
  #height = 1;
  #width = 1;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.#composer = new EffectComposer(renderer, target);
    this.#composer.addPass(new RenderPass(scene, camera));
    this.#composer.addPass(this.#mend);
    this.#composer.addPass(this.#bloom);
    this.#composer.addPass(this.#across);
    this.#composer.addPass(this.#down);
    this.#composer.addPass(this.#grade);
    this.#composer.addPass(new OutputPass());
  }

  /** Fits the picture to a size in CSS pixels. */
  resize(width: number, height: number, pixelRatio: number): void {
    this.#composer.setPixelRatio(pixelRatio);
    this.#composer.setSize(width, height);
    this.#set(
      this.#mend,
      'uPixel',
      new Vector2(1 / (width * pixelRatio), 1 / (height * pixelRatio)),
    );
    this.#width = width;
    this.#height = height;
  }

  /** Draws one frame. */
  render(night: number, map: number): void {
    const radius = 0.0135 * this.tilt;
    const aspect = this.#height / this.#width;
    this.#set(this.#across, 'uStep', new Vector2(radius * aspect, 0));
    this.#set(this.#down, 'uStep', new Vector2(0, radius));
    this.#set(this.#across, 'uAmount', this.tilt);
    this.#set(this.#down, 'uAmount', this.tilt);
    this.#set(this.#grade, 'uNight', night);
    this.#set(this.#grade, 'uMap', map);
    this.#bloom.strength = (0.24 + night * 0.4) * (1 - map * 0.8);
    this.#composer.render();
  }

  dispose(): void {
    this.#composer.dispose();
  }

  #set(pass: ShaderPass, name: string, value: unknown): void {
    const uniform = pass.uniforms[name];
    if (uniform) uniform.value = value;
  }
}
