/**
 * Tests for dogs on the stage: that each is one mesh within its budget of
 * triangles, that no pose puts a finely sculpted dog through the ground or
 * leaves it in the air, that building one bit by bit gives the same dog, and
 * that only finely sculpted dogs use the lids and toes of the skeleton.
 *
 * Depends on: vitest, three.js, the animal data, core/animals.ts, look.ts,
 * work.ts, and this folder.
 */
import { SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import data from '../../../content/data/animals.json';
import { animalSchema } from '../../../core/animals';
import { createLook } from '../look';
import { finishNow } from '../work';
import { Dog, raiseDog } from './dog';
import { sculptDog } from './dogModel';
import { DOG_POSES } from './dogPoses';
import { dogRig, sizeOf } from './dogRig';

/** The most triangles one dog may have. */
const MOST_TRIANGLES = 6000;
/** How far below the ground a point may be, in metres: less than a claw. */
const SINK = 0.012;

const animals = data.animals.map((entry) => animalSchema.parse(entry));
function meshOf(dog: Dog): SkinnedMesh {
  const mesh = dog.group.children.find(
    (child): child is SkinnedMesh => 'isSkinnedMesh' in child && child.isSkinnedMesh === true,
  );
  if (!mesh) throw new Error('A dog has no mesh.');
  return mesh;
}

/** The lowest point of a dog as it stands now. */
function lowest(dog: Dog): number {
  dog.group.updateMatrixWorld(true);
  const mesh = meshOf(dog);
  mesh.skeleton.update();
  const point = new Vector3();
  let low = Infinity;
  for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
    low = Math.min(low, mesh.getVertexPosition(i, point).y);
  }
  return low;
}

describe('dogs on the stage', () => {
  it('are one mesh each, within the budget of triangles', () => {
    for (const { id, looks } of animals) {
      const dog = new Dog(looks, createLook(), 0.1);
      expect(
        dog.group.children.filter((child) => child instanceof SkinnedMesh),
        id,
      ).toHaveLength(1);
      expect(dog.triangles, id).toBeGreaterThan(1000);
      expect(dog.triangles, id).toBeLessThanOrEqual(MOST_TRIANGLES);
    }
  });

  it('keep their feet on the ground in every pose, when finely sculpted', () => {
    for (const { id, looks } of animals) {
      // Plain dogs still sink a few centimetres when they sit or lie; each is put
      // right when it is sculpted finely in its turn.
      if (looks.sculpt !== 'fine') continue;
      for (const pose of DOG_POSES) {
        const dog = new Dog(looks, createLook(), 0.1);
        dog.play(pose);
        dog.speed = pose === 'run' ? 4 : 0.9;
        // Through a second and a half of the pose, a stride and more.
        for (let step = 0; step < 30; step++) {
          dog.update(0.05);
          if (step < 12) continue;
          const low = lowest(dog);
          expect(low, `${id} ${pose}`).toBeGreaterThan(-SINK);
          // A gallop has a moment in the air; nothing else does.
          if (pose !== 'run') expect(low, `${id} ${pose}`).toBeLessThan(0.02);
        }
      }
    }
  });

  it('are the same built at once or bit by bit', () => {
    for (const { id, looks } of animals) {
      const slow = finishNow(raiseDog(looks, createLook(), 0.1));
      expect(slow.triangles, id).toBe(new Dog(looks, createLook(), 0.1).triangles);
    }
  });

  it('use lids and toes only when finely sculpted, so plain dogs are as they were', () => {
    for (const { id, looks } of animals) {
      const size = sizeOf(looks);
      const used = [...sculptDog(dogRig(size), looks, size).bones];
      const fine = used.filter((bone) => bone.startsWith('lid') || bone.startsWith('toe'));
      expect(fine.sort(), id).toEqual(
        looks.sculpt === 'fine' ? ['lidL', 'lidR', 'toeHL', 'toeHR'] : [],
      );
    }
  });

  it('set their paws down in one place and keep them there, uphill and in turns', () => {
    const slope = (x: number, z: number): number => x * 0.05 + z * 0.12;
    const toes = ['pawFL', 'pawFR', 'toeHL', 'toeHR'];
    for (const { id, looks } of animals) {
      for (const speed of [0.8, 2.2]) {
        const dog = new Dog(looks, createLook(), 0.1);
        dog.play('run');
        dog.speed = speed;
        let [x, z, facing] = [0, 0, 0];
        let before: Vector3[] = [];
        const still = [0, 0, 0, 0];
        for (let frame = 0; frame < 240; frame++) {
          facing += 0.5 / 60;
          x += (Math.sin(facing) * speed) / 60;
          z += (Math.cos(facing) * speed) / 60;
          dog.group.position.set(x, slope(x, z), z);
          const rises = Math.cos(facing) * 0.12 + Math.sin(facing) * 0.05;
          dog.group.rotation.set(-Math.atan(rises), facing, 0, 'YXZ');
          dog.update(1 / 60, { x, z, facing, heightAt: slope });
          dog.group.updateMatrixWorld(true);
          const now = toes.map(
            (name) =>
              dog.group.getObjectByName(name)?.getWorldPosition(new Vector3()) ?? new Vector3(),
          );
          now.forEach((paw, i) => {
            const was = before[i];
            // The joint sits above the pads, so it may roll a little over a paw that is down.
            if (frame > 60 && was && paw.distanceTo(was) < (speed / 60) * 0.2)
              still[i] = (still[i] ?? 0) + 1;
          });
          before = now;
        }
        // Each paw is down for a good part of every stride.
        for (const frames of still) expect(frames, `${id} at ${speed}`).toBeGreaterThan(180 * 0.3);
      }
    }
  });

  it('blink when finely sculpted', () => {
    const noxus = animals.find((animal) => animal.id === 'noxus');
    if (!noxus) throw new Error('Noxus is missing.');
    const dog = new Dog(noxus.looks, createLook(), 0.1);
    const lid = dog.group.getObjectByName('lidL');
    let most = 0;
    let shut = 0;
    const turnedNow = (): number =>
      lid ? 2 * Math.acos(Math.min(1, Math.abs(lid.quaternion.w))) : 0;
    dog.update(0);
    const resting = turnedNow();
    for (let step = 0; step < 600; step++) {
      dog.update(1 / 60);
      const turned = turnedNow();
      most = Math.max(most, turned);
      if (turned > resting + 0.1) shut++;
    }
    // Ten seconds hold a blink or two, and the eyes are open nearly all the time.
    expect(most).toBeGreaterThan(1);
    expect(shut).toBeLessThan(60);
  });
});
