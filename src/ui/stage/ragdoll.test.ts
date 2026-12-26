/**
 * Tests of limp bodies: they fall, stay in one piece, do not sink into the ground,
 * bend only the way joints bend, and come to rest soon.
 */
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { dogLimp } from './animal/dogLimp';
import { dogRig, sizeOf } from './animal/dogRig';
import { wolfLooks } from './animal/wolf';
import { PERSON_LIMP } from './figure/personLimp';
import { createRig } from './figure/skeleton';
import { Solver } from './figure/solve';
import { Ragdoll, type LastBlow } from './ragdoll';

const WOLF_SIZE = sizeOf(wolfLooks(0.8, false, 3));
const FLAT = (): number => 0;
const HILL = (x: number, z: number): number => x * 0.35 - z * 0.2;
const BODIES = {
  person: () => ({ rig: createRig(0.17), limp: PERSON_LIMP }),
  wolf: () => ({ rig: dogRig(WOLF_SIZE), limp: dogLimp(WOLF_SIZE) }),
};
const BLOWS: readonly LastBlow[] = [0, 1.6, 3.1, -1.6].flatMap((from, i) =>
  [0.1, 1].map((force) => ({ from, force, self: (i * 0.29 + force * 0.4) % 1 })),
);

/** Lets a body fall, looking at it in every frame. */
function drop(
  kind: keyof typeof BODIES,
  blow: LastBlow,
  ground: (x: number, z: number) => number,
  look?: (doll: Ragdoll, seconds: number) => void,
): { doll: Ragdoll; solver: Solver; seconds: number } {
  const { rig, limp } = BODIES[kind]();
  const solver = new Solver(rig);
  const doll = new Ragdoll(rig, limp);
  doll.start(solver, blow);
  let seconds = 0;
  while (!doll.resting && seconds < 8) {
    doll.update(1 / 60, ground);
    doll.apply(solver);
    seconds += 1 / 60;
    look?.(doll, seconds);
  }
  return { doll, solver, seconds };
}

describe.each(['person', 'wolf'] as const)('a limp %s', (kind) => {
  const limp = BODIES[kind]().limp;

  it('does not jump when it is let go', () => {
    const { rig } = BODIES[kind]();
    const solver = new Solver(rig);
    const before = solver.turns.map((turn) => turn.clone());
    const places = solver.places.map((place) => place.clone());
    const doll = new Ragdoll(rig, limp);
    doll.start(solver, { from: 0, force: 0, self: 0.4 });
    doll.apply(solver);
    before.forEach((turn, i) => {
      expect(turn.angleTo(solver.turns[i] as Quaternion)).toBeLessThan(0.02);
      expect((places[i] as Vector3).distanceTo(solver.places[i] as Vector3)).toBeLessThan(0.01);
    });
  });

  it.each([
    ['level ground', FLAT],
    ['a hillside', HILL],
  ])('falls and comes to rest on %s, in one piece', (_, ground) => {
    for (const blow of BLOWS) {
      const { doll, seconds } = drop(kind, blow, ground, (now) => {
        for (const [name, { thick }] of Object.entries(limp.points)) {
          const at = now.point(name);
          expect(Number.isFinite(at.x + at.y + at.z)).toBe(true);
          expect(at.y - ground(at.x, at.z)).toBeGreaterThan(thick * 0.6);
        }
      });
      expect(seconds).toBeLessThan(5.2);
      const { rig } = BODIES[kind]();
      const rest = new Ragdoll(rig, limp);
      for (const [a, b] of limp.rods) {
        const own = rest.point(a).distanceTo(rest.point(b));
        expect(Math.abs(doll.point(a).distanceTo(doll.point(b)) - own)).toBeLessThan(0.02);
      }
      // It lies: nothing of the trunk is higher than it is thick.
      const high = kind === 'person' ? 'heart' : 'withers';
      const at = doll.point(high);
      expect(at.y - ground(at.x, at.z)).toBeLessThan(0.36);
    }
  });

  it('puts the bones where the points are', () => {
    const { doll, solver } = drop(kind, { from: 0.5, force: 0.7, self: 0.3 }, FLAT);
    solver.refresh();
    for (const [name, { bone, at = [0, 0, 0] }] of Object.entries(limp.points)) {
      const shown = new Vector3(...at).applyQuaternion(solver.turn(bone)).add(solver.place(bone));
      expect(shown.distanceTo(doll.point(name)), name).toBeLessThan(0.09);
    }
  });
});

it('ends the same whether it was seen falling or not', () => {
  const blow = { from: 0, force: 0.6, self: 0.7 };
  const { doll } = drop('person', blow, FLAT);
  const { rig, limp } = BODIES.person();
  const other = new Ragdoll(rig, limp);
  other.start(new Solver(rig), blow);
  other.settle(FLAT);
  expect(other.point('skull').distanceTo(doll.point('skull'))).toBeLessThan(1e-6);
});

it('gathers itself without a jump when it is held up again', () => {
  const { doll, solver } = drop('person', { from: 0, force: 0.6, self: 0.2 }, FLAT);
  const { rig } = BODIES.person();
  const pose = new Solver(rig);
  // The pose moves the bones first, every frame.
  const hold = (): void => {
    for (const { bone } of PERSON_LIMP.bones) solver.bend(bone, new Quaternion());
    solver.shift('hips', 0, 0.84, 0);
  };
  const before = solver.place('hips').clone();
  doll.stop();
  let last = before;
  for (let i = 0; i < 40; i++) {
    hold();
    doll.update(1 / 60, FLAT);
    doll.apply(solver);
    const now = solver.place('hips').clone();
    expect(now.distanceTo(last)).toBeLessThan(0.08);
    last = now;
  }
  expect(doll.shows).toBe(false);
  expect(last.distanceTo(pose.place('hips'))).toBeLessThan(0.01);
});

it('throws people away from the blow', () => {
  const [ahead, behind] = [0, Math.PI].map(
    (from) => drop('person', { from, force: 1, self: 0.5 }, FLAT).doll.point('skull').z,
  );
  expect(ahead).toBeLessThan(-0.4);
  expect(behind).toBeGreaterThan(0.4);
});
