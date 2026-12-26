/**
 * Tests for places.ts, for people who are anywhere and move with the story,
 * and for points: every way to name a place finds a spot one can stand on.
 *
 * Depends on: vitest, testFixtures.ts, places.ts, points.ts, residents.ts.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import type { GameContent } from './content';
import { landOf } from './land';
import { findPlace, isAt, placeSchema, type Place } from './places';
import { pointPlaces, pointSchema } from './points';
import { applyAction } from './reducer';
import { dressed, residentPlace, residentSchema } from './residents';
import { TEMPLATE_SEED } from './handwork';
import { createGame, type GameState } from './state';
import { hoursUntil } from './time';
import { newTestGame, testCharacter, testContent } from './testFixtures';

const game = newTestGame('places');
const noon: GameState = { ...game, hour: game.hour + hoursUntil(game.hour, 12) };
const miguel = testContent.residents['miguel']!;
const at = (rest: object): Place => placeSchema.parse({ settlement: 'ashfield', ...rest });

describe('a place', () => {
  it('is found by spot, building, use, thing, or measure, on ground one can stand on', () => {
    const land = landOf(game);
    const start = land.towns.find((t) => t.settlement.id === game.world.startId)!;
    for (const rest of [
      { spot: 'hall-door' },
      { spot: 'checkpoint-sergeant' },
      { building: 'inn', aside: 2 },
      { building: 'house-1' },
      { thing: 'well' },
      { at: [12, -20], faces: [0, 1] },
    ]) {
      const spot = findPlace(game, testContent, at(rest));
      if (!spot) throw new Error(`Not found: ${JSON.stringify(rest)}`);
      expect(land.canStand(spot.x, spot.z), JSON.stringify(rest)).toBe(true);
      expect((spot.x - start.x) ** 2 + (spot.z - start.z) ** 2).toBeLessThan(250 ** 2);
      expect(spot.faceX ** 2 + spot.faceZ ** 2).toBeCloseTo(1);
    }
  });

  it('by measure lies as on the map of the layout', () => {
    const layout = testContent.layouts['ashfield']!;
    const plan = landOf(game).planOf(game.world.startId);
    const built = plan.buildings.find((b) => b.id === 'smithy')!;
    const [x, z] = layout.buildings.find((b) => b.id === 'smithy')!.at;
    // Inside the building, so the spot is the nearest where one can stand.
    const spot = findPlace(game, testContent, at({ at: [x, z] }))!;
    expect((spot.x - built.x) ** 2 + (spot.z - built.z) ** 2).toBeLessThan(7 ** 2);
  });

  it('must say one settlement or site, and one way to a spot in it', () => {
    const problem = (place: object): string | undefined =>
      placeSchema.safeParse(place).error?.issues[0]?.message;
    expect(problem({ spot: 'x' })).toContain('"settlement" or a "site"');
    expect(problem({ site: 'a' })).toContain('Say where in it');
    expect(problem({ site: 'a', spot: 'b', building: 'c' })).toContain('one of');
    expect(problem({ site: 'a', spot: 'b', aside: 2 })).toContain('"aside"');
  });

  it('in a site is found in the template world, and nowhere else', () => {
    const made = createGame({ seed: TEMPLATE_SEED, character: testCharacter }, testContent);
    const land = landOf(made);
    for (const { site, plan } of land.sites.all) {
      for (const { id, x, z } of plan.spots) {
        const place = placeSchema.parse({ site: site.id, spot: id });
        const spot = findPlace(made, testContent, place)!;
        expect(land.canStand(spot.x, spot.z), `${site.id}/${id}`).toBe(true);
        expect((spot.x - x) ** 2 + (spot.z - z) ** 2, `${site.id}/${id}`).toBeLessThan(2 ** 2);
        expect(findPlace(game, testContent, place)).toBeUndefined();
      }
      const middle = findPlace(made, testContent, { site: site.id, at: [0, 0] })!;
      const there = { ...made, position: { ...made.position, x: middle.x, z: middle.z } };
      expect(isAt(there, testContent, { site: site.id }, undefined)).toBe(true);
    }
  });
});

/** A resident as the game's data would have them. */
const residentOf = (entry: unknown) => dressed(residentSchema.parse(entry), gameData.looks);

describe('a resident', () => {
  it('wears the look with their ID, or the one named, or clothes of their own', () => {
    const base = { id: 'calt', name: 'Calt', stays: [], scenes: [] };
    const { calt, 'scout-1': scout } = gameData.looks;
    expect(residentOf(base)).toMatchObject({ outfit: calt?.outfit, manner: calt?.manner });
    expect(residentOf({ ...base, look: 'scout-1' }).appearance).toEqual(scout?.appearance);
    expect(residentOf({ ...miguel }).outfit).toEqual(miguel?.outfit);
    expect(() => residentOf({ ...base, look: 'nobody' })).toThrow('no look');
    expect(() => residentOf({ ...base, id: 'stranger' })).toThrow('no look');
  });

  it('moves, leaves, and says other things as the story goes on', () => {
    const guide = residentOf({
      ...miguel,
      stays: [
        { when: [{ flag: 'gone' }], day: { site: 'far-away', spot: 'x' } },
        { when: [{ flag: 'moved' }], day: { settlement: 'ashfield', spot: 'hall-door' } },
        { when: [{ not: { flag: 'hidden' } }], day: { settlement: 'ashfield', building: 'inn' } },
      ],
      scenes: [{ when: [{ flag: 'moved' }], sceneId: 'test-scene' }],
    });
    const content: GameContent = { ...testContent, residents: { miguel: guide } };
    const now = (flag?: string) => {
      const state = { ...noon, flags: flag === undefined ? {} : { [flag]: 1 } };
      return { state, place: residentPlace(state, content, guide) };
    };
    const hall = findPlace(noon, content, at({ spot: 'hall-door' }));
    expect(now().place).toBeDefined();
    expect(now('moved').place).toMatchObject(hall!);
    expect(now('hidden').place).toBeUndefined();
    expect(now('gone').place).toBeUndefined();
    const talk = { type: 'talk', residentId: 'miguel' } as const;
    expect(applyAction(now('moved').state, talk, content).scene?.sceneId).toBe('test-scene');
    expect(() => applyAction(now().state, talk, content)).toThrow('nothing to say');
  });

  it('walks a round by the clock', () => {
    const round = ['hall-door', 'chapter-door'].map((spot) => ({ settlement: 'ashfield', spot }));
    const guard = residentOf({
      ...miguel,
      stays: [{ day: { patrol: round, minutes: 30 } }],
    });
    const spots = [0, 29, 30, 59].map(
      (minute) => residentPlace({ ...noon, minute }, testContent, guard)?.x,
    );
    expect(spots[0]).toBe(spots[1]);
    expect(spots[2]).toBe(spots[3]);
    expect(spots[0]).not.toBe(spots[2]);
  });
});

describe('a point', () => {
  const chest = pointSchema.parse({
    id: 'chest',
    name: 'The chest',
    does: 'Open the chest',
    place: { settlement: 'ashfield', spot: 'hall-door' },
    when: [{ flag: 'key' }],
    once: true,
    says: 'Silver, {name}!',
    effects: [{ silver: 7 }],
  });
  const content: GameContent = { ...testContent, points: { chest } };
  const use = { type: 'use', pointId: 'chest' } as const;

  it('is used only when open, near, and once', () => {
    const { x, z } = findPlace(noon, content, chest.place)!;
    const locked = { ...noon, position: { x, z } };
    expect(pointPlaces(locked, content)).toEqual([]);
    expect(() => applyAction(locked, use, content)).toThrow('no "chest"');
    const open = { ...locked, flags: { key: 1 } };
    const far = { ...open, position: { x: x + 9, z } };
    expect(() => applyAction(far, use, content)).toThrow('too far');
    const after = applyAction(open, use, content);
    expect(after.silver).toBe(open.silver + 7);
    expect(after.notices[0]).toMatch(/^Silver, /);
    expect(after.used['chest']?.by).toBe('player');
    expect(pointPlaces(after, content)).toEqual([]);
  });
});
