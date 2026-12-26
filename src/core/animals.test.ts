/** Tests for animals: that the three dogs are in every world and can be petted. */
import { describe, expect, it } from 'vitest';
import { gameData } from '../content/gameData';
import { animalPlaces } from './animals';
import { landOf } from './land';
import { applyAction } from './reducer';
import { newTestGame } from './testFixtures';

const DOGS = ['noxus', 'nezuko', 'toqui'];

describe('the dogs', () => {
  it('live in the first village of every world, where one can stand', () => {
    for (let i = 0; i < 5; i++) {
      const state = newTestGame(`dogs-${i}`);
      const places = animalPlaces(state, gameData);
      expect(places.map((p) => p.animal.id).sort()).toEqual([...DOGS].sort());
      for (const { x, z, settlementId } of places) {
        expect(settlementId).toBe(state.world.startId);
        expect(landOf(state).canStand(x, z)).toBe(true);
      }
    }
  }, 60_000);

  it('look as the owner described them', () => {
    const { noxus, nezuko, toqui } = gameData.animals;
    expect(noxus?.looks).toMatchObject({ coat: 'brindle', underbite: true, ears: 'sideways' });
    expect(nezuko?.looks).toMatchObject({ coat: 'patched', ears: 'folded' });
    expect(toqui?.looks).toMatchObject({ ears: 'upright', closedEye: 'right' });
    expect(toqui?.looks.collar).toBeUndefined();
    // Noxus is the first to be sculpted finely; the others follow in the art pass.
    expect(noxus?.looks.sculpt).toBe('fine');
    expect(nezuko?.looks.sculpt).toBeUndefined();
    expect(toqui?.looks.sculpt).toBeUndefined();
    expect(noxus?.people).toEqual(['miguel', 'angelle']);
    expect(nezuko?.people).toEqual(['miguel', 'angelle']);
  });

  it('can be petted in their village, and only there', () => {
    const state = newTestGame('pet');
    const home = {
      ...state,
      scene: null,
      journey: null,
      inTown: true,
      placeId: state.world.startId,
    };
    for (const id of DOGS) {
      const after = applyAction(home, { type: 'pet', animalId: id }, gameData);
      expect(after.scene?.sceneId).toBe(`pet-${id}`);
      expect(after.hour).toBe(home.hour);
    }
    expect(() => applyAction(home, { type: 'pet', animalId: 'constructor' }, gameData)).toThrow();
    const away = { ...home, placeId: 'elsewhere' };
    expect(() => applyAction(away, { type: 'pet', animalId: 'noxus' }, gameData)).toThrow();
  });
});
