/**
 * Measures what people and animals cost to build: triangles near and far, the
 * size of the texture, the longest step (which can hold up a frame), and the
 * whole. It prints this run beside the last one, so a change can be judged:
 * run it before and after with `npm run cost`. Add a line to CASES for
 * anything new that is worth watching.
 *
 * Each build gets a colour of its own, since the game keeps figures that look
 * alike and would otherwise hand back the first.
 *
 * Depends on: vitest, the figures, dogs, and enemies of the stage,
 * core/appearance.ts, foes.json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { SkinnedMesh, type MeshStandardMaterial } from 'three';
import { it } from 'vitest';
import animalData from '../src/content/data/animals.json';
import foeData from '../src/content/data/foes.json';
import {
  emptyOutfit,
  randomAppearance,
  startingOutfit,
  type Appearance,
  type Outfit,
} from '../src/core/appearance';
import { dogLooksSchema } from '../src/core/animals';
import { Dice } from '../src/core/dice';
import { foeSchema } from '../src/core/fight/foes';
import { seedRng } from '../src/core/rng';
import { raiseDog, type Dog } from '../src/ui/stage/animal/dog';
import { raiseFoe, type FoeActor } from '../src/ui/stage/fight/foe';
import { raiseFigure, type Figure } from '../src/ui/stage/figure/figure';
import { createLook } from '../src/ui/stage/look';
import type { Work } from '../src/ui/stage/work';

/** How often each is built. The middle result counts. */
const TIMES = 7;
const LAST = 'node_modules/.cache/worldly-figure-cost.json';

const look = createLook();
const person = randomAppearance(new Dice(seedRng('cost')), 'aldermark');
const tint = (i: number): string => `#${(0x503020 + i * 7).toString(16)}`;
const figure = (i: number, outfit: Outfit, style: Appearance['hair']['style']): Work<Figure> =>
  raiseFigure({ ...person, hair: { style, colour: tint(i) } }, outfit, look);
const cloaked = (i: number): Outfit => ({
  ...emptyOutfit(),
  back: { piece: 'furCloak', colours: [tint(i), '#7a2e2a'] },
});

const CASES: Readonly<Record<string, (i: number) => Work<Figure | Dog | FoeActor>>> = {
  'short hair': (i) => figure(i, emptyOutfit(), 'short'),
  'long hair': (i) => figure(i, emptyOutfit(), 'long'),
  'twin braids': (i) => figure(i, emptyOutfit(), 'twinBraids'),
  'fur cloak': (i) => figure(i, cloaked(i), 'cropped'),
  knight: (i) => figure(i, startingOutfit('knight', 'aldermark'), 'cropped'),
  ...Object.fromEntries(
    animalData.animals.map(({ id, looks }) => [
      id,
      () => raiseDog(dogLooksSchema.parse(looks), look, 0.1),
    ]),
  ),
  ...Object.fromEntries(
    foeData.foes.map((entry) => [
      entry.id,
      (i: number) => raiseFoe(foeSchema.parse(entry), entry.id, i, look),
    ]),
  ),
};

const middle = (values: number[]): number =>
  values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

it('measures', { timeout: 120_000 }, () => {
  const last = (existsSync(LAST) ? JSON.parse(readFileSync(LAST, 'utf8')) : {}) as Record<
    string,
    string
  >;
  const now: Record<string, string> = {};
  const lines: string[] = [];
  for (const [name, make] of Object.entries(CASES)) {
    const longest: number[] = [];
    const whole: number[] = [];
    let made: Figure | Dog | FoeActor | undefined;
    for (let i = 0; i < TIMES; i++) {
      const work = make(i);
      let [top, sum] = [0, 0];
      for (;;) {
        const start = performance.now();
        const step = work.next();
        const took = performance.now() - start;
        top = Math.max(top, took);
        sum += took;
        if (step.done) {
          made = step.value;
          break;
        }
      }
      longest.push(top);
      whole.push(sum);
    }
    if (!made) continue;
    const near = made.triangles;
    if ('coarse' in made) made.coarse = true;
    let size = '';
    made.group.traverse((part) => {
      if (!(part instanceof SkinnedMesh) || size) return;
      const { map } = part.material as MeshStandardMaterial;
      const image = map?.image as { width: number; height: number } | undefined;
      size = image ? `${image.width}x${image.height}` : '';
    });
    now[name] = [
      `${near} near`,
      `${made.triangles} far`,
      size,
      `${middle(longest).toFixed(1)} ms longest`,
      `${middle(whole).toFixed(0)} ms whole`,
    ].join(', ');
    lines.push(`${name.padEnd(12)} ${now[name]}`);
    if (last[name]) lines.push(`${'  last time'.padEnd(12)} ${last[name]}`);
  }
  mkdirSync('node_modules/.cache', { recursive: true });
  writeFileSync(LAST, JSON.stringify(now));
  process.stdout.write(`\n${lines.join('\n')}\n`);
});
