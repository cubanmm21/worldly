/**
 * Robots that play whole battles of a story: a hero with companions, minds for
 * everyone. Tests use them to see that every stage comes, and
 * scripts/battles.cost.ts to see how hard each is. Used only by *.test.ts and
 * *.cost.ts files.
 *
 * Depends on: appearance.ts, character.ts, rng.ts, testFixtures.ts; the rules of
 * this folder and robots.testing.ts.
 */
import { startingOutfit } from '../appearance';
import { gainXp, xpForLevel } from '../character';
import { seedRng } from '../rng';
import { testContent } from '../testFixtures';
import { openBattle, placeInGroup } from './battle';
import type { FightEvent } from './events';
import type { Battlefield } from './field';
import type { Fight, Fighter } from './fight';
import { characterFighter } from './fighters';
import { FIELD_RADIUS } from './landField';
import { EARLY_CLASSES, newHero, type EarlyClass } from './robots.testing';
import { sketch } from './sketch.testing';
import { beginFight } from './turns';

/** Where the middle of these battles is, in metres. */
export const MIDDLE = { x: 0, z: 0 } as const;

/** Open ground, as large as the field of a fight in the game. */
export function openGround(): Battlefield {
  const field = sketch([''], 40);
  return { ...field, holds: (x, z) => x * x + z * z <= FIELD_RADIUS ** 2 };
}

/** A hero of a class and one companion of each other class, all of a level. */
export function company(hero: EarlyClass, level = 1, draughts = 1): Fighter[] {
  return [hero, ...EARLY_CLASSES.filter((c) => c !== hero)].map((classId, i) => {
    const character = newHero(classId);
    for (let l = 1; l < level; l++) gainXp(testContent, character, xpForLevel(l));
    const kit = { outfit: startingOutfit(classId, 'aldermark'), draughts, bandages: 1, rank: 1 };
    const fighter = characterFighter(testContent, character, kit, MIDDLE, i === 0);
    return i === 0 ? fighter : { ...fighter, id: `friend-${classId}`, name: classId };
  });
}

/** Begins a battle in one of its ways. */
export function openedBattle(
  seed: string,
  field: Battlefield,
  battleId: string,
  way: string,
  party: readonly Fighter[],
): { fight: Fight; events: FightEvent[] } {
  const opening = openBattle(testContent, battleId, way, MIDDLE);
  return beginFight(
    {
      rng: seedRng(`battle:${seed}`),
      centre: MIDDLE,
      dark: false,
      fighters: [
        ...party.map((f, i) => ({ ...f, ...placeInGroup(opening.party, i) })),
        ...opening.fighters,
      ],
      unnoticed: opening.unnoticed,
      battle: opening.battle,
      ground: opening.ground,
    },
    field,
    testContent,
  );
}
