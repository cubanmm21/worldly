/**
 * Tests for who leads a conversation, and for the memory of who said what:
 * conditions, tests, effects, and names ask the speaker, and a choice made
 * once is offered to nobody again.
 *
 * Depends on: vitest, testFixtures.ts, reducer.ts, save.ts, scene.ts.
 */
import { describe, expect, it } from 'vitest';
import type { GameContent } from './content';
import { applyAction } from './reducer';
import { parseSave, serializeSave } from './save';
import { startScene, viewPassage, type Scene } from './scene';
import type { GameState } from './state';
import { newTestGame, testContent } from './testFixtures';
import { playTurn } from './turn';

/** A scene that treats its speaker as who they are. */
const talk: Scene = {
  id: 'talk',
  title: 'Talk',
  start: 'first',
  starts: [{ when: [{ heard: 'talk' }], passage: 'again' }],
  passages: {
    first: {
      text: 'Hello, {name}, friend of {hero}.',
      choices: [
        { id: 'pray', text: 'Pray', when: [{ background: 'acolyte' }], goto: 'again' },
        { id: 'ask', text: 'Ask for a coin', once: true, effects: [{ silver: 5 }], goto: 'again' },
        { id: 'hurt', text: 'Fall', effects: [{ health: -3 }], end: true },
        { id: 'leave', text: 'Leave', end: true },
      ],
    },
    again: {
      text: 'You are back.',
      versions: [
        { when: [{ said: 'talk/first/ask', by: 'another' }], text: 'Your friend had a coin.' },
        { when: [{ said: 'talk/first/ask' }], text: 'You had your coin.' },
      ],
      choices: [
        { id: 'back', text: 'Back', goto: 'first' },
        { id: 'leave', text: 'Leave', end: true },
      ],
    },
  },
};
const content: GameContent = { ...testContent, scenes: { talk } };

/** A game of two: the hero, and a friend who was an acolyte. */
function twoOfUs(): GameState {
  const game = newTestGame('talk');
  const hero = game.characters['player']!;
  const friend = { ...structuredClone(hero), id: 'bram', givenName: 'Bram', name: 'Bram Oake' };
  friend.backgroundId = 'acolyte';
  return { ...game, characters: { ...game.characters, bram: friend }, party: ['player', 'bram'] };
}

const begin = (state: GameState, by?: string): GameState =>
  playTurn(state, content, (turn) => startScene(turn, 'talk', { by }));
const choose = (state: GameState, choiceId: string): GameState =>
  applyAction(state, { type: 'choose', choiceId }, content);
const offered = (state: GameState): string[] =>
  viewPassage(state, content)?.choices.map((c) => c.id) ?? [];

describe('a conversation', () => {
  it('asks and touches whoever leads it', () => {
    const game = twoOfUs();
    const hero = begin(game);
    const friend = begin(game, 'bram');
    expect(viewPassage(hero, content)?.text).toBe('Hello, Ada, friend of Ada.');
    expect(viewPassage(friend, content)).toMatchObject({
      text: 'Hello, Bram, friend of Ada.',
      speaker: { id: 'bram', name: 'Bram' },
    });
    expect(offered(hero)).not.toContain('pray');
    expect(offered(friend)).toContain('pray');

    const after = choose(friend, 'hurt');
    const healthOf = (state: GameState, id: string) => state.characters[id]!.health;
    expect(healthOf(after, 'bram')).toBe(healthOf(game, 'bram') - 3);
    expect(healthOf(after, 'player')).toBe(healthOf(game, 'player'));
    expect(after.notices).toEqual(['Bram loses 3 health.']);
  });

  it('cannot be led by someone who is not there', () => {
    expect(() => begin(newTestGame('talk'), 'bram')).toThrow('not in the party');
  });

  it('offers a choice marked "once" to nobody again, and knows who made it', () => {
    const asked = choose(begin(twoOfUs()), 'ask');
    expect(asked.said['talk/first/ask']).toEqual({ by: 'player', hour: asked.hour });
    expect(viewPassage(asked, content)?.text).toBe('You had your coin.');
    const left = choose(asked, 'leave');
    const later = begin(left, 'bram');
    expect(viewPassage(later, content)?.text).toBe('Your friend had a coin.');
    const back = choose(later, 'back');
    expect(offered(back)).toEqual(['pray', 'hurt', 'leave']);
    expect(() => choose(back, 'ask')).toThrow('offers no choice');
  });

  it('begins elsewhere the second time', () => {
    const first = begin(newTestGame('talk'));
    expect(first.scene?.passageId).toBe('first');
    expect(begin(choose(first, 'leave')).scene?.passageId).toBe('again');
  });

  it('is saved with its speaker, and a save from before there were speakers still loads', () => {
    const state = begin(twoOfUs(), 'bram');
    const loaded = parseSave(serializeSave(state), content);
    expect(loaded.ok && loaded.state.scene?.speakerId).toBe('bram');
    const old = JSON.parse(serializeSave(begin(newTestGame('talk')))) as Record<string, unknown>;
    delete old['said'];
    old['scene'] = { sceneId: 'talk', passageId: 'first' };
    const read = parseSave(JSON.stringify(old), content);
    expect(read.ok && read.state.scene).toEqual({
      sceneId: 'talk',
      passageId: 'first',
      speakerId: 'player',
      with: null,
      after: null,
    });
  });
});
