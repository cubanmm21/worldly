/**
 * Tests for companions and gear: joining, leaving, dying, fighting beside the
 * player, sharing supplies, and wearing what was found.
 *
 * Depends on: vitest, storyFixtures.ts, testFixtures.ts, reducer.ts, save.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from './actions';
import { applyEffects } from './applyEffects';
import { holds, type Condition } from './conditions';
import type { Effect } from './effects';
import { outfitOf } from './gear';
import { memberOf, playerOf } from './party';
import { findPlace } from './places';
import { applyAction } from './reducer';
import { residentPlace } from './residents';
import { possibleActions } from './robot.testing';
import { parseSave, serializeSave } from './save';
import type { GameState } from './state';
import { storyContent as content } from './storyFixtures';
import { newTestGame } from './testFixtures';
import { playTurn } from './turn';

const begun = newTestGame('companions');
const act = (state: GameState, ...actions: Action[]): GameState =>
  actions.reduce((now, action) => applyAction(now, action, content), state);
const run = (state: GameState, ...effects: Effect[]): GameState =>
  playTurn(state, content, (turn) => applyEffects(turn, effects));
/** The state after saving and loading it. */
function reload(state: GameState): GameState {
  const loaded = parseSave(serializeSave(state), content);
  if (!loaded.ok) throw new Error('It does not load.');
  return loaded.state;
}
const is = (state: GameState, condition: Condition) => holds(condition, state, content);
const both = run(begun, { join: 'wren' }, { join: 'bram' });
const bram = content.residents['bram']!;

describe('companions', () => {
  it('join, are nowhere else, can be talked to anywhere, and leave', () => {
    expect(both.party).toEqual(['player', 'wren', 'bram']);
    expect(both.notices).toContain('Bram joins you.');
    expect(is(both, { companion: 'bram', is: 'with' })).toBe(true);
    expect(is(both, { class: 'ranger' })).toBe(false);
    expect(residentPlace(both, content, bram)).toBeUndefined();
    const talking = act(both, { type: 'talk', residentId: 'bram' });
    expect(talking.scene).toMatchObject({ sceneId: 'bram-with-you' });
    const gone = act(talking, { type: 'choose', choiceId: 'go' });
    expect(gone.party).toEqual(['player', 'wren']);
    expect(is(gone, { companion: 'bram', is: 'away' })).toBe(true);
    expect(residentPlace(gone, content, bram)).toBeDefined();
    expect(run(gone, { join: 'bram' }).characters['bram']).toEqual(gone.characters['bram']);
  });

  it('are at most three, and are kept in a save', () => {
    const full = { ...both, party: [...both.party, 'wren'] };
    expect(is(both, { partyRoom: true })).toBe(true);
    expect(is(full, { partyRoom: true })).toBe(false);
    const three = { ...run(begun, { join: 'wren' }), party: ['player', 'wren', 'wren', 'wren'] };
    expect(run(three, { join: 'bram' }).party).not.toContain('bram');
    expect(reload(both)).toEqual(both);
  });

  it('can lead a conversation, and be spoken to by another player', () => {
    const talking = act(both, { type: 'talk', residentId: 'bram', by: 'wren' });
    expect(talking.scene?.speakerId).toBe('wren');
    expect(possibleActions(both, content)).toContainEqual({
      type: 'talk',
      residentId: 'bram',
      by: 'wren',
    });
  });

  it('fight where they stand, share the supplies, and can die', () => {
    const cart = findPlace(begun, content, content.points['the-cart']!.place)!;
    const there = {
      ...both,
      position: { x: cart.x, z: cart.z },
      supplies: { bandages: 5, draughts: 1 },
    };
    const called = run(there, { fight: 'cart-thieves' });
    const { x, z } = cart;
    const fighting = act(called, {
      type: 'fight',
      bandId: called.call!,
      by: 'them',
      things: [],
      places: { wren: { x: x + 900, z } },
    });
    const party = fighting.fight!.fight.fighters.filter((f) => f.side === 'party');
    // Bram is a companion now, and so not also someone who only helps.
    expect(party.map((f) => [f.id, f.bandages, f.draughts])).toEqual([
      ['player', 2, 1],
      ['wren', 2, 0],
      ['bram', 1, 0],
    ]);
    // A place that is too far off is not believed.
    expect(Math.abs(party[1]!.x - x)).toBeLessThan(14);
    const fight = structuredClone(fighting.fight!.fight);
    fight.ending = { kind: 'won', robbed: false };
    for (const f of fight.fighters) if (f.id === 'bram') f.state = 'dead';
    const after = act(
      { ...fighting, fight: { ...fighting.fight!, fight } },
      { type: 'leave-fight' },
    );
    expect(after.supplies).toEqual({ bandages: 5, draughts: 1 });
    expect(after.party).toEqual(['player', 'wren']);
    expect(is(after, { dead: 'bram' })).toBe(true);
    expect(residentPlace(after, content, bram)).toBeUndefined();
    expect(run(after, { join: 'bram' }).party).not.toContain('bram');
  });
});

describe('gear', () => {
  const hooded = run(both, { gear: 'thiefs-hood' });
  const wear: Action = { type: 'wear', gearId: 'thiefs-hood', by: 'bram' };

  it('is worn by whoever is picked, and taken off again', () => {
    expect(() => act(both, wear)).toThrow('not in the pack');
    const worn = act(hooded, wear);
    expect(worn.pack).toEqual({});
    expect(is(worn, { has: 'thiefs-hood' })).toBe(true);
    expect(outfitOf(content, memberOf(worn, 'bram')).head?.piece).toBe('hood');
    expect(outfitOf(content, playerOf(worn))).toEqual(outfitOf(content, playerOf(both)));
    const off = act(worn, { type: 'take-off', slot: 'head', by: 'bram' });
    expect(off.pack).toEqual({ 'thiefs-hood': 1 });
    expect(outfitOf(content, memberOf(off, 'bram')).head).toEqual(bram.outfit.head ?? null);
  });

  it('stays with the party when a companion leaves', () => {
    expect(run(act(hooded, wear), { leave: 'bram' }).pack).toEqual({ 'thiefs-hood': 1 });
    expect(is(run(act(hooded, wear), { loseGear: 'thiefs-hood' }), { has: 'thiefs-hood' })).toBe(
      false,
    );
  });
});
