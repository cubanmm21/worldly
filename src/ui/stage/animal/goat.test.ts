/**
 * Tests for goats: a shape that is cheap enough for a whole pen, feet that
 * stand where they are told, and lives that keep to their place.
 *
 * Depends on: vitest, three.js, goatCoat.ts, goatHerd.ts, goatMind.ts, goatModel.ts, goatPose.ts, goatRig.ts.
 */
import { InstancedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createLook } from '../look';
import { finishNow } from '../work';
import { GOAT_COATS } from './goatCoat';
import { herdNow, type GoatPlace } from './goatHerd';
import { GoatMind, ROAMS } from './goatMind';
import { raiseGoatModel } from './goatModel';
import { atEase, bend, feetAtRest } from './goatPose';
import { GOAT_LEGS, goatRig } from './goatRig';

const FAR_AWAY = { away: 99, toward: 0, night: 0 };
const pen = (many: number): GoatPlace[] =>
  Array.from({ length: many }, (_, i) => ({ x: (i % 6) * 1.6, z: i, facing: i, seed: i }));

describe('the shape of a goat', () => {
  const made = finishNow(raiseGoatModel());
  const triangles = (which: 'near' | 'far'): number => (made[which].index?.count ?? 0) / 3;

  it('is detailed near by and plain far away', () => {
    expect(triangles('near')).toBeLessThan(4600);
    expect(triangles('far')).toBeLessThan(1400);
  });

  it('stands on the ground, about as high as a goat', () => {
    made.near.computeBoundingBox();
    const box = made.near.boundingBox;
    expect(box?.min.y).toBeCloseTo(0, 1);
    expect(box?.max.y).toBeGreaterThan(0.9);
    expect(box?.max.y).toBeLessThan(1.3);
  });
});

describe('the pose of a goat', () => {
  const rig = goatRig();
  const hoof = (leg: string, hind: boolean): Vector3 => {
    rig.list[0]?.updateMatrixWorld(true);
    return new Vector3().setFromMatrixPosition(
      // Safe: every leg has these bones.
      (rig.list[rig.index[`${leg}${hind ? 3 : 2}`] ?? 0] as (typeof rig.list)[number]).matrixWorld,
    );
  };

  it('keeps its feet where they are while it grazes, breathes, and leans', () => {
    bend(rig, atEase(), feetAtRest());
    const before = GOAT_LEGS.map((leg) => hoof(leg, leg.startsWith('H')));
    bend(rig, { ...atEase(), neck: 1, rise: 0.004, pitch: 0.03 }, feetAtRest());
    GOAT_LEGS.forEach((leg, i) => {
      const after = hoof(leg, leg.startsWith('H'));
      expect(after.distanceTo(before[i] ?? after)).toBeLessThan(0.02);
    });
  });

  it('brings its mouth to the grass, and its body to the ground', () => {
    const head = (): number => {
      rig.list[0]?.updateMatrixWorld(true);
      const bone = rig.list[rig.index['jaw'] ?? 0];
      return bone ? new Vector3(0, -0.03, 0.16).applyMatrix4(bone.matrixWorld).y : NaN;
    };
    bend(rig, { ...atEase(), neck: 1 }, feetAtRest());
    expect(head()).toBeGreaterThan(-0.03);
    expect(head()).toBeLessThan(0.14);
    bend(rig, { ...atEase(), lieFront: 1, lieHind: 1 }, feetAtRest());
    expect(rig.list[0]?.position.y).toBeLessThan(0.26);
  });
});

describe('the life of a goat', () => {
  it('does several things, never leaves its place, and never moves in a jerk', () => {
    const mind = new GoatMind(0, { seed: 5, kid: false });
    const deeds = new Set<string>();
    let [x, z, neck] = [mind.x, mind.z, mind.stance.neck];
    for (let t = 0; t < 600; t += 1 / 30) {
      mind.update(1 / 30, FAR_AWAY);
      deeds.add(mind.deed);
      expect(Math.hypot(mind.x, mind.z)).toBeLessThanOrEqual(ROAMS + 0.01);
      expect(Math.hypot(mind.x - x, mind.z - z)).toBeLessThan(0.02);
      expect(Math.abs(mind.stance.neck - neck)).toBeLessThan(0.17);
      [x, z, neck] = [mind.x, mind.z, mind.stance.neck];
    }
    expect([...deeds]).toEqual(expect.arrayContaining(['graze', 'chew', 'lie', 'step']));
  });

  it('looks at whoever stands beside it', () => {
    const mind = new GoatMind(0, { seed: 2, kid: false });
    for (let t = 0; t < 4; t += 1 / 30) mind.update(1 / 30, { away: 1.5, toward: 1.2, night: 0 });
    expect(mind.facing + mind.stance.turn).toBeCloseTo(1.2, 0);
    expect(mind.stance.neck).toBeLessThan(0);
  });

  it('sleeps at night', () => {
    const mind = new GoatMind(0, { seed: 4, kid: true });
    for (let t = 0; t < 90; t += 1 / 30) mind.update(1 / 30, { ...FAR_AWAY, night: 1 });
    expect(mind.deed).toBe('lie');
    expect(mind.stance.shut).toBeGreaterThan(0.9);
  });
});

describe('a herd', () => {
  it('is drawn in three meshes, however many there are', () => {
    const tied = pen(31).map((place) => ({ ...place, peg: { x: place.x + 0.75, z: place.z } }));
    const herd = herdNow(tied, createLook(), () => 0);
    herd.live(1 / 60);
    const meshes = herd.group.children.filter((one) => one instanceof InstancedMesh);
    expect(meshes).toHaveLength(3);
    expect(Math.max(...meshes.map(({ count }) => count))).toBe(31);
    herd.dispose();
  });

  it('is gone once all have run out of sight', () => {
    const herd = herdNow(pen(2), createLook(), () => 0);
    expect(herd.run(0.1, (i) => (i === 0 ? { x: 1, z: 1, facing: 0 } : undefined))).toBe(true);
    expect(herd.run(0.1, () => undefined)).toBe(false);
  });

  it('has coats that differ', () => {
    expect(new Set(GOAT_COATS.map(({ main }) => main)).size).toBe(GOAT_COATS.length);
  });
});
