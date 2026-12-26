/**
 * The rough coat of a wolf, over the one of a long-haired dog: a mane around
 * the shoulders, hackles down the spine, and shaggy flanks. Each is a row of
 * ragged fur that breaks up the outline.
 *
 * Its own file, so that the bodies of the dogs (dogFine.ts) stay as they are.
 *
 * Depends on: dogCoat.ts, dogForm.ts, dogRig.ts, figure (fur, sculpt).
 */
import { clumped, fringe, toward } from '../figure/fur';
import type { Hang, Sculpt } from '../figure/sculpt';
import type { Coat } from './dogCoat';
import type { Form } from './dogForm';
import { trunkAt, type DogSize } from './dogRig';

/** The rings of fur on the trunk: where along it (tail to chest), how long against the depth of the chest, how far they stand off, and how many pieces. */
const RINGS = [
  { v: 0.9, long: 0.72, lift: 0.4, pieces: 14 },
  { v: 0.79, long: 0.76, lift: 0.36, pieces: 14 },
  { v: 0.68, long: 0.66, lift: 0.3, pieces: 14 },
  { v: 0.54, long: 0.5, lift: 0.24, pieces: 12 },
  { v: 0.4, long: 0.46, lift: 0.24, pieces: 12 },
  { v: 0.27, long: 0.48, lift: 0.26, pieces: 12 },
] as const;
/** The hackles: from the neck to the loins, how long, and how far they stand up. */
const HACKLES = { from: 0.34, to: 0.93, long: 0.52, lift: 0.75, pieces: 14 } as const;

/** Lays shaggy fur over a trunk of this shape. */
export function wolfMane(s: Sculpt, coat: Coat, d: DogSize, body: Form, shaggy: number): void {
  const hang: Hang = ([, , z]) => trunkAt(d, z);
  RINGS.forEach(({ v, long, lift, pieces }, i) => {
    fringe(
      s,
      (u) => {
        const at = body.point(u, v);
        const back = body.point(u, v - 0.09);
        // Fur lies back, and down the sides.
        const lie = toward(at, [back[0], back[1] - d.deep * 0.22 * Math.sin(u * Math.PI), back[2]]);
        return { at, out: toward([0, d.middle, at[2]], at), lie };
      },
      {
        paint: (clumps) =>
          clumped(
            (at) => {
              const [, y, z] = body.point(at.u, v - (1 - at.v) * 0.09);
              const high = Math.max(0, Math.min(1, (y - d.middle + d.deep) / (d.deep * 2)));
              return coat(
                { part: 'body', high, along: v, grain: [at.u * body.girth, z], light: 0.03 },
                at,
              );
            },
            { ...clumps, wide: 7, salt: 80 + i },
          ),
        round: body.girth * 0.9,
        long: d.deep * long * shaggy * 0.62,
        lift,
        wild: 0.4,
        pieces,
        closed: true,
        hang,
      },
    );
  });
  const { from, to, long, lift, pieces } = HACKLES;
  for (const [i, u0] of [0.47, 0.53].entries()) {
    const along = (u: number): number => from + (to - from) * u;
    fringe(
      s,
      (u) => ({ at: body.point(u0, along(u)), out: [i ? 0.25 : -0.25, 1, 0], lie: [0, 0, -1] }),
      {
        paint: (clumps) =>
          clumped(
            (at) =>
              coat(
                {
                  part: 'body',
                  high: 1,
                  along: along(at.u),
                  grain: [at.v * 0.05, at.u * body.long],
                  light: -0.05,
                },
                at,
              ),
            { ...clumps, wide: 7, salt: 90 + i },
          ),
        round: body.long * (to - from),
        long: d.deep * long * shaggy * 0.62,
        lift,
        wild: 0.5,
        pieces,
        hang,
      },
    );
  }
}
