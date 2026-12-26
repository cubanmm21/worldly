/**
 * Tests for what the camera of a conversation knows about its surroundings
 * (surroundings.ts): what stands at a handmade site counts as much as a town.
 *
 * Depends on: vitest, surroundings.ts, conversation.ts, core (handwork, land,
 * places, state, testFixtures), content/gameData.ts.
 */
import { expect, it } from 'vitest';
import { gameData } from '../../../content/gameData';
import { TEMPLATE_SEED } from '../../../core/handwork';
import { landOf } from '../../../core/land';
import { findPlace } from '../../../core/places';
import { createGame } from '../../../core/state';
import { testCharacter } from '../../../core/testFixtures';
import { meets } from './conversation';
import { thingsAround } from './surroundings';

it('knows the roof of the big shelter, so that nobody looks at the raid map through it', () => {
  const game = createGame(
    { seed: TEMPLATE_SEED, luck: 'a test', character: testCharacter },
    gameData,
  );
  const land = landOf(game);
  const spot = findPlace(game, gameData, { site: 'rooks-hollow', spot: 'map-wall' });
  if (!spot) throw new Error('The spot before the map is gone.');
  const things = thingsAround(
    land,
    spot.x,
    spot.z,
    () => 0,
    () => [],
  );
  // Behind the wall and above it, where the camera once stood.
  const { site, faceX, faceZ } = {
    site: 'rooks-hollow',
    faceX: spot.faceX ?? 0,
    faceZ: spot.faceZ ?? 0,
  };
  expect(site).toBe('rooks-hollow');
  const face = { x: spot.x, y: 1.5, z: spot.z };
  const behind = { x: spot.x + faceX * 5, y: 3, z: spot.z + faceZ * 5 };
  const before = { x: spot.x - faceX * 2, y: 1.7, z: spot.z - faceZ * 2 };
  expect(things.some((t) => meets(t, behind, face))).toBe(true);
  expect(things.some((t) => meets(t, before, face))).toBe(false);
});
