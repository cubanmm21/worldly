/** Tests of the log's sentences: every kind of event, and everything a robot fight brings. */
import { describe, expect, it } from 'vitest';
import type { FightEvent } from '../../core/fight';
import { clearing, heroFighter, meeting, playFight, varied } from '../../core/fight/robots.testing';
import { testContent } from '../../core/testFixtures';
import { namesOf } from './names';
import { tell } from './tell';

const at = { x: 1, z: 2 };
const way = [at, { x: 3, z: 2 }];
const begun = meeting(
  'told',
  clearing(),
  [
    { ...heroFighter('fighter', at), name: 'Ada Marsh' },
    { ...heroFighter('ranger', at), id: 'friend', name: 'Corin Vale', hero: false },
  ],
  ['bandit', 'bandit', 'wolf'],
);
const names = namesOf(begun.fight);
const said = (event: FightEvent): string | undefined => tell(event, names, testContent);

const blow = {
  who: 'player',
  target: 'foe-1',
  from: at,
  at,
  weapon: 'longsword',
  hand: 'main',
  ranged: false,
  opening: false,
  ability: null,
  chance: 60,
} as const;
const hit = { type: 'struck', critical: false, damage: 7, healthLeft: 5, ...blow } as const;
const miss = { type: 'missed', by: 'shield', ...blow } as const;
const bite = { who: 'foe-3', target: 'player', weapon: 'jaws' } as const;

/** One or more of each kind, with what is said. The type makes sure that none is left out. */
const CASES: Readonly<
  Record<FightEvent['type'], readonly (readonly [FightEvent, string | undefined])[]>
> = {
  began: [
    [{ type: 'began', order: [], first: null }, 'The fight begins.'],
    [
      { type: 'began', order: [], first: 'party' },
      'The fight begins. They did not see you coming.',
    ],
    [{ type: 'began', order: [], first: 'foes' }, 'An ambush! They act first.'],
  ],
  round: [[{ type: 'round', round: 2 }, 'Round 2.']],
  turn: [[{ type: 'turn', who: 'player' }, undefined]],
  'turn-lost': [
    [{ type: 'turn-lost', who: 'foe-3', why: 'stunned' }, 'The wolf is too dazed to act.'],
    [{ type: 'turn-lost', who: 'foe-3', why: 'downed' }, undefined],
  ],
  moved: [
    [{ type: 'moved', who: 'player', way, manner: 'walk' }, undefined],
    [{ type: 'moved', who: 'player', way, manner: 'run' }, undefined],
    [{ type: 'moved', who: 'player', way, manner: 'jump' }, 'Ada jumps.'],
    [{ type: 'moved', who: 'player', way, manner: 'swim' }, 'Ada swims.'],
    [{ type: 'moved', who: 'player', way, manner: 'charge' }, 'Ada charges.'],
    [{ type: 'moved', who: 'player', way, manner: 'charge', together: true }, undefined],
    [{ type: 'moved', who: 'player', way, manner: 'drag' }, undefined],
  ],
  stopped: [[{ type: 'stopped', who: 'foe-1', by: 'player', at }, 'Ada stops bandit 1.']],
  struck: [
    [hit, 'Ada strikes bandit 1 with the longsword for 7.'],
    [{ ...hit, critical: true }, 'Ada strikes bandit 1 with the longsword for 7. A critical hit!'],
    [{ ...hit, weapon: 'bow', ranged: true }, 'Ada hits bandit 1 with the bow for 7.'],
    [{ ...hit, ...bite }, 'The wolf bites Ada for 7.'],
    [
      { ...hit, opening: true },
      'Bandit 1 gives an opening: Ada strikes them with the longsword for 7.',
    ],
  ],
  missed: [
    [miss, 'Ada misses bandit 1: the shield turns it.'],
    [{ ...miss, ...bite, by: 'dodge' }, 'The wolf misses Ada: they step aside.'],
    [
      { ...miss, opening: true, by: 'parry' },
      'Bandit 1 gives an opening, but Ada misses them: the blow is parried.',
    ],
  ],
  shoved: [
    [
      { type: 'shoved', who: 'player', target: 'foe-2', from: at, at, worked: true },
      'Ada shoves bandit 2.',
    ],
    [
      { type: 'shoved', who: 'player', target: 'foe-2', from: at, at, worked: false },
      'Ada shoves bandit 2, who stands firm.',
    ],
  ],
  pushed: [
    [{ type: 'pushed', who: 'foe-1', by: 'player', way }, undefined],
    [
      { type: 'pushed', who: 'foe-1', by: 'player', way, together: true },
      'Ada drags bandit 1 along.',
    ],
  ],
  collided: [
    [
      {
        type: 'collided',
        who: 'foe-1',
        at,
        into: { kind: 'thing', thing: 'cart', name: 'a cart' },
      },
      'Bandit 1 crashes into a cart.',
    ],
    [
      { type: 'collided', who: 'foe-1', at, into: { kind: 'fighter', id: 'foe-3' } },
      'Bandit 1 crashes into the wolf.',
    ],
    [
      { type: 'collided', who: 'foe-1', at, into: { kind: 'slope' } },
      'Bandit 1 crashes into the slope.',
    ],
  ],
  fell: [
    [{ type: 'fell', who: 'foe-1', from: at, at, height: 3 }, 'Bandit 1 falls 3 metres.'],
    [{ type: 'fell', who: 'foe-1', from: at, at, height: 1.2 }, 'Bandit 1 falls 1 metre.'],
  ],
  splashed: [[{ type: 'splashed', who: 'foe-1', at }, 'Bandit 1 goes into deep water.']],
  hurt: [
    [
      { type: 'hurt', who: 'player', at, cause: 'fall', damage: 4, healthLeft: 9 },
      'Ada loses 4 health in the fall.',
    ],
    [
      { type: 'hurt', who: 'player', at, cause: 'cut', damage: 4, healthLeft: 9 },
      'Ada loses 4 health.',
    ],
  ],
  condition: [
    [
      { type: 'condition', who: 'foe-3', condition: 'bleeding', gained: true },
      'The wolf is bleeding.',
    ],
    [
      { type: 'condition', who: 'foe-3', condition: 'bleeding', gained: false },
      'The wolf has stopped bleeding.',
    ],
    [{ type: 'condition', who: 'foe-3', condition: 'guarding', gained: false }, undefined],
  ],
  ability: [[{ type: 'ability', who: 'player', ability: 'whirl', at }, 'Ada uses Whirl.']],
  resisted: [
    [
      { type: 'resisted', who: 'foe-1', by: 'player', ability: 'kick-dirt' },
      'It does not work on bandit 1.',
    ],
  ],
  switched: [
    [
      { type: 'switched', who: 'player', grip: 1, main: 'knife', off: null },
      'Ada takes the knife in hand.',
    ],
    [
      { type: 'switched', who: 'player', grip: 1, main: null, off: null },
      'Ada goes on with bare fists.',
    ],
  ],
  healed: [
    [
      { type: 'healed', who: 'player', by: 'player', ability: null, amount: 9, healthLeft: 20 },
      'Ada drinks a draught and gains 9 health.',
    ],
    [
      { type: 'healed', who: 'player', by: 'friend', ability: null, amount: 9, healthLeft: 20 },
      'Corin gives Ada a draught, worth 9 health.',
    ],
  ],
  downed: [
    [{ type: 'downed', who: 'player', at, by: 'foe-3' }, 'The wolf brings Ada down.'],
    [{ type: 'downed', who: 'player', at, by: null }, 'Ada goes down.'],
  ],
  bled: [
    [{ type: 'bled', who: 'player', turnsLeft: 1 }, 'Ada is bleeding out: 1 turn left.'],
    [{ type: 'bled', who: 'player', turnsLeft: 0 }, undefined],
  ],
  steadied: [
    [
      { type: 'steadied', who: 'player', by: 'friend', bandage: true, worked: true },
      'Corin stops Ada from bleeding.',
    ],
    [
      { type: 'steadied', who: 'player', by: 'friend', bandage: false, worked: false },
      'Corin cannot stop the bleeding of Ada.',
    ],
  ],
  rose: [
    [
      { type: 'rose', who: 'player', at, alone: true, healthLeft: 9 },
      'Ada gets up again, by sheer will.',
    ],
    [
      { type: 'rose', who: 'player', at, alone: false, healthLeft: 9 },
      'Ada is back on their feet.',
    ],
  ],
  died: [[{ type: 'died', who: 'foe-1', at }, 'Bandit 1 is dead.']],
  yielded: [[{ type: 'yielded', who: 'foe-1', at }, 'Bandit 1 yields.']],
  escaped: [[{ type: 'escaped', who: 'foe-3', at }, 'The wolf gets away.']],
  ground: [[{ type: 'ground', ground: { fires: [], props: [] } }, undefined]],
  used: [
    [
      { type: 'used', who: 'player', prop: 's', does: 'save', at },
      'Ada drags something out of the fire’s way.',
    ],
    [{ type: 'used', who: 'player', prop: 'p', does: 'open', at }, 'Ada throws the pen open.'],
  ],
  stampede: [[{ type: 'stampede', ways: [way] }, 'The goats run for it.']],
  drummed: [[{ type: 'drummed', who: 'foe-1' }, undefined]],
  entered: [[{ type: 'entered', fighter: heroFighter('fighter', at) }, undefined]],
  stage: [[{ type: 'stage', stage: 'two', goal: 'Hold the gate' }, 'Hold the gate.']],
  said: [[{ type: 'said', who: 'friend', text: 'On me.' }, 'Corin: “On me.”']],
  fated: [
    [
      {
        type: 'fated',
        who: 'friend',
        by: 'flame',
        others: [],
        from: at,
        at,
        shielding: 'player',
      },
      'Corin steps in front of Ada.',
    ],
    [
      { type: 'fated', who: 'friend', by: 'bolt', others: [], from: at, at, shielding: null },
      undefined,
    ],
  ],
  routed: [[{ type: 'routed', to: at }, 'They break, and run.']],
  breathed: [[{ type: 'breathed', rested: [] }, 'There is a moment to breathe.']],
  ended: [
    [{ type: 'ended', ending: { kind: 'won', robbed: false } }, 'The fight is won.'],
    [{ type: 'ended', ending: { kind: 'lost', robbed: false } }, 'The fight is lost.'],
    [
      { type: 'ended', ending: { kind: 'lost', robbed: true } },
      'The fight is lost. They only want what you carry.',
    ],
    [{ type: 'ended', ending: { kind: 'fled', robbed: false } }, 'The party got away.'],
    [
      { type: 'ended', ending: { kind: 'yielded', robbed: false } },
      'The party laid down its arms.',
    ],
    [{ type: 'ended', ending: { kind: 'parted', robbed: false } }, 'Both sides draw back.'],
  ],
};

describe('what is told of a fight', () => {
  for (const [type, cases] of Object.entries(CASES)) {
    it(`tells of "${type}"`, () => {
      for (const [event, text] of cases) expect(said(event)).toBe(text);
    });
  }

  it('is a proper sentence for everything that happens in robot fights', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const start = meeting(
        seed,
        varied(),
        [heroFighter('fighter', at, 1, 6)],
        ['bandit', 'bandit-archer', 'goblin'],
      );
      const called = namesOf(start.fight);
      for (const event of playFight(start, varied(), 'random').events) {
        const text = tell(event, called, testContent);
        if (text === undefined) continue;
        expect(text).toMatch(/^[A-Z].*[.!]$/);
        expect(text).not.toMatch(/undefined|null|someone |foe-|player|\d\.\d/);
      }
    }
  }, 60_000);
});
