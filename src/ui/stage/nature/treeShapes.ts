/**
 * How trees grow: one function for each way of growing (a spreading crown, a
 * spire of whorls, a palm, bare branches). Each takes a few numbers and gives
 * a model with a real trunk, branches, and a crown of leaf cards.
 *
 * Depends on: three.js, model.ts, atlas.ts, random.ts.
 */
import { Vector3 } from 'three';
import { sequence } from '../random';
import type { Sprite } from './atlas';
import { ModelBuilder, type Model } from './model';

const UP = new Vector3(0, 1, 0);

/** The sprites a tree wears. */
export interface Wear {
  readonly bark: Sprite;
  readonly leaves: readonly Sprite[];
}

/** A tree with a spreading crown made of several billowing masses of leaves. */
export interface Crown {
  /** Height of the whole tree, and of the lowest leaves. */
  readonly height: number;
  readonly clear: number;
  /** How far the crown reaches from the trunk. */
  readonly spread: number;
  readonly trunk: number;
  /** How many masses of leaves, how big each is, and how flat (1 is round). */
  readonly masses: number;
  readonly massSize: number;
  readonly flat: number;
  /** Cards on each mass, and the size of each. */
  readonly cards: number;
  readonly cardSize: number;
  /** How far the top leans away from the foot. */
  readonly lean: number;
  /** The crown's outline: 0 is a ball, 1 is widest at the top, -1 at the foot. */
  readonly taper?: number;
  /** Length of the curtains hanging from the crown, if any, and their sprite. */
  readonly curtain?: number;
  /** How many stems rise from the foot. */
  readonly stems?: number;
}

/** Grows a tree or bush with a spreading crown. */
export function growCrown(seed: number, wear: Wear, crown: Crown): Model {
  const next = sequence(seed);
  const b = new ModelBuilder();
  const { height, clear, spread, massSize, flat } = crown;
  const way = next() * Math.PI * 2;
  const lean = new Vector3(Math.cos(way), 0, Math.sin(way)).multiplyScalar(crown.lean);
  const middle = new Vector3(lean.x, (height + clear) / 2, lean.z);
  const half = (height - clear) / 2;
  const taper = crown.taper ?? 0;

  // Where the masses sit: one on top, the rest wound around the crown.
  const masses: { at: Vector3; size: number }[] = [];
  for (let i = 0; i < crown.masses; i++) {
    const t = crown.masses === 1 ? 0.5 : i / (crown.masses - 1);
    const level = 1 - t * 1.75;
    const angle = i * 2.4 + next() * 0.9 + way;
    const round = Math.sqrt(Math.max(0, 1 - level * level * 0.92)) * (1 + taper * level * 0.7);
    const size = massSize * (0.8 + next() * 0.42) * (i === 0 ? 1.05 : 1);
    const away = i === 0 ? 0 : Math.max(0, spread - size * 0.75) * round * (0.8 + next() * 0.3);
    masses.push({
      at: new Vector3(
        middle.x + Math.cos(angle) * away,
        middle.y + level * Math.max(0, half - size * flat * 0.75) + (next() - 0.5) * 0.3,
        middle.z + Math.sin(angle) * away,
      ),
      size,
    });
  }

  // The trunk swells at the foot and bends a little on its way up.
  const stems = crown.stems ?? 1;
  const tops: Vector3[][] = [];
  if (crown.trunk > 0) {
    for (let s = 0; s < stems; s++) {
      const turn = way + (s / stems) * Math.PI * 2;
      const apart = stems > 1 ? spread * 0.34 : 0;
      const line: Vector3[] = [];
      const radii: number[] = [];
      const top = clear + (height - clear) * 0.62;
      const kink = (next() - 0.5) * 0.5;
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const bend = Math.sin(t * Math.PI) * kink;
        line.push(
          new Vector3(
            lean.x * t * t + Math.cos(turn) * apart * t + Math.cos(turn + 1.5) * bend,
            -0.35 + (top + 0.35) * t,
            lean.z * t * t + Math.sin(turn) * apart * t + Math.sin(turn + 1.5) * bend,
          ),
        );
        radii.push(crown.trunk * (i === 0 ? 1.75 : 1.08 - t * 0.72) * (stems > 1 ? 0.75 : 1));
      }
      b.tube(line, radii, 8, wear.bark, { moss: 0.7 });
      tops.push(line);
    }
    // Roots gripping the ground.
    if (crown.trunk > 0.2) {
      for (let r = 0; r < 5; r++) {
        const a = way + (r / 5) * Math.PI * 2 + next() * 0.6;
        const out = new Vector3(Math.cos(a), 0, Math.sin(a));
        b.tube(
          [
            out
              .clone()
              .multiplyScalar(crown.trunk * 0.5)
              .setY(0.55),
            out
              .clone()
              .multiplyScalar(crown.trunk * 1.7)
              .setY(0.14),
            out
              .clone()
              .multiplyScalar(crown.trunk * 3.1)
              .setY(-0.22),
          ],
          [crown.trunk * 0.5, crown.trunk * 0.36, crown.trunk * 0.14],
          4,
          wear.bark,
          { moss: 1 },
        );
      }
    }
    masses.forEach(({ at }, i) => {
      const line = tops[i % tops.length] ?? [];
      const from = line[2 + (i % 3)] ?? middle;
      const elbow = from.clone().lerp(at, 0.5);
      elbow.y -= from.distanceTo(at) * 0.1;
      const thick = crown.trunk * 0.42;
      b.tube([from, elbow, at], [thick, thick * 0.65, thick * 0.25], 4, wear.bark, { light: 0.85 });
    });
  }

  const centre = new Vector3();
  const facing = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const bulge = new Vector3();
  const lowest = clear;
  masses.forEach(({ at, size }, m) => {
    // A mass takes its light partly as a ball of its own, partly with the crown.
    bulge.copy(at).lerp(middle, 0.45);
    bulge.y -= size * 0.35;
    for (let i = 0; i < crown.cards; i++) {
      const y = 1 - ((i + 0.5) / crown.cards) * 1.72;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996 + next() * 0.7;
      facing.set(Math.cos(a) * ring, y, Math.sin(a) * ring);
      const depth = 0.66 + next() * 0.3;
      centre.set(
        at.x + facing.x * size * depth,
        at.y + facing.y * size * depth * flat,
        at.z + facing.z * size * depth,
      );
      const buried = masses.some(
        (o, k) =>
          k !== m &&
          Math.hypot(centre.x - o.at.x, (centre.y - o.at.y) / flat, centre.z - o.at.z) <
            o.size * 0.55,
      );
      if (buried) continue;
      // Cards lean every way, so no edge of the crown looks like a shell.
      facing.x += (next() - 0.5) * 1.1;
      facing.y += (next() - 0.5) * 0.9 + 0.15;
      facing.z += (next() - 0.5) * 1.1;
      facing.normalize();
      right.crossVectors(UP, facing);
      if (right.lengthSq() < 0.01) right.set(1, 0, 0);
      right.normalize();
      up.crossVectors(facing, right);
      const roll = (next() - 0.5) * 1.4;
      const half2 = crown.cardSize * (0.78 + next() * 0.44) * 0.5;
      const r = right.clone().multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll));
      const u = up.multiplyScalar(Math.cos(roll)).addScaledVector(right, -Math.sin(roll));
      const level = Math.max(0, Math.min(1, (centre.y - lowest) / Math.max(0.5, height - lowest)));
      const inMass = (y + 0.72) / 1.72;
      const light = 0.62 + level * 0.2 + inMass * 0.26;
      b.card({
        centre,
        right: r.multiplyScalar(half2),
        up: u.multiplyScalar(half2),
        sprite:
          wear.leaves[Math.floor(next() * (crown.curtain ? 1 : wear.leaves.length))] ?? wear.bark,
        bulge,
        low: light * 0.84,
        high: light * 1.08,
      });
    }
  });

  if (crown.curtain) {
    const count = 34;
    for (let i = 0; i < count; i++) {
      const mass = masses[i % masses.length] ?? { at: middle, size: massSize };
      const a = Math.atan2(mass.at.z - middle.z, mass.at.x - middle.x) + (next() - 0.5) * 2.6;
      const out = mass.size * (0.55 + next() * 0.5);
      const long = crown.curtain * (0.65 + next() * 0.5);
      centre.set(
        mass.at.x + Math.cos(a) * out,
        Math.max(long * 0.5 + 0.15, mass.at.y + mass.size * flat * 0.35 - long * 0.5),
        mass.at.z + Math.sin(a) * out,
      );
      const face = a + (next() - 0.5) * 1.6;
      bulge.set(middle.x, middle.y - 1, middle.z);
      b.card({
        centre,
        right: new Vector3(-Math.sin(face), 0, Math.cos(face)).multiplyScalar(
          crown.cardSize * 0.48,
        ),
        up: new Vector3(Math.cos(a) * 0.06, 0.5, Math.sin(a) * 0.06).multiplyScalar(long),
        sprite: wear.leaves[1] ?? wear.bark,
        bulge,
        low: 0.72,
        high: 0.95,
      });
    }
  }
  return b.build();
}

/** A tree that rises to a point, with whorls of drooping sprays. */
export interface Spire {
  readonly height: number;
  readonly clear: number;
  readonly spread: number;
  readonly trunk: number;
  readonly whorls: number;
  /** Sprays around the widest whorl. */
  readonly sprays: number;
  /** How steeply the sprays hang: 0 is level. */
  readonly droop: number;
  /** How uneven it is, from 0 to 1. */
  readonly ragged: number;
}

/** Grows a spruce, fir, or larch. */
export function growSpire(seed: number, wear: Wear, spire: Spire): Model {
  const next = sequence(seed);
  const b = new ModelBuilder();
  const { height, clear, spread } = spire;
  const leanX = (next() - 0.5) * 0.05;
  const leanZ = (next() - 0.5) * 0.05;
  const axis = (y: number): Vector3 => new Vector3(leanX * y, y, leanZ * y);
  b.tube(
    [axis(-0.35), axis(0.5), axis(height * 0.35), axis(height * 0.7), axis(height * 0.97)],
    [1.6, 1, 0.75, 0.42, 0.08].map((r) => r * spire.trunk),
    7,
    wear.bark,
    { moss: 0.6 },
  );
  const facing = new Vector3();
  for (let w = 0; w < spire.whorls; w++) {
    const t = w / (spire.whorls - 1);
    const y = clear + (height * 0.97 - clear) * t ** 0.92;
    const long = spread * (1 - t) ** 0.85 * (1 - spire.ragged * next() * 0.45) + 0.32;
    const count = Math.max(4, Math.round(spire.sprays * (1 - t * 0.5)));
    const offset = next() * 6;
    for (let s = 0; s < count; s++) {
      if (next() < spire.ragged * 0.22) continue;
      const a = offset + ((s + (next() - 0.5) * 0.5) / count) * Math.PI * 2;
      const length = long * (0.82 + next() * 0.32);
      // Low boughs hang; those near the top still point up.
      const fall = (spire.droop * (1.1 - t * 1.6) + (next() - 0.5) * 0.18) * 0.9;
      const out = new Vector3(
        Math.cos(a) * Math.cos(fall),
        -Math.sin(fall),
        Math.sin(a) * Math.cos(fall),
      );
      const across = new Vector3(-Math.sin(a), 0, Math.cos(a));
      facing.crossVectors(across, out).normalize();
      const roll = (next() - 0.5) * 1.15;
      const right = across.multiplyScalar(Math.cos(roll)).addScaledVector(facing, Math.sin(roll));
      const centre = axis(y).addScaledVector(out, length * 0.5);
      const light = 0.56 + t * 0.34;
      b.card({
        centre,
        right: right.multiplyScalar(Math.max(0.3, length * 0.46)),
        up: out.multiplyScalar(length * 0.54),
        sprite: wear.leaves[Math.floor(next() * wear.leaves.length)] ?? wear.bark,
        bulge: new Vector3(leanX * y, y - long * 0.75 - 0.3, leanZ * y),
        low: light * 0.62,
        high: light * 1.16,
      });
    }
  }
  // The leading shoot.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    b.card({
      centre: axis(height - 0.35),
      right: new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.2),
      up: new Vector3(0, 0.7, 0),
      sprite: wear.leaves[0] ?? wear.bark,
      bulge: axis(height - 1.6),
      low: 0.7,
      high: 0.95,
    });
  }
  return b.build();
}

/** A narrow column of upright leaves, like a cypress. */
export interface Column {
  readonly height: number;
  readonly spread: number;
  readonly trunk: number;
  readonly cards: number;
  readonly cardSize: number;
}

/** Grows a cypress. */
export function growColumn(seed: number, wear: Wear, column: Column): Model {
  const next = sequence(seed);
  const b = new ModelBuilder();
  const { height, spread } = column;
  b.tube(
    [new Vector3(0, -0.35, 0), new Vector3(0, 0.6, 0), new Vector3(0, height * 0.7, 0)],
    [column.trunk * 1.5, column.trunk, column.trunk * 0.4],
    7,
    wear.bark,
    { moss: 0.4 },
  );
  for (let i = 0; i < column.cards; i++) {
    const t = (i + next() * 0.6) / column.cards;
    const y = 0.75 + (height - 1.15) * t;
    // Widest at a third of its height, closing to a flame's tip.
    const wide = spread * Math.min(1, 0.55 + t * 1.6) * (1 - t ** 2.6) * (0.85 + next() * 0.3);
    const a = i * 2.39996;
    const face = a + (next() - 0.5) * 1.1;
    const size = column.cardSize * (0.85 + next() * 0.3) * (1 - t * 0.35);
    const light = 0.6 + t * 0.32 + next() * 0.1;
    b.card({
      centre: new Vector3(Math.cos(a) * wide * 0.72, y, Math.sin(a) * wide * 0.72),
      right: new Vector3(-Math.sin(face), 0, Math.cos(face)).multiplyScalar(size * 0.36),
      up: new Vector3(-Math.cos(a) * 0.1, 0.5, -Math.sin(a) * 0.1).multiplyScalar(size * 1.25),
      sprite: wear.leaves[Math.floor(next() * wear.leaves.length)] ?? wear.bark,
      bulge: new Vector3(0, y - 0.5, 0),
      low: light * 0.78,
      high: light * 1.1,
    });
  }
  return b.build();
}

/** A bare curving stem under a burst of long leaves. */
export interface Palm {
  readonly height: number;
  readonly trunk: number;
  readonly fronds: number;
  readonly length: number;
  readonly lean: number;
}

/** Grows a date palm. The second leaf sprite is its hanging fruit. */
export function growPalm(seed: number, wear: Wear, palm: Palm): Model {
  const next = sequence(seed);
  const b = new ModelBuilder();
  const way = next() * Math.PI * 2;
  const line = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6;
    return new Vector3(
      Math.cos(way) * palm.lean * t * t,
      -0.35 + (palm.height + 0.35) * t,
      Math.sin(way) * palm.lean * t * t,
    );
  });
  b.tube(
    line,
    [1.7, 1.1, 0.95, 0.9, 0.88, 0.9, 1.1].map((r) => r * palm.trunk),
    8,
    wear.bark,
  );
  const top = line[6] ?? new Vector3();
  const sprite = wear.leaves[0] ?? wear.bark;
  for (let i = 0; i < palm.fronds; i++) {
    const a = i * 2.39996 + next() * 0.3;
    const rise = 1.25 - (i / palm.fronds) * 1.75;
    const length = palm.length * (0.85 + next() * 0.3);
    const across = new Vector3(-Math.sin(a), 0, Math.cos(a));
    let at = top.clone();
    // Each frond arches over in three pieces.
    let corners: [number, number] | undefined;
    for (let s = 0; s <= 4; s++) {
      const t = s / 4;
      const pitch = rise - t * 1.75;
      const out = new Vector3(
        Math.cos(a) * Math.cos(pitch),
        Math.sin(pitch),
        Math.sin(a) * Math.cos(pitch),
      );
      const normal = new Vector3().crossVectors(across, out).normalize();
      if (normal.y < 0) normal.negate();
      normal.addScaledVector(UP, 0.6).normalize();
      const half = 0.62;
      const leaf = 0.5 + ((i * 0.618) % 1) * 0.5;
      const light = 0.7 + t * 0.35;
      const v = sprite.v + sprite.height * (0.02 + 0.96 * t);
      const left = b.corner(
        at.clone().addScaledVector(across, -half),
        normal,
        sprite.u,
        v,
        light,
        leaf,
        0,
      );
      const right = b.corner(
        at.clone().addScaledVector(across, half),
        normal,
        sprite.u + sprite.width,
        v,
        light,
        leaf,
        0,
      );
      if (corners) {
        b.face(corners[0], corners[1], right);
        b.face(corners[0], right, left);
      }
      corners = [left, right];
      at = at.clone().addScaledVector(out, length / 4);
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + way;
    b.card({
      centre: top.clone().add(new Vector3(Math.cos(a) * 0.4, -0.55, Math.sin(a) * 0.4)),
      right: new Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.3),
      up: new Vector3(0, 0.55, 0),
      sprite: wear.leaves[1] ?? sprite,
      bulge: top,
      low: 0.8,
      high: 0.8,
    });
  }
  return b.build();
}

/** A leafless tree of forking branches. */
export interface Bare {
  readonly height: number;
  readonly trunk: number;
  /** How many times branches fork. */
  readonly forks: number;
  /** Rags of moss hanging from it. */
  readonly rags: number;
}

/** Grows a dead tree. */
export function growBare(seed: number, wear: Wear, bare: Bare): Model {
  const next = sequence(seed);
  const b = new ModelBuilder();
  const tips: Vector3[] = [];
  const grow = (
    from: Vector3,
    way: Vector3,
    length: number,
    radius: number,
    left: number,
  ): void => {
    const points = [from];
    const radii = [left === bare.forks ? radius * 1.8 : radius];
    let at = from;
    const heading = way.clone();
    for (let i = 1; i <= 3; i++) {
      heading.x += (next() - 0.5) * 0.55;
      heading.z += (next() - 0.5) * 0.55;
      heading.y += 0.05;
      heading.normalize();
      at = at.clone().addScaledVector(heading, length / 3);
      points.push(at);
      radii.push(radius * (1 - i * 0.17));
    }
    b.tube(points, radii, left > 1 ? 7 : 4, wear.bark, { moss: 0.8 });
    if (left < bare.forks) tips.push(at);
    if (left === 0) return;
    const count = left === bare.forks ? 4 : 2 + Math.floor(next() * 2);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + next() * 1.2;
      const out = heading
        .clone()
        .multiplyScalar(0.55)
        .add(new Vector3(Math.cos(a) * 0.75, 0.12 + next() * 0.3, Math.sin(a) * 0.75))
        .normalize();
      const start = points[i % 2 === 0 ? 3 : 2] ?? at;
      grow(start, out, length * (0.52 + next() * 0.22), radius * 0.5, left - 1);
    }
  };
  grow(new Vector3(0, -0.35, 0), new Vector3(0, 1, 0), bare.height * 0.5, bare.trunk, bare.forks);
  for (let i = 0; i < bare.rags; i++) {
    const at = tips[Math.floor(next() * tips.length)];
    const sprite = wear.leaves[0];
    if (!at || !sprite) continue;
    const a = next() * Math.PI;
    b.card({
      centre: at.clone().add(new Vector3(0, -0.5, 0)),
      right: new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.4),
      up: new Vector3(0, 0.6, 0),
      sprite,
      bulge: at.clone().add(new Vector3(0, -2, 0)),
      low: 0.8,
      high: 0.9,
    });
  }
  return b.build();
}
