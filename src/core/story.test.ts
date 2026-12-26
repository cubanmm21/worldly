/**
 * Tests for the story moving on: guards, fights that scenes lead to with help at
 * the party's side, chapters, cues, films, counters, papers, and the ledger.
 *
 * Depends on: vitest, storyFixtures.ts, testFixtures.ts, reducer.ts, save.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from './actions';
import { applyEffects } from './applyEffects';
import { maxHealth } from './character';
import type { Effect } from './effects';
import { decide, problemWith } from './fight';
import { boutOf } from './fights';
import { guardSchema } from './guards';
import { countersShown, ledgerOf, papersOf } from './keepsakes';
import { findPlace, placeState } from './places';
import { applyAction, modeOf } from './reducer';
import { residentPlace } from './residents';
import { parseSave, serializeSave } from './save';
import type { GameState } from './state';
import { storyContent as content } from './storyFixtures';
import { newTestGame } from './testFixtures';
import { clockAt, hoursUntil } from './time';
import { playTurn } from './turn';

const begun = newTestGame('story');
const noon: GameState = { ...begun, hour: begun.hour + hoursUntil(begun.hour, 12) };
const cart = findPlace(noon, content, content.points['the-cart']!.place)!;

const act = (state: GameState, ...actions: Action[]): GameState =>
  actions.reduce((now, action) => applyAction(now, action, content), state);
const run = (state: GameState, ...effects: Effect[]): GameState =>
  playTurn(state, content, (turn) => applyEffects(turn, effects));
const at = (state: GameState, { x, z }: { x: number; z: number }): GameState => ({
  ...state,
  position: { x, z },
});

/** The state after saving and loading it. */
function reload(state: GameState, data = content): GameState {
  const loaded = parseSave(serializeSave(state), data);
  if (!loaded.ok) throw new Error('It does not load.');
  return loaded.state;
}

/** The fight with the thieves, from the scene that leads to it. */
function called(state: GameState = noon): GameState {
  return act(
    at(state, cart),
    { type: 'use', pointId: 'the-cart' },
    { type: 'choose', choiceId: 'drag' },
  );
}
const begin = (state: GameState): GameState =>
  act(state, { type: 'fight', bandId: state.call!, by: 'them', things: [] });

/** Ends a fight as if it had gone some way. */
function ended(state: GameState, kind: 'won' | 'fled', dead: string[]): GameState {
  const fight = structuredClone(state.fight!.fight);
  fight.ending = { kind, robbed: false };
  for (const f of fight.fighters) if (dead.includes(f.id)) f.state = 'dead';
  return act({ ...state, fight: { ...state.fight!, fight } }, { type: 'leave-fight' });
}
const THIEVES = ['guard-cart-thieves-1', 'guard-cart-thieves-2'];

describe('a fight that a scene leads to', () => {
  it('has residents on both sides, who are nowhere else meanwhile', () => {
    const now = called();
    expect(modeOf(now)).toBe('called');
    expect(() => act(now, { type: 'choose', choiceId: 'leave' })).toThrow();
    const fighting = begin(reload(now));
    const { fighters } = fighting.fight!.fight;
    expect(fighters.map((f) => [f.name, f.side])).toEqual([
      [expect.any(String), 'party'],
      ['Bram Holt', 'party'],
      ['Sly Tam', 'foes'],
      [expect.any(String), 'foes'],
    ]);
    expect(residentPlace(noon, content, content.residents['bram']!)).toBeDefined();
    expect(residentPlace(fighting, content, content.residents['bram']!)).toBeUndefined();
  });

  it('plays to its end by the minds of both sides', () => {
    let now = begin(called());
    for (let step = 0; step < 2000 && !now.fight?.fight.ending; step++) {
      const bout = boutOf(now, content)!;
      const thinking = decide(bout);
      let next = thinking.next();
      while (!next.done) next = thinking.next();
      const action = next.value.find((a) => problemWith(bout, a) === undefined) ?? { type: 'end' };
      now = act(now, { type: 'fight-on', action });
    }
    expect(now.fight?.fight.ending).not.toBeNull();
  });

  it('goes on by how it ended, and the beaten stay dead', () => {
    const fighting = begin(called());
    // An ally who falls lives, unless the data says that they may die.
    const won = ended(fighting, 'won', [...THIEVES, 'guard-cart-thieves-ally-1']);
    expect(won.scene?.passageId).toBe('won');
    expect(won.flags['thieves-beaten']).toBe(won.hour);
    expect(won.chapter).toBe('after');
    expect(residentPlace(won, content, content.residents['bram']!)).toBeDefined();
    const again = run(won, { fight: 'cart-thieves' });
    expect(again.call).toBeNull();

    const fled = ended(fighting, 'fled', THIEVES.slice(0, 1));
    expect(fled.scene?.passageId).toBe('lost');
    const next = begin(called({ ...fled, scene: null }));
    expect(next.fight!.fight.fighters.filter((f) => f.side === 'foes')).toHaveLength(1);
  });
});

describe('a fight among friends', () => {
  const [thieves] = Object.values(content.guards);
  const among = (friendly: 'bout' | 'brawl') => ({
    ...content,
    guards: { 'cart-thieves': { ...thieves!, friendly } },
  });
  /** The fight as it begins, with the hero beaten to the ground or the other side. */
  function beaten(data: typeof content, side: 'party' | 'foes'): GameState {
    const now = applyAction(
      { ...called(), silver: 40 },
      { type: 'fight', bandId: 'guard-cart-thieves', by: 'them', things: [] },
      data,
    );
    const fight = structuredClone(now.fight!.fight);
    for (const f of fight.fighters) {
      if (f.side === side) Object.assign(f, { state: 'downed', health: 0, rose: true });
    }
    fight.turn = fight.order.indexOf(fight.fighters.find((f) => f.side !== side)!.id);
    const ending = { ...now, fight: { ...now.fight!, fight } };
    const over = applyAction(ending, { type: 'fight-on', action: { type: 'end' } }, data);
    return applyAction(over, { type: 'leave-fight' }, data);
  }

  it('kills nobody, takes nothing, and can be tried again', () => {
    const data = among('brawl');
    const lost = beaten(data, 'party');
    expect(lost.fallen).toBeNull();
    expect(lost.silver).toBe(40);
    const hero = lost.characters['player']!;
    expect(hero.health).toBeGreaterThanOrEqual(maxHealth(hero) / 2);
    expect(hero.injuries).toEqual([]);
    expect(lost.scene?.passageId).toBe('lost');
    expect(playTurn(lost, data, (t) => applyEffects(t, [{ fight: 'cart-thieves' }])).call).toBe(
      'guard-cart-thieves',
    );

    const won = beaten(data, 'foes');
    expect(won.scene?.passageId).toBe('won');
    expect(won.guards['cart-thieves']).toMatchObject({ dead: [], beaten: won.hour });
  });

  it('is for the hero alone if it is a bout', () => {
    const join = run(noon, { join: 'bram' });
    for (const [friendly, count] of [
      ['bout', 1],
      ['brawl', 2],
    ] as const) {
      const now = applyAction(
        called(join),
        { type: 'fight', bandId: 'guard-cart-thieves', by: 'them', things: [] },
        among(friendly),
      );
      const own = now.fight!.fight.fighters.filter((f) => now.party.includes(f.id));
      expect(own).toHaveLength(count);
      expect(own.every((f) => f.kept)).toBe(true);
    }
  });
});

describe('guards', () => {
  const [spot] = [findPlace(noon, content, { settlement: 'ashfield', thing: 'well' })!];
  const posted = guardSchema.parse({
    id: 'well-guards',
    name: 'Guards',
    foes: [{ foeId: 'bandit', place: { settlement: 'ashfield', thing: 'well' } }],
    sceneId: 'bram',
  });
  const with_ = (change: object) => ({
    ...content,
    guards: { ...content.guards, 'well-guards': { ...posted, ...change } },
  });
  const wait: Action = { type: 'pass-time', minutes: 1 };

  it('stand at their post, and speak first if they have something to say', () => {
    const far = applyAction(at(noon, { x: spot.x + 40, z: spot.z }), wait, with_({}));
    expect(far.bands).toMatchObject([{ id: 'guard-well-guards', foes: [{ x: spot.x }] }]);
    expect(far.scene).toBeNull();
    const near = applyAction(at(noon, { x: spot.x + 5, z: spot.z }), wait, with_({}));
    expect(near.scene).toMatchObject({ sceneId: 'bram', with: { kind: 'guard' } });
    const after = applyAction(near, { type: 'choose', choiceId: 'wait' }, with_({}));
    expect(applyAction(after, wait, with_({})).scene).toBeNull();
  });

  it('are there only while the story says so', () => {
    const when = [{ flag: 'never' }];
    expect(applyAction(at(noon, spot), wait, with_({ when })).bands).toEqual([]);
  });
});

describe('the story', () => {
  it('begins its first chapter, shows its marks, and never goes back', () => {
    const first = act(noon, { type: 'pass-time', minutes: 1 });
    expect(first.chapter).toBe('before');
    expect(countersShown(first, content)).toEqual([
      { id: 'patience', name: 'Patience', count: 3, most: 5 },
    ]);
    expect(countersShown(run(first, { count: 'patience', by: 9 }), content)[0]?.count).toBe(5);
    expect(countersShown(run(first, { count: 'patience', by: -9 }), content)[0]?.count).toBe(0);
  });

  it('reads, shows a film, changes a place, and ends once', () => {
    const won = ended(begin(called()), 'won', THIEVES);
    const read = act(won, { type: 'choose', choiceId: 'take' });
    expect(ledgerOf(read, content).map((e) => e.id)).toEqual(['the-tally']);
    expect(papersOf(read, content).map((p) => p.id)).toEqual(['tally']);
    expect(read.supplies.bandages).toBe(won.supplies.bandages + 2);
    expect(placeState(read, 'ashfield')).toBe('burning');
    expect(modeOf(read)).toBe('reading');
    const closed = act(read, { type: 'read', paperId: null });
    expect(modeOf(closed)).toBe('film');
    expect(closed.film).toHaveLength(2);
    const shown = act(closed, { type: 'watched' }, { type: 'watched' });
    expect(modeOf(shown)).toBe('ending');
    const on = act(shown, { type: 'walk-on' }, { type: 'pass-time', minutes: 1 });
    expect(modeOf(on)).toBe('town');
    expect(modeOf(act(on, { type: 'read', paperId: 'tally' }))).toBe('reading');
    expect(() => act(on, { type: 'read', paperId: 'notice' })).toThrow();
  });

  it('keeps where a film is seen from, also in a saved game', () => {
    const well = { settlement: 'ashfield', thing: 'well' } as const;
    const from = { settlement: 'ashfield', at: [10, 40] as [number, number] };
    const state = run(noon, {
      film: 'Seen from a hill.',
      at: well,
      view: { from, high: 3, aim: 5, lens: 20, drift: 0.2 },
    });
    const spot = findPlace(noon, content, from)!;
    const view = { x: spot.x, z: spot.z, high: 3, aim: 5, lens: 20, drift: 0.2 };
    expect(state.film[0]?.view).toEqual(view);
    expect(reload(state).film[0]?.view).toEqual(view);
  });

  it('sets the hour, and moves the party', () => {
    const later = run(
      noon,
      { untilHour: 21 },
      { moveTo: { settlement: 'ashfield', thing: 'well' } },
    );
    expect(clockAt(later.hour).hour).toBe(21);
    const well = findPlace(noon, content, { settlement: 'ashfield', thing: 'well' })!;
    expect(later.position).toEqual({ x: well.x, z: well.z });
  });

  it('forgets guards, chapters, and papers that a later version no longer has', () => {
    const state = reload(called());
    const less = { ...content, guards: {}, chapters: {}, papers: {} };
    const loaded = reload({ ...state, reading: 'tally' }, less);
    expect(loaded).toMatchObject({ call: null, chapter: null, reading: null, bands: [] });
  });
});
