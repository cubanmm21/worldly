/**
 * Tests that soldiers go where their hours send them, and that a column
 * marches, halts, and breaks up until nobody is left on the road.
 *
 * Depends on: vitest, core (column, land, posts, test fixtures), the game data.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../../content/gameData';
import { marchOf, tentsFor, type Column } from '../../core/column';
import { landOf } from '../../core/land';
import { postPlaces } from '../../core/posts';
import { newTestGame } from '../../core/testFixtures';
import { Garrison } from './garrison';
import { createLook } from './look';
import { Marching } from './marching';
import { PRESETS } from './quality';

const game = newTestGame('posts');
const land = landOf(game);
const quality = PRESETS.high;
const flat = (): number => 0;
/** A step of time as long as people may be animated over, with nobody watching. */
const scene = (x: number, z: number) => ({
  seconds: 0.1,
  x,
  z,
  seenFrom: () => Infinity,
  deadline: Infinity,
});

describe('Garrison', () => {
  it('walks a row at drill to its tents when night falls, and leaves the sentries', () => {
    const at = (hour: number) =>
      postPlaces({ ...game, hour: (hour - 17 + 24) % 24 }, gameData).filter((p) =>
        /^north-(drill|sentry)/.test(p.id),
      );
    const [day, night] = [at(12), at(2)];
    const drill = day.find((p) => p.doing === 'drill');
    if (!drill) throw new Error('Nobody is at drill.');
    const garrison = new Garrison(land, createLook(), flat, gameData.looks, quality);
    const run = (posts: typeof day, seconds: number): void => {
      for (let i = 0; i < seconds * 10; i++) garrison.update({ ...scene(drill.x, drill.z), posts });
    };
    run(day, 5);
    expect(garrison.people.length).toBe(day.length);
    run(night, 120);
    expect(garrison.people.map((p) => p.id).sort()).toEqual(
      night
        .filter((p) => !p.indoors)
        .map((p) => p.id)
        .sort(),
    );
    run(day, 120);
    expect(garrison.people.length).toBe(day.length);
    garrison.dispose();
    expect(garrison.group.children).toHaveLength(0);
  });
});

describe('Marching', () => {
  it('keeps ahead of the hero, halts at its end, and breaks up to the tents', () => {
    const whole = Object.values(gameData.columns)[0];
    if (!whole) throw new Error('There is no column.');
    // A short one does everything a long one does.
    const column: Column = { ...whole, from: whole.until + 58, ranks: whole.ranks.slice(0, 5) };
    const road = marchOf(game, column);
    const marching = new Marching(column, road, {
      land,
      look: createLook(),
      heightAt: flat,
      looks: gameData.looks,
      tents: tentsFor(game),
      cultureId: 'aldermark',
      quality,
    });
    const behind = (doing: 'march' | 'halt' | 'disperse', seconds: number): void => {
      for (let i = 0; i < seconds * 10; i++) {
        const { x, z } = road.way.spot(marching.along - 40);
        marching.update({ ...scene(x, z), doing });
      }
    };
    behind('march', 5);
    const count = marching.people.length;
    expect(count).toBeGreaterThan(10);
    const began = marching.along;
    behind('halt', 3);
    const halted = marching.along;
    behind('halt', 3);
    expect(began).toBeGreaterThan(road.starts);
    expect(marching.along).toBe(halted);
    behind('march', 120);
    expect(Math.abs(marching.along - road.ends)).toBeLessThan(1.5);
    expect(marching.people).toHaveLength(count);
    behind('disperse', 220);
    expect(marching.people).toHaveLength(0);
    marching.dispose();
    expect(marching.group.children).toHaveLength(0);
  });
});
