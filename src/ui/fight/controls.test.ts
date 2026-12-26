/**
 * Tests of what the controls of a fight work out: names, the entries of the
 * action bar, the list of targets, and the words beside the pointer.
 */
import { describe, expect, it } from 'vitest';
import {
  act,
  aimedAt,
  currentFighter,
  problemWith,
  shoveOdds,
  strikeOdds,
  type Battlefield,
  type Bout,
  type Fight,
  type Fighter,
} from '../../core/fight';
import {
  clearing,
  EARLY_CLASSES,
  heroFighter,
  meeting,
  varied,
} from '../../core/fight/robots.testing';
import { sketch } from '../../core/fight/sketch.testing';
import { assetUrl } from '../../content/assets';
import { testContent } from '../../core/testFixtures';
import { iconOf, itemsOf, KEYS, type ActionItem } from './actions';
import { choicesFor } from './choices';
import { inlineName, namesOf, possessive } from './names';
import { damageShown, metresShown, placeBeside, pointedAt, shoveLeads } from './pointer';
import type { Aim, Preview } from './view';

const spot = { x: 0, z: 0 };

/** A fight in which it is the hero's turn, everyone placed by hand. */
function scene(
  foes: readonly string[],
  change: (hero: Fighter, others: Fighter[]) => void = () => undefined,
  { rank = 1, field = clearing(), friends = 0 }: Partial<Scene> = {},
): Bout {
  const party = Array.from({ length: friends + 1 }, (_, i) => ({
    ...heroFighter('fighter', spot, 1, rank),
    id: i === 0 ? 'player' : `friend-${String(i)}`,
    name: ['Ada Marsh', 'Corin Vale', 'Hild Thorne'][i] ?? 'Wat',
    hero: i === 0,
  }));
  const { fight } = meeting('controls', field, party, foes);
  const mine: Fight = structuredClone(fight);
  mine.turn = mine.order.indexOf('player');
  const hero = currentFighter(mine);
  Object.assign(hero, { movement: hero.speed, action: true, quick: true });
  change(
    hero,
    mine.fighters.filter((f) => f.id !== 'player'),
  );
  return { fight: mine, field, content: testContent };
}
interface Scene {
  rank: number;
  field: Battlefield;
  friends: number;
}
/** Puts an enemy right beside the hero. */
const beside = (hero: Fighter, [foe]: Fighter[]): void => {
  if (foe) Object.assign(foe, { x: hero.x + 1.2, z: hero.z });
};
const find = (bout: Bout, id: string): ActionItem => {
  const { main, more } = itemsOf(bout);
  const item = [...main, ...more].find((i) => i.id === id);
  if (!item) throw new Error(`No "${id}" on the bar.`);
  return item;
};

describe('names', () => {
  it('numbers those who are alike, and calls characters by their first name', () => {
    const { fight } = scene(['bandit', 'wolf', 'bandit', 'bandit-archer']);
    const names = namesOf(fight);
    expect([...names.values()].map((n) => n.title)).toEqual([
      'Ada',
      'Bandit 1',
      'Wolf',
      'Bandit 2',
      'Bandit archer',
    ]);
    expect(inlineName(names, 'foe-2')).toBe('the wolf');
    expect(inlineName(names, 'foe-3')).toBe('bandit 2');
    expect(names.get('foe-4')?.initials).toBe('BA');
    expect(names.get('foe-3')?.initials).toBe('B2');
    expect(possessive('Silas')).toBe('Silas’');
  });
});

describe('the action bar', () => {
  it('says why something is not possible, in the words of the rules', () => {
    const far = scene(['bandit']);
    expect(find(far, 'attack').problem).toBe('Out of reach.');
    expect(find(far, 'shove').problem).toBe('Too far away.');
    expect(find(far, 'drink').problem).toBe('Not hurt.');
    expect(find(far, 'jump').problem).toBeUndefined();
    const near = scene(['bandit'], beside);
    expect(find(near, 'attack').problem).toBeUndefined();
    expect(find(near, 'shove').problem).toBeUndefined();
    const spent = scene(['bandit'], (hero, others) => {
      beside(hero, others);
      Object.assign(hero, { action: false, quick: false });
    });
    expect(find(spent, 'attack').problem).toBe('You have already acted.');
    expect(find(spent, 'guard').problem).toBe('No quick action is left.');
    expect(find(scene(['wolf']), 'yield').problem).toBe('They would not understand.');
  });

  it('keeps the usual actions on their keys when a friend goes down', () => {
    const well = scene(['bandit'], undefined, { friends: 1 });
    const hurt = scene(
      ['bandit'],
      (_, others) => {
        const friend = others.find((f) => f.side === 'party');
        if (friend) Object.assign(friend, { state: 'downed', health: 0 });
      },
      { friends: 1 },
    );
    const before = itemsOf(well).main.map((i) => i.id);
    const after = itemsOf(hurt).main.map((i) => i.id);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after).toContain('steady');
    expect(itemsOf(well).more.map((i) => i.id)).toContain('steady');
  });

  it('never has more entries than keys, and none twice', () => {
    const { main, more } = itemsOf(scene(['bandit'], undefined, { rank: 6, friends: 1 }));
    expect(main).toHaveLength(KEYS);
    const ids = [...main, ...more].map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['whirl', 'charge', 'hold-the-line', 'flee']));
  });

  it('has a picture for everything on it, whatever the class', () => {
    for (const classId of EARLY_CLASSES) {
      const known = heroFighter(classId, spot, 1, 6).abilities;
      const bout = scene(['bandit'], (hero) => Object.assign(hero, { abilities: known }), {
        friends: 1,
      });
      const { main, more } = itemsOf(bout);
      for (const item of [...main, ...more]) expect(assetUrl(item.icon)).toMatch(/\S/);
    }
    // Those in the data, whether anyone has them yet or not.
    for (const id of Object.keys(testContent.abilities)) expect(assetUrl(iconOf(id))).toMatch(/\S/);
    for (const id of ['shoot', 'more', 'targets', 'switch']) {
      expect(assetUrl(iconOf(id))).toMatch(/\S/);
    }
  });

  it('asks once more before fleeing or yielding', () => {
    const bout = scene(['bandit']);
    expect(find(bout, 'flee').ask).toBeDefined();
    expect(find(bout, 'yield').ask).toBeDefined();
    expect(find(bout, 'guard').ask).toBeUndefined();
  });
});

describe('the list of targets', () => {
  const aims: Aim[] = [
    { kind: 'go' },
    { kind: 'off-hand' },
    { kind: 'shove' },
    { kind: 'jump' },
    ...Object.values(testContent.abilities)
      .filter((a) => aimedAt(a) !== 'nothing' && a.does !== 'shove' && a.weapon !== 'bow')
      .map((a): Aim => ({ kind: 'ability', abilityId: a.id })),
    { kind: 'give' },
    { kind: 'steady' },
    { kind: 'drag' },
  ];

  it('offers only what the rules allow', () => {
    const bout = scene(
      ['bandit', 'wolf'],
      (hero, others) => {
        Object.assign(hero, { abilities: Object.keys(testContent.abilities), health: 9 });
        beside(
          hero,
          others.filter((f) => f.side === 'foes'),
        );
        const friend = others.find((f) => f.side === 'party');
        if (friend) {
          Object.assign(friend, { state: 'downed', health: 0, x: hero.x - 1, z: hero.z });
        }
      },
      { friends: 1, rank: 6, field: varied() },
    );
    const names = namesOf(bout.fight);
    for (const aim of aims) {
      const choices = choicesFor(bout, aim, names);
      expect(new Set(choices.map((c) => c.id)).size).toBe(choices.length);
      for (const { action, detail } of choices) {
        expect(detail).not.toBe('');
        if (action) expect(problemWith(bout, action)).toBeUndefined();
      }
      if (aim.kind !== 'off-hand') expect(choices.some((c) => c.action)).toBe(true);
    }
  });

  it('is enough to walk up to someone and strike them', () => {
    let bout = scene(['bandit'], (hero, [foe]) => {
      if (foe) Object.assign(foe, { x: hero.x + 7, z: hero.z });
    });
    const first = choicesFor(bout, { kind: 'go' }, namesOf(bout.fight))[0];
    expect(first?.detail).toMatch(/^Walk up to them, /);
    if (!first?.action) throw new Error('No way to them.');
    bout = { ...bout, ...act(bout.fight, bout.field, bout.content, first.action) };
    const second = choicesFor(bout, { kind: 'go' }, namesOf(bout.fight))[0];
    expect(second?.action?.type).toBe('attack');
    expect(second?.detail).toMatch(/% to hit, \d+ to \d+ damage$/);
  });
});

describe('the words beside the pointer', () => {
  const preview: Preview = {
    at: { x: 0, y: 0 },
    action: undefined,
    problem: undefined,
    targetId: undefined,
    odds: undefined,
    shove: undefined,
    cost: undefined,
    openings: [],
  };

  it('gives the chance, the damage, and the strongest reasons first', () => {
    const bout = scene(['bandit'], beside);
    const attacker = currentFighter(bout.fight);
    const target = bout.fight.fighters.find((f) => f.id === 'foe-1');
    if (!target) throw new Error('No bandit.');
    const odds = strikeOdds(bout, { attacker, target });
    const shown = pointedAt({ ...preview, targetId: 'foe-1', odds }, bout, namesOf(bout.fight));
    expect(shown?.title).toBe('Bandit');
    expect(shown?.chance).toEqual({ percent: odds.chance, of: 'to hit' });
    expect(shown?.damage).toBe(damageShown(odds));
    const weights = (shown?.reasons ?? []).map((r) => Math.abs(r.amount));
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  });

  it('warns of those who get to strike, by name or by id', () => {
    const bout = scene(['bandit', 'wolf', 'wolf']);
    const names = namesOf(bout.fight);
    const shown = pointedAt(
      { ...preview, cost: 3, openings: ['Bandit', 'foe-2', 'Wolf 2'] },
      bout,
      names,
    );
    expect(shown?.warnings).toEqual([
      'The bandit gets to strike.',
      'Wolf 1 gets to strike.',
      'Wolf 2 gets to strike.',
    ]);
  });

  it('says nothing when there is nothing to say', () => {
    const bout = scene(['bandit']);
    expect(pointedAt({ ...preview, cost: 0 }, bout, namesOf(bout.fight))).toBeUndefined();
  });

  it('shows the problem and no odds when something cannot be done', () => {
    const bout = scene(['bandit']);
    const attacker = currentFighter(bout.fight);
    const target = bout.fight.fighters.find((f) => f.id === 'foe-1');
    if (!target) throw new Error('No bandit.');
    const odds = strikeOdds(bout, { attacker, target });
    const shown = pointedAt(
      { ...preview, targetId: 'foe-1', odds, problem: odds.problem },
      bout,
      namesOf(bout.fight),
    );
    expect(shown?.problem).toBe('Out of reach.');
    expect(shown?.chance).toBeUndefined();
  });

  /** Where a shove to the right leads, from a drawn field with the hero at (2.5, 1.5). */
  const leadsOn = (lines: readonly string[]): string[] => {
    const bout = scene(
      ['bandit'],
      (hero, others) => {
        Object.assign(hero, { x: 2.5, z: 1.5 });
        beside(hero, others);
      },
      { field: sketch(lines) },
    );
    const target = bout.fight.fighters.find((f) => f.id === 'foe-1');
    if (!target) throw new Error('No bandit.');
    return shoveLeads(shoveOdds(bout, currentFighter(bout.fight), target), namesOf(bout.fight));
  };

  it('says where a shove leads', () => {
    expect(leadsOn(['........', '........', '........'])[0]).toMatch(/^\d(\.\d)? m back\.$/);
    expect(leadsOn(['.....###', '.....###', '.....###'])[0]).toMatch(
      /^Into a house: \d+ damage\.$/,
    );
    expect(leadsOn(['.....===', '.....===', '.....==='])).toContain('Into deep water.');
    expect(leadsOn(['44444...', '44444...', '44444...'])[0]).toMatch(
      /^Off a ledge, 4 metres down: \d+ damage\.$/,
    );
  });

  it('never promises more than there is', () => {
    expect(metresShown(3.01)).toBe('3.1 m');
    expect(metresShown(3)).toBe('3 m');
    expect(damageShown({ least: 4, most: 4 })).toBe('4 damage');
  });
});

describe('where the words go', () => {
  it('stay on the screen and off whoever is pointed at, wide and narrow', () => {
    const box = { width: 220, height: 180 };
    for (const screen of [
      { width: 1920, height: 1080 },
      { width: 480, height: 800 },
    ]) {
      for (let x = 0; x <= screen.width; x += 20) {
        for (let y = 0; y <= screen.height; y += 20) {
          const place = placeBeside({ x, y }, box, screen);
          expect(place.x).toBeGreaterThanOrEqual(0);
          expect(place.y).toBeGreaterThanOrEqual(0);
          expect(place.x + box.width).toBeLessThanOrEqual(screen.width);
          expect(place.y + box.height).toBeLessThanOrEqual(screen.height);
          const covers =
            x > place.x - 20 &&
            x < place.x + box.width + 20 &&
            y > place.y - 20 &&
            y < place.y + box.height + 20;
          expect(covers).toBe(false);
        }
      }
    }
  });
});
