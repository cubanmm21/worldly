/**
 * The clouds between the world and its map: puffs in three layers that the
 * camera rises through. Drawn over the finished picture, and only when there
 * are any.
 *
 * Depends on: three.js, look.ts.
 */
import { ShaderMaterial, Vector2, type WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { LOOK_GLSL, type Look } from './look';

/** Draws the clouds. */
export class Clouds {
  readonly #size = { value: new Vector2(1, 1) };
  readonly #cover = { value: 0 };
  readonly #rise = { value: 0 };
  readonly #dark = { value: 0 };
  readonly #material: ShaderMaterial;
  readonly #quad: FullScreenQuad;

  constructor(look: Look) {
    this.#material = new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...look,
        uSize: this.#size,
        uCover: this.#cover,
        uRise: this.#rise,
        uDark: this.#dark,
      },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
varying vec2 vUv; uniform vec2 uSize; uniform float uCover; uniform float uRise; uniform float uDark;
${LOOK_GLSL}
float puffs(vec2 p) {
  float n = lookNoise(p) * 0.52 + lookNoise(p * 2.03 + 11.0) * 0.27 + lookNoise(p * 4.1 + 5.0) * 0.14 + lookNoise(p * 8.3) * 0.07;
  return n;
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uSize.x / uSize.y, 1.0);
  float thick = 0.0, lit = 0.0, total = 0.0;
  for (int i = 0; i < 3; i++) {
    // Rising, each layer comes from far above as wide puffs, and falls away below as small ones.
    float part = fract(uRise * 0.9 + float(i) / 3.0);
    float weight = sin(3.14159 * part);
    float turn = float(i) + floor(uRise * 0.9 + float(i) / 3.0) * 3.0;
    vec2 q = p * exp2(part * 3.0) * 1.15 + turn * 23.7 + uTime * vec2(0.03, 0.012);
    float n = puffs(q);
    thick += n * weight;
    // Light falls from the upper left.
    lit += (n - puffs(q + vec2(0.16, -0.2))) * weight;
    total += weight;
  }
  thick /= total; lit /= total;
  // They roll in from the edges, and part in the middle: the edges are always farther along.
  vec2 side = abs(vUv - 0.5) * 2.0;
  float rim = clamp(mix(max(side.x, side.y), length(side) * 0.8, 0.5), 0.0, 1.0);
  float here = clamp(uCover * 2.3 - (1.0 - rim) * 1.3, 0.0, 1.0);
  float need = mix(1.02, 0.0, here);
  float cover = smoothstep(need - 0.2, need + 0.12, thick) * smoothstep(0.0, 0.12, here);
  cover = max(cover, smoothstep(0.8, 1.0, here));
  vec3 colour = mix(vec3(0.74, 0.77, 0.81), vec3(0.985, 0.965, 0.925), clamp(0.5 + lit * 2.4 + (thick - 0.5) * 0.7, 0.0, 1.0));
  colour *= mix(vec3(1.0), vec3(0.23, 0.27, 0.38), uDark);
  gl_FragColor = vec4(colour, cover);
}`,
    });
    this.#quad = new FullScreenQuad(this.#material);
  }

  /**
   * Draws over what is on the screen. `cover` and `dark` go from 0 to 1;
   * `height` is the camera's (see cameraRig.ts).
   */
  render(renderer: WebGLRenderer, cover: number, height: number, dark: number): void {
    if (cover < 0.004) return;
    this.#cover.value = cover;
    this.#dark.value = dark;
    this.#rise.value = Math.log(height);
    renderer.getSize(this.#size.value);
    renderer.setRenderTarget(null);
    // The picture under it must stay.
    renderer.autoClear = false;
    this.#quad.render(renderer);
    renderer.autoClear = true;
  }

  dispose(): void {
    this.#material.dispose();
    this.#quad.dispose();
  }
}
