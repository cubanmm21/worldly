/**
 * The model gallery (gallery.html): shows models on a patch of plain ground,
 * in the game's own light. For development only.
 *
 * The address chooses what is shown and how, for example
 * gallery.html?show=figures&hour=17&distance=8&turn=30&pitch=25&x=0&y=1&z=0
 *
 * To add models, write a function that returns them and list it in `EXHIBITS`.
 *
 * Depends on: three.js, look.ts, sky.ts, post.ts, and the models shown.
 */
import {
  ACESFilmicToneMapping,
  Group,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createLook, dress, type Look } from './look';
import { Finish } from './post';
import { Sky } from './sky';

/** Something to look at. `update` is called every frame with the seconds since the last. */
export interface Exhibit {
  readonly group: Group;
  readonly update?: (seconds: number, time: number) => void;
}

/** Everything the gallery can show, by the name used in the address. */
const EXHIBITS: Readonly<Record<string, (look: Look) => Promise<Exhibit>>> = {
  empty: () => Promise.resolve({ group: new Group() }),
  figures: async (l) => (await import('./figure/exhibits')).showFigures(l),
  figure: async (l) => (await import('./figure/exhibits')).showFigure(l),
  deed: async (l) => (await import('./figure/exhibits')).showDeed(l),
  fit: async (l) => (await import('./figure/exhibits')).showFit(l),
  walk: async (l) => (await import('./figure/exhibits')).showWalk(l),
  foe: async (l) => (await import('./fight/exhibits')).showFoes(l),
  dogs: async (l) => (await import('./animal/exhibits')).showDogs(l),
  houses: async (l) => (await import('./town/exhibits')).houses(l),
  fixtures: async (l) => (await import('./town/exhibits')).fixtures(l),
  army: async (l) => (await import('./town/exhibits')).army(l),
  town: async (l) => (await import('./town/exhibits')).town(l),
  trees: async (l) => (await import('./nature/exhibits')).showTrees(l),
  rocks: async (l) => (await import('./nature/exhibits')).showRocks(l),
  play: async () => (await import('../playExhibit')).showPlay(),
  fight: async () => (await import('../fight/fightExhibit')).showFight(),
  nature: async (l) => (await import('./nature/exhibits')).showNature(l),
};

const query = new URLSearchParams(location.search);
const number = (name: string, usual: number): number => {
  const value = Number(query.get(name) ?? usual);
  return Number.isFinite(value) ? value : usual;
};

const renderer = new WebGLRenderer({ antialias: false });
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
document.body.style.margin = '0';
document.body.style.overflow = 'hidden';
document.body.append(renderer.domElement);

const look = createLook();
look.uShroud.value = 0;
look.uHazeDensity.value = 0.0005;
const scene = new Scene();
const sky = new Sky(look);
const camera = new PerspectiveCamera(28, 1, 0.2, 3000);
const ground = new Mesh(
  new PlaneGeometry(600, 600).rotateX(-Math.PI / 2),
  dress(new MeshStandardMaterial({ color: '#8d9a58', roughness: 1 }), look),
);
ground.receiveShadow = true;
scene.add(sky.group, ground);

const finish = new Finish(renderer, scene, camera);
finish.tilt = number('tilt', 0.35);
const resize = (): void => {
  const ratio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight);
  finish.resize(innerWidth * ratio, innerHeight * ratio);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

const target = new Vector3(number('x', 0), number('y', 1), number('z', 0));
const turn = (number('turn', 0) * Math.PI) / 180;
const pitch = (number('pitch', 25) * Math.PI) / 180;
const distance = number('distance', 12);
camera.position.set(
  target.x + Math.sin(turn) * Math.cos(pitch) * distance,
  target.y + Math.sin(pitch) * distance,
  target.z + Math.cos(turn) * Math.cos(pitch) * distance,
);
camera.lookAt(target);

const exhibit = await (EXHIBITS[query.get('show') ?? 'empty'] ?? EXHIBITS['empty'])?.(look);
if (exhibit) scene.add(exhibit.group);

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const seconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  look.uTime.value = now / 1000;
  exhibit?.update?.(seconds, now / 1000);
  sky.update(number('hour', 16), target, Math.max(12, distance * 1.2));
  finish.render(look.uNight.value);
});
