/**
 * Tests for remarks (remarks.ts): who may say what and when, the pauses
 * between them, that nothing is repeated soon, that the same seed gives the
 * same remarks, and how many a real hour of play brings.
 *
 * Depends on: vitest, remarks.ts, reducer.ts, save.ts, land.ts,
 * robot.testing.ts, testFixtures.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from './actions';
import { FOG_CELL, isSeen } from './fog';
import { landOf } from './land';
import { applyAction } from './reducer';
import {
  nextRemark,
  pointedOut,
  noRemarks,
  wordsOf,
  type Around,
  type Remark,
  type RemarksState,
} from './remarks';
import { strollFor } from './robot.testing';
import { parseSave, serializeSave } from './save';
import type { GameState } from './state';
import { newSceneGame, newTestGame, testContent } from './testFixtures';

const NOBODY: Around = { facing: { x: 0, z: 1 }, people: [], animals: [] };
/** Long enough a quiet for any remark, at either pace. */
const AGES = 5000;

/** A game in town at midday in which it has been quiet for a long time. */
function quietGame(changes: Partial<GameState> = {}, remarks: Partial<RemarksState> = {}) {
  const game = newTestGame('remarks');
  // The clock starts at 17:00, so 19 hours later it is noon.
  return {
    ...game,
    hour: 19,
    ...changes,
    remarks: { ...noRemarks(), waited: AGES, ...remarks },
  };
}

/** A game out in the open, far from any settlement. */
function wildGame(remarks: Partial<RemarksState> = {}): GameState {
  const game = quietGame({ inTown: false }, remarks);
  const land = landOf(game);
  const road = land.roads.reduce((a, b) => (b.points.length > a.points.length ? b : a));
  const spot = road.points[Math.floor(road.points.length / 2)] ?? game.position;
  return { ...game, position: { x: spot.x, z: spot.z } };
}

/** The game data with only these remarks. */
const only = (...remarks: Remark[]) => ({
  ...testContent,
  remarks: Object.fromEntries(remarks.map((r) => [r.id, r])),
});

const line = (id: string, changes: Partial<Remark> = {}): Remark => ({
  id,
  text: 'Well.',
  by: ['hero'],
  moment: 'quiet',
  ...changes,
});

const beside = (state: GameState, id: string, far = 2) => ({
  id,
  x: state.position.x + far,
  z: state.position.z,
});

describe('who may say what', () => {
  it('gives a line only to someone it fits', () => {
    const state = quietGame();
    const said = (who: Remark['who']) =>
      nextRemark(state, only(line('a', { who })), NOBODY, 'normal')?.id;
    // The test hero is a human merchant and Wanderer, kind and curious.
    expect(said({ background: 'merchant' })).toBe('a');
    expect(said({ class: 'wanderer', race: 'human', trait: 'curious' })).toBe('a');
    expect(said({ background: 'sailor' })).toBeUndefined();
    expect(said({ class: 'fighter' })).toBeUndefined();
    expect(said({ race: 'elfin' })).toBeUndefined();
    expect(said({ background: 'merchant', trait: 'brave' })).toBeUndefined();
  });

  it('keeps to the place, the hour, and the conditions', () => {
    const state = quietGame();
    const said = (changes: Partial<Remark>, at = state) =>
      nextRemark(at, only(line('a', changes)), NOBODY, 'normal')?.id;
    expect(said({ where: 'town' })).toBe('a');
    expect(said({ where: 'wild' })).toBeUndefined();
    expect(said({ where: 'wild' }, wildGame())).toBe('a');
    expect(said({ from: 10, until: 14 })).toBe('a');
    expect(said({ from: 21, until: 5 })).toBeUndefined();
    expect(said({ when: [{ time: 'night' }] })).toBeUndefined();
  });

  it('lets residents say their own lines, and answer only each other', () => {
    const state = quietGame();
    const near = { ...NOBODY, people: [beside(state, 'jake', 3), beside(state, 'miguel', 9)] };
    const said = (...remarks: Remark[]) => nextRemark(state, only(...remarks), near, 'normal');
    expect(said(line('a', { by: ['jake'] }))).toEqual({ id: 'a', by: 'jake' });
    expect(said(line('a', { by: ['odile'] }))).toBeUndefined();
    // They are not just anybody.
    expect(said(line('a', { by: ['folk'] }))).toBeUndefined();
    const chat = { moment: 'chat', answer: 'So it is.' } as const;
    const answered = line('b', { ...chat, by: ['jake'], to: 'miguel' });
    expect(said(answered)).toEqual({ id: 'b', by: 'jake', to: 'miguel' });
    expect(said(line('b', { ...chat, by: ['jake'], to: 'odile' }))).toBeUndefined();
    expect(said(line('b', { ...chat, by: ['folk'] }))).toBeUndefined();
    // Company waits for a much shorter time than anybody else.
    const soon = { ...state, remarks: { ...state.remarks, waited: 90 } };
    const now = (by: string) => nextRemark(soon, only(line('a', { by: [by] })), near, 'normal');
    expect(now('jake')).toBeDefined();
    expect(now('hero')).toBeUndefined();
  });

  it('lets townsfolk speak only when one is near, and companions not yet', () => {
    const state = quietGame();
    const folk = only(line('a', { by: ['folk'] }));
    expect(nextRemark(state, folk, NOBODY, 'normal')).toBeUndefined();
    const far = { ...NOBODY, people: [beside(state, 'folk-3', 40)] };
    expect(nextRemark(state, folk, far, 'normal')).toBeUndefined();
    const near = { ...NOBODY, people: [beside(state, 'folk-4', 5), beside(state, 'folk-3')] };
    expect(nextRemark(state, folk, near, 'normal')).toEqual({ id: 'a', by: 'folk-3' });
    expect(
      nextRemark(state, only(line('a', { by: ['companion'] })), near, 'normal'),
    ).toBeUndefined();
  });

  it('lets two townsfolk talk only when they stand together', () => {
    const state = quietGame();
    const chat = only(line('a', { by: ['folk'], moment: 'chat', answer: 'Quite.' }));
    const people = (gap: number) => ({
      ...NOBODY,
      people: [beside(state, 'folk-1', 2), beside(state, 'folk-2', 2 + gap)],
    });
    expect(nextRemark(state, chat, people(2), 'normal')).toEqual({
      id: 'a',
      by: 'folk-1',
      to: 'folk-2',
    });
    expect(nextRemark(state, chat, people(8), 'normal')).toBeUndefined();
  });

  it('points at what is ahead, never at what is behind', () => {
    const state = quietGame();
    const well = landOf(state)
      .planOf(state.placeId)
      .fixtures.find((f) => f.kind === 'well');
    if (!well) throw new Error('No well.');
    const at = { ...state, position: { x: well.x, z: well.z + 6 } };
    const sight = only(line('a', { moment: 'sight', sight: 'well' }));
    const looking = (z: number) =>
      nextRemark(at, sight, { ...NOBODY, facing: { x: 0, z } }, 'normal');
    expect(looking(-1)).toEqual({ id: 'a', by: 'player', about: { x: well.x, z: well.z } });
    expect(looking(1)).toBeUndefined();
  });

  it('speaks of a dog for what it is doing', () => {
    const state = quietGame();
    const dogs = only(
      line('runs', { moment: 'dog', dog: { id: 'noxus', doing: ['run'] } }),
      line('nezuko', { moment: 'dog', dog: { id: 'nezuko' } }),
    );
    const seen = (id: string, doing: 'run' | 'sit') =>
      nextRemark(state, dogs, { ...NOBODY, animals: [{ ...beside(state, id), doing }] }, 'normal')
        ?.id;
    expect(seen('noxus', 'run')).toBe('runs');
    expect(seen('noxus', 'sit')).toBeUndefined();
    expect(seen('nezuko', 'sit')).toBe('nezuko');
    expect(seen('toqui', 'run')).toBeUndefined();
  });

  it('notices wounds, nightfall, and morning', () => {
    const all = only(
      ...(['hurt', 'nightfall', 'morning'] as const).map((moment) => line(moment, { moment })),
    );
    const said = (state: GameState) => nextRemark(state, all, NOBODY, 'normal')?.id;
    expect(said(quietGame())).toBeUndefined();
    expect(said(quietGame({ hour: 4 }))).toBe('nightfall');
    expect(said(quietGame({ hour: 12 }))).toBe('morning');
    const hurt = structuredClone(quietGame().characters);
    if (hurt['player']) hurt['player'].health = 1;
    expect(said(quietGame({ characters: hurt }))).toBe('hurt');
  });
});

describe('arriving', () => {
  const arrivals = only(
    ...(['new-land', 'new-place', 'old-place'] as const).map((moment) => line(moment, { moment })),
  );
  /** Walks into the first village from just outside, with some history. */
  function walkIn(changes: Partial<GameState>): string | undefined {
    const game = quietGame();
    const { x, z } = game.position;
    const outside = { ...game, inTown: false, ...changes };
    const inside = applyAction(outside, { type: 'walk', x: x + 1, z }, testContent);
    return inside.remarks.arrival?.moment;
  }

  it('tells a new land, a new place, and an old one apart', () => {
    const { world, placeId, hour } = quietGame();
    const countryOf = (id: string) => {
      const town = world.settlements.find((s) => s.id === id);
      return world.regions.find((r) => r.id === town?.regionId)?.countryId;
    };
    const home = countryOf(placeId);
    const abroad = world.settlements.find((s) => countryOf(s.id) !== home)?.id ?? '';
    const nearby =
      world.settlements.find((s) => s.id !== placeId && countryOf(s.id) === home)?.id ?? '';
    expect(walkIn({ visited: [], lastSeen: {} })).toBe('new-place');
    expect(walkIn({ visited: [nearby], lastSeen: {} })).toBe('new-place');
    expect(walkIn({ visited: [abroad], lastSeen: {} })).toBe('new-land');
    expect(walkIn({ visited: [placeId], lastSeen: { [placeId]: hour - 15 } })).toBe('old-place');
    // Only stepped outside for a moment.
    expect(walkIn({ visited: [placeId], lastSeen: { [placeId]: hour - 1 } })).toBeUndefined();
  });

  it('says nothing of a home the hero has always known, but speaks of coming back to it', () => {
    const game = quietGame();
    const { startId, settlements } = game.world;
    const said = (placeId: string, moment: 'new-place' | 'old-place') => {
      const arrival = { moment, at: Math.round(game.hour * 60) };
      const there = { ...game, placeId, remarks: { ...game.remarks, arrival } };
      return nextRemark(there, arrivals, NOBODY, 'normal')?.id;
    };
    expect(said(startId, 'new-place')).toBeUndefined();
    expect(said(startId, 'old-place')).toBe('old-place');
    const other = settlements.find((t) => t.id !== startId)?.id ?? '';
    expect(said(other, 'new-place')).toBe('new-place');
  });

  it('points out other settlements on the road, and never the one the hero is from', () => {
    const game = quietGame();
    const land = landOf(game);
    const lines = only(line('seen', { moment: 'sight', sight: 'village' }));
    const spotted = (id: string) => {
      const t = land.towns.find((town) => town.settlement.id === id) ?? expect.fail(id);
      const position = { x: t.x, z: t.z - t.radius - 20 };
      return nextRemark({ ...game, inTown: false, position }, lines, NOBODY, 'normal')?.id;
    };
    const other = game.world.settlements.find(
      (t) => t.id !== game.world.startId && t.kind === 'village',
    );
    expect(spotted(game.world.startId)).toBeUndefined();
    expect(spotted(other?.id ?? '')).toBe('seen');
  });

  it('speaks of a new settlement at once, even with no fresh line, but only the first time', () => {
    const game = quietGame();
    const lines = only(line('seen', { moment: 'sight', sight: 'village' }));
    const town =
      landOf(game).towns.find(
        ({ settlement: s }) => s.kind === 'village' && s.id !== game.world.startId,
      ) ?? expect.fail();
    const remarks = { ...game.remarks, waited: 0, said: { seen: game.hour } };
    const position = { x: town.x, z: town.z - town.radius - 20 };
    const near = { ...game, inTown: false, position, remarks };
    const after = applyAction(near, { type: 'remark', around: NOBODY, pace: 'fewer' }, lines);
    expect(after.remarks.count).toBe(1);
    expect(pointedOut(after, lines)?.settlement?.id).toBe(town.settlement.id);
    expect(nextRemark(after, lines, NOBODY, 'fewer')).toBeUndefined();
    // And it is on the map from now on.
    const [column, row] = [town.x, town.z].map((v) => Math.floor(v / FOG_CELL)) as [number, number];
    expect(isSeen(near.explored, column, row)).toBe(false);
    expect(isSeen(after.explored, column, row)).toBe(true);
    const visited = [...game.visited, town.settlement.id];
    expect(nextRemark({ ...near, visited }, lines, NOBODY, 'fewer')).toBeUndefined();
  });
});

describe('when', () => {
  const act = (state: GameState, content = testContent, pace: 'normal' | 'fewer' = 'normal') =>
    applyAction(state, { type: 'remark', around: NOBODY, pace }, content);

  it('keeps a pause between two remarks, longer when there should be fewer', () => {
    const lines = only(line('a'), line('b'), line('c'));
    const after = act(quietGame(), lines);
    expect(after.remarks.count).toBe(1);
    expect(after.remarks.waited).toBe(0);
    expect(act(after, lines).remarks.count).toBe(1);
    const waits = (pace: 'normal' | 'fewer'): number => {
      let state = after;
      for (let minutes = 0; minutes < AGES; minutes += 10) {
        if (nextRemark(state, lines, NOBODY, pace)) return minutes;
        state = applyAction(state, { type: 'pass-time', minutes: 10 }, lines);
      }
      return Infinity;
    };
    expect(waits('normal')).toBeGreaterThanOrEqual(240);
    expect(waits('fewer')).toBeGreaterThan(waits('normal') * 1.5);
    expect(waits('fewer')).toBeLessThan(AGES);
  });

  it('does not count sleeping as a pause', () => {
    const slept = applyAction(quietGame({}, { waited: 0 }), { type: 'sleep' }, testContent);
    expect(slept.remarks.waited).toBe(0);
  });

  it('says nothing during dialogue or a journey by map', () => {
    const lines = only(line('a'));
    const talking = { ...newSceneGame('remarks'), remarks: quietGame().remarks };
    expect(nextRemark(talking, lines, NOBODY, 'normal')).toBeUndefined();
    expect(() => act(talking)).toThrow(/not possible/);
    const journey = { to: 'place-2', hoursTotal: 9, hoursDone: 1, sea: false };
    expect(nextRemark(quietGame({ journey }), lines, NOBODY, 'normal')).toBeUndefined();
  });

  it('does not repeat itself until long after', () => {
    const lines = only(line('a'));
    const once = act(quietGame(), lines);
    const later = (hours: number) => ({
      ...once,
      hour: once.hour + hours,
      remarks: { ...once.remarks, waited: AGES },
    });
    expect(nextRemark(later(100), lines, NOBODY, 'normal')).toBeUndefined();
    expect(nextRemark(later(400), lines, NOBODY, 'normal')?.id).toBe('a');
    // What is long past is forgotten, so saves stay small.
    const twice = act(later(400), only(line('b')));
    expect(Object.keys(twice.remarks.said)).toEqual(['b']);
  });

  it('never disturbs the dice of the game', () => {
    const before = quietGame();
    expect(act(before).rng).toEqual(before.rng);
  });
});

describe('greeting', () => {
  const greet: Action = { type: 'greet', personId: 'folk-2' };

  it('is always answered, by the one greeted, and with other words the next time', () => {
    let state = quietGame({}, { waited: 0 });
    const said = new Set<string>();
    for (let i = 0; i < 8; i++) {
      state = applyAction(state, greet, testContent);
      const { latest } = state.remarks;
      if (!latest) throw new Error('No answer.');
      expect(latest.by).toBe('folk-2');
      expect(testContent.remarks[latest.id]?.moment).toBe('greeted');
      said.add(latest.id);
    }
    expect(said.size).toBe(8);
    // With only one thing to say, they say it again.
    const one = only(line('a', { by: ['folk'], moment: 'greeted' }));
    const again = applyAction(applyAction(state, greet, one), greet, one);
    expect(again.remarks.latest?.id).toBe('a');
  });

  it('gives residents words of their own, which nobody else says', () => {
    const data = {
      ...testContent,
      remarks: {
        own: line('own', { by: ['folk'], moment: 'greeted', who: { resident: 'miguel' } }),
        any: line('any', { by: ['folk'], moment: 'greeted' }),
      },
    };
    const answerOf = (personId: string): string | undefined => {
      const state = applyAction(quietGame(), { type: 'greet', personId }, data);
      return state.remarks.latest?.id;
    };
    expect([answerOf('miguel'), answerOf('folk-2')]).toEqual(['own', 'any']);
  });

  it('suits whoever greets', () => {
    const { remarks } = testContent;
    let state = quietGame();
    for (let i = 0; i < 60; i++) {
      state = applyAction(state, greet, testContent);
      const when = remarks[state.remarks.latest?.id ?? '']?.when ?? [];
      for (const c of when) {
        if ('trait' in c) expect(['kind', 'curious']).toContain(c.trait);
        if ('race' in c) expect(c.race).toBe('human');
      }
    }
  });
});

describe('saves', () => {
  it('loads a save from before there were remarks, and keeps them after', () => {
    const save = JSON.parse(serializeSave(newTestGame('remarks'))) as Record<string, unknown>;
    delete save['remarks'];
    const old = parseSave(JSON.stringify(save), testContent);
    if (!old.ok) throw new Error(old.error.message);
    expect(old.state.remarks).toEqual(noRemarks());
    const spoken = applyAction(quietGame(), { type: 'greet', personId: 'folk-1' }, testContent);
    expect(parseSave(serializeSave(spoken), testContent)).toEqual({ ok: true, state: spoken });
  });

  it('copes with a remark that a later version no longer has', () => {
    expect(wordsOf({ id: 'gone', by: 'player' }, quietGame(), testContent)).toBeUndefined();
  });
});

describe('a real hour of play', () => {
  const HOUR = 3600;
  /** A place seen for the first time is spoken of at once. All else keeps its pauses. */
  const waitsItsTurn = ({ id }: { id: string }): boolean => !/^sight-(village|town|city)/.test(id);

  it('brings a remark every few minutes, and far fewer when asked', () => {
    const { heard } = strollFor('ashen-crown', HOUR, 'normal');
    expect(heard.length).toBeGreaterThanOrEqual(12);
    expect(heard.length).toBeLessThanOrEqual(30);
    expect(new Set(heard.map((h) => h.id)).size).toBe(heard.length);
    const usual = heard.filter(waitsItsTurn);
    const gaps = usual.slice(1).map((h, i) => h.second - (usual[i]?.second ?? 0));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(89);
    const fewer = strollFor('ashen-crown', HOUR / 2, 'fewer').heard.filter(waitsItsTurn).length;
    expect(fewer).toBeGreaterThanOrEqual(1);
    expect(fewer).toBeLessThanOrEqual(6);
  }, 60_000);

  it('is the same hour for the same seed', () => {
    const once = strollFor('iron-tide', 400, 'normal');
    expect(strollFor('iron-tide', 400, 'normal')).toEqual(once);
    expect(once.heard.length).toBeGreaterThan(0);
  }, 30_000);
});
