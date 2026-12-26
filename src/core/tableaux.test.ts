/**
 * Tests for tableaux (tableaux.ts) with the real story: who is where at a
 * moment, that the dead lie where they fell until they are laid to rest, that
 * the eight are only in their film, and who is left in the ash.
 *
 * Depends on: vitest, gameData.ts, animals.ts, posts.ts, residents.ts,
 * tableaux.ts, staging.testing.ts.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { animalPlaces } from './animals';
import { findPlace } from './places';
import { postPlaces } from './posts';
import { residentPlaces } from './residents';
import { atMoment } from './staging.testing';
import type { GameState } from './state';
import { settleStory } from './story';
import { playTurn } from './turn';
import {
  castPlaces,
  cloakPlaces,
  creaturePlaces,
  DEAD_DOINGS,
  tableauProblems,
  tableauSchema,
} from './tableaux';

const apart = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
const residentAt = (game: GameState, id: string) =>
  residentPlaces(game, gameData).find((r) => r.resident.id === id);
/** The game after everything that is due by itself has happened. */
const settled = (game: GameState): GameState =>
  playTurn(game, gameData, (turn) => settleStory(turn));
const looks = (game: GameState): string[] =>
  castPlaces(game, gameData).flatMap((p) => p.cast.look ?? []);

describe('tableaux', () => {
  it('have the officers at the table while the elder speaks, and the squad at its fire before', () => {
    const muster = atMoment({ chapter: 'muster' });
    const seat = findPlace(muster, gameData, { settlement: 'ashfield', spot: 'squad-seat-6' });
    expect(residentAt(muster, 'hadley-roke')).toMatchObject({ x: seat?.x, doing: 'play' });
    const briefing = atMoment({ chapter: 'briefing', stage: 'hear-the-records' });
    const head = findPlace(briefing, gameData, { settlement: 'ashfield', spot: 'hall-table-head' });
    expect(head && residentAt(briefing, 'vane')).toMatchObject({ x: head?.x, z: head?.z });
    const others = ['hest', 'rhys', 'mast', 'osric-wend'].map((id) => residentAt(briefing, id));
    for (const one of others) expect(one && head && apart(one, head)).toBeLessThan(5);
  });

  it('puts everybody close to the spot that the data names', () => {
    const game = atMoment({});
    for (const { id, people } of Object.values(gameData.tableaux)) {
      const spots = people.map((p) => findPlace(game, gameData, p.place));
      for (const [i, spot] of spots.entries()) {
        const { at } = people[i]?.place ?? {};
        const { settlement, site } = people[i]?.place ?? {};
        if (!at || !spot) continue;
        const middle = findPlace(game, gameData, { settlement, site, at: [0, 0] });
        const away = middle && Math.abs(apart(spot, middle) - Math.sqrt(at[0] ** 2 + at[1] ** 2));
        // The middle itself may have been moved aside by a fire or a well.
        expect(away, `${id} ${i}`).toBeLessThan(3);
      }
      // Nobody sits in anybody else's lap.
      const close = spots.some((a, i) =>
        spots.some((b, j) => j > i && a && b && apart(a, b) < 0.4),
      );
      expect(close, id).toBe(false);
    }
  });

  it('leaves the dead where they fell, then by the oak, and nobody once they are laid to rest', () => {
    const chapter = 'hollow';
    expect(looks(atMoment({ chapter, stage: 'the-lookouts' }))).toEqual([]);
    expect(looks(atMoment({ chapter, flags: ['a3-pell-dead'] }))).toEqual(['pell-harker']);
    const names = ['pell', 'joss', 'dorran', 'mara', 'wen', 'had', 'calt'];
    const flags = names.map((n) => `a3-${n}-dead`);
    const fallen = atMoment({ chapter: 'silence', flags });
    expect(new Set(looks(fallen)).size).toBe(7);
    expect(castPlaces(fallen, gameData).every((p) => DEAD_DOINGS.includes(p.doing))).toBe(true);
    // Joss lies under a cloak from the first.
    const joss = castPlaces(fallen, gameData).find((p) => p.cast.look === 'joss-tilney');
    expect(cloakPlaces(fallen, gameData)[0]).toMatchObject({ x: joss?.x, z: joss?.z });
    // Pell may outlive the oak. Then he falls with Had, far out on the east way.
    const later = atMoment({ chapter: 'silence', flags: [...flags, 'a3-pell-lived'] });
    const [pell, had] = ['pell-harker', 'hadley-roke'].map((id) =>
      castPlaces(later, gameData).filter((p) => p.cast.look === id),
    );
    expect(pell).toHaveLength(1);
    expect(apart(pell![0]!, had![0]!)).toBeLessThan(5);
    // None of them can still be spoken to.
    const said = residentPlaces(fallen, gameData).map((r) => r.resident.id);
    for (const id of ['calt', 'mara-venn', 'pell-harker']) expect(said).not.toContain(id);

    const row = castPlaces(
      atMoment({ chapter: 'silence', flags: [...flags, 'a3-tags-taken'] }),
      gameData,
    );
    expect(row).toHaveLength(7);
    const spot = findPlace(fallen, gameData, { site: 'rooks-hollow', spot: 'the-seven' });
    for (const one of row) expect(spot && apart(one, spot)).toBeLessThan(5);
    const rest = [...flags, 'a3-tags-taken', 'a3-squad-buried', 'a4-squad-laid-to-rest'];
    expect(looks(atMoment({ chapter: 'silence', flags: rest }))).toEqual([]);
  });

  it('shows the eight only in the pictures that name them, as the same people', () => {
    const hill = atMoment({ chapter: 'hill' });
    expect(castPlaces(hill, gameData)).toEqual([]);
    const shown = (shows: string) =>
      castPlaces({ ...hill, film: [{ words: 'Look.', shows }] }, gameData);
    const [stand, turn, leave] = ['eight-stand', 'eight-turn', 'eight-leave'].map(shown);
    const ids = (list: typeof stand) => list?.map((p) => p.id);
    expect(stand).toHaveLength(8);
    expect(ids(turn)).toEqual(ids(stand));
    expect(ids(leave)).toEqual(ids(stand));
    const turned = turn?.filter(
      (p, i) => p.faceX * (stand?.[i]?.faceX ?? 0) + p.faceZ * (stand?.[i]?.faceZ ?? 0) < 0,
    );
    expect(turned).toHaveLength(1);
  });

  it('has twenty-five goblins in the camp while the hero is on its rim, and only then', () => {
    const rim = atMoment({ chapter: 'recon', stage: 'the-rim' });
    const camp = creaturePlaces(rim, gameData);
    // As many as the scene counts.
    expect(camp).toHaveLength(25);
    expect(new Set(camp.map((c) => c.id)).size).toBe(25);
    const middle = findPlace(rim, gameData, { site: 'rooks-hollow', at: [0, 0] })!;
    for (const one of camp) expect(apart(one, middle), one.id).toBeLessThan(35);
    for (const [i, one] of camp.entries()) {
      for (const other of camp.slice(i + 1)) {
        expect(apart(one, other), `${one.id} and ${other.id}`).toBeGreaterThan(0.45);
      }
    }
    for (const stage of ['the-lookouts', 'the-plan']) {
      expect(creaturePlaces(atMoment({ chapter: 'recon', stage }), gameData)).toEqual([]);
    }
    // Nobody can meet them.
    expect(castPlaces(rim, gameData)).toEqual([]);
    const people = residentPlaces(rim, gameData).map((p) => p.resident.id);
    for (const { id, creature } of camp) {
      expect(people).not.toContain(id);
      expect(people).not.toContain(creature.foe);
    }
  });

  it('has the warchief come out in the picture that shows it, and still twenty-five', () => {
    const rim = atMoment({ chapter: 'recon', stage: 'the-rim' });
    const film = { ...rim, film: [{ words: 'Look.', shows: 'hollow-she-comes' }] };
    const [before, during] = [rim, film].map((game) => creaturePlaces(game, gameData));
    expect(new Set(during?.map((c) => c.id))).toEqual(new Set(before?.map((c) => c.id)));
    const chief = (list: typeof before) => list?.find((c) => c.creature.foe === 'skreel');
    expect(chief(during)).toMatchObject({ id: chief(before)?.id, creature: { doing: 'haul' } });
    expect(apart(chief(before)!, chief(during)!)).toBeGreaterThan(3);
    // Every scene that tells of it has the picture that shows it.
    const told = JSON.stringify(gameData.scenes['recon-look']);
    expect(told.split('"film":"The big shelter').length).toBe(
      told.split('"shows":"hollow-she-comes"').length,
    );
  });

  it('empties the village as it burns, and leaves the few who are left', () => {
    const burning = { ...atMoment({ chapter: 'hill' }), places: { ashfield: 'burning' as const } };
    expect(postPlaces(burning, gameData)).toEqual([]);
    const well = findPlace(burning, gameData, { settlement: 'ashfield', thing: 'well' })!;
    const left = residentPlaces(burning, gameData).filter((r) => apart(r, well) < 200);
    expect(left.map((r) => r.resident.id)).toEqual([]);
    const ash = { ...burning, chapter: 'ash' };
    const people = castPlaces(ash, gameData);
    expect(people.filter((p) => p.cast.child).length).toBeGreaterThan(9);
    expect(people.length).toBeGreaterThan(15);
    expect(cloakPlaces(ash, gameData).map((c) => c.cloak.over)).toEqual(['row']);
    expect(residentAt(ash, 'tib-fennick')).toBeUndefined();
    expect(residentAt(ash, 'christian')).toMatchObject({ doing: 'carry' });
    const dog = (game: GameState, id: string) =>
      animalPlaces(game, gameData).find((a) => a.animal.id === id);
    expect(dog(ash, 'nezuko')?.keeps).toBe('lie');
    expect(dog(ash, 'toqui')?.keeps).toBe('sit');
    const saved = { ...ash, flags: { ...ash.flags, 'a5-elder-alive': 1 } };
    const [osric, toqui] = [residentAt(saved, 'osric-wend'), dog(saved, 'toqui')];
    expect(osric).toMatchObject({ doing: 'sleep' });
    expect(osric && toqui && apart(osric, toqui)).toBeLessThan(1.6);
  });

  it('hands a film where its camera stands, and for how long', () => {
    const { film } = settled(atMoment({ chapter: 'hill' }));
    const turn = film.find((f) => f.shows === 'eight-turn');
    expect(turn).toMatchObject({ stays: 5, view: { lens: 13 } });
    // The four pictures of the eight are over within half a minute or so, and end with them gone.
    const eight = film.filter((f) => f.shows?.startsWith('eight-'));
    expect(eight.map((f) => f.shows)).toEqual([
      'eight-stand',
      'eight-stand',
      'eight-turn',
      'eight-leave',
    ]);
    expect(eight.reduce((sum, f) => sum + (f.stays ?? 0), 0)).toBeLessThanOrEqual(32);
  });

  it('refuses people nobody knows, and the dead who could speak', () => {
    const place = { site: 'crest', spot: 'overlook' };
    const one = (person: object) =>
      tableauSchema.safeParse({ id: 'a', note: 'A.', people: [{ place, ...person }] }).success;
    expect(one({ look: 'calt', doing: 'laid' })).toBe(true);
    expect(one({ resident: 'calt', doing: 'laid' })).toBe(false);
    expect(one({ look: 'calt', folk: 'x' })).toBe(false);
    expect(one({ look: 'calt', child: true })).toBe(false);
    expect(one({})).toBe(false);
    const wrong = tableauSchema.parse({ id: 'a', note: 'A.', people: [{ place, look: 'nobody' }] });
    expect(tableauProblems({ ...gameData, tableaux: { a: wrong } })).toHaveLength(1);
  });
});
