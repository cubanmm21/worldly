/**
 * Animals for the model gallery (gallery.html), for development only:
 * ?show=dogs shows every dog side by side; &pose=all shows every pose of
 * one (&dog=noxus); &face= turns them. &strip=8 shows eight moments of one
 * stride, one behind the other, of a dog that goes &speed= metres a second.
 * ?show=goats shows a herd after &age= seconds of its life; &many=, &sort=kid,
 * &seed=, &peg=1, &face=, and &apart= metres choose it, and &run=1 has it run.
 *
 * Depends on: three.js, content/data/animals.json, dog.ts, dogGait.ts, goatHerd.ts.
 */
import { Group } from 'three';
import data from '../../../content/data/animals.json';
import { animalSchema, type Animal } from '../../../core/animals';
import type { Look } from '../look';
import { Dog } from './dog';
import { gaitFor, GAITS } from './dogGait';
import { DOG_POSES } from './dogPoses';
import { herdNow, type GoatPlace } from './goatHerd';

/** Every dog, or every pose of one. */
export function showDogs(look: Look): Promise<{ group: Group; update: (seconds: number) => void }> {
  const query = new URLSearchParams(location.search);
  const group = new Group();
  const animals = data.animals.map((entry) => animalSchema.parse(entry));
  const one = animals.find((a) => a.id === query.get('dog'));
  const strip = Number(query.get('strip') ?? 0);
  if (one && strip > 0) return Promise.resolve(moments(one, look, strip, query));
  const every = query.get('pose') === 'all';
  const pose = DOG_POSES.find((p) => p === query.get('pose')) ?? 'stand';
  const shown = (one ? [one] : animals).flatMap((animal) =>
    (every ? DOG_POSES : [pose]).map((p) => ({ animal, pose: p })),
  );
  const columns = every ? 4 : shown.length;
  const dogs = shown.map(({ animal, pose: p }, i) => {
    const dog = new Dog(animal.looks, look, i * 0.37);
    dog.play(p);
    dog.speed = p === 'run' ? 4 : 0.9;
    dog.joy = Number(query.get('joy') ?? 0.3);
    dog.group.position.set(
      ((i % columns) - (columns - 1) / 2) * 1.05,
      0,
      -Math.floor(i / columns) * 1.2,
    );
    dog.group.rotation.y = (Number(query.get('face') ?? 0) * Math.PI) / 180;
    group.add(dog.group);
    return dog;
  });
  return Promise.resolve({
    group,
    update: (seconds) => {
      for (const dog of dogs) dog.update(seconds);
    },
  });
}

/** A herd of goats, after some seconds of living. */
export function showGoats(
  look: Look,
): Promise<{ group: Group; update: (seconds: number) => void }> {
  const query = new URLSearchParams(location.search);
  const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
  const many = number('many', 9);
  const columns = Math.ceil(Math.sqrt(many));
  const apart = number('apart', 1.5);
  const sort = (['kid', 'nanny', 'billy'] as const).find((s) => s === query.get('sort'));
  const places = Array.from({ length: many }, (_, i): GoatPlace => {
    const x = ((i % columns) - (columns - 1) / 2) * apart;
    const z = -Math.floor(i / columns) * apart;
    return {
      x,
      z,
      facing: (number('face', 60) * Math.PI) / 180,
      seed: number('seed', 1) + i,
      ...(sort && { sort }),
      ...(query.get('peg') === '1' && { peg: { x: x + 0.75, z: z + 0.2 } }),
    };
  });
  const herd = herdNow(places, look, () => 0);
  const runs = query.get('run') === '1';
  const live = (seconds: number): void => {
    if (runs) herd.run(seconds, (i) => ({ ...(places[i] ?? { x: 0, z: 0, facing: 0 }) }));
    else herd.live(seconds);
  };
  for (let t = 0; t < number('age', 0); t += 1 / 60) live(1 / 60);
  live(0);
  return Promise.resolve({ group: herd.group, update: query.has('age') ? () => undefined : live });
}

/** One dog at so many moments of the same stride, for looking at a gait frame by frame. */
function moments(
  animal: Animal,
  look: Look,
  count: number,
  query: URLSearchParams,
): { group: Group; update: () => void } {
  const group = new Group();
  const speed = Number(query.get('speed') ?? 1);
  const turning = Number(query.get('turning') ?? 0);
  for (let i = 0; i < count; i++) {
    const dog = new Dog(animal.looks, look, 0.1);
    dog.play('run');
    dog.speed = speed;
    const { shoulder } = dog.size;
    const stride = (GAITS[gaitFor(speed, shoulder)].stride * shoulder) / speed;
    let [x, z, facing] = [0, 0, 0];
    // Two seconds and more to get going, and then on to this moment.
    const frames = Math.round(120 + ((Math.ceil(2 / stride) + i / count) * stride - 2) * 60 + 60);
    for (let frame = 0; frame < frames; frame++) {
      facing += turning / 60;
      x += (Math.sin(facing) * speed) / 60;
      z += (Math.cos(facing) * speed) / 60;
      dog.group.position.set(x, 0, z);
      dog.group.rotation.set(0, facing, 0);
      dog.update(1 / 60, { x, z, facing, heightAt: () => 0 });
    }
    dog.group.position.set(((i % 4) - 1.5) * 1.05, 0, -Math.floor(i / 4) * 0.95);
    dog.group.rotation.y = (Number(query.get('face') ?? 90) * Math.PI) / 180;
    group.add(dog.group);
  }
  return { group, update: () => undefined };
}
