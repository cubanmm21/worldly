/**
 * Tests for scene files: the real scenes load cleanly and every choice in
 * them works, and `checkScene` / `loadScenes` catch broken scenes.
 *
 * Depends on: vitest, scenes.ts, sceneChecks.ts, gameData.ts, core
 * (reducer, scene, testFixtures).
 */
import { describe, expect, it } from 'vitest';
import { applyAction } from '../core/reducer';
import { MOMENTS, viewPassage } from '../core/scene';
import { newTestGame } from '../core/testFixtures';
import { gameData } from './gameData';
import { checkScene } from './sceneChecks';
import { loadScenes, scenes } from './scenes';

describe('the real scenes', () => {
  const game = { ...newTestGame('walk'), silver: 5000 };

  it.each(Object.values(scenes))('$id: every offered choice works', (scene) => {
    for (const passageId of Object.keys(scene.passages)) {
      const at = { ...game, scene: { sceneId: scene.id, passageId } };
      const view = viewPassage(at, gameData);
      expect(view?.choices.length).toBeGreaterThan(0);
      for (const choice of view?.choices ?? []) {
        const next = applyAction(at, { type: 'choose', choiceId: choice.id }, gameData);
        if (next.scene) expect(viewPassage(next, gameData)).toBeDefined();
      }
    }
  });

  it('offer something for every moment', () => {
    for (const moment of MOMENTS) {
      const count = Object.values(scenes).filter((s) => s.event?.on === moment).length;
      expect(count, moment).toBeGreaterThan(0);
    }
  });
});

/** A small valid scene for the tests below to vary. */
function validScene() {
  return {
    id: 'demo',
    title: 'Demo',
    start: 'a',
    passages: {
      a: {
        text: 'A.',
        choices: [
          { id: 'to-b', text: 'To B', goto: 'b' },
          {
            id: 'roll',
            text: 'Roll',
            random: [
              { passage: 'a', weight: 1 },
              { passage: 'b', weight: 2 },
            ],
          },
        ],
      },
      b: {
        text: 'B.',
        choices: [
          { id: 'back', text: 'Back', goto: 'a', hours: 3 },
          { id: 'leave', text: 'Leave', end: true },
        ],
      },
    },
  };
}

describe('checkScene', () => {
  it('accepts a valid scene, with or without a $schema field', () => {
    expect(checkScene(validScene(), 'demo').problems).toEqual([]);
    const withSchema = { $schema: '../scene.schema.json', ...validScene() };
    expect(checkScene(withSchema, 'demo').problems).toEqual([]);
  });

  it('rejects data that does not match the schema', () => {
    const broken = [
      { ...validScene(), extra: true },
      { ...validScene(), id: 'Not An ID' },
      { ...validScene(), passages: { a: { text: 'A.', choices: [] } } },
      {
        ...validScene(),
        passages: { a: { text: 'A.', choices: [{ id: 'x', text: 'X' }] } },
      },
      {
        ...validScene(),
        passages: {
          a: { text: 'A.', choices: [{ id: 'x', text: 'X', goto: 'a', random: [] }] },
        },
      },
      {
        ...validScene(),
        passages: {
          a: {
            text: 'A.',
            choices: [
              {
                id: 'x',
                text: 'X',
                random: [
                  { passage: 'a', weight: 0 },
                  { passage: 'a', weight: 1 },
                ],
              },
            ],
          },
        },
      },
    ];
    for (const data of broken) {
      const result = checkScene(data, 'demo');
      expect(result.scene).toBeUndefined();
      expect(result.problems[0]).toMatch(/does not match the scene schema/);
    }
  });

  it('reports an ID that does not match the file name', () => {
    expect(checkScene(validScene(), 'other').problems).toEqual([
      'src/content/scenes/other.json has the ID "demo"; it must match the file name.',
    ]);
  });

  it('reports a missing start passage', () => {
    const problems = checkScene({ ...validScene(), start: 'nowhere' }, 'demo').problems;
    expect(problems[0]).toMatch(/starts at "nowhere", which is not a passage/);
  });

  it('reports links to missing passages', () => {
    const scene = validScene();
    scene.passages.b.choices[0] = { id: 'back', text: 'Back', goto: 'gone', hours: 1 };
    expect(checkScene(scene, 'demo').problems).toEqual([
      'src/content/scenes/demo.json: choice "back" in passage "b" leads to "gone", which is not a passage.',
    ]);
  });

  it('reports duplicate choice IDs', () => {
    const scene = validScene();
    scene.passages.b.choices.push({ id: 'back', text: 'Again', goto: 'a', hours: 1 });
    expect(checkScene(scene, 'demo').problems).toEqual([
      'src/content/scenes/demo.json: passage "b" has two choices with the ID "back".',
    ]);
  });

  it('reports passages that cannot be reached', () => {
    const scene = {
      ...validScene(),
      passages: {
        ...validScene().passages,
        lost: { text: 'Lost.', choices: [{ id: 'back', text: 'Back', goto: 'a' }] },
      },
    };
    expect(checkScene(scene, 'demo').problems).toEqual([
      'src/content/scenes/demo.json: passage "lost" cannot be reached from the start.',
    ]);
  });

  it('reports a passage the player could be stuck at', () => {
    const scene = validScene();
    const locked = {
      ...scene,
      passages: {
        ...scene.passages,
        b: { text: 'B.', choices: [{ id: 'x', text: 'X', when: [{ flag: 'key' }], end: true }] },
      },
    };
    expect(checkScene(locked, 'demo').problems[0]).toMatch(/no conditions/);
  });

  it('reports unknown placeholders', () => {
    const scene = { ...validScene(), title: 'In {plaec}' };
    expect(checkScene(scene, 'demo').problems[0]).toMatch(/\{plaec\}/);
  });
});

describe('loadScenes', () => {
  it('loads valid files and reports invalid JSON', () => {
    const { scenes: loaded, problems } = loadScenes({
      './scenes/demo.json': JSON.stringify(validScene()),
      './scenes/bad.json': '{ not json',
    });
    expect(Object.keys(loaded)).toEqual(['demo']);
    expect(problems).toEqual(['src/content/scenes/bad.json is not valid JSON.']);
  });
});
