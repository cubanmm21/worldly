/**
 * Tests for the goblins about their camp (camp.ts): all of the real camp are
 * made, few bodies serve them all, they hold what they use, the warchief leaves
 * her sack where she drops it, and all are gone when the story takes them away.
 *
 * Depends on: vitest, three.js, gameData.ts, core (staging, tableaux), camp.ts,
 * goblinDoings.ts, look.ts.
 */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { gameData } from '../../../content/gameData';
import { atMoment } from '../../../core/staging.testing';
import { CREATURE_DOINGS, creaturePlaces, type CreaturePlace } from '../../../core/tableaux';
import { createLook } from '../look';
import { Camp } from './camp';
import { POT } from './goblinDoings';

const FRAME = 1 / 30;
const look = createLook();
const rim = atMoment({ chapter: 'recon', stage: 'the-rim' });
const quiet = creaturePlaces(rim, gameData);
const filmed = creaturePlaces(
  { ...rim, film: [{ words: 'Look.', shows: 'hollow-she-comes' }] },
  gameData,
);

const newCamp = (): Camp => new Camp(look, () => 0, gameData.foes, 30);
/** Lets time pass in a camp that is looked at from its middle. */
function pass(camp: Camp, places: readonly CreaturePlace[], seconds: number, isHidden = false) {
  const { x, z } = places[0] ?? { x: 0, z: 0 };
  const seenFrom = () => 5;
  for (let t = 0; t < seconds; t += FRAME) {
    const deadline = performance.now() + 2000;
    camp.update({ seconds: FRAME, x, z, seenFrom, places, isHidden, deadline });
  }
}

/** One goblin at the middle of nowhere, doing something. */
const alone = (doing: (typeof CREATURE_DOINGS)[number], foe = 'goblin'): CreaturePlace => ({
  ...{ x: 0, z: 0, faceX: 0, faceZ: 1, id: doing, by: [] },
  creature: { foe, doing, place: { site: 'rooks-hollow' } },
});

describe('the camp', () => {
  it('has everybody made, from few bodies, and none left once they are gone', () => {
    const camp = newCamp();
    pass(camp, quiet, 1);
    expect(camp.busy).toBe(false);
    expect(camp.all).toHaveLength(25);
    const shapes = new Set<unknown>();
    camp.group.traverse((o) => {
      if ('isSkinnedMesh' in o && 'geometry' in o) shapes.add(o.geometry);
    });
    // Near and far, two bodies at most for each of the nine kinds.
    expect(shapes.size).toBeLessThanOrEqual(2 * 2 * 9);
    pass(camp, [], FRAME);
    expect(camp.all).toHaveLength(0);
    expect(camp.group.children).toHaveLength(0);
  });

  it('has the warchief walk out with a sack and leave it there, once she can be seen', () => {
    const camp = newCamp();
    pass(camp, quiet, 1);
    const chief = camp.all.find((d) => d.id === 'hollow-skreel')!;
    const start = { x: chief.x, z: chief.z };
    pass(camp, filmed, 3, true);
    expect({ x: chief.x, z: chief.z }).toEqual(start);
    const place = filmed.find((p) => p.id === chief.id)!;
    pass(camp, filmed, 7);
    expect(Math.hypot(chief.x - place.x, chief.z - place.z)).toBeLessThan(0.1);
    // Twenty-five goblins and the sack, which lies on the ground near her.
    expect(camp.group.children).toHaveLength(26);
    const sack = camp.group.children.at(-1)!.position;
    expect(sack.y).toBeLessThan(0.3);
    expect(Math.hypot(sack.x - chief.x, sack.z - chief.z)).toBeLessThan(1.6);
  });

  it.each(CREATURE_DOINGS)('keeps out of the ground while it does this: %s', (doing) => {
    const camp = newCamp();
    pass(camp, [alone(doing, doing === 'sleep' ? 'goblin-archer' : 'goblin')], 2);
    const [one] = camp.all;
    const hand = new Vector3();
    for (const side of ['L', 'R'] as const) {
      one?.goblin.handAt(side, hand);
      expect(Number.isFinite(hand.y)).toBe(true);
      expect(hand.y).toBeGreaterThan(doing === 'dangle' ? -0.3 : -0.02);
    }
  });

  it('has both hands of the cook on the ladle, which is in the pot', () => {
    const camp = newCamp();
    pass(camp, [alone('stir')], 2);
    const { goblin } = camp.all[0]!;
    const [right, left] = [new Vector3(), new Vector3()];
    for (let i = 0; i < 40; i++) {
      pass(camp, [alone('stir')], FRAME);
      goblin.handAt('R', right);
      goblin.handAt('L', left);
      const pot = new Vector3(0, POT.dips, POT.ahead);
      // The other hand is close to the line from the lower hand through the pot.
      const along = right.clone().sub(pot).normalize();
      const off = left.clone().sub(pot).projectOnPlane(along).length();
      expect(off).toBeLessThan(0.13);
    }
  });
});
