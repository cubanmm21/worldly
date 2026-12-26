/**
 * Prints where arms and held things pass through the body, for a knight
 * in every pose on bodies of every kind:
 *
 *   npm run clipping
 *
 * Depends on: vitest, src/ui/stage/figure (clipping.testing.ts).
 */
import { test } from 'vitest';
import { createLook } from '../src/ui/stage/look';
import { Dice } from '../src/core/dice';
import { seedRng } from '../src/core/rng';
import { randomAppearance, startingOutfit } from '../src/core/appearance';
import { clippingOf, holdingOf } from '../src/ui/stage/figure/clipping.testing';
import { Figure } from '../src/ui/stage/figure/figure';
import { ONCE, POSES } from '../src/ui/stage/figure/poses';

/** What is worn and held: a class, and whether the weapon is held in both hands. `GEAR=two` picks one. */
const GEAR = (process.env.GEAR ?? 'shield,two').split(',');
const LONGSWORD = { piece: 'longsword', colours: ['#c4ccd4', '#d0a044', '#5a3a24'] };
const BODIES = [
  ['broad', 'slight'],
  ['broad', 'average'],
  ['broad', 'sturdy'],
  ['broad', 'heavy'],
  ['curved', 'slight'],
  ['curved', 'average'],
  ['curved', 'heavy'],
] as const;

test('where arms pass through the body', () => {
  const worn = startingOutfit('knight', 'aldermark');
  const lines: string[] = [];
  const grips = new Map<string, { apart: number; tilt: number; cut: number; into: string }>();
  for (const id of GEAR) {
    const worst = new Map<
      string,
      { share: number; deepest: number; hands: number; note: string }
    >();
    for (const [form, build] of BODIES) {
      const person = randomAppearance(new Dice(seedRng('clip knight')), 'aldermark');
      const figure = new Figure(
        { ...person, form, build },
        id === 'two' ? { ...worn, offHand: null, mainHand: LONGSWORD } : worn,
        createLook(),
      );
      for (const pose of POSES) {
        figure.play(pose, { loop: true, restart: true, blend: 0.01 });
        figure.update(0.05);
        for (let i = 0; i < 6; i++) {
          figure.update((ONCE[pose] ?? 1) / 6.5);
          const { share, deepest, by, hands } = clippingOf(figure);
          const hold = holdingOf(figure);
          const grip = grips.get(pose);
          grips.set(pose, {
            apart: Math.max(hold.apart, grip?.apart ?? 0),
            tilt: Math.max(hold.tilt, grip?.tilt ?? 0),
            cut: Math.max(hold.cut, grip?.cut ?? 0),
            into: hold.cut > (grip?.cut ?? 0) ? `${hold.into} at ${i + 1}/6` : (grip?.into ?? ''),
          });
          const known = worst.get(pose);
          const more = !known || deepest > known.deepest;
          worst.set(pose, {
            share: Math.max(share, known?.share ?? 0),
            deepest: Math.max(deepest, known?.deepest ?? 0),
            hands: Math.max(hands, known?.hands ?? 0),
            note: more ? `${form} ${build}, ${by}` : known.note,
          });
        }
      }
      figure.dispose();
    }
    lines.push(id);
    for (const [pose, { share, deepest, hands, note }] of worst)
      lines.push(
        `  ${pose.padEnd(8)} ${(deepest * 1000).toFixed(0).padStart(4)} mm deep, ${(share * 100).toFixed(1).padStart(5)}% of points, hands ${(hands * 1000).toFixed(0).padStart(3)} mm  (${note})`,
      );
    lines.push('  the weapon: left palm off the handle, tilt in the fist, how deep it cuts');
    for (const [pose, { apart, tilt, cut, into }] of grips)
      lines.push(
        `  ${pose.padEnd(8)} ${(apart * 1000).toFixed(0).padStart(4)} mm, ${tilt.toFixed(0).padStart(3)} degrees, ${(cut * 1000).toFixed(0).padStart(3)} mm ${into}`,
      );
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}, 120_000);
