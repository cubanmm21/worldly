/**
 * What a burnt village has that a whole one has not: charred beams and rubble
 * where houses stood, the hatch under the fallen hall with a beam across it,
 * the hero's doorpost, the notice board on its face, the hatch behind the
 * shrine, buckets hung in rows, and the traces of the army's camps.
 *
 * All of it is built along with the fire and carries the part `ruin`, which
 * the shader of towns shows only once the building it belongs to has burnt
 * (fire.ts). So nothing has to be built while the fire burns.
 *
 * Depends on: core/townPlan.ts, town/mason.ts, town/chalk.ts, random.ts, fire.ts (the numbers), work.ts.
 */
import type { FireLine } from '../../../core/blaze';
import type { Building, Fixture, TownPlan } from '../../../core/townPlan';
import { hash, sequence } from '../random';
import { chalkNumber } from '../town/chalk';
import { Mason, type Coat } from '../town/mason';
import type { Work } from '../work';
import { TAGS } from './fire';

/** The house of the hero, whose doorpost still stands. */
const OWN_HOUSE = 'house-1';

const COAL: Coat = { skin: 'timber', tint: '#2a2421' };
const COALS: Coat = { skin: 'bark', tint: '#1f1b19' };
const RUBBLE: Coat = { skin: 'rubble', tint: '#5d5650' };
const STONE: Coat = { skin: 'ashlar', tint: '#a39a8e' };
const HEAP: Coat = { skin: 'soil', tint: '#4a4542' };
const POST: Coat = { skin: 'timber', tint: '#6a5a4c' };
const PLANKS: Coat = { skin: 'planks', tint: '#b09a7c' };
/** Grass that lay under a tent for weeks: flat and yellow. */
const TRODDEN: readonly Coat[] = ['#6f6638', '#7a6f41', '#66603a'].map((tint) => ({
  skin: 'felt',
  tint,
}));
/** Soft ground that wheels went over. */
const RUT: readonly Coat[] = [{ skin: 'soil', tint: '#d8c8a8' }];
/** Cold ash in a fireplace, and the stones round it. */
const COLD: Coat = { skin: 'felt', tint: '#6c6864' };
const HEARTH: Coat = { skin: 'ashlar', tint: '#7d766e' };
/** Metres of one tuft of flattened grass. */
const TUFT = 0.3;
const IRON: Coat = { skin: 'iron', tint: '#8a8784' };

interface Facing {
  readonly x: number;
  readonly z: number;
  readonly faceX: number;
  readonly faceZ: number;
}

/** Builds what is left of a village, in the frame of its model. `lines` are its barriers. */
export function* buildRuins(
  plan: TownPlan,
  burns: (building: Building) => boolean,
  lines: readonly FireLine[],
  heightAt: (x: number, z: number) => number,
): Work<Mason> {
  const mason = new Mason();
  const level = heightAt(plan.x, plan.z);
  /** Runs `build` on the ground at a spot. `ground` tells how high it is around there. */
  const on = (f: Facing, build: (ground: (x: number, z: number) => number) => void): void => {
    const y = heightAt(f.x, f.z);
    const ground = (x: number, z: number): number =>
      heightAt(f.x + f.faceZ * x + f.faceX * z, f.z - f.faceX * x + f.faceZ * z) - y;
    mason.at(f.x - plan.x, y - level, f.z - plan.z, Math.atan2(f.faceX, f.faceZ), () => {
      mason.as('ruin', () => {
        build(ground);
      });
    });
  };

  for (const [i, b] of plan.buildings.entries()) {
    if (i % 6 === 5) yield;
    if (!burns(b)) continue;
    mason.building = (i % 255) + 1;
    on(b, (ground) => {
      remains(mason, b, ground, sequence(b.variety * 53 + i));
      if (b.id === OWN_HOUSE) doorpost(mason, b);
      if (b.use === 'hall') hatchUnderBeam(mason, b, ground);
    });
  }
  yield;

  mason.building = TAGS.felled;
  const board = plan.fixtures.find((f) => f.kind === 'board');
  if (board) on(board, () => fallenBoard(mason));
  const shrine = plan.buildings.find((b) => b.use === 'shrine');
  if (shrine) {
    on(shrine, (ground) => {
      const z = -shrine.depth / 2 - 2.2;
      mason.at(0.4, ground(0.4, z), z, Math.PI, () => openHatch(mason));
    });
  }

  mason.building = TAGS.after;
  const well = plan.fixtures.find((f) => f.kind === 'well');
  if (well) on(well, (ground) => buckets(mason, ground));

  mason.building = TAGS.camp;
  for (const camp of plan.camps) {
    yield;
    for (const f of camp.fixtures) on(f, (ground) => campTrace(mason, f, ground));
  }

  for (const [k, { from, to }] of lines.entries()) {
    mason.building = TAGS.barrier + k;
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const long = Math.hypot(dx, dz) || 1;
    const middle = {
      x: (from.x + to.x) / 2,
      z: (from.z + to.z) / 2,
      faceX: -dz / long,
      faceZ: dx / long,
    };
    on(middle, (ground) => fallenAcross(mason, long, ground, sequence(k * 17 + 3)));
  }
  return mason;
}

/** Beams that fell in, heaps of what was the roof, and stumps of posts. */
function remains(
  m: Mason,
  { width, depth, use }: Building,
  ground: (x: number, z: number) => number,
  rand: () => number,
): void {
  const between = (a: number, b: number): number => a + (b - a) * rand();
  const [w, d] = [width / 2 - 0.5, depth / 2 - 0.5];
  // Where the door was one looks into the dark.
  if (use !== 'silo' && use !== 'hall')
    m.box(0, 0.06, depth / 2, 1.3, 2.1, 0.1, { skin: 'plain', tint: '#120f0e' });
  const large = Math.min(3, Math.max(1, (width * depth) / 50));
  for (let i = 0; i < 2 + large * 2; i++) {
    const [x, z] = [between(-w, w) * 0.75, between(-d, d) * 0.75];
    const r = between(1, 1.9);
    m.at(x, ground(x, z) - 0.12, z, between(0, 3), () =>
      m.lathe(
        [
          [r, 0],
          [r * 0.72, between(0.2, 0.4)],
          [r * 0.3, between(0.45, 0.7)],
          [0.001, between(0.6, 0.85)],
        ],
        7,
        rand() < 0.4 ? RUBBLE : HEAP,
        { squash: between(0.6, 1), sharp: true },
      ),
    );
  }
  // Rafters lean on what is left of the walls.
  const beams = Math.round(4 + large * 3.5);
  for (let i = 0; i < beams; i++) {
    const way = rand() < 0.5 ? -1 : 1;
    const along = between(-d, d);
    const [x0, x1] = [way * w * between(0.7, 1), -way * w * between(-0.3, 0.7)];
    const z1 = along + between(-1.8, 1.8);
    const top = use === 'silo' ? 0.9 : between(0.7, 2.6);
    m.beam(
      [x0, ground(x0, along) + top, along],
      [x1, ground(x1, z1) + between(0.05, 0.35), z1],
      between(0.13, 0.24),
      rand() < 0.5 ? COAL : COALS,
    );
  }
  // Something always lies outside, where it slid off the eaves.
  for (let i = 0; i < 2; i++) {
    const [x, z] = [between(-w, w), d + between(0.8, 1.7)];
    const turn = between(-0.5, 0.5);
    if (Math.abs(x) < 1.6) continue;
    m.at(x, ground(x, z), z, turn, () => m.box(0, 0, 0, between(1.2, 2.6), 0.16, 0.18, COAL));
  }
}

/** The post beside a door that is gone, with the number that a clerk wrote. */
function doorpost(m: Mason, b: Building): void {
  const z = b.depth / 2 + 0.12;
  for (const [x, tall] of [
    [-0.85, 2.25],
    [0.75, 0.7],
  ] as const) {
    m.box(x, -0.3, z, x < 0 ? 0.46 : 0.2, tall + 0.3, 0.2, POST);
  }
  m.box(-0.62, 2.1, z, 1, 0.18, 0.22, COAL);
  m.box(0, -0.12, z, 1.5, 0.2, 0.5, RUBBLE);
  if (b.chalk !== undefined) chalkNumber(m, b.chalk, -0.85, 1.5, z + 0.108, true);
}

/** The cellar hatch before the hall, and the beam that came down across it. */
function hatchUnderBeam(m: Mason, b: Building, ground: (x: number, z: number) => number): void {
  const [x, z] = [4, b.depth / 2 + 1.9];
  m.at(x, ground(x, z), z, 0.12, () => {
    m.box(0, -0.1, 0, 2.3, 0.3, 2.0, STONE);
    m.box(0, 0.18, 0, 1.8, 0.08, 1.5, PLANKS);
    for (const side of [-0.5, 0.5]) m.box(side, 0.25, 0, 0.1, 0.03, 1.5, IRON);
    m.box(0, 0.26, 0.6, 0.26, 0.05, 0.07, IRON);
    m.beam([-2.8, 0.1, -0.6], [2.5, 0.62, 0.3], 0.34, COAL);
    m.beam([2.0, 0.1, -1.5], [0.9, 1.5, -2.2], 0.2, COALS);
  });
  // What is left of the front: a leaning gable post on each side.
  for (const way of [-1, 1]) {
    m.beam([way * 9.6, -0.2, z - 1.7], [way * 9.1, 5.4, z - 2.3], 0.32, COAL);
    m.beam([way * 9.2, 4.1, z - 2.2], [way * 5.2, 1.6, z - 4.4], 0.24, COALS);
  }
}

/** The notice board on its face. Its back is bare wood. */
function fallenBoard(m: Mason): void {
  m.at(0.1, 0.05, 0.55, 0.16, () => {
    for (const x of [-0.85, 0.85]) m.box(x, 0.03, 0.1, 0.14, 0.13, 2.3, POST);
    m.box(0, 0.02, 0.35, 1.6, 0.1, 1.05, PLANKS);
    // The names on it, in charcoal: too small to read from where one stands.
    m.detail(() => {
      for (let i = 0; i < 9; i++) {
        const wide = 0.35 + hash(i, 4) * 0.3;
        for (const column of [-0.4, 0.38])
          m.box(column, 0.122, -0.06 + i * 0.1, wide, 0.004, 0.028, COALS);
      }
    });
  });
  for (const x of [-0.85, 0.85]) m.box(x, -0.3, 0, 0.14, 0.42, 0.14, COAL);
}

/** A hatch laid open, with steps going down into the dark. */
function openHatch(m: Mason): void {
  m.box(0, -0.12, 0, 1.7, 0.22, 1.7, RUBBLE);
  m.box(0, 0.09, 0, 1.2, 0.03, 1.2, { skin: 'plain', tint: '#0c0a09' });
  for (let i = 0; i < 3; i++)
    m.box(0, 0.1, 0.5 - i * 0.2, 1.1, 0.02, 0.09, { skin: 'planks', tint: '#5a5046' });
  m.beam([-0.62, 0.1, -0.7], [-0.62, 1.25, -1.05], 0.07, PLANKS, 1.3);
}

/** Buckets hung up in two rows, upside down to dry. */
function buckets(m: Mason, ground: (x: number, z: number) => number): void {
  const wood: Coat = { skin: 'planks', tint: '#a88a68' };
  for (const [row, z] of [-2.9, -3.7].entries()) {
    const at = (x: number): number => ground(x, z);
    for (const x of [-2.3, 0, 2.3]) m.box(x, at(x) - 0.3, z, 0.12, 1.75, 0.12, POST);
    m.beam([-2.5, at(-2.5) + 1.36, z], [2.5, at(2.5) + 1.36, z], 0.1, POST);
    for (let i = 0; i < 8; i++) {
      const x = -2.05 + i * 0.58 + (hash(i, row) - 0.5) * 0.08;
      if (Math.abs(x) < 0.14) continue;
      m.at(x, at(x) + 0.92, z, hash(i, row, 2), () => {
        m.lathe(
          [
            [0.19, 0],
            [0.14, 0.34],
            [0.001, 0.34],
          ],
          8,
          wood,
        );
        m.box(0, 0.33, 0, 0.03, 0.12, 0.03, IRON);
      });
    }
  }
}

/** What one thing of a camp leaves on the ground. */
function campTrace(m: Mason, f: Fixture, ground: (x: number, z: number) => number): void {
  /** A patch of flattened grass, a finger above the ground, frayed at its edge. */
  const patch = (
    x: number,
    z: number,
    wide: number,
    deep: number,
    coats: readonly Coat[],
  ): void => {
    const up = (px: number, pz: number): readonly [number, number, number] => [
      px,
      ground(px, pz) + 0.05,
      pz,
    ];
    const [across, along] = [Math.ceil(wide / TUFT), Math.ceil(deep / TUFT)];
    const [w, d] = [wide / across, deep / along];
    for (let i = 0; i < across; i++) {
      for (let k = 0; k < along; k++) {
        const rim = Math.min(i, k, across - 1 - i, along - 1 - k);
        const kept = across < 3 ? 0.8 : rim === 0 ? 0.45 : rim === 1 ? 0.85 : 0.97;
        if (hash(i * 3 + Math.round(x * 7), k, f.variety) > kept) continue;
        const coat = coats[Math.floor(hash(i, k) * coats.length)] ?? RUBBLE;
        const [l, n] = [x - wide / 2 + i * w, z - deep / 2 + k * d];
        m.quad(up(l, n + d), up(l + w, n + d), up(l + w, n), up(l, n), coat);
      }
    }
  };
  switch (f.kind) {
    case 'tent':
      patch(0, 0, 2.5, 3.2, TRODDEN);
      break;
    case 'bell-tent':
      for (const turn of [0, Math.PI / 4])
        m.at(0, turn * 0.01, 0, turn, () => patch(0, 0, 3.4, 3.4, TRODDEN));
      break;
    case 'pavilion':
      patch(0, 0, 8.6, 5.6, TRODDEN);
      break;
    case 'cook-fire':
    case 'brazier': {
      const r = f.kind === 'cook-fire' ? 0.75 : 0.4;
      m.lathe(
        [
          [r, -0.05],
          [r * 0.7, 0.07],
          [0.001, 0.11],
        ],
        9,
        COLD,
      );
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        if (hash(i, f.variety) < 0.2) continue;
        m.box(Math.sin(a) * r, -0.08, Math.cos(a) * r, 0.24, 0.24, 0.22, HEARTH);
      }
      m.beam([-0.4, 0.08, 0.1], [0.35, 0.16, -0.15], 0.1, COALS);
      break;
    }
    case 'cart':
    case 'stores':
      // Loaded wagons went away over soft ground.
      for (const x of [-0.7, 0.7]) patch(x, 2.5, 0.24, 9, RUT);
      break;
    default:
  }
}

/** Beams and thatch that slid into a lane, for as long as they burn there. */
function fallenAcross(
  m: Mason,
  long: number,
  ground: (x: number, z: number) => number,
  rand: () => number,
): void {
  const count = Math.round(long * 0.9);
  for (let i = 0; i < count; i++) {
    const x = -long / 2 + ((i + rand()) * long) / count;
    const z = (rand() - 0.5) * 1.4;
    const turn = (rand() - 0.5) * 2.2;
    m.at(x, ground(x, z), z, turn, () => {
      m.beam([-1.2, 0.05, 0], [1.1, 0.25 + rand() * 0.7, 0.1], 0.16 + rand() * 0.12, COAL);
    });
  }
}
