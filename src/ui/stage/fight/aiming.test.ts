/**
 * Tests that a click means what is shown: for every ability of every class,
 * pointing at somebody gives actions that the rules allow, one after another,
 * from beside them and from farther off.
 */
import { describe, expect, it } from 'vitest';
import {
  act,
  aimedAt,
  currentFighter,
  problemWith,
  reachOf,
  type Bout,
  type Fighter,
} from '../../../core/fight';
import { EARLY_CLASSES, heroFighter, meeting } from '../../../core/fight/robots.testing';
import { sketch } from '../../../core/fight/sketch.testing';
import { testContent } from '../../../core/testFixtures';
import { aimAt } from './aiming';

/** Nothing in anyone's way. */
const OPEN = sketch(Array.from({ length: 14 }, () => '.'.repeat(30)));

/** The turn of a hero who knows everything their class teaches, some metres from a bandit. */
function scene(classId: (typeof EARLY_CLASSES)[number], metres: number): Bout {
  const field = OPEN;
  const hero = heroFighter(classId, { x: 0, z: 0 }, 1, 6);
  const { fight } = meeting('aiming', field, [hero], ['bandit']);
  const mine = structuredClone(fight);
  mine.turn = mine.order.indexOf(hero.id);
  const me = currentFighter(mine);
  Object.assign(me, { movement: me.speed, action: true, quick: true, health: 9 });
  Object.assign(mine.fighters.find((f) => f.id !== me.id) as Fighter, {
    x: me.x + metres,
    z: me.z,
  });
  return { fight: mine, field, content: testContent };
}

describe('aiming an ability', () => {
  const taught = EARLY_CLASSES.flatMap((classId) =>
    heroFighter(classId, { x: 0, z: 0 }, 1, 6)
      .abilities.filter((id) => testContent.abilities[id]?.does !== 'shove')
      .map((id) => [classId, id] as const),
  );

  it.each(taught)('of the %s, %s, gives actions that the rules allow', (classId, abilityId) => {
    const ability = testContent.abilities[abilityId];
    if (!ability) throw new Error('It is in the data.');
    for (const metres of [1.3, 6]) {
      let bout = scene(classId, metres);
      const me = currentFighter(bout.fight);
      const foe = bout.fight.fighters.find((f) => f.id !== me.id) as Fighter;
      const onSelf = aimedAt(ability) === 'friend';
      const at = onSelf ? me : foe;
      const { actions, preview, burst } = aimAt(
        bout,
        { kind: 'ability', abilityId },
        { at: { x: 0, y: 0 }, spot: { x: at.x, z: at.z }, targetId: at.id },
        reachOf(bout, me),
      );
      // Spinning on the spot is the only one that has nobody to reach from afar.
      if (abilityId === 'whirl' && metres > 2) {
        expect(preview.problem).toBeDefined();
        continue;
      }
      expect(preview.problem).toBeUndefined();
      expect(burst !== undefined).toBe(aimedAt(ability) === 'spot');
      expect(actions.at(-1)).toMatchObject({ type: 'ability', abilityId });
      for (const action of actions) {
        expect(problemWith(bout, action)).toBeUndefined();
        bout = { ...bout, fight: act(bout.fight, bout.field, bout.content, action).fight };
      }
    }
  });
});
