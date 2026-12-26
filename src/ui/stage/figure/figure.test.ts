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
import { clippingOf, holdingOf } from './clipping.testing';
import { Figure } from './figure';
import { PIECES } from './pieces';
import { POSES } from './poses';

/** The most triangles one figure may have, seen from nearby and from afar. */
const MOST_TRIANGLES = { near: 11_000, far: 3500 } as const;

/** Poses with a weapon in both hands, and how far the left palm may be off its handle, in metres. */
const TWO_HANDED = { ready: 0.01, strike: 0.02, cast: 0.01, hurt: 0.01, guard: 0.04 } as const;
/** How deep forearms, hands, and what they hold may be in the trunk, in metres: less than shows. */
const DEEPEST = 0.035;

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
  it.each(classData.classes.map(({ id }) => id))(
    'builds a %s within budget and plays every pose without breaking',
    (id) => {
      const look = createLook();
      const dice = new Dice(seedRng(`figures ${id}`));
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
    },
  );

  it('keeps both hands on a two-handed weapon, and clear of the armour', () => {
    const person = randomAppearance(new Dice(seedRng('grip')), 'aldermark');
    const outfit = {
      ...startingOutfit('knight', 'aldermark'),
      offHand: null,
      mainHand: { piece: 'longsword', colours: [] },
    };
    for (const [form, build] of [
      ['broad', 'heavy'],
      ['curved', 'slight'],
    ] as const) {
      const figure = new Figure({ ...person, form, build }, outfit, createLook());
      for (const [pose, apart] of Object.entries(TWO_HANDED)) {
        figure.play(pose as keyof typeof TWO_HANDED, { loop: true, restart: true, blend: 0.01 });
        figure.update(0.05);
        for (let i = 0; i < 4; i++) {
          figure.update(0.2);
          const at = `${form} ${build}, ${pose}, step ${i}`;
          expect(holdingOf(figure).apart, at).toBeLessThan(apart);
          expect(clippingOf(figure).hands, at).toBeLessThan(DEEPEST);
        }
      }
      figure.dispose();
    }
  });

  it('opens the mouth a little or wide when told to, and only one at a time', () => {
    const person = randomAppearance(new Dice(seedRng('mouth')), 'aldermark');
    const figure = new Figure(person, emptyOutfit(), createLook());
    const out = (name: string): number => figure.group.getObjectByName(name)?.position.z ?? NaN;
    for (const [mouth, little, wide] of [
      [0, false, false],
      [0.5, true, false],
      [1, false, true],
    ] as const) {
      figure.mouth = mouth;
      figure.update(0.05);
      expect(out('mouth') > 0.001, `little at ${mouth}`).toBe(little);
      expect(out('mouthWide') > 0.001, `wide at ${mouth}`).toBe(wide);
    }
    figure.dispose();
  });
});
