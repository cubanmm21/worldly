/**
 * Tests for quests: the sample quest from beginning to end, what the journal
 * and the marks say on the way, and what happens to a quest in a save.
 *
 * Depends on: vitest, storyFixtures.ts, testFixtures.ts, quests.ts, save.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from './actions';
import type { Effect } from './effects';
import { applyEffects } from './applyEffects';
import { findPlace } from './places';
import { goalOf, hasQuestToGive, questSchema, questView, type Quest } from './quests';
import { applyAction } from './reducer';
import { residentPlace } from './residents';
import { parseSave, serializeSave } from './save';
import type { GameState } from './state';
import { storyContent as content } from './storyFixtures';
import { newTestGame } from './testFixtures';
import { hoursUntil } from './time';
import { playTurn } from './turn';

const wren = content.residents['wren']!;
const begun = newTestGame('quests');
const noon: GameState = { ...begun, hour: begun.hour + hoursUntil(begun.hour, 12) };

/** Puts the party beside something and does one action after another there. */
function play(state: GameState, at: { x: number; z: number }, ...actions: Action[]): GameState {
  const there = { ...state, position: { x: at.x, z: at.z } };
  return actions.reduce((now, action) => applyAction(now, action, content), there);
}
const choose = (choiceId: string): Action => ({ type: 'choose', choiceId });
const talk: Action = { type: 'talk', residentId: 'wren' };
const atWren = residentPlace(noon, content, wren)!;
const atWell = findPlace(noon, content, content.points['satchel']!.place)!;
const view = (state: GameState) => questView(state, content, 'lost-satchel');

describe('a quest', () => {
  it('is given, moves on by itself, and ends with its reward', () => {
    expect(hasQuestToGive(noon, content, wren)).toBe(true);
    const given = play(noon, atWren, talk, choose('help'));
    expect(given.notices).toContain('New quest: The Lost Satchel.');
    expect(given.followed).toBe('lost-satchel');
    expect(hasQuestToGive(given, content, wren)).toBe(false);
    expect(view(given)).toMatchObject({ task: 'Look for the satchel at the well', optional: [] });
    expect(goalOf(given, content)).toMatchObject({ x: atWell.x, z: atWell.z });

    const found = play(given, atWell, { type: 'use', pointId: 'satchel' });
    expect(view(found)?.task).toBe('Bring the satchel to Wren');
    expect(view(found)?.story).toHaveLength(2);
    expect(goalOf(found, content)).toMatchObject({ x: atWren.x, personId: 'wren' });

    const back = play(found, atWren, talk, choose('peek'));
    expect(view(back)?.optional).toEqual([{ task: 'Look inside', done: true }]);
    const done = play(back, atWren, choose('give'));
    expect(done.silver).toBe(noon.silver + 5);
    expect(done.followed).toBeNull();
    expect(view(done)).toMatchObject({ ended: 'done', followed: false });
    expect(view(done)?.story.at(-1)).toBe('Wren has the satchel back.');
    expect(play(done, atWren, choose('leave'), talk).scene?.sceneId).toBe('wren-after');
  });

  it('never goes back, and does not begin again once it is over', () => {
    const run = (state: GameState, ...effects: Effect[]): GameState =>
      playTurn(state, content, (turn) => applyEffects(turn, effects));
    const late = run(noon, { advanceQuest: 'lost-satchel', to: 'return' });
    expect(view(late)?.story).toHaveLength(2);
    expect(run(late, { advanceQuest: 'lost-satchel', to: 'find' }).quests).toEqual(late.quests);
    const failed = run(late, { endQuest: 'lost-satchel', as: 'failed' });
    expect(failed.silver).toBe(noon.silver);
    const after = run(
      failed,
      { startQuest: 'lost-satchel' },
      { endQuest: 'lost-satchel', as: 'done' },
    );
    expect(after.quests).toEqual(failed.quests);
  });

  it('follows the main story over a side quest, and the player over both', () => {
    const main: Quest = questSchema.parse({
      id: 'big',
      title: 'The Big One',
      kind: 'main',
      stages: [{ id: 'one', task: 'Go', journal: 'Go.' }],
    });
    const both = { ...content, quests: { ...content.quests, big: main } };
    const state = playTurn(noon, both, (turn) =>
      applyEffects(turn, [{ startQuest: 'lost-satchel' }, { startQuest: 'big' }]),
    );
    expect(state.followed).toBe('big');
    const follow = { type: 'follow-quest', questId: 'lost-satchel' } as const;
    expect(applyAction(state, follow, both).followed).toBe('lost-satchel');
    expect(() => applyAction(noon, follow, both)).toThrow('not under way');
  });

  it('drops what was not done in time, and keeps what was', () => {
    const quest = content.quests['lost-satchel']!;
    const optional = [{ id: 'early', task: 'Ask about', until: 'return' }];
    const late = { ...content, quests: { 'lost-satchel': { ...quest, optional } } };
    const run = (state: GameState, ...effects: Effect[]): GameState =>
      playTurn(state, late, (turn) => applyEffects(turn, effects));
    const shown = (state: GameState) => questView(state, late, 'lost-satchel')?.optional;
    const open = run(noon, { startQuest: 'lost-satchel' });
    expect(shown(open)).toEqual([{ task: 'Ask about', done: false }]);
    const onward: Effect = { advanceQuest: 'lost-satchel', to: 'return' };
    expect(shown(run(open, onward))).toEqual([]);
    const did = run(open, { doneTask: 'early', of: 'lost-satchel' }, onward);
    expect(shown(did)).toEqual([{ task: 'Ask about', done: true }]);
    const wrong = { ...quest, optional: [{ ...optional[0], until: 'nowhere' }] };
    expect(questSchema.safeParse(wrong).success).toBe(false);
  });

  it('is saved, and a save survives losing it', () => {
    const given = play(noon, atWren, talk, choose('help'));
    const text = serializeSave(given);
    const same = parseSave(text, content);
    expect(same.ok && same.state.quests).toEqual(given.quests);
    const without = parseSave(text, { ...content, quests: {} });
    expect(without.ok && [without.state.quests, without.state.followed]).toEqual([{}, null]);
  });
});
