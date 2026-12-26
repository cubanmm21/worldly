/**
 * Tests for battles (battle.ts), what burns (ground.ts), and those who fight by
 * themselves (roles.ts): stages come in order, moments happen when the data says,
 * the fallen of a story fall, and what is done with things is remembered.
 *
 * Depends on: vitest, the rules of this folder and their robots.
 */
import { describe, expect, it } from 'vitest';
import { seedRng } from '../rng';
import { testContent } from '../testFixtures';
import { act, problemWith, type FightAction } from './acting';
import { goalOf, openBattle } from './battle';
import { battleProblems, type Battle } from './battleData';
import { company, MIDDLE, openedBattle, openGround } from './battles.testing';
import type { FightEvent } from './events';
import { currentFighter, fighterOf, isPlayed, type Fight, type FightContent } from './fight';
import { foeFighter } from './fighters';
import { bareGround, BURNING, FIRE, isBurning, over, type Ground } from './ground';
import { decide } from './minds';
import { EARLY_CLASSES, playFight } from './robots.testing';
import { beginFight } from './turns';

const field = openGround();
const camp = testContent.battles['rooks-camp'] as Battle;

/** What a mind would do now. */
function choice(fight: Fight, content: FightContent = testContent): FightAction[] {
  const deciding = decide({ fight, field, content });
  let step = deciding.next();
  while (!step.done) step = deciding.next();
  return step.value;
}

/** A small fight with a hero, whoever else is named, and their enemies; the first one acts. */
function skirmish(
  people: readonly { kind?: string; x: number; z: number; side?: 'party' | 'foes' }[],
  ground: Ground = bareGround(),
  battle?: Battle,
): { fight: Fight; content: FightContent } {
  const content = battle ? { ...testContent, battles: { [battle.id]: battle } } : testContent;
  const [hero] = company('fighter');
  if (!hero) throw new Error('No hero.');
  const fighters = people.map(({ kind, side = 'foes', ...spot }, i) =>
    kind === undefined
      ? { ...hero, ...spot }
      : { ...foeFighter(content, kind, `f-${i}`, spot, side), ally: side === 'party' },
  );
  const { fight } = beginFight(
    { rng: seedRng('skirmish'), centre: MIDDLE, dark: false, fighters, ground },
    field,
    content,
  );
  const first = fighters[0]?.id ?? '';
  fight.order = [first, ...fight.order.filter((id) => id !== first)];
  fight.turn = 0;
  const who = fighterOf(fight, first);
  Object.assign(who, { movement: who.speed, action: true, quick: true });
  return { fight, content };
}

describe('the camp of the Rooks', () => {
  for (const way of camp.ways) {
    it(`goes through its stages when begun by "${way.id}"`, () => {
      const begun = openedBattle(way.id, field, camp.id, way.id, company('fighter', 3, 3));
      const { fight, events } = playFight(begun, field, 'minds', { reload: true });
      const stages = events.flatMap((e) => (e.type === 'stage' ? [e.stage] : []));
      const usual = ['camp', 'platform'];
      expect(stages).toEqual(['dawn', 'loud'].includes(way.id) ? usual : ['perimeter', ...usual]);
      expect(fight.ending?.kind).toBe('won');
      expect(fight.battle?.flags).toEqual(
        expect.arrayContaining(['a3-joss-dead', 'a3-dorran-dead', 'a3-camp-taken']),
      );
      const gone = ['joss', 'dorran'].map((id) => fighterOf(fight, id).state);
      expect(gone).toEqual(['dead', 'dead']);
      // Those whom the story still needs live, whatever chance did.
      for (const id of ['calt', 'mara', 'wen', 'had']) {
        expect(fighterOf(fight, id).state).not.toBe('dead');
      }
    });
  }

  it('lets Pell live only if the lookouts were taken quietly', () => {
    let lived = 0;
    for (const way of ['dawn', 'infiltration', 'lure']) {
      for (let i = 0; i < 4; i++) {
        const begun = openedBattle(`pell-${i}`, field, camp.id, way, company('ranger', 3, 3));
        const { fight } = playFight(begun, field, 'minds', { checks: false });
        const quiet = fight.battle?.flags.includes('lookouts-silenced') ?? false;
        if (!fight.battle || fight.battle.stage < 2) continue;
        expect(fighterOf(fight, 'pell').state === 'dead').toBe(!quiet);
        if (quiet) lived += 1;
      }
    }
    expect(lived).toBeGreaterThan(0);
  });

  it('goes on where it had got to when it is tried again', () => {
    const flags = { 'a3-pell-dead': 9, 'a3-stage-two': 9, unknown: 9 };
    const again = openBattle(testContent, camp.id, 'lure', MIDDLE, { flags });
    expect(camp.stages[again.battle.stage]?.id).toBe('camp');
    expect(again.battle.flags).not.toContain('unknown');
    const there = again.fighters.map((f) => f.id);
    expect(there).toContain('calt');
    expect(there).not.toContain('pell');
  });

  it('lies as its place lies, on the spots and with the things that the place has', () => {
    const plain = openBattle(testContent, camp.id, 'dawn', MIDDLE);
    // North is to the east here: what lay to the south lies to the west.
    const { battle, ground } = openBattle(testContent, camp.id, 'dawn', MIDDLE, {
      north: { x: 1, z: 0 },
      points: { stair: { x: 7, z: 7 } },
      things: [{ kind: 'goat-pen', x: -3, z: 18 }],
    });
    const { x, z } = plain.battle.points['south-entry']!;
    expect(battle.points['south-entry']).toEqual({ x: -z, z: x });
    expect(battle.points['stair']).toEqual({ x: 7, z: 7 });
    const pen = ground.props.find((p) => p.id === 'goat-pen');
    expect(pen).toMatchObject({ x: -3, z: 18, theirs: true });
    expect(ground.props.find((p) => p.id === 'sacks-1')?.theirs).toBeUndefined();
  });

  it('survives anything a player might do, saved and loaded at every step', () => {
    for (const [i, way] of camp.ways.entries()) {
      const classId = EARLY_CLASSES[i % EARLY_CLASSES.length] ?? 'fighter';
      const begun = openedBattle(`any-${i}`, field, camp.id, way.id, company(classId));
      const { fight } = playFight(begun, field, 'clumsy', { reload: i === 0 });
      expect(fight.ending).not.toBeNull();
    }
  });

  it('plays a death out, and tells of it before it is so', () => {
    const begun = openedBattle('death', field, camp.id, 'dawn', company('fighter', 3, 3));
    const { events } = playFight(begun, field, 'minds', { checks: false });
    const at = events.findIndex((e) => e.type === 'fated' && e.who === 'joss');
    expect(events[at - 1]).toMatchObject({ type: 'moved', who: 'joss', manner: 'run' });
    expect(events[at]).toMatchObject({ by: 'flame', shielding: 'player' });
    expect(events[at + 1]).toMatchObject({ type: 'died', who: 'joss' });
  });

  it('is sound data, and says what is wrong with a battle that is not', () => {
    expect(battleProblems(camp)).toEqual([]);
    const broken: Battle = {
      ...camp,
      ways: [{ id: 'x', name: 'X', about: 'X.', party: 'nowhere' }],
      props: [...camp.props, { id: 'cart', kind: 'broken-cart', at: 'sacks' }],
      stages: [
        {
          id: 'one',
          goal: 'G',
          enter: [{ person: 'nobody', at: 'sacks' }],
          moments: [{ id: 'm', when: [{ way: 'dawn' }], do: [{ ignite: ['moon'] }] }],
          until: [],
        },
      ],
    };
    const problems = battleProblems(broken).join(' ');
    for (const word of ['"nowhere"', '"nobody"', '"moon"', '"dawn"', 'thing twice']) {
      expect(problems).toContain(word);
    }
  });
});

describe('a battle', () => {
  const tiny: Battle = {
    ...camp,
    id: 'tiny',
    people: { pal: { kind: 'squad-spearman', side: 'party', kept: true } },
    props: [],
    ways: [{ id: 'on', name: 'On', about: 'On.', party: 'sacks' }],
    stages: [
      {
        id: 'one',
        goal: 'First',
        enter: [
          { kind: 'goblin', at: 'platform' },
          { person: 'pal', at: 'sacks' },
        ],
        moments: [
          { id: 'talk', when: [{ round: 2 }], do: [{ scene: 'courier' }] },
          { id: 'more', when: [{ round: 9 }], sure: true, do: [{ flag: 'came' }] },
        ],
        until: [{ left: 0 }],
        after: [{ breathe: 50 }],
      },
      {
        id: 'two',
        goal: 'Second',
        enter: [{ kind: 'goblin', count: 2, at: 'stair' }],
        moments: [],
        until: [{ left: 0 }],
      },
    ],
  };
  const content = { ...testContent, battles: { tiny } };
  const begin = (): Fight => {
    const [hero] = company('fighter');
    if (!hero) throw new Error('No hero.');
    const pal = { ...foeFighter(content, 'squad-spearman', 'pal', { x: 2, z: 0 }, 'party') };
    const { fight } = beginFight(
      {
        rng: seedRng('tiny'),
        centre: MIDDLE,
        dark: false,
        fighters: [
          { ...hero, x: 0, z: 0 },
          { ...pal, ally: true, kept: true },
          foeFighter(content, 'goblin', 'g', { x: 9, z: 0 }),
        ],
        battle: {
          id: 'tiny',
          way: 'on',
          stage: 0,
          since: 1,
          points: { platform: { x: 9, z: 0 }, stair: { x: 5, z: 5 }, sacks: { x: 0, z: 0 } },
          north: { x: 0, z: -1 },
          gone: 0,
          entered: 0,
          done: [],
          flags: [],
          rout: null,
          scene: null,
          between: false,
        },
      },
      field,
      content,
    );
    return fight;
  };

  it('waits for a conversation, and does what must happen before a stage ends', () => {
    let fight = begin();
    expect(goalOf(content, fight)).toBe('First');
    const events: FightEvent[] = [];
    const end = (): void => {
      const step = act(fight, field, content, { type: 'end' });
      events.push(...step.events);
      ({ fight } = step);
    };
    while (fight.round < 2) end();
    expect(fight.battle?.scene).toBe('courier');
    if (fight.battle) fight.battle.scene = null;
    fighterOf(fight, 'pal').health = 5;
    Object.assign(fighterOf(fight, 'g'), { state: 'dead', health: 0 });
    end();
    expect(fight.battle).toMatchObject({ stage: 1, flags: ['came'] });
    expect(goalOf(content, fight)).toBe('Second');
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['breathed', 'stage']));
    expect(events.filter((e) => e.type === 'entered')).toHaveLength(2);
    // Half of 30 on top of 5.
    expect(fighterOf(fight, 'pal').health).toBe(20);
    expect(fight.order).toHaveLength(fight.fighters.length);
    for (const f of fight.fighters) if (f.side === 'foes') f.state = 'dead';
    end();
    expect(fight.ending?.kind).toBe('won');
  });

  it('is lost when no one of the party is left, whoever else stands', () => {
    const fight = begin();
    Object.assign(fighterOf(fight, 'player'), { state: 'dead', health: 0 });
    const { fight: after } = act(fight, field, content, { type: 'end' });
    expect(after.ending?.kind).toBe('lost');
  });

  it('goes on while friends stand over a hero who is down', () => {
    const fight = begin();
    Object.assign(fighterOf(fight, 'player'), { state: 'downed', health: 0, steadied: true });
    const { fight: after } = act(fight, field, content, { type: 'end' });
    expect(after.ending).toBeNull();
  });
});

describe('fire', () => {
  const sacks = {
    id: 's',
    kind: 'marked-sacks',
    x: 2,
    z: 0,
    turned: 0,
    state: 'burning',
    left: 3,
  } as const;

  it('hurts whoever ends a turn in it, and not whoever steps out', () => {
    const ground = { fires: [{ x: 0, z: 0, left: 3 }], props: [] };
    const { fight } = skirmish(
      [
        { x: 0, z: 0 },
        { kind: 'goblin', x: 20, z: 0 },
      ],
      ground,
    );
    const before = fighterOf(fight, 'player').health;
    const stayed = act(fight, field, testContent, { type: 'end' }).fight;
    expect(fighterOf(stayed, 'player').health).toBe(before - BURNING.standing);
    const moved = act(fight, field, testContent, { type: 'move', to: { x: 0, z: 4 } }).fight;
    const left = act(moved, field, testContent, { type: 'end' }).fight;
    expect(fighterOf(left, 'player').health).toBe(before);
  });

  it('burns whoever goes through it', () => {
    const ground = { fires: [{ x: 3, z: 0, left: 3 }], props: [] };
    const { fight } = skirmish(
      [
        { x: 0, z: 0 },
        { kind: 'goblin', x: 20, z: 0 },
      ],
      ground,
    );
    const { events } = act(fight, field, testContent, { type: 'move', to: { x: 3, z: 0 } });
    expect(events.find((e) => e.type === 'hurt')).toMatchObject({
      cause: 'burn',
      damage: BURNING.crossing,
    });
  });

  it('spreads to what can burn, and burns out', () => {
    const near = { ...sacks, id: 'near', x: 3.5, state: 'whole', left: 0 } as const;
    const far = { ...near, id: 'far', x: 15 } as const;
    const { fight } = skirmish(
      [
        { x: -9, z: 0 },
        { kind: 'goblin', x: -20, z: 0 },
      ],
      {
        fires: [{ x: 1, z: 3, left: FIRE.rounds }],
        props: [sacks, near, far],
      },
    );
    let now = fight;
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      for (const p of now.ground.props) seen.add(`${p.id} ${p.state}`);
      now = act(now, field, testContent, { type: 'end' }).fight;
      if (now.ending) break;
    }
    expect([...seen].sort()).toEqual([
      'far whole',
      'near burning',
      'near burnt',
      'near whole',
      's burning',
      's burnt',
    ]);
    expect(now.ground.fires).toEqual([]);
    // Ash stops nobody.
    expect(over(field, now, testContent.props).standsAt(2, 0)).toBeUndefined();
  });

  it('starts where a fire pot lands, and a mind does not throw one at its friends', () => {
    const { fight } = skirmish([
      { kind: 'goblin-pyro', x: 0, z: 0 },
      { x: 7, z: 0 },
      { kind: 'goblin-warrior', x: 7, z: 1.2 },
    ]);
    const thrown = act(fight, field, testContent, { type: 'attack', targetId: 'player' });
    expect(thrown.events.some((e) => e.type === 'ground')).toBe(true);
    expect(thrown.fight.ground.fires).toHaveLength(1);
    const alone = skirmish([
      { kind: 'goblin-pyro', x: 0, z: 0 },
      { x: 7, z: 0 },
    ]).fight;
    expect(choice(alone).some((a) => a.type === 'attack')).toBe(true);
    const burns = (list: FightAction[]): boolean => list.some((a) => a.type === 'attack');
    expect(burns(choice(fight))).toBe(false);
  });

  it('lets sacks be dragged out of it, and that is remembered', () => {
    const { fight } = skirmish(
      [
        { x: 0.5, z: 0 },
        { kind: 'goblin', x: 20, z: 0 },
      ],
      {
        fires: [],
        props: [sacks],
      },
    );
    const use: FightAction = { type: 'use', propId: 's' };
    const { fight: after, events } = act(fight, field, testContent, use);
    expect(events.map((e) => e.type)).toEqual(['used', 'ground']);
    const [prop] = after.ground.props;
    expect(prop?.state).toBe('safe');
    expect(prop && isBurning(after.ground, testContent.props, prop)).toBe(false);
    const bout = { fight: after, field, content: testContent };
    expect(problemWith(bout, use)).toBe('You have already acted.');
  });

  it('lets goats out through whoever stands in their way', () => {
    const pen = { ...sacks, id: 'pen', kind: 'goat-pen', state: 'whole', left: 0 } as const;
    const { fight } = skirmish(
      [
        { x: 0, z: 0 },
        { kind: 'goblin', x: 9, z: 0 },
        { kind: 'goblin', x: 12, z: 1 },
        { kind: 'goblin', x: 15, z: -1 },
      ],
      { fires: [], props: [pen] },
    );
    const { fight: after, events } = act(fight, field, testContent, { type: 'use', propId: 'pen' });
    expect(events.some((e) => e.type === 'stampede' && e.ways.length > 2)).toBe(true);
    expect(events.some((e) => e.type === 'condition' && e.condition === 'prone')).toBe(true);
    expect(after.ground.props[0]?.state).toBe('open');
  });
});

describe('those who fight by themselves', () => {
  it('are friends whom the player does not play', () => {
    const { fight } = skirmish([
      { kind: 'squad-veteran', side: 'party', x: 0, z: 0 },
      { x: 3, z: 0 },
      { kind: 'goblin', x: 6, z: 0 },
    ]);
    expect(isPlayed(currentFighter(fight))).toBe(false);
    expect(choice(fight).length).toBeGreaterThan(0);
  });

  it('has a surgeon help a hero who is down before anything else', () => {
    const { fight } = skirmish([
      { kind: 'squad-surgeon', side: 'party', x: 0, z: 0 },
      { x: 5, z: 0 },
      { kind: 'goblin', x: 1.2, z: 1 },
    ]);
    Object.assign(fighterOf(fight, 'player'), { state: 'downed', health: 0 });
    expect(choice(fight).at(-1)).toEqual({ type: 'give', targetId: 'player' });
  });

  it('keeps a band in the fight while the drum beats, and lets it run when it stops', () => {
    const runs = (drumming: boolean): boolean => {
      const { fight } = skirmish([
        { kind: 'goblin', x: 5, z: 0 },
        { x: 0, z: 0 },
        { kind: 'nib-the-drum', x: 15, z: 0 },
      ]);
      fighterOf(fight, 'f-0').health = 1;
      if (drumming) fighterOf(fight, 'f-2').conditions = [{ id: 'drumming', turns: 1 }];
      return choice(fight).some((a) => a.type === 'flee');
    };
    expect(runs(true)).toBe(false);
    expect(runs(false)).toBe(true);
  });

  it('has the drummer drum, and only a drummer', () => {
    const { fight } = skirmish([
      { kind: 'nib-the-drum', x: 15, z: 0 },
      { x: 0, z: 0 },
    ]);
    expect(choice(fight)[0]).toEqual({ type: 'drum' });
    const { fight: other } = skirmish([
      { x: 0, z: 0 },
      { kind: 'goblin', x: 9, z: 0 },
    ]);
    const bout = { fight: other, field, content: testContent };
    expect(problemWith(bout, { type: 'drum' })).toBe('There is no drum.');
  });
});
