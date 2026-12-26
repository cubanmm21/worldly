/**
 * A robot that plays the game by choosing at random among everything the
 * player could do. Tests use it to find dead ends and invalid states. Used
 * only by *.test.ts files.
 *
 * When an action is added to the game, add it to `possibleActions` too.
 *
 * Depends on: actions.ts, dice.ts, reducer.ts, save.ts, scene.ts, travel.ts,
 * world.ts, testFixtures.ts.
 */
import type { Action } from './actions';
import { Dice } from './dice';
import { applyAction, modeOf } from './reducer';
import { seedRng } from './rng';
import { parseSave, serializeSave } from './save';
import { viewPassage } from './scene';
import type { GameState } from './state';
import { newTestGame, testContent } from './testFixtures';
import { seaFare } from './travel';
import { exitsFrom } from './world';

/** Everything the player could do now. */
export function possibleActions(state: GameState): Action[] {
  switch (modeOf(state)) {
    case 'scene':
      return (viewPassage(state, testContent)?.choices ?? []).map((c) => ({
        type: 'choose',
        choiceId: c.id,
      }));
    case 'journey':
      return state.journey?.sea
        ? [{ type: 'travel-on' }]
        : [{ type: 'travel-on' }, { type: 'turn-back' }, { type: 'sleep' }];
    case 'place':
      return [
        { type: 'explore' },
        { type: 'sleep' },
        ...exitsFrom(state.world, state.placeId)
          .filter((e) => e.road.kind !== 'sea' || state.silver >= seaFare(e.road))
          .map((e): Action => ({ type: 'set-out', to: e.to.id })),
      ];
  }
}

/** Plays `steps` random actions and returns the final state. Throws on any problem. */
export function playRandomly(seed: string, steps: number, start = newTestGame(seed)): GameState {
  // The robot's own dice, so its choices do not disturb the game's.
  const dice = new Dice(seedRng(`robot:${seed}`));
  let state = start;
  for (let step = 0; step < steps; step++) {
    const actions = possibleActions(state);
    if (actions.length === 0) {
      throw new Error(`Stuck at step ${step}: ${JSON.stringify(state.scene ?? state.journey)}`);
    }
    state = applyAction(state, dice.pick(actions), testContent);
    if (step % 25 === 0 || step === steps - 1) {
      const loaded = parseSave(serializeSave(state), testContent);
      if (!loaded.ok) throw new Error(`Step ${step} cannot be saved: ${loaded.error.message}`);
    }
  }
  return state;
}
