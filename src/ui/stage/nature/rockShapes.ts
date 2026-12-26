/**
 * How rocks and fallen wood are shaped: boulders cut by flat planes, crags
 * piled from tall slabs, logs, and stumps.
 *
 * Depends on: three.js, model.ts, atlas.ts, random.ts.
 */
import { IcosahedronGeometry, Vector3 } from 'three';
import { sequence } from '../random';
import type { Sprite } from './atlas';
import { ModelBuilder, type Model } from './model';

/** Metres covered by the half cell after which the stone painting repeats. */
const STONE_SPAN = 1.6;

/** One stone within a rock. */
interface Block {
  readonly at: Vector3;
  readonly size: Vector3;
  readonly cuts: number;
  readonly moss: number;
  readonly tilt: number;
  readonly detail: number;
}

/** Adds one stone: a ball with flat faces cut off it, so its edges are hard. */
function addBlock(b: ModelBuilder, next: () => number, block: Block, sprite: Sprite): void {
  const ball = new IcosahedronGeometry(1, block.detail);
  const position = ball.getAttribute('position');
  const planes = Array.from({ length: block.cuts }, () => {
    const y = next() * 1.7 - 0.7;
    const a = next() * Math.PI * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    return { way: new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), at: 0.46 + next() * 0.3 };
  });
  const cos = Math.cos(block.tilt);
  const sin = Math.sin(block.tilt);
  const place = (i: number, into: Vector3): Vector3 => {
    into.fromBufferAttribute(position, i);
    for (const { way, at } of planes) {
      const over = into.dot(way) - at;
      if (over > 0) into.addScaledVector(way, -over);
    }
    into.multiply(block.size);
    into.set(into.x * cos - into.y * sin, into.x * sin + into.y * cos, into.z);
    return into.add(block.at);
  };
  const p = [new Vector3(), new Vector3(), new Vector3()] as const;
  const edge = new Vector3();
  const normal = new Vector3();
  const outward = new Vector3();
  for (let i = 0; i < position.count; i += 3) {
    p.forEach((v, k) => place(i + k, v));
    normal.crossVectors(edge.subVectors(p[1], p[0]), outward.subVectors(p[2], p[0]));
    if (normal.lengthSq() < 1e-9) continue;
    normal.normalize();
    // Mostly flat faces, softened slightly toward the round shape beneath.
    outward.copy(p[0]).add(p[1]).add(p[2]).divideScalar(3).sub(block.at).normalize();
    normal.lerp(outward, 0.22).normalize();
    // The painting is laid on from the side each face looks to.
    const ax = Math.abs(normal.x);
    const ay = Math.abs(normal.y);
    const az = Math.abs(normal.z);
    const flat = p.map((v): [number, number] =>
      ay > ax && ay > az ? [v.x, v.z] : ax > az ? [v.z, v.y] : [v.x, v.y],
    );
    const least = [0, 1].map((k) =>
      Math.floor(Math.min(...flat.map((f) => (f[k] ?? 0) / STONE_SPAN))),
    );
    const corners = p.map((v, k) => {
      const s = (flat[k]?.[0] ?? 0) / STONE_SPAN - (least[0] ?? 0);
      const t = (flat[k]?.[1] ?? 0) / STONE_SPAN - (least[1] ?? 0);
      const low = Math.max(0.55, Math.min(1, 0.72 + v.y * 0.35));
      return b.corner(
        v,
        normal,
        sprite.u + sprite.width * Math.min(0.99, s * 0.5),
        sprite.v + sprite.height * Math.min(0.99, t * 0.5),
        low,
        0.1,
        block.moss,
      );
    });
    b.face(corners[0] ?? 0, corners[1] ?? 0, corners[2] ?? 0);
  }
  ball.dispose();
}

/** A boulder about `size` metres across, with smaller stones at its foot. */
export function shapeBoulder(seed: number, sprite: Sprite, size: number, stones: number): Model {
  const next = sequence(seed);
  const b = new ModelBuilder();
  const half = size / 2;
  const block = (at: Vector3, scale: number, detail: number): void => {
    addBlock(
      b,
      next,
      {
        at,
        size: new Vector3(
          scale * (0.95 + next() * 0.4),
          scale * (0.85 + next() * 0.35),
          scale * (0.8 + next() * 0.3),
        ),
        cuts: 12,
        moss: 0.95,
        tilt: (next() - 0.5) * 0.7,
        detail,
      },
      sprite,
    );
  };
  block(new Vector3(0, half * 0.3, 0), half, 3);
  for (let i = 0; i < stones; i++) {
    const a = next() * Math.PI * 2;
    const small = half * (0.2 + next() * 0.28);
    block(new Vector3(Math.cos(a) * half * 1.15, small * 0.2, Math.sin(a) * half * 1.1), small, 1);
  }
  return b.build();
}

/** A crag: tall slabs leaning together, `height` metres high. */
export function shapeCrag(seed: number, sprite: Sprite, height: number, slabs: number): Model {
  const next = sequence(seed);
  const b = new ModelBuilder();
  const way = (next() - 0.5) * 0.5;
  for (let i = 0; i < slabs; i++) {
    const tall = height * (i === 0 ? 0.62 : 0.24 + next() * 0.3);
    const wide = height * (0.17 + next() * 0.1);
    const a = i * 2.2 + next();
    const away = i === 0 ? 0 : height * (0.2 + next() * 0.14);
    addBlock(
      b,
      next,
      {
        at: new Vector3(Math.cos(a) * away, tall * 0.12, Math.sin(a) * away * 0.8),
        size: new Vector3(wide * 1.45, tall * 1.45, wide * 1.25),
        cuts: 15,
        moss: 0.72,
        tilt: way + (next() - 0.5) * 0.22,
        detail: 4,
      },
      sprite,
    );
  }
  return b.build();
}

/** A fallen trunk, or with `upright` a stump. */
export function shapeLog(
  seed: number,
  bark: Sprite,
  end: Sprite,
  length: number,
  radius: number,
  upright = false,
): Model {
  const next = sequence(seed);
  const b = new ModelBuilder();
  const tip = (s: number): Vector3 =>
    upright
      ? new Vector3(s * 0.06, s === 0 ? -0.3 : length, 0)
      : new Vector3((s - 0.5) * length, radius * (0.7 - s * 0.18), Math.sin(s * 3) * 0.16);
  const points = [0, 0.33, 0.66, 1].map(tip);
  if (upright) points.splice(1, 2, new Vector3(0, 0.12, 0));
  const radii = points.map((_, i) => radius * (upright && i === 0 ? 1.6 : 1 - i * 0.05));
  b.tube(points, radii, 9, bark, { moss: 1.3 });
  points.forEach((at, i) => {
    if (i > 0 && i < points.length - 1) return;
    if (upright && i === 0) return;
    const out = upright ? new Vector3(0, 1, 0) : new Vector3(i === 0 ? -1 : 1, 0, 0);
    const side = upright ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    const other = new Vector3().crossVectors(out, side);
    const r = radii[i] ?? radius;
    const middle = b.corner(at, out, end.u + end.width / 2, end.v + end.height / 2, 1, 0, 0);
    let last = -1;
    for (let k = 0; k <= 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const rim = b.corner(
        at
          .clone()
          .addScaledVector(side, c * r)
          .addScaledVector(other, s * r),
        out,
        end.u + end.width * (0.5 + c * 0.47),
        end.v + end.height * (0.5 + s * 0.47),
        0.95,
        0,
        0,
      );
      if (last >= 0) b.face(middle, last, rim);
      last = rim;
    }
  });
  // Snapped branches.
  for (let i = 0; i < (upright ? 0 : 3); i++) {
    const from = tip(0.2 + next() * 0.6);
    const a = next() * Math.PI;
    const to = from
      .clone()
      .add(new Vector3((next() - 0.3) * 0.6, Math.sin(a) * 0.7 + 0.1, Math.cos(a) * 0.7));
    b.tube([from, to], [radius * 0.3, radius * 0.16], 5, bark, { moss: 0.6 });
  }
  return b.build();
}
