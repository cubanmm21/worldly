/**
 * A showroom: a patch of plain ground in the game's own light, to look at
 * models on. The model gallery (gallery.ts) and the editor's Assets room
 * (editor/see/viewer.ts) are both built on it. For development only.
 *
 * Depends on: three.js, look.ts, sky.ts, post.ts.
 */
import {
  ACESFilmicToneMapping,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
  type Vector3,
} from 'three';
import { createLook, dress } from './look';
import { Finish } from './post';
import { Sky } from './sky';

/** Ground, sky, and a camera, with nothing on the ground yet. */
export class Showroom {
  readonly look = createLook();
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(28, 1, 0.2, 3000);
  readonly renderer = new WebGLRenderer({ antialias: false });
  readonly finish: Finish;
  /** The plain ground. Hide it for things that bring their own. */
  readonly ground: Mesh;
  readonly #sky: Sky;

  constructor() {
    const { look, renderer, scene } = this;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    look.uShroud.value = 0;
    look.uHazeDensity.value = 0.0005;
    this.#sky = new Sky(look);
    this.ground = new Mesh(
      new PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
      dress(new MeshStandardMaterial({ color: '#8d9a58', roughness: 1 }), look),
    );
    this.ground.receiveShadow = true;
    scene.add(this.#sky.group, this.ground);
    this.finish = new Finish(renderer, scene, this.camera);
  }

  /** Fits the picture to a size in CSS pixels. */
  resize(width: number, height: number): void {
    const ratio = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height);
    this.finish.resize(width * ratio, height * ratio);
    this.look.uHeight.value = height * ratio;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Draws a frame at a time of day (0 to 24), with shadows `reach` metres around `focus`. */
  render(hour: number, focus: Vector3, reach: number): void {
    this.#sky.update(hour, focus, reach);
    this.finish.render(this.look.uNight.value);
  }
}
