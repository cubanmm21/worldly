/**
 * Tests that mistakes in story data are found, each with a message that says
 * where it is and what to do.
 *
 * Depends on: vitest, storyChecks.ts, core/storyFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import { conditionSchema } from '../core/conditions';
import type { GameContent } from '../core/content';
import { effectSchema } from '../core/effects';
import { questSchema } from '../core/quests';
import { storyContent } from '../core/storyFixtures';
import { brokenLinks } from './gameData';

const quest = storyContent.quests['lost-satchel']!;
const point = storyContent.points['satchel']!;
const wren = storyContent.residents['wren']!;
const problems = (change: Partial<GameContent>): string =>
  brokenLinks({ ...storyContent, ...change }).join('\n');

describe('the checks of the story', () => {
  it('find nothing wrong with the sample', () => {
    expect(brokenLinks(storyContent)).toEqual([]);
  });

  it.each<[string, Partial<GameContent>, string]>([
    [
      'a spot that is not there',
      { points: { satchel: { ...point, place: { settlement: 'ashfield', spot: 'nowhere' } } } },
      'Point "satchel" is at the spot "nowhere", which "ashfield" does not have. It has: ',
    ],
    [
      'a settlement that is not there',
      { points: { satchel: { ...point, place: { settlement: 'ashfeld', thing: 'well' } } } },
      'is in the settlement "ashfeld", which does not exist. There are: ashfield',
    ],
    [
      'a stage that never comes',
      {
        quests: {
          a: { ...quest, stages: quest.stages.map((s) => ({ ...s, doneWhen: undefined })) },
        },
      },
      'can never reach "return". Give the stage before it "doneWhen"',
    ],
    [
      'a quest that never begins',
      { quests: { ...storyContent.quests, other: { ...quest, id: 'other' } } },
      'Quest "other" is never begun.',
    ],
    [
      'a flag that nothing sets',
      { points: { satchel: { ...point, when: [{ flag: 'typo' }] } } },
      'Point "satchel" asks for the flag "typo", which nothing ever sets.',
    ],
    [
      'a memory of a choice that is not kept',
      { points: { satchel: { ...point, when: [{ said: 'wren/back/give' }] } } },
      'asks who said "wren/back/give", but there is no such choice marked "once"',
    ],
    [
      'dialogue behind one that always counts',
      { residents: { wren: { ...wren, scenes: [...wren.scenes].reverse() } } },
      'Resident "wren" has "scenes" after one without "when"',
    ],
  ])('find %s', (_, change, message) => {
    expect(problems(change)).toContain(message);
  });
});

describe('the schemas', () => {
  const messageOf = (schema: typeof conditionSchema | typeof effectSchema, data: unknown) =>
    schema.safeParse(data).error?.issues[0]?.message;

  it('say which condition or effect is unknown, and what is wrong in a known one', () => {
    expect(messageOf(conditionSchema, { flg: 'x' })).toMatch(
      /^"flg" is not a condition\. There are: flag, /,
    );
    expect(messageOf(effectSchema, { startQuets: 'x' })).toContain('"startQuets" is not an effect');
    expect(messageOf(conditionSchema, { quest: 'x' })).toContain('Say one of "is"');
    expect(messageOf(effectSchema, { endQuest: 'x', as: 'won' })).toContain('as: ');
    expect(messageOf(conditionSchema, { not: { flg: 'x' } })).toContain('"flg" is not a condition');
  });

  it('refuse an ID used twice in one quest', () => {
    const twice = { ...quest, stages: [quest.stages[0], quest.stages[0]] };
    expect(questSchema.safeParse(twice).error?.issues[0]?.message).toContain('used twice');
  });
});
