/** Tests for healing: with time, faster when treated, and what an injury takes from skills. */
import { describe, expect, it } from 'vitest';
import { skillBonus } from './character';
import { injure } from './medicine';
import { passTime } from './passTime';
import { applyAction } from './reducer';
import type { GameState } from './state';
import { newTestGame, testContent } from './testFixtures';
import { playTurn } from './turn';

function injured(treated = false): GameState {
  return playTurn(newTestGame('medicine'), testContent, ({ state, content }) => {
    const player = state.characters['player']!;
    injure(content, player, 'deep-cut');
    player.injuries[0]!.treated = treated;
    player.health = 5;
    state.supplies.bandages = 1;
  });
}
const hours = (state: GameState, count: number): GameState =>
  playTurn(state, testContent, (turn) => {
    passTime(turn, count);
  });
/** Hours until the only injury is gone. */
function hoursToHeal(state: GameState): number {
  let taken = 0;
  playTurn(state, testContent, (turn) => {
    while (turn.state.characters['player']!.injuries.length > 0 && taken < 2000) {
      passTime(turn, 1);
      taken++;
    }
  });
  return taken;
}

describe('medicine', () => {
  it('heals health and injuries with time, and treated ones three times as fast', () => {
    expect(hours(injured(), 10).characters['player']!.health).toBe(10);
    expect(hoursToHeal(injured())).toBe(12 * 24);
    expect(hoursToHeal(injured(true))).toBe(4 * 24);
  });

  it('takes from skills until it has healed', () => {
    const player = injured().characters['player']!;
    const whole = { ...player, injuries: [] };
    expect(skillBonus(testContent, player, 'melee')).toBe(
      skillBonus(testContent, whole, 'melee') - 1,
    );
  });

  it('uses up a bandage, and cannot be done without one', () => {
    const action = { type: 'treat', characterId: 'player', injuryId: 'deep-cut' } as const;
    const after = applyAction(injured(), action, testContent);
    expect(after.supplies.bandages).toBe(0);
    expect(after.notices).toHaveLength(1);
    expect(() => applyAction(after, action, testContent)).toThrow();
  });
});
