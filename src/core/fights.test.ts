/**
 * Tests for bands of enemies and for fights in a game: where bands turn up,
 * how fights begin, how they are saved, and what is left when they are over.
 */
import { describe, expect, it } from 'vitest';
import { addBand, distanceTo, noticingBand, worthFor, type Band } from './bands';
import { Dice } from './dice';
import { decide, problemWith } from './fight';
import { boutOf, newsOf } from './fights';
import { applyAction, modeOf } from './reducer';
import { landOf, outwardFrom, roadInto } from './land';
import { seedRng } from './rng';
import { parseSave, serializeSave } from './save';
import type { GameState } from './state';
import { newTestGame, testContent } from './testFixtures';
import { playTurn } from './turn';
import { moveTo } from './walking';

/** Two worlds are enough, and each takes a moment to make. */
const WORLDS = ['fights-a', 'fights-b'];

/** A game on the open road, with one band of a kind nearby. */
function nearBand(seed: string, kindId: string): { state: GameState; band: Band } {
  const start = newTestGame(seed);
  const land = landOf(start);
  const road = outwardFrom(roadInto(land, start.placeId), start.placeId);
  for (const spot of road.slice(20)) {
    const state = playTurn(start, testContent, (turn) => {
      moveTo(turn, spot.x, spot.z);
      turn.state.bands = [];
      addBand(turn, spot.x + 12, spot.z + 3, kindId);
    });
    const [band] = state.bands;
    if (band && !state.inTown) return { state, band };
  }
  throw new Error('No room for a band beside the road.');
}

/** Plays a fight to its end with the minds of enemies on both sides. */
function fightItOut(state: GameState): { state: GameState; steps: number } {
  let now = state;
  for (let steps = 0; steps < 2000; steps++) {
    const bout = boutOf(now, testContent);
    if (!bout) throw new Error('There is no fight.');
    if (bout.fight.ending) return { state: now, steps };
    const thinking = decide(bout);
    let next = thinking.next();
    while (!next.done) next = thinking.next();
    const action = next.value.find((a) => problemWith(bout, a) === undefined) ?? { type: 'end' };
    now = applyAction(now, { type: 'fight-on', action }, testContent);
  }
  throw new Error('The fight does not end.');
}

describe('bands', () => {
  it('are a fair match for a hero alone', () => {
    for (const kindId of ['wolf-pack', 'scrattling-gang', 'road-bandits']) {
      for (let i = 0; i < 5; i++) {
        const { state, band } = nearBand(WORLDS[i % 2]!, kindId);
        const xp = band.foes.reduce((sum, f) => sum + testContent.foes[f.foeId]!.xp, 0);
        expect(xp).toBeLessThanOrEqual(worthFor(state));
        expect(new Set(band.foes.map((f) => f.id)).size).toBe(band.foes.length);
      }
    }
  }, 60_000);

  it('keep away from settlements', () => {
    const state = newTestGame('peace');
    const { x, z } = state.position;
    playTurn(state, testContent, (turn) => {
      expect(addBand(turn, x + 5, z)).toBe(false);
    });
  });

  it('notice whoever comes near', () => {
    const { state, band } = nearBand(WORLDS[0]!, 'wolf-pack');
    expect(distanceTo(band, state)).toBeLessThan(20);
    expect(noticingBand(state, testContent)?.id).toBe(band.id);
    expect(
      noticingBand({ ...state, position: { x: band.x + 60, z: band.z } }, testContent),
    ).toBeUndefined();
  });
});

describe('a fight in a game', () => {
  it('takes over until it is left, and the band is gone', () => {
    const { state, band } = nearBand(WORLDS[0]!, 'wolf-pack');
    const begun = applyAction(
      state,
      { type: 'fight', bandId: band.id, by: 'party', things: [] },
      testContent,
    );
    expect(modeOf(begun)).toBe('fight');
    expect(begun.bands).toEqual([]);
    expect(newsOf(begun.fight!.fight)[0]?.type).toBe('began');
    expect(() =>
      applyAction(begun, { type: 'walk', x: state.position.x, z: state.position.z }, testContent),
    ).toThrow();
    expect(() => applyAction(begun, { type: 'leave-fight' }, testContent)).toThrow();
  });

  it('cannot begin from afar', () => {
    const { state, band } = nearBand(WORLDS[0]!, 'wolf-pack');
    const far = { ...state, position: { x: band.x + 80, z: band.z } };
    expect(() =>
      applyAction(far, { type: 'fight', bandId: band.id, by: 'party', things: [] }, testContent),
    ).toThrow('too far');
  });

  it('can be saved in the middle, and goes on just the same', () => {
    const { state, band } = nearBand(WORLDS[0]!, 'road-bandits');
    const { x, z } = state.position;
    const things = [{ kind: 'tree' as const, x: x + 4, z, radius: 0.4 }];
    const begun = applyAction(
      state,
      { type: 'fight', bandId: band.id, by: 'them', things },
      testContent,
    );
    const loaded = parseSave(serializeSave(begun), testContent);
    if (!loaded.ok) throw new Error(loaded.error.message);
    expect(boutOf(loaded.state, testContent)!.field.standsAt(x + 4, z)?.kind).toBe('tree');
    expect(serializeSave(fightItOut(loaded.state).state)).toBe(
      serializeSave(fightItOut(begun).state),
    );
  });

  it('ends in every way that makes sense, and never leaves a broken game', () => {
    const ends = new Map<string, number>();
    const dice = new Dice(seedRng('ends'));
    for (let i = 0; i < 40; i++) {
      const kindId = dice.pick(['wolf-pack', 'scrattling-gang', 'road-bandits']);
      const { state, band } = nearBand(WORLDS[i % 2]!, kindId);
      const begun = applyAction(
        { ...state, silver: 50, rng: seedRng(`end-${i}`) },
        { type: 'fight', bandId: band.id, by: dice.pick(['party', 'them']), things: [] },
        testContent,
      );
      const fought = fightItOut(begun).state;
      const kind = fought.fight!.fight.ending!.kind;
      ends.set(kind, (ends.get(kind) ?? 0) + 1);
      const after = applyAction(fought, { type: 'leave-fight' }, testContent);
      expect(after.fight).toBeNull();
      expect(parseSave(serializeSave(after), testContent).ok).toBe(true);
      if (after.fallen) {
        expect(modeOf(after)).toBe('over');
        expect(() => applyAction(after, { type: 'sleep' }, testContent)).toThrow();
      } else {
        expect(after.characters['player']!.health).toBeGreaterThan(0);
        expect(landOf(after).canStand(after.position.x, after.position.z)).toBe(true);
      }
      if (kind === 'won') expect(after.silver).toBeGreaterThanOrEqual(50);
    }
    expect(ends.get('won') ?? 0).toBeGreaterThan(5);
    console.info('How 40 fights of a wanderer alone ended:', Object.fromEntries(ends));
  }, 60_000);
});
