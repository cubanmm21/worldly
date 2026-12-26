/**
 * Tests for devices: states and what blocks the way, locks, traps, puzzles,
 * and that all of it is saved.
 *
 * Depends on: vitest, devices.ts, deviceLog.ts, testFixtures.ts, and what they use.
 */
import { describe, expect, it } from 'vitest';
import type { GameContent } from './content';
import { deviceState, isSolved, setDevice } from './deviceLog';
import {
  barDevices,
  deviceSchema,
  puzzleSchema,
  stepOnDevices,
  treadsOn,
  type Device,
  type Puzzle,
} from './devices';
import { landOf } from './land';
import { findExactly } from './places';
import { pointPlaces } from './points';
import { applyAction } from './reducer';
import { parseSave, serializeSave } from './save';
import type { GameState } from './state';
import { newTestGame, testContent } from './testFixtures';
import { hoursUntil } from './time';
import { playTurn } from './turn';
import { findWay } from './wayfinding';

const game = newTestGame('devices');
const hourOf = (hour: number): number => game.hour + hoursUntil(game.hour, hour);
const noon: GameState = { ...game, hour: hourOf(12), minute: 0, bands: [] };
/** Open ground in Ashfield. */
const at = (east = 12, north = -20) => ({
  settlement: 'ashfield',
  at: [east, north],
  faces: [0, 1],
});

const device = (more: object): Device =>
  deviceSchema.parse({ id: 'it', kind: 'chest', name: 'It', place: at(), ...more });
const lift = { from: 'shut', to: 'open', does: 'Lift the lid' };
const trapParts = {
  notice: 12,
  disarm: 12,
  does: 'Loosen the noose',
  says: { found: 'A noose!', sprung: 'It has you.', disarmed: 'It hangs limp.' },
  harm: 4,
};

function contentWith(devices: Device[], puzzles: Puzzle[] = [], more = {}): GameContent {
  const byId = <T extends { id: string }>(list: T[]) =>
    Object.fromEntries(list.map((one) => [one.id, one]));
  return {
    ...testContent,
    points: {},
    devices: byId(devices),
    puzzles: byId(puzzles),
    guards: {},
    ...more,
  };
}

const spotOf = (content: GameContent, id = 'it') =>
  findExactly(noon, content, content.devices[id]!.place)!;
/** The hero some metres in front of a device, or behind it. */
const before = (content: GameContent, id = 'it', far = 1.5, state = noon): GameState => {
  const { x, z, faceX, faceZ } = spotOf(content, id);
  return { ...state, position: { x: x + faceX * far, z: z + faceZ * far } };
};
const offers = (state: GameState, content: GameContent) =>
  pointPlaces(state, content).map((p) => p.point.does);
const use = (state: GameState, content: GameContent, does: string): GameState => {
  const place = pointPlaces(state, content).find((p) => p.point.does === does);
  if (!place) throw new Error(`"${does}" is not offered.`);
  return applyAction(state, { type: 'use', pointId: place.point.id }, content);
};
/** The state after a test of skill that surely fails, or surely works: the first dice that do. */
const rolling = (worked: boolean, run: (state: GameState) => GameState, state: GameState) => {
  for (let i = 1; i < 400; i++) {
    const after = run({ ...state, rng: [i, 2, 3, 4] });
    if ((after.notices.length === 0) === worked) return after;
  }
  throw new Error('The dice never fell that way.');
};

describe('a device', () => {
  it('goes from state to state, tells it, and does what its uses say', () => {
    const content = contentWith([
      device({
        uses: [
          { ...lift, says: 'It creaks.', effects: [{ silver: 3 }] },
          { from: 'open', does: 'Look inside', once: true, says: 'Dust.' },
        ],
      }),
    ]);
    const start = before(content);
    expect(offers(start, content)).toEqual(['Lift the lid']);
    const open = use(start, content, 'Lift the lid');
    expect(open.devices['it']).toMatchObject({ is: 'open', by: 'player' });
    expect(open.silver).toBe(start.silver + 3);
    expect(open.notices).toContain('It creaks.');
    const looked = use(open, content, 'Look inside');
    expect(offers(looked, content)).toEqual([]);
    expect(() => use(before(content, 'it', 9), content, 'Lift the lid')).toThrow('too far');
  });

  it('is asked for and changed by conditions and effects', () => {
    const far = device({
      id: 'far',
      kind: 'lever',
      place: at(6, -20),
      when: [{ device: 'it', is: 'open' }],
      uses: [
        { from: 'up', to: 'down', does: 'Pull', effects: [{ device: 'it', becomes: 'shut' }] },
      ],
    });
    const content = contentWith([device({ uses: [lift] }), far]);
    const start = before(content);
    const open = use(start, content, 'Lift the lid');
    expect(offers(start, content)).not.toContain('Pull');
    const pulled = use(before(content, 'far', 1.5, open), content, 'Pull');
    expect(pulled.devices['it']?.is).toBe('shut');
  });

  it('survives saving, and a save from before there were any', () => {
    const content = contentWith([device({ uses: [lift] })]);
    const open = use(before(content), content, 'Lift the lid');
    expect(parseSave(serializeSave(open), content)).toEqual({ ok: true, state: open });
    const old = JSON.parse(serializeSave(noon)) as Record<string, unknown>;
    delete old['devices'];
    delete old['puzzles'];
    expect(parseSave(JSON.stringify(old), content)).toMatchObject({
      ok: true,
      state: { devices: {}, puzzles: {} },
    });
    // A state that the data no longer has counts as the first.
    const odd = structuredClone({ devices: open.devices });
    odd.devices['it']!.is = 'gone';
    expect(deviceState({ ...open, ...odd }, content.devices['it']!)).toBe('shut');
  });
});

describe('a door', () => {
  const gate = device({
    kind: 'door',
    wide: 5,
    blocks: ['shut'],
    uses: [
      { from: 'shut', to: 'open', does: 'Lift the bar', side: 'back' },
      { from: 'open', to: 'shut', does: 'Shut it' },
    ],
  });
  const content = contentWith([gate]);
  const back = before(content, 'it', -1.5);
  const { x, z } = before(content).position;

  it('bars the way until it is open, for steps and for finding a way', () => {
    const step = { type: 'walk', x, z } as const;
    expect(() => applyAction(back, step, content)).toThrow('in the way');
    barDevices(back, content);
    expect(findWay(landOf(back), back.position, { x, z }).length).toBeGreaterThan(1);
    const open = use(back, content, 'Lift the bar');
    expect(findWay(landOf(open), open.position, { x, z })).toEqual([{ x, z }]);
    expect(applyAction(open, step, content).position).toEqual({ x, z });
    // Another game in the same world has its own doors.
    expect(() => applyAction(back, step, content)).toThrow('in the way');
  });

  it('is barred from one side only, and never shuts on anybody', () => {
    expect(offers(before(content), content)).toEqual([]);
    const open = use(back, content, 'Lift the bar');
    const within = { ...open, position: { ...spotOf(content) } };
    const shut = use(within, content, 'Shut it');
    expect(landOf(shut).canStand(shut.position.x, shut.position.z)).toBe(true);
  });

  it('does not move the places that people stand at', () => {
    barDevices(back, content);
    const { x: ownX, z: ownZ } = spotOf(content);
    expect(landOf(back).canStand(ownX, ownZ)).toBe(false);
    expect(landOf(back).isOpen(ownX, ownZ)).toBe(true);
    barDevices(back, contentWith([]));
    expect(landOf(back).canStand(ownX, ownZ)).toBe(true);
  });
});

describe('a lock', () => {
  const gearId = 'a-key';
  const lock = { key: gearId, pick: 14, force: 14, says: 'Locked.', loud: [{ setFlag: 'loud' }] };
  const content = contentWith([device({ uses: [{ ...lift, lock }] })]);
  const start = before(content);

  it('opens with its key, and offers every other way with its chance', () => {
    const places = pointPlaces(start, content);
    expect(places.map((p) => p.point.does)).toEqual(['Pick the lock', 'Force it']);
    for (const p of places) {
      expect(p.device && p.test?.chance).toBeGreaterThanOrEqual(5);
    }
    const withKey = { ...start, pack: { [gearId]: 1 } };
    expect(offers(withKey, content)).toEqual(['Lift the lid']);
    const open = use(withKey, content, 'Lift the lid');
    expect(open.devices['it']?.is).toBe('open');
    expect(open.pack[gearId]).toBe(1);
  });

  it('withstands a pick for a while, and forcing it hurts and is heard', () => {
    const pick = (s: GameState) => use(s, content, 'Pick the lock');
    expect(rolling(true, pick, start).devices['it']?.is).toBe('open');
    const failed = rolling(false, pick, start);
    expect(failed.notices).toContain('Locked.');
    expect(offers(failed, content)).toEqual(['Force it']);
    expect(offers({ ...failed, hour: failed.hour + 12 }, content)).toHaveLength(2);

    const force = (s: GameState) => use(s, content, 'Force it');
    const broken = rolling(true, force, start);
    expect(broken.devices['it']?.is).toBe('open');
    expect(broken.flags).toHaveProperty('loud');
    const held = rolling(false, force, start);
    expect(held.devices['it']).toBeUndefined();
    expect(held.flags).toHaveProperty('loud');
    expect(held.characters['player']!.health).toBe(start.characters['player']!.health - 2);
  });

  it('says that it is locked to whoever has no way to open it', () => {
    const only = contentWith([
      device({ uses: [{ ...lift, lock: { key: gearId, says: 'Locked.' } }] }),
    ]);
    const after = use(before(only), only, 'Lift the lid');
    expect(after.notices).toEqual(['Locked.']);
    expect(after.devices).toEqual({});
  });
});

describe('a trap', () => {
  const snare = (more = {}, own = {}) =>
    contentWith([device({ kind: 'snare', trap: { ...trapParts, ...more }, ...own })]);
  /** The hero walks from one side of the device to the other, a few metres at a time. */
  const cross = (state: GameState, content: GameContent, from = 6): GameState => {
    let now = before(content, 'it', from, state);
    const { x, z, faceX, faceZ } = spotOf(content);
    for (let far = from - 3; far >= -from; far -= 3) {
      const to = { x: x + faceX * far, z: z + faceZ * far };
      now = playTurn(now, content, (turn) => {
        stepOnDevices(turn, turn.state.position, to);
        turn.state.position = to;
      });
    }
    return now;
  };
  const many = (run: (s: GameState) => GameState) =>
    Array.from({ length: 60 }, (_, i) => run({ ...noon, rng: [i, 7, 7, 7] }));

  it('is noticed or walked into, by skill, and each looks only once', () => {
    const share = (notice: number, state = noon) => {
      const content = snare({ notice });
      const all = many((s) => cross({ ...s, hour: state.hour }, content));
      for (const s of all) {
        expect(s.devices['it']?.looked).toEqual(['player']);
        expect(['found', 'sprung']).toContain(s.devices['it']?.is);
      }
      return all.filter((s) => s.devices['it']?.is === 'found').length;
    };
    expect(share(5)).toBeGreaterThan(share(20));
    expect(share(14)).toBeGreaterThan(share(14, { ...noon, hour: hourOf(23) }));
  });

  const hurt = (s: GameState): GameState => ({
    ...s,
    characters: { ...s.characters, player: { ...s.characters['player']!, health: 12 } },
  });

  it('costs health and brings its effects once, but never kills', () => {
    const content = snare({ notice: 25, harm: 30, effects: [{ setFlag: 'caught' }] });
    const sprung = many((s) => cross(hurt(s), content)).find(
      (s) => s.devices['it']?.is === 'sprung',
    )!;
    expect(sprung.characters['player']!.health).toBe(1);
    expect(sprung.flags).toHaveProperty('caught');
    const again = cross({ ...sprung, flags: {} }, content);
    expect(again.flags).toEqual({});
  });

  it('is stepped over once found, and can be disarmed, or springs on whoever fails', () => {
    const content = snare({ salvage: [{ silver: 2 }] });
    const found = structuredClone({ devices: noon.devices });
    found.devices['it'] = { is: 'found', by: 'player', hour: 1, looked: ['player'], picked: null };
    const known = before(content, 'it', 1.5, { ...noon, ...found });
    expect(cross(known, content).devices['it']?.is).toBe('found');
    const results = many((s) => use({ ...known, rng: s.rng }, content, 'Loosen the noose'));
    const [good, bad] = ['disarmed', 'sprung'].map((is) =>
      results.find((s) => s.devices['it']?.is === is),
    );
    expect(good?.silver).toBe(known.silver + 2);
    expect(good?.notices).toContain('It hangs limp.');
    expect(bad?.characters['player']!.health).toBe(known.characters['player']!.health - 4);
    expect(offers(good!, content)).toEqual([]);
  });

  it('is set again after its hours, and known by then', () => {
    const content = snare({ resets: 5 });
    const start = structuredClone({ devices: noon.devices });
    start.devices['it'] = { is: 'sprung', by: 'player', hour: noon.hour, looked: [], picked: null };
    const wait = (hours: number) =>
      applyAction(
        { ...noon, ...start, hour: noon.hour + hours },
        { type: 'pass-time', minutes: 1 },
        content,
      );
    expect(wait(4).devices['it']?.is).toBe('sprung');
    expect(wait(5).devices['it']?.is).toBe('found');
  });

  it('is not there while its conditions do not hold, and costs no dice far away', () => {
    const content = snare({}, { when: [{ flag: 'set' }] });
    expect(cross(noon, content).devices).toEqual({});
    const away = snare({}, { place: at(60, 60) });
    expect(cross({ ...noon }, away, 6).rng).not.toBeUndefined();
    const walked = playTurn(noon, away, (turn) => {
      stepOnDevices(turn, noon.position, noon.position);
    });
    expect(walked.rng).toEqual(noon.rng);
  });

  it('springs along the whole of a wire, and nowhere beside it', () => {
    const wire = {
      device: device({ kind: 'tripwire', wide: 3, trap: trapParts }),
      ...{ x: 0, z: 0, faceX: 0, faceZ: 1 },
    };
    const over = (x: number, from: number, to: number) =>
      treadsOn(wire, { x, z: from }, { x, z: to });
    expect(over(1.4, -4, 4)).toBe(true);
    expect(over(1.6, -4, 4)).toBe(false);
    expect(over(0, 1, 0.2)).toBe(false);
  });
});

describe('a puzzle', () => {
  const bowl = (id: string, east: number) =>
    device({
      id,
      kind: 'bowl',
      place: at(east),
      uses: [
        { from: 'cold', to: 'lit', does: `Light ${id}` },
        { from: 'lit', to: 'cold', does: `Snuff ${id}` },
      ],
    });
  const lever = device({
    id: 'lever',
    kind: 'lever',
    place: at(12, -17),
    uses: [{ from: ['up', 'down'], does: 'Pull' }],
  });
  const bowls = [bowl('a', 9), bowl('b', 12), bowl('c', 15)];
  const puzzle = (solved: object, more = {}): Puzzle =>
    puzzleSchema.parse({
      id: 'p',
      note: 'For tests.',
      parts: ['a', 'b', 'c'],
      solved,
      wrong: { says: 'Wrong.' },
      effects: [{ silver: 9 }],
      ...more,
    });
  const play = (content: GameContent, ...deeds: string[]): GameState =>
    deeds.reduce((state, does) => {
      const [, id = 'lever'] = does.split(' ');
      return use(before(content, id, 1.5, state), content, does);
    }, noon);

  it('is solved by an order, and a wrong one puts everything back', () => {
    const content = contentWith(bowls, [puzzle({ order: ['b', 'a', 'c'] })]);
    const solved = play(content, 'Light b', 'Light a', 'Light c');
    expect(solved.silver).toBe(noon.silver + 9);
    expect(isSolved(solved, 'p')).toBe(true);
    // For good: nobody can undo it.
    expect(offers(solved, content)).toEqual([]);
    const wrong = play(content, 'Light a', 'Light b', 'Light c');
    expect(wrong.notices).toContain('Wrong.');
    expect(wrong.puzzles['p']).toEqual({ order: [], wrong: 1, solved: null });
    expect(bowls.map((d) => deviceState(wrong, d))).toEqual(['cold', 'cold', 'cold']);
    // Snuffing one takes back that it was lit.
    const mended = play(content, 'Light a', 'Snuff a', 'Light b', 'Light a', 'Light c');
    expect(isSolved(mended, 'p')).toBe(true);
  });

  it('can tell a wrong one at once', () => {
    const content = contentWith(bowls, [puzzle({ order: ['b', 'a', 'c'], tells: 'at-once' })]);
    expect(play(content, 'Light a').puzzles['p']?.wrong).toBe(1);
  });

  it('is solved by states, however they came about', () => {
    const content = contentWith(bowls, [puzzle({ states: { a: 'lit', b: 'cold', c: 'lit' } })]);
    expect(isSolved(play(content, 'Light c', 'Light b', 'Light a'), 'p')).toBe(false);
    expect(isSolved(play(content, 'Light c', 'Light b', 'Light a', 'Snuff b'), 'p')).toBe(true);
    const set = playTurn(noon, content, ({ state }) => {
      for (const id of ['a', 'c']) setDevice(state, id, 'lit', null);
    });
    const later = applyAction(set, { type: 'pass-time', minutes: 1 }, content);
    expect(later.puzzles['p']?.solved?.by).toBe('player');
  });

  it('can wait until it is tried with a device of its own', () => {
    const states = { a: 'lit', b: 'cold', c: 'lit' };
    const content = contentWith([...bowls, lever], [puzzle({ states, tried: 'lever' })]);
    const ready = play(content, 'Light c', 'Light a');
    expect(isSolved(ready, 'p')).toBe(false);
    expect(isSolved(use(before(content, 'lever', 1.5, ready), content, 'Pull'), 'p')).toBe(true);
    const wrong = play(content, 'Light a', 'Pull');
    expect(deviceState(wrong, bowls[0]!)).toBe('cold');
  });
});
