/**
 * Tests that every outfit core can hand out has a piece to show for it, and
 * that figures stay within their budget of triangles.
 *
 * Depends on: vitest, core/appearance.ts, core/dice.ts, core/rng.ts, the
 * class, culture, and resident data, and this folder.
 */
import { describe, expect, it } from 'vitest';
import classData from '../../../content/data/classes.json';
import cultureData from '../../../content/data/cultures.json';
import residentData from '../../../content/data/residents.json';
import {
  emptyOutfit,
  OUTFIT_SLOTS,
  randomAppearance,
  startingOutfit,
  townsfolkOutfit,
  type Outfit,
} from '../../../core/appearance';
import { Dice } from '../../../core/dice';
import { seedRng } from '../../../core/rng';
import { createLook } from '../look';
import { Figure } from './figure';
import { PIECES } from './pieces';
import { POSES } from './poses';

/** The most triangles one figure may have, seen from nearby and from afar. */
const MOST_TRIANGLES = { near: 10_000, far: 3500 } as const;

function missing(outfit: Outfit): string[] {
  return OUTFIT_SLOTS.flatMap((slot) => {
    const worn = outfit[slot];
    return worn && !PIECES[slot][worn.piece] ? [`${slot}: ${worn.piece}`] : [];
  });
}

describe('pieces', () => {
  it('has every piece that outfits ask for', () => {
    for (const { id, outfit } of residentData.residents) {
      expect(missing({ ...emptyOutfit(), ...outfit }), id).toEqual([]);
    }
    for (const { id: culture } of cultureData.cultures) {
      for (const { id } of classData.classes) {
        expect(missing(startingOutfit(id, culture)), id).toEqual([]);
      }
      const dice = new Dice(seedRng(`folk ${culture}`));
      for (let i = 0; i < 60; i++) {
        expect(missing(townsfolkOutfit(dice, culture, i % 2 ? 'broad' : 'curved'))).toEqual([]);
      }
    }
  });
});

describe('Figure', () => {
  it('builds every class within budget and plays every pose without breaking', () => {
    const look = createLook();
    const dice = new Dice(seedRng('figures'));
    for (const { id } of classData.classes) {
      const figure = new Figure(
        randomAppearance(dice, 'aldermark'),
        startingOutfit(id, 'aldermark'),
        look,
      );
      expect(figure.triangles, id).toBeLessThan(MOST_TRIANGLES.near);
      figure.coarse = true;
      expect(figure.triangles, `${id} from afar`).toBeLessThan(MOST_TRIANGLES.far);
      figure.coarse = false;
      for (const pose of POSES) {
        figure.play(pose);
        for (let i = 0; i < 20; i++) figure.update(1 / 30);
        const { x, y, z } = figure.sockets.handR.position;
        expect(
          Number.isFinite(x + y + z + figure.sockets.handR.quaternion.w),
          `${id} ${pose}`,
        ).toBe(true);
      }
      figure.dispose();
    }
  });
});
