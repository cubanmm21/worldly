/**
 * Parts every style builds with: doors, windows, shutters, chimneys, signs,
 * lanterns, awnings, banners, and plants. A part is placed in the current
 * frame; those that go on a wall expect x along it, y up, and z = 0 on its
 * surface (see `Site.side`).
 *
 * Depends on: mason.ts, site.ts, emblems.ts, chalk.ts, random.ts.
 */
import { hash } from '../random';
import { chalkNumber } from './chalk';
import { bannerPart, signPart, type BannerPicture, type SignPicture } from './emblems';
import { darker, type Coat, type Mason, type P3 } from './mason';
import type { Skin } from './skins';
import type { Site } from './site';

/** Black iron, for hinges, lanterns, and brackets. */
export const IRON: Coat = { skin: 'iron', tint: '#8a8a8e' };
/** A lantern's flame. Marked as lit at night only. */
const FLAME: Coat = { skin: 'glow', lit: 0.85, tint: '#ffd890' };

/** The shape of the top of a door or window. */
export type Head = 'flat' | 'round' | 'pointed' | 'low';

/** The outline of an opening, from the bottom left, anticlockwise. */
export function opening(width: number, height: number, head: Head, z = 0): P3[] {
  const w = width / 2;
  const points: P3[] = [
    [-w, 0, z],
    [w, 0, z],
  ];
  const crown = { flat: 0, round: w, pointed: w * 1.35, low: w * 0.45 }[head];
  points.push([w, height - crown, z]);
  if (head !== 'flat') {
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const angle = (i / steps) * Math.PI;
      const across = Math.cos(angle);
      const up = head === 'pointed' ? 1 - Math.abs(across) ** 1.5 : Math.sin(angle);
      points.push([across * w, height - crown + up * crown, z]);
    }
  }
  points.push([-w, height - crown, z]);
  return points;
}

/** A frame around an opening, `thick` wide, standing `out` from the wall. */
export function surround(
  m: Mason,
  outline: readonly P3[],
  thick: number,
  out: number,
  coat: Coat,
  sill = false,
): void {
  const count = outline.length;
  const outer = outline.map((p, i): P3 => {
    const before = outline[(i + count - 1) % count] as P3;
    const after = outline[(i + 1) % count] as P3;
    const normal = (a: P3, b: P3): readonly [number, number] => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    };
    const [n1, n2] = [normal(before, p), normal(p, after)];
    const share = 1 / Math.max(0.4, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [p[0] + (n1[0] + n2[0]) * thick * share, p[1] + (n1[1] + n2[1]) * thick * share, 0];
  });
  for (let i = sill ? 0 : 1; i < count; i++) {
    const j = (i + 1) % count;
    const [a, b] = [outline[i] as P3, outline[j] as P3];
    const [c, d] = [outer[j] as P3, outer[i] as P3];
    // Without a sill, the uprights start level with the bottom.
    const fix = (p: P3): P3 => (sill ? p : [p[0], Math.max(0, p[1]), p[2]]);
    const [oc, od] = [fix(c), fix(d)];
    const front = (p: P3): P3 => [p[0], p[1], out];
    const back = (p: P3): P3 => [p[0], p[1], 0];
    m.quad(front(od), front(oc), front(b), front(a), coat);
    m.quad(back(od), back(oc), front(oc), front(od), coat);
    m.quad(front(a), front(b), back(b), back(a), coat);
  }
}

/** How a window looks. */
export interface WindowStyle {
  readonly width: number;
  readonly height: number;
  readonly head?: Head;
  readonly glass: Skin;
  readonly frame: Coat;
  /** Width of the frame, and how far it stands out. */
  readonly thick?: number;
  readonly out?: number;
  readonly shutters?: Coat | undefined;
  /** A sill of this coat under the window. */
  readonly sill?: Coat | undefined;
  /** Flowers under the window: the box, and colours to pick from. */
  readonly flowers?: { readonly box: Coat; readonly colours: readonly string[] } | undefined;
}

/** The same window without flowers or shutters, for sides nobody looks at. */
export function bareWindow(style: WindowStyle): WindowStyle {
  return { ...style, flowers: undefined, shutters: undefined };
}

/** A window with its sill in the middle at x, y on the current wall. */
export function putWindow(
  site: Site,
  x: number,
  y: number,
  style: WindowStyle,
  lit?: number,
): void {
  const { mason: m } = site;
  const { width, height, head = 'flat', thick = 0.12, out = 0.1 } = style;
  const [oldU, oldV] = [m.shiftU, m.shiftV];
  m.at(x, y, 0, 0, () => {
    m.shiftU = 0;
    m.shiftV = 0;
    const outline = opening(width, height, head, 0.02);
    m.polygon(outline, { skin: style.glass, lit: lit ?? site.light() });
    surround(m, outline, thick, out, style.frame, true);
    if (style.sill) m.box(0, -thick - 0.08, 0.1, width + thick * 2 + 0.16, 0.1, 0.24, style.sill);
    if (style.shutters) {
      const wide = width / 2 + 0.02;
      const swing = site.between(0.08, 0.5);
      for (const way of [-1, 1]) {
        const hinge = way * (width / 2 + thick);
        // Shutters stand a little open, each on its hinge.
        m.placed(
          hinge,
          0,
          out * 0.6,
          [way * Math.cos(swing), 0, Math.sin(swing)],
          [0, 1, 0],
          () => {
            const middle = wide / 2;
            m.box(middle, 0, 0, wide, height, 0.05, { ...(style.shutters as Coat), upright: true });
            m.detail(() => {
              m.box(middle, height * 0.18, 0.035, wide, 0.09, 0.04, style.frame, 'rail');
              m.box(middle, height * 0.75, 0.035, wide, 0.09, 0.04, style.frame, 'rail');
            });
          },
        );
      }
    }
    if (style.flowers) {
      const { box, colours } = style.flowers;
      m.box(0, -thick - 0.26, 0.2, width + 0.1, 0.22, 0.26, box);
      m.detail(() => flowerRow(site, -width / 2, width / 2, -thick - 0.06, 0.2, colours));
    }
  });
  m.shiftU = oldU;
  m.shiftV = oldV;
}

/** A row of leaves and flowers from x0 to x1. */
export function flowerRow(
  site: Site,
  x0: number,
  x1: number,
  y: number,
  z: number,
  colours: readonly string[],
): void {
  const { mason: m } = site;
  const count = Math.max(2, Math.round((x1 - x0) / 0.24));
  const colour = site.pick(colours);
  for (let i = 0; i < count; i++) {
    const x = x0 + ((i + 0.5) / count) * (x1 - x0);
    const r = site.between(0.1, 0.17);
    bush(m, x, y - 0.03, z, r, site.pick(['#5f7d34', '#6e8c3c', '#547030']), i);
    for (let j = 0; j < 2; j++) {
      const [dx, dz] = [site.between(-0.1, 0.1), site.between(0.02, 0.14)];
      const top = y + r * site.between(0.9, 1.5);
      m.at(x + dx, top, z + dz, i + j, () =>
        m.lathe(
          [
            [0.065, 0],
            [0.001, 0.08],
          ],
          4,
          { skin: 'plain', tint: colour },
          { sharp: true },
        ),
      );
    }
  }
}

/** A round, leafy clump standing at x, y, z. */
export function bush(
  m: Mason,
  x: number,
  y: number,
  z: number,
  radius: number,
  tint: string,
  seed = 0,
): void {
  m.at(x, y, z, hash(seed, 5) * 6, () =>
    m.lathe(
      [
        [radius * 0.7, 0],
        [radius * 1.05, radius * 0.75],
        [0.001, radius * 1.6],
      ],
      5,
      (ring) => ({ skin: 'leaves', tint: darker(tint, 0.75 + ring * 0.3), low: 0.85 }),
      { sharp: true, squash: 0.85 + hash(seed, 6) * 0.3 },
    ),
  );
}

/** How a door looks. */
export interface DoorStyle {
  readonly width: number;
  readonly height: number;
  readonly head?: Head;
  readonly leaf: Coat;
  readonly frame: Coat;
  readonly thick?: number;
  readonly out?: number;
  /** Iron straps across the leaf. */
  readonly straps?: boolean;
  /** Two leaves meeting in the middle. */
  readonly double?: boolean;
}

/** A door standing on the floor at x on the current wall. */
export function putDoor(site: Site, x: number, style: DoorStyle, y = 0): void {
  const { mason: m } = site;
  const { width, height, head = 'flat', thick = 0.16, out = 0.14 } = style;
  m.at(x, y, 0, 0, () => {
    const outline = opening(width, height, head, 0.03);
    m.polygon(outline, { ...style.leaf, upright: true });
    surround(m, outline, thick, out, style.frame);
    if (style.straps) {
      const long = style.double ? width * 0.96 : width * 0.8;
      for (const at of [0.2, 0.68]) m.box(0, height * at, 0.045, long, 0.09, 0.03, IRON);
    }
    if (style.double) m.box(0, 0, 0.045, 0.05, height * 0.9, 0.03, IRON);
    m.detail(() =>
      m.box(style.double ? 0.13 : width * 0.32, height * 0.44, 0.07, 0.07, 0.13, 0.07, {
        skin: 'gold',
        tint: '#c9a860',
      }),
    );
    if (site.chalk !== undefined) {
      // At the height of a man's eyes, above the upper strap.
      const up = Math.min(height * 0.86, 1.85);
      chalkNumber(m, site.chalk, style.double ? -width * 0.24 : 0, up, 0.064);
      site.chalk = undefined;
    }
  });
}

/** Bricks that stood in a fire. */
const SOOTY = '#4a3f3a';

/** A chimney from y0 up to y1, smoking. */
export function chimney(
  site: Site,
  x: number,
  z: number,
  y0: number,
  y1: number,
  size: number,
  coat: Coat,
  cap: Coat,
): void {
  const { mason: m } = site;
  // Inside the house it goes down to the hearth, which shows once a fire has taken the rest.
  const foot = site.rooms ? y0 : Math.min(0, y0);
  const stack: Coat = { ...coat, upright: false };
  m.as('thing', () => m.box(x, foot, z, size, y1 - foot, size * 0.85, stack, 'sides'));
  if (foot > 0)
    m.as('ruin', () => m.box(x, 0, z, size, foot, size * 0.85, { ...stack, tint: SOOTY }, 'sides'));
  m.box(x, y1 - 0.12, z, size + 0.16, 0.16, size * 0.85 + 0.16, cap);
  for (const dx of [-0.2, 0.2]) {
    m.at(x + dx * size, y1 + 0.04, z, 0, () =>
      m.lathe(
        [
          [0.13, 0],
          [0.1, 0.32],
          [0.07, 0.32],
          [0.06, 0.1],
        ],
        6,
        { skin: 'plain', tint: '#a85c3c' },
      ),
    );
  }
  site.smoke(x, y1 + 0.4, z);
}

/** A lantern hanging at x, y, z: iron ribs around a flame. `y` is its top. */
export function lantern(site: Site, x: number, y: number, z: number, size = 0.24): void {
  const { mason: m } = site;
  const h = size * 1.35;
  m.box(x, y - h, z, size * 0.72, h * 0.8, size * 0.72, FLAME, 'sides');
  for (const [dx, dz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const at = size * 0.4;
    m.box(x + dx * at, y - h, z + dz * at, 0.035, h * 0.85, 0.035, IRON, 'sides');
  }
  m.box(x, y - h - 0.04, z, size, 0.05, size, IRON);
  m.at(x, y - h * 0.18, z, Math.PI / 4, () =>
    m.lathe(
      [
        [size * 0.85, 0],
        [0.02, size * 0.5],
      ],
      4,
      IRON,
      { sharp: true },
    ),
  );
  site.lamp(x, y - h * 0.5, z);
}

/** A lantern on a bracket, on the current wall. */
export function wallLantern(site: Site, x: number, y: number, size = 0.24): void {
  const { mason: m } = site;
  m.beam([x, y, 0], [x, y, 0.42], 0.05, IRON);
  m.beam([x, y - 0.24, 0], [x, y, 0.28], 0.04, IRON);
  lantern(site, x, y - 0.03, 0.4, size);
}

/** A painted sign hanging out over the street from a bracket on the current wall. */
export function hangingSign(
  site: Site,
  x: number,
  y: number,
  picture: SignPicture,
  wood: Coat,
): void {
  const { mason: m } = site;
  const size = 0.95;
  m.beam([x, y, 0], [x, y, 1.35], 0.1, wood);
  m.beam([x, y - 0.6, 0], [x, y, 0.65], 0.07, wood);
  m.placed(x, y - 0.14, 0.78, [0, 0, -1], [0, 1, 0], () => {
    for (const dx of [-0.32, 0.32]) m.box(dx, -0.06, 0, 0.03, 0.2, 0.03, IRON);
    m.box(0, -size - 0.05, 0, size + 0.1, size + 0.06, 0.08, wood);
    const h = size / 2;
    for (const turn of [0, Math.PI]) {
      m.at(0, -size - 0.02, 0, turn, () =>
        m.quad([-h, 0, 0.047], [h, 0, 0.047], [h, size, 0.047], [-h, size, 0.047], {
          skin: 'signs',
          part: signPart(picture),
        }),
      );
    }
  });
}

/** A striped cloth roof leaning out from the current wall, with a scalloped edge and poles. */
export function awning(
  site: Site,
  x: number,
  y: number,
  width: number,
  out: number,
  colours: readonly [string, string],
  {
    drop = 0.7,
    poles = true,
    wood = { skin: 'timber', tint: '#a58a6a' },
  }: { drop?: number; poles?: boolean; wood?: Coat } = {},
): void {
  const { mason: m } = site;
  const stripes = Math.max(4, Math.round(width / 0.42));
  m.thin(() => {
    for (let i = 0; i < stripes; i++) {
      const tint = colours[i % 2 === 0 ? 0 : 1];
      const coat: Coat = { skin: 'cloth', tint };
      const x0 = x - width / 2 + (i / stripes) * width;
      const x1 = x0 + width / stripes;
      // The cloth hangs in a shallow curve.
      const line = [0, 0.5, 1].map((t): readonly [number, number] => [
        t * out,
        y - drop * t - Math.sin(t * Math.PI) * 0.12,
      ]);
      for (let j = 0; j < 2; j++) {
        const [z0, y0] = line[j] as readonly [number, number];
        const [z1, y1] = line[j + 1] as readonly [number, number];
        m.quad([x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0], coat);
      }
      const edge = y - drop;
      const middle = (x0 + x1) / 2;
      const hang: Coat = { skin: 'cloth', tint: darker(tint, 0.9), sway: 0.08 };
      m.quad(
        [x0, edge - 0.17, out],
        [middle, edge - 0.27, out],
        [middle, edge, out],
        [x0, edge, out],
        hang,
      );
      m.quad(
        [middle, edge - 0.27, out],
        [x1, edge - 0.17, out],
        [x1, edge, out],
        [middle, edge, out],
        hang,
      );
    }
  });
  if (!poles) return;
  for (const way of [-1, 1]) {
    const px = x + way * (width / 2 - 0.08);
    const pz = out - 0.06;
    m.beam([px, -0.6, pz], [px, y - drop + 0.02, pz], 0.09, wood);
    m.beam([px, y - drop, pz], [px, y - 0.05, 0], 0.06, wood);
  }
}

/** A banner hanging flat, its top at y, on the current wall. */
export function banner(
  m: Mason,
  x: number,
  y: number,
  width: number,
  height: number,
  picture: BannerPicture,
  tint: string,
  z = 0.12,
): void {
  const [px, py, pw, ph] = bannerPart(picture);
  const h = width / 2;
  m.box(x, y - 0.03, z, width + 0.16, 0.07, 0.07, { skin: 'timber', tint: '#8a6a4c' });
  m.thin(() => {
    const rows = 4;
    for (let i = 0; i < rows; i++) {
      const [y0, y1] = [y - (height * (i + 1)) / rows, y - (height * i) / rows];
      const part = [px, py + (ph * (rows - i - 1)) / rows, pw, ph / rows] as const;
      m.quad([x - h, y0, z], [x + h, y0, z], [x + h, y1, z], [x - h, y1, z], {
        skin: 'banners',
        tint,
        part,
        // Only the lowest pieces move much; the rest hold them together.
        sway: 0.05,
      });
    }
    // A swallow tail.
    const end = y - height;
    const tail: Coat = { skin: 'cloth', tint, sway: 0.05 };
    m.quad([x - h, end - 0.3, z], [x, end - 0.02, z], [x, end, z], [x - h, end, z], tail);
    m.quad([x, end - 0.02, z], [x + h, end - 0.3, z], [x + h, end, z], [x, end, z], tail);
  });
}

/** A flag flying from the top of a pole standing at x, y, z. */
export function flag(
  m: Mason,
  x: number,
  y: number,
  z: number,
  height: number,
  picture: BannerPicture,
  tint: string,
  pole: Coat = { skin: 'timber', tint: '#a58a6a' },
): void {
  m.beam([x, y, z], [x, y + height, z], 0.09, pole);
  m.box(x, y + height, z, 0.16, 0.16, 0.16, { skin: 'gold' });
  const [px, py, pw, ph] = bannerPart(picture);
  const long = 1.7;
  const wide = 0.95;
  m.thin(() => {
    // The picture lies on its side, as on a real pennon; it moves more the farther out it is.
    m.placed(x + 0.04, y + height - 0.12, z, [0, -1, 0], [1, 0, 0], () => {
      for (let i = 0; i < 4; i++) {
        const [a, b] = [(i / 4) * long, ((i + 1) / 4) * long];
        const taper = (v: number): number => 1 - (v / long) * 0.35;
        const bow = (v: number): number => Math.sin(v * 3.2) * 0.12;
        m.quad(
          [0, a, bow(a)],
          [wide * taper(a), a, bow(a)],
          [wide * taper(b), b, bow(b)],
          [0, b, bow(b)],
          {
            skin: 'banners',
            tint,
            part: [px, py + (ph * i) / 4, pw, ph / 4],
            sway: 0.1 + i * 0.03,
          },
        );
      }
    });
  });
}

/** A climbing plant on the current wall: leaves spreading up from x. */
export function ivy(site: Site, x: number, width: number, height: number, tint = '#5d7a36'): void {
  const { mason: m } = site;
  m.detail(() => leaves(site, x, width, height, tint));
}

function leaves(site: Site, x: number, width: number, height: number, tint: string): void {
  const { mason: m } = site;
  const count = Math.round(width * height * 3.2);
  for (let i = 0; i < count; i++) {
    const up = site.rand() ** 1.3;
    const spread = (1 - up * 0.65) * width * 0.5;
    const r = site.between(0.13, 0.27);
    const [px, py] = [x + site.between(-spread, spread), up * height];
    m.placed(px, py, 0.02, [1, 0, 0], [0, 0, 1], () =>
      m.lathe(
        [
          [r, 0],
          [r * 0.75, 0.1],
          [0.001, 0.17],
        ],
        5,
        { skin: 'leaves', tint: darker(tint, site.between(0.75, 1.15)) },
        { sharp: true, turn: i },
      ),
    );
  }
}

/** A dome from y up, on a drum of the given radius, with a gilded finial. */
export function dome(
  m: Mason,
  x: number,
  y: number,
  z: number,
  radius: number,
  coat: Coat,
  { bulge = 1.06, tall = 1.15, sides = 16, finial = true } = {},
): void {
  const outline = [
    [0.96, 0],
    [bulge, 0.22],
    [bulge * 0.97, 0.45],
    [0.82, 0.72],
    [0.52, 0.95],
    [0.22, 1.09],
    [0.001, 1.2],
  ].map(([r = 0, h = 0]) => [r * radius, h * radius * tall] as const);
  m.at(x, y, z, 0, () => {
    m.lathe(outline, sides, coat);
    if (!finial) return;
    const top = 1.17 * radius * tall;
    const s = Math.min(1, 0.35 + radius * 0.2);
    m.lathe(
      [
        [0.05 * s, top],
        [0.16 * s, top + 0.2 * s],
        [0.05 * s, top + 0.38 * s],
        [0.1 * s, top + 0.5 * s],
        [0.001, top + 1.05 * s],
      ],
      7,
      { skin: 'gold' },
    );
  });
}

/** A round paper or cloth lantern, glowing in its own colour of light. */
export function paperLantern(
  site: Site,
  x: number,
  y: number,
  z: number,
  size: number,
  tint: string,
): void {
  const { mason: m } = site;
  m.at(x, y - size * 1.5, z, 0, () => {
    m.lathe(
      [
        [size * 0.32, 0],
        [size * 0.55, size * 0.3],
        [size * 0.58, size * 0.75],
        [size * 0.5, size * 1.1],
        [size * 0.32, size * 1.35],
      ],
      9,
      { skin: 'glow', lit: 0.55, tint },
    );
    for (const at of [-0.05, 1.33]) {
      m.box(0, size * at, 0, size * 0.62, size * 0.1, size * 0.62, {
        skin: 'plain',
        tint: '#3a2a22',
      });
    }
  });
  m.box(x, y - size * 0.15, z, 0.03, size * 0.2, 0.03, IRON);
  site.lamp(x, y - size * 0.8, z);
}

/** Tufts of grass standing on something, in a rectangle of the current frame. */
export function tufts(
  site: Site,
  count: number,
  spot: (a: number, b: number) => P3,
  tall: number,
): void {
  const { mason: m } = site;
  m.thin(() => {
    for (let i = 0; i < count; i++) {
      const [x, y, z] = spot(site.rand(), site.rand());
      const tint = site.pick(['#a8b878', '#bcc888', '#94a868']);
      for (let j = 0; j < 3; j++) {
        const a = j * 2.1 + i;
        const [dx, dz] = [Math.cos(a) * 0.07, Math.sin(a) * 0.07];
        const lean = site.between(-0.12, 0.12);
        const h = tall * site.between(0.6, 1.2);
        const tip: P3 = [x + dx * 2 + lean, y + h, z + dz * 2];
        m.quad([x - dz, y, z + dx], [x + dz, y, z - dx], tip, tip, {
          skin: 'turf',
          tint,
          sway: 0.06,
        });
      }
    }
  });
}

/** A gilded sun on a rod, for the top of a spire. Its foot is at x, y, z. */
export function gildedSun(m: Mason, x: number, y: number, z: number, size: number): void {
  const gold: Coat = { skin: 'gold' };
  m.box(x, y, z, size * 0.12, size * 1.2, size * 0.12, gold);
  const middle = y + size * 1.3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    const [c, s] = [Math.cos(a) * size * 0.62, Math.sin(a) * size * 0.62];
    m.beam([x - c, middle - s, z], [x + c, middle + s, z], size * 0.1, gold);
  }
  m.placed(x, middle, z - size * 0.09, [1, 0, 0], [0, 0, 1], () =>
    m.lathe(
      [
        [0.001, 0],
        [size * 0.36, size * 0.03],
        [size * 0.36, size * 0.15],
        [0.001, size * 0.18],
      ],
      12,
      gold,
    ),
  );
}
