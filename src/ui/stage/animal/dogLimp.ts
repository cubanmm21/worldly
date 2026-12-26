/**
 * What a dog, or a wolf built like one, is made of when it is limp (ragdoll.ts):
 * its heavy points, and how far each joint gives, for its size.
 *
 * Depends on: ragdoll.ts (types), dogRig.ts.
 */
import type { Limp, LimpPoint } from '../ragdoll';
import { bendsAt, LEGS, TAIL_LINKS, type DogSize } from './dogRig';

/** How fast its back goes over to one side, in metres a second. */
const TIPS = 2;

/** Lists what a dog of this size is made of when it is limp. */
export function dogLimp(d: DogSize): Limp {
  const long = d.half - bendsAt(d);
  const points: Record<string, LimpPoint> = {
    back: { bone: 'body', at: [0, d.deep * 0.25, 0], thick: d.wide * 0.8, mass: 4 },
    withers: { bone: 'chest', at: [0, d.deep * 0.4, long * 0.7], thick: d.wide * 0.75, mass: 4 },
    brisket: { bone: 'chest', at: [0, -d.deep * 0.45, long * 0.6], thick: d.wide * 0.78, mass: 3 },
    croup: { bone: 'rump', at: [0, d.deep * 0.35, -long * 0.8], thick: d.wide * 0.65, mass: 3 },
    loin: { bone: 'rump', at: [0, -d.deep * 0.2, -long * 0.4], thick: d.wide * 0.72, mass: 2 },
    nape: { bone: 'neck', thick: d.wide * 0.6, mass: 2 },
    skull: { bone: 'head', thick: d.skull * 0.85, mass: 1.6 },
    muzzle: {
      bone: 'head',
      at: [0, -d.skull * 0.25, d.skull * 0.6 + d.muzzle * 0.7],
      thick: d.jaws * 0.5,
      mass: 0.5,
    },
  };
  const joint = Math.max(0.03, d.wide - d.apart);
  for (const leg of LEGS) {
    const front = leg.startsWith('F');
    points[`top${leg}`] = { bone: `upper${leg}`, thick: joint, mass: 2 };
    points[`knee${leg}`] = { bone: `lower${leg}`, thick: 0.045, mass: 0.8 };
    points[`foot${leg}`] = { bone: `paw${leg}`, thick: 0.032, mass: 0.4 };
    points[`toe${leg}`] = front
      ? { bone: `paw${leg}`, at: [0, -d.shoulder * 0.06, 0.05], thick: 0.02, mass: 0.25 }
      : { bone: `toe${leg}`, thick: 0.025, mass: 0.25 };
  }
  const tail = Array.from({ length: TAIL_LINKS + 1 }, (_, i) => `tail${i}`);
  tail.forEach((name, i) => {
    points[name] =
      i < TAIL_LINKS
        ? { bone: name, thick: 0.035, mass: 0.3 }
        : {
            bone: `tail${TAIL_LINKS - 1}`,
            at: [0, 0, -d.tail / TAIL_LINKS],
            thick: 0.025,
            mass: 0.2,
          };
  });
  const chest = ['topFL', 'topFR', 'withers', 'brisket', 'back', 'nape'];
  const rump = ['topHL', 'topHR', 'croup', 'loin', 'back', 'tail0'];
  /** Every two of some points: together they are as stiff as a bone. */
  const stiff = (names: readonly string[]): (readonly [string, string])[] =>
    names.flatMap((a, i) => names.slice(i + 1).map((b) => [a, b] as const));
  return {
    points,
    bones: [
      {
        bone: 'body',
        lines: [
          [
            ['topFR', 'topHR'],
            ['topFL', 'topHL'],
          ],
          [
            ['topHL', 'topHR'],
            ['topFL', 'topFR'],
          ],
        ],
      },
      {
        bone: 'chest',
        lines: [
          [['topFR'], ['topFL']],
          [['brisket'], ['withers']],
        ],
      },
      {
        bone: 'rump',
        lines: [
          [['topHR'], ['topHL']],
          [['back'], ['croup']],
        ],
      },
      { bone: 'neck', from: 'nape', to: 'skull' },
      { bone: 'head', from: 'skull', to: 'muzzle' },
      ...tail.slice(1).map((to, i) => ({ bone: `tail${i}`, from: `tail${i}`, to })),
      ...LEGS.flatMap((leg) => [
        {
          bone: `upper${leg}`,
          from: `top${leg}`,
          to: `knee${leg}`,
          bends: { end: `foot${leg}`, way: leg.startsWith('F') ? (-1 as const) : (1 as const) },
        },
        { bone: `lower${leg}`, from: `knee${leg}`, to: `foot${leg}` },
        { bone: `paw${leg}`, from: `foot${leg}`, to: `toe${leg}` },
      ]),
    ],
    rods: [
      ...stiff(chest),
      ...stiff(rump),
      ['nape', 'skull'],
      ['skull', 'muzzle'],
      ...tail.slice(1).map((to, i) => [`tail${i}`, to] as const),
      ...LEGS.flatMap((leg) => [
        [`top${leg}`, `knee${leg}`] as const,
        [`knee${leg}`, `foot${leg}`] as const,
        [`foot${leg}`, `toe${leg}`] as const,
      ]),
    ],
    reach: [
      // The back folds, but does not break.
      { between: ['withers', 'croup'], least: 0.93, most: 1.03 },
      { between: ['brisket', 'loin'], least: 0.85, most: 1.08 },
      { between: ['withers', 'loin'], least: 0.92, most: 1.05 },
      { between: ['brisket', 'croup'], least: 0.92, most: 1.05 },
      { between: ['topFL', 'topHL'], least: 0.92, most: 1.03 },
      { between: ['topFR', 'topHR'], least: 0.92, most: 1.03 },
      { between: ['topFL', 'topHR'], least: 0.96, most: 1.02 },
      { between: ['topFR', 'topHL'], least: 0.96, most: 1.02 },
      { between: ['nape', 'muzzle'], least: 0.75, most: 1.25 },
      ...tail.slice(2).map((to, i) => ({ between: [`tail${i}`, to] as const, least: 0.9 })),
      ...LEGS.flatMap((leg) => [
        { between: [`top${leg}`, `foot${leg}`] as const, least: 0.5 },
        { between: [`knee${leg}`, `toe${leg}`] as const, least: 0.75, most: 1.15 },
      ]),
    ],
    apart: [
      ['kneeFL', 'kneeFR', d.apart * 1.1],
      ['kneeHL', 'kneeHR', d.apart * 1.3],
      ['footFL', 'footFR', 0.07],
      ['footHL', 'footHR', 0.07],
      ['muzzle', 'brisket', d.wide * 1.3],
      ['skull', 'brisket', d.wide + d.skull * 0.6],
    ],
    cones: [
      { bone: 'chest', from: 'nape', to: 'skull', way: [0, 0.55, 0.8], most: 0.75 },
      { bone: 'rump', from: 'tail0', to: 'tail1', way: [0, -0.6, -0.8], most: 0.7 },
      ...LEGS.map((leg) => ({
        bone: leg.startsWith('F') ? 'chest' : 'rump',
        from: `top${leg}`,
        to: `knee${leg}`,
        way: [leg.endsWith('L') ? 0.12 : -0.12, -1, leg.startsWith('F') ? 0.1 : 0.4] as const,
        most: 0.8,
      })),
    ],
    hinges: LEGS.flatMap((leg) => {
      const front = leg.startsWith('F');
      return [
        {
          bone: front ? 'chest' : 'rump',
          joint: [`top${leg}`, `knee${leg}`, `foot${leg}`] as const,
          way: front ? (-1 as const) : (1 as const),
        },
      ];
    }),
    tone: [
      ...LEGS.map((leg) => [`top${leg}`, `foot${leg}`, 0.35] as const),
      ['withers', 'skull', 0.4],
    ],
    tips: {
      withers: TIPS,
      back: TIPS,
      croup: TIPS,
      nape: TIPS,
      skull: TIPS,
      ...Object.fromEntries(LEGS.map((leg) => [`foot${leg}`, -TIPS * 0.8])),
      ...Object.fromEntries(LEGS.map((leg) => [`top${leg}`, TIPS * 0.6])),
    },
    // Heavier than people, and low: a blow moves it less.
    struck: {
      withers: 0.9,
      back: 0.84,
      croup: 0.78,
      topFL: 0.66,
      topFR: 0.66,
      topHL: 0.54,
      topHR: 0.54,
      nape: 0.72,
      skull: 0.72,
      muzzle: 0.66,
      brisket: 0.48,
      loin: 0.42,
    },
  };
}
