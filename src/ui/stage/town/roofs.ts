/**
 * Roofs of every shape: gables, hips, pyramids, and the skirts between two
 * floors. A roof is a real slab with thickness, laid in courses, with a
 * sagging ridge, lifted corners, or shaggy edges, as asked.
 *
 * The ridge runs along x; y = 0 is the top of the walls. To run it the other
 * way, turn the frame and swap width and depth.
 *
 * Depends on: mason.ts, random.ts.
 */
import { hash } from '../random';
import { darker, type Coat, type Mason, type P3 } from './mason';

/** The shape and covering of a roof. Lengths are in metres. */
export interface Roof {
  /** Hips slope on all four sides; gables on two, with walls closing the ends. */
  readonly kind: 'gable' | 'hip';
  /** The size of the walls below. */
  readonly width: number;
  readonly depth: number;
  /** Height of the ridge above the walls. */
  readonly rise: number;
  /** How far the eaves, and the gable ends, reach past the walls. */
  readonly over: number;
  readonly ends?: number;
  /** For hips: the size of the flat top left open. By default, an even slope to a ridge. */
  readonly top?: readonly [number, number];
  /** 0 straight, up to 0.8 for a hollow, sweeping curve. */
  readonly curve?: number;
  /** How far the corners turn up. */
  readonly lift?: number;
  /** How far the middle of the ridge hangs down; negative makes the ends droop. */
  readonly sag?: number;
  readonly thick: number;
  /** Rows from eave to ridge, and how far each stands over the one below. */
  readonly rows: number;
  readonly step?: number;
  /** How uneven the surface is. */
  readonly shag?: number;
  readonly coat: Coat;
  /** The cut edge at the eaves and ends. */
  readonly edge: Coat;
  /** Half-round tiles standing up from the surface, with this coat. */
  readonly ribs?: Coat;
  /** The covering of the ridge and hips, and how thick it is. */
  readonly ridge?: { readonly coat: Coat; readonly size: number };
  /** Boards along the gable ends. */
  readonly barge?: Coat;
  /** The wall that closes the gable ends. */
  readonly gable?: Coat;
  /** Changes the look of the unevenness. */
  readonly seed?: number;
}

/** Spacing of half-round tiles; the skin's columns are as wide. */
const RIB = 0.4;

/** Lays a roof. Returns the height of the ridge, for things that stand on it. */
export function layRoof(m: Mason, roof: Roof): number {
  let top = 0;
  m.as('roof', () => {
    top = lay(m, roof);
  });
  return top;
}

function lay(m: Mason, roof: Roof): number {
  const { width, depth, rise, over, curve = 0, lift = 0, sag = 0, thick, rows, step = 0 } = roof;
  const { shag = 0, seed = 0, coat } = roof;
  const gable = roof.kind === 'gable';
  const ends = roof.ends ?? over;
  const [topW, topD] = roof.top ?? (gable ? [width, 0] : [Math.max(0, width - depth), 0]);
  const bend = (s: number): number => s * (1 - curve) + curve * s * s;
  const wallAt = over / (over + (depth - topD) / 2);
  const whole = rise / (1 - bend(wallAt));
  const heightAt = (s: number): number => whole * (bend(s) - bend(wallAt));

  /** One sloping side: how wide and how far out it is at each height. */
  const slope = (long: number, longTop: number, deep: number, deepTop: number, side: number) => {
    const half = (s: number): number =>
      gable ? long / 2 + ends : (long / 2 + over) * (1 - s) + (longTop / 2) * s;
    const out = (s: number): number => (deep / 2 + over) * (1 - s) + (deepTop / 2) * s;
    const under = (u: number, s: number): P3 => {
      const edge = Math.abs(u);
      const y = heightAt(s) + lift * edge ** 4 * (1 - s) ** 2 - sag * (1 - u * u) * s;
      return [u * half(s), y, out(s)];
    };
    const raised = (p: P3, by: number, i: number, k: number): P3 => {
      const rough = shag ? (hash(i, k, seed + side) - 0.5) * shag : 0;
      return [p[0], p[1] + by + rough, p[2] + rough * 0.6];
    };
    const columns = Math.max(2, Math.min(6, Math.round(long / 2)));
    const uAt = (i: number): number => (i / columns) * 2 - 1;
    const row = (k: number, by: number, shift: number): P3[] =>
      Array.from({ length: columns + 1 }, (_, i) =>
        raised(under(uAt(i), k / rows), by, i, k + shift),
      );
    const shade = { ...coat, tint: darker(roof.edge.tint ?? '#ffffff', 0.5), skin: roof.edge.skin };
    const oldV = m.shiftV;
    for (let k = 0; k < rows; k++) {
      m.shiftV = k * 0.4;
      const low = row(k, thick + step, 0);
      const high = row(k + 1, thick, 0);
      const below = k === 0 ? row(0, 0, 50) : row(k, thick, 0);
      const patch = 0.93 + hash(k, side, seed) * 0.07;
      const worn = { ...coat, tint: darker(coat.tint ?? '#ffffff', patch) };
      for (let i = 0; i < columns; i++) {
        const [a, b, c, d] = [low[i], low[i + 1], high[i + 1], high[i]] as [P3, P3, P3, P3];
        const [e, f] = [below[i], below[i + 1]] as [P3, P3];
        m.quad(a, b, c, d, worn, undefined, [a[0], b[0], c[0], d[0]]);
        if (k === 0 || step > 0) m.quad(e, f, b, a, k === 0 ? roof.edge : worn);
      }
      if (gable) {
        // The cut ends of the slab.
        const [s0, s1] = [k / rows, (k + 1) / rows];
        const right = [under(1, s0), under(1, s1), high[columns], low[columns]] as [P3, P3, P3, P3];
        const left = [under(-1, s1), under(-1, s0), low[0], high[0]] as [P3, P3, P3, P3];
        m.quad(...right, roof.edge);
        m.quad(...left, roof.edge);
      }
    }
    // The underside, seen only below the eaves, needs less detail.
    const parts = curve > 0.12 ? Math.min(rows, 3) : 1;
    const spans = lift === 0 && sag === 0 ? 1 : columns;
    for (let k = 0; k < parts; k++) {
      const at = (i: number, up: number): P3 => under((i / spans) * 2 - 1, (k + up) / parts);
      for (let i = 0; i < spans; i++) m.quad(at(i + 1, 0), at(i, 0), at(i, 1), at(i + 1, 1), shade);
    }
    m.shiftV = oldV;

    if (roof.ribs) {
      const reach = half(0) - 0.05;
      const count = Math.floor(reach / RIB);
      for (let n = -count; n <= count; n++) {
        const x = n * RIB + 0.15;
        if (Math.abs(x) > reach) continue;
        // On hips, a tile row stops where it meets the corner.
        const until =
          gable || half(1) >= Math.abs(x) ? 1 : (half(0) - Math.abs(x)) / (half(0) - half(1));
        const parts = Math.max(1, Math.ceil(until * rows));
        const on = (j: number, dx: number, up: number): P3 => {
          const s = (j / parts) * until;
          const p = under(Math.max(-1, Math.min(1, x / Math.max(half(s), 0.01))), s);
          return [x + dx, p[1] + thick + up, p[2] + (j === 0 ? 0.05 : 0)];
        };
        for (let j = 0; j < parts; j++) {
          const [l0, t0, r0] = [on(j, -0.12, 0), on(j, 0, 0.1), on(j, 0.12, 0)];
          const [l1, t1, r1] = [on(j + 1, -0.12, 0), on(j + 1, 0, 0.1), on(j + 1, 0.12, 0)];
          m.quad(l0, t0, t1, l1, roof.ribs, undefined, [0, 0.12, 0.12, 0]);
          m.quad(t0, r0, r1, t1, roof.ribs, undefined, [0.15, 0.28, 0.28, 0.15]);
          if (j === 0)
            m.quad(on(0, -0.12, -0.1), on(0, 0.12, -0.1), r0, t0, { ...roof.ribs, low: 0.6 });
          if (j === 0) m.quad(on(0, -0.12, -0.1), t0, t0, l0, { ...roof.ribs, low: 0.6 });
        }
      }
    }
    if (roof.barge && gable) {
      for (const u of [-1, 1]) {
        const pieces = curve > 0.12 ? Math.min(rows, 5) : 1;
        for (let k = 0; k < pieces; k++) {
          const [p, q] = [under(u, k / pieces), under(u, (k + 1) / pieces)];
          const x = u * (long / 2 + ends + 0.03);
          m.beam(
            [x, p[1] + thick * 0.4, p[2]],
            [x, q[1] + thick * 0.4, q[2]],
            thick + 0.12,
            roof.barge,
            0.09,
          );
        }
      }
    }
    if (roof.ridge && !gable) {
      // A roll along the right-hand hip of each side covers all four.
      const { size } = roof.ridge;
      for (let k = 0; k < rows; k++) {
        const [p, q] = [under(1, k / rows), under(1, (k + 1) / rows)];
        const up = thick + size * 0.25;
        m.beam([p[0], p[1] + up, p[2]], [q[0], q[1] + up, q[2]], size, roof.ridge.coat);
      }
    }
    return under;
  };

  const front = slope(width, topW, depth, topD, 0);
  m.at(0, 0, 0, Math.PI, () => slope(width, topW, depth, topD, 100));
  if (!gable) {
    m.at(0, 0, 0, Math.PI / 2, () => slope(depth, topD, width, topW, 200));
    m.at(0, 0, 0, -Math.PI / 2, () => slope(depth, topD, width, topW, 300));
  }

  if (gable && roof.gable) {
    const u = width / 2 / (width / 2 + ends);
    const oldV = m.shiftV;
    // The wall is built up in strips, so it can follow a hollow roof.
    for (let k = 0; k < 4; k++) {
      const at = (n: number): P3 => front(u, wallAt + ((1 - wallAt) * n) / 4);
      const [p, q] = [at(k), at(k + 1)];
      m.shiftV = oldV + p[1];
      for (const end of [0, Math.PI]) {
        m.at(0, 0, 0, end, () =>
          m.as('wall', () =>
            m.quad(
              [width / 2, p[1], p[2]],
              [width / 2, p[1], -p[2]],
              [width / 2, q[1], -q[2]],
              [width / 2, q[1], q[2]],
              roof.gable as Coat,
              undefined,
              [-p[2], p[2], q[2], -q[2]],
            ),
          ),
        );
      }
    }
    m.shiftV = oldV;
  }

  const crown = whole * (1 - bend(wallAt));
  if (roof.ridge && topD < 0.01) {
    const { size } = roof.ridge;
    const reach = gable ? width / 2 + ends + 0.04 : topW / 2;
    if (reach > 0.1) {
      const pieces = 6;
      for (let i = 0; i < pieces; i++) {
        const at = (n: number): P3 => {
          const v = (n / pieces) * 2 - 1;
          return [v * reach, crown - sag * (1 - v * v) + thick, 0];
        };
        saddle(m, at(i), at(i + 1), size, roof.ridge.coat, i === 0, i === pieces - 1);
      }
    }
  }
  return crown + thick;
}

/** A piece of ridge covering, draped over both slopes. */
function saddle(
  m: Mason,
  a: P3,
  b: P3,
  size: number,
  coat: Coat,
  first: boolean,
  last: boolean,
): void {
  const drop = size * 0.75;
  const ring = (p: P3): P3[] => [
    [p[0], p[1] - drop, size],
    [p[0], p[1] + size * 0.28, size * 0.55],
    [p[0], p[1] + size * 0.5, 0],
    [p[0], p[1] + size * 0.28, -size * 0.55],
    [p[0], p[1] - drop, -size],
  ];
  const [ra, rb] = [ring(a), ring(b)];
  for (let i = 0; i < 4; i++) {
    m.quad(ra[i] as P3, rb[i] as P3, rb[i + 1] as P3, ra[i + 1] as P3, coat);
  }
  if (first) m.polygon([...ra].reverse(), coat);
  if (last) m.polygon(rb, coat);
}
