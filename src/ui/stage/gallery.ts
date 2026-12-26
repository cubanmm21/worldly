/**
 * The model gallery (gallery.html): shows models on a patch of plain ground,
 * in the game's own light. For development only.
 *
 * The address chooses what is shown and how, for example
 * gallery.html?show=figures&hour=17&distance=8&turn=30&pitch=25&x=0&y=1&z=0
 *
 * To add models, write a function that returns them and list it in `EXHIBITS`.
 *
 * Depends on: three.js, showroom.ts (ground, sky, and light), and the models shown.
 */
import { Group, Vector3 } from 'three';
import type { Look } from './look';
import { Showroom } from './showroom';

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
  looks: async (l) => (await import('./figure/exhibits')).showLooks(l),
  deed: async (l) => (await import('./figure/exhibits')).showDeed(l),
  fit: async (l) => (await import('./figure/exhibits')).showFit(l),
  walk: async (l) => (await import('./figure/exhibits')).showWalk(l),
  foe: async (l) => (await import('./fight/exhibits')).showFoes(l),
  camp: async (l) => (await import('./cast/exhibits')).showCamp(l),
  dogs: async (l) => (await import('./animal/exhibits')).showDogs(l),
  goats: async (l) => (await import('./animal/exhibits')).showGoats(l),
  houses: async (l) => (await import('./town/exhibits')).houses(l),
  fixtures: async (l) => (await import('./town/exhibits')).fixtures(l),
  army: async (l) => (await import('./town/exhibits')).army(l),
  wild: async (l) => (await import('./town/exhibits')).wild(l),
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

const room = new Showroom();
const { camera, look, renderer, scene } = room;
document.body.style.margin = '0';
document.body.style.overflow = 'hidden';
document.body.append(renderer.domElement);
room.finish.tilt = number('tilt', 0.35);
const resize = (): void => {
  room.resize(innerWidth, innerHeight);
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
  room.render(number('hour', 16), target, Math.max(12, distance * 1.2));
});
