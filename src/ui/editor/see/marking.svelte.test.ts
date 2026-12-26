/**
 * Tests that marks are kept and saved: at once, one save after the other, and
 * without losing anything when a save fails.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mark } from '../marks';
import { Marking } from './marking.svelte';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 26, 12));
});
afterEach(() => {
  vi.useRealTimers();
});

/** Marks whose saves are written down. `problems` are what the first saves give back. */
function setUp(problems: (string | undefined)[] = []) {
  const saves: Mark[][] = [];
  const marking = new Marking([], (marks) => {
    saves.push([...marks]);
    return Promise.resolve(problems.shift());
  });
  return { marking, saves };
}

describe('marking', () => {
  it('saves a verdict at once, sorted by asset, and keeps the note', async () => {
    const { marking, saves } = setUp();
    marking.write('weapon/spear', 'Too thin');
    marking.judge('weapon/spear', 'good');
    marking.judge('body/robe', 'rework');
    await vi.runAllTimersAsync();
    expect(saves.at(-1)).toEqual([
      { asset: 'body/robe', verdict: 'rework', note: '', on: '2026-12-26' },
      { asset: 'weapon/spear', verdict: 'good', note: 'Too thin', on: '2026-12-26' },
    ]);
    expect(marking.state).toBe('saved');
  });

  it('saves a note once, when the typing pauses, as something to rework', async () => {
    const { marking, saves } = setUp();
    for (const note of ['D', 'Da', 'Dark']) marking.write('tree/oak', note);
    expect(saves).toHaveLength(0);
    expect(marking.state).toBe('waiting');
    await vi.runAllTimersAsync();
    expect(saves).toHaveLength(1);
    expect(marking.of('tree/oak')).toMatchObject({ verdict: 'rework', note: 'Dark' });
  });

  it('makes no mark of an empty note, and clears a mark with its note', async () => {
    const { marking, saves } = setUp();
    marking.write('tree/oak', ' ');
    expect(marking.all).toEqual([]);
    marking.judge('tree/oak', 'good');
    marking.clear('tree/oak');
    await vi.runAllTimersAsync();
    expect(saves.at(-1)).toEqual([]);
  });

  it('never saves twice at the same time, and saves the last state last', async () => {
    const saves: number[] = [];
    let running = 0;
    const marking = new Marking([], async (marks) => {
      expect(++running).toBe(1);
      await new Promise((done) => setTimeout(done, 100));
      running--;
      saves.push(marks.length);
      return undefined;
    });
    marking.judge('tree/oak', 'good');
    marking.judge('tree/birch', 'good');
    marking.judge('tree/pine', 'good');
    await vi.runAllTimersAsync();
    expect(saves).toEqual([1, 3]);
  });

  it('says when a save failed, and can try again', async () => {
    const { marking, saves } = setUp(['The disk is full.']);
    marking.judge('tree/oak', 'good');
    await vi.runAllTimersAsync();
    expect([marking.state, marking.problem]).toEqual(['failed', 'The disk is full.']);
    marking.flush();
    await vi.runAllTimersAsync();
    expect(marking.state).toBe('saved');
    expect(saves).toHaveLength(2);
  });
});
