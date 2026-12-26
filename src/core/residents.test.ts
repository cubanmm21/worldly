import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { landOf } from './land';
import { doorOf } from './townPlan';
import { applyAction } from './reducer';
import { residentPlaces } from './residents';
import { hoursUntil } from './time';
import { newTestGame, testContent } from './testFixtures';

/** The owner's friends. They must be in every world: see docs/design/people.md. */
const FRIENDS = ['miguel', 'angelle', 'christian', 'jake'];

describe('residents', () => {
  it('include the four friends in the first village of every world', () => {
    for (const seed of ['a', 'first look', 'friends', 'x9']) {
      const game = newTestGame(seed);
      const land = landOf(game);
      for (const hour of [0, 6, 12, 18]) {
        const places = residentPlaces({ ...game, hour }, gameData);
        for (const id of FRIENDS) {
          const place = places.find((p) => p.resident.id === id);
          expect(place, `${id} in "${seed}"`).toBeDefined();
          if (!place) continue;
          expect(place.settlementId).toBe(game.world.startId);
          expect(land.canStand(place.x, place.z), `${id} in "${seed}" at ${hour}`).toBe(true);
        }
        // Nobody stands inside anyone else.
        for (const a of places) {
          for (const b of places) {
            // Those asleep share a door, not a spot in the street.
            if (a !== b && !a.indoors)
              expect((a.x - b.x) ** 2 + (a.z - b.z) ** 2).toBeGreaterThan(0.5);
          }
        }
      }
    }
  }, 60_000);

  it('have their workshops and a home, with other shops beside them, in every world', () => {
    for (let i = 0; i < 25; i++) {
      const game = newTestGame(`village-${i}`);
      const uses = landOf(game)
        .planOf(game.world.startId)
        .buildings.map((b) => b.use);
      for (const use of ['inn', 'smith', 'alchemist', 'store', 'healer', 'house'] as const) {
        expect(uses, `village-${i}`).toContain(use);
      }
    }
  }, 120_000);

  it('put Miguel and Angelle to bed in the same house', () => {
    const game = newTestGame('friends');
    // Two in the morning.
    const night = residentPlaces({ ...game, hour: game.hour + hoursUntil(game.hour, 2) }, gameData);
    const [miguel, angelle] = ['miguel', 'angelle'].map((id) =>
      night.find((p) => p.resident.id === id),
    );
    expect(miguel?.indoors && angelle?.indoors).toBe(true);
    expect(miguel?.x).toBe(angelle?.x);
    const homes = landOf(game).planOf(game.world.startId).buildings;
    const home = homes.find((b) => b.use === 'house');
    if (!home || !miguel) throw new Error('They have no house.');
    const door = doorOf(home);
    expect((door.x - miguel.x) ** 2 + (door.z - miguel.z) ** 2).toBeLessThan(9);
  });

  it('talk to the player, and only in their own village', () => {
    const begun = newTestGame('friends');
    const game = { ...begun, hour: begun.hour + hoursUntil(begun.hour, 12) };
    for (const id of FRIENDS) {
      const talking = applyAction(game, { type: 'talk', residentId: id }, testContent);
      expect(talking.scene?.sceneId).toBe(`resident-${id}`);
    }
    const away = { ...game, inTown: false, position: { x: 10, z: 10 } };
    expect(() => applyAction(away, { type: 'talk', residentId: 'miguel' }, testContent)).toThrow();
  });
});
