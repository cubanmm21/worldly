/**
 * A cloak spread over somebody who lies on their back, or over some who sit
 * huddled in a row: one piece of cloth that follows what is under it, falls to
 * the ground around it, and folds there. Nothing of whoever lies under one
 * is to be seen; of a row, the heads are.
 *
 * Depends on: three.js, core/tableaux.ts (types), look.ts.
 */
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import type { CloakPlace } from '../../../core/tableaux';
import { dress, type Look } from '../look';

/** Metres between two points of the cloth. */
const FINE = 0.045;
/** How thick it is where it lies on the ground, and how far it reaches there, in metres. */
const THIN = 0.014;
const SPREADS = 0.2;
/** How far apart people sit who share one, in metres. Tableaux place them so. */
export const ROW_APART = 0.46;

/**
 * Somebody on their back, from the feet to the head: how far along (0 to 1), how
 * high the cloth lies on them, and half as wide as they are, in metres.
 */
const LYING: readonly (readonly [at: number, high: number, wide: number])[] = [
  [0, 0.02, 0.1],
  [0.04, 0.28, 0.14],
  [0.1, 0.28, 0.16],
  [0.15, 0.2, 0.17],
  [0.3, 0.25, 0.22],
  [0.35, 0.34, 0.25],
  [0.5, 0.41, 0.25],
  [0.6, 0.4, 0.29],
  [0.7, 0.33, 0.29],
  [0.8, 0.35, 0.26],
  [0.85, 0.41, 0.26],
  [0.95, 0.38, 0.22],
  [1, 0.03, 0.1],
];
/** Children who sit with their knees up, from the chest to beyond the feet: how far forward, and how high. */
const SITTING: readonly (readonly [forward: number, high: number])[] = [
  [-0.3, 0.2],
  [-0.24, 0.5],
  [-0.1, 0.47],
  [0.02, 0.43],
  [0.14, 0.37],
  [0.24, 0.2],
  [0.34, 0.04],
  [0.46, THIN],
];

const smooth = (t: number): number => {
  const p = Math.max(0, Math.min(1, t));
  return p * p * (3 - 2 * p);
};

/** The values between the two lines of a table that `at` lies between. */
function between(table: readonly (readonly number[])[], at: number): number[] {
  const next = table.findIndex(([from = 0]) => from >= at);
  const b = table[next < 0 ? table.length - 1 : next] ?? [];
  const a = table[Math.max(0, (next < 0 ? table.length : next) - 1)] ?? b;
  const t = b === a ? 0 : smooth((at - (a[0] ?? 0)) / ((b[0] ?? 0) - (a[0] ?? 0)));
  return b.map((value, i) => (a[i] ?? 0) + (value - (a[i] ?? 0)) * t);
}

/** How high the cloth lies over one who lies down; x is to the side, z toward the feet. */
function overOne(x: number, z: number, long: number): number {
  const [, high = 0, wide = 0] = between(LYING, 0.5 - z / long);
  const side = smooth(1 - (Math.abs(x) - wide * 0.75) / (wide * 0.35 + 0.1));
  const crumpled = Math.sin(x * 23 + z * 9) * Math.sin(z * 17 - x * 6) * 0.012;
  return THIN + high * side + Math.max(0, crumpled) * (1 - side * 0.7);
}

/** How high it lies on the bare ground, with a few folds. */
function onGround(x: number, z: number): number {
  const folds = Math.sin(x * 14 + z * 5) * Math.sin(z * 9 - x * 4);
  return THIN + Math.max(0, folds) * 0.022;
}

/** How high it lies over a row; x is along the row, z forward. */
function overRow(x: number, z: number, long: number): number {
  const [, high = 0] = between(SITTING, z);
  const count = Math.max(1, Math.round(long / ROW_APART));
  // It sags between two of them, and falls to the ground at both ends.
  const place = (x / ROW_APART + (count % 2 ? 0 : 0.5)) * Math.PI;
  const sag = 0.72 + 0.28 * Math.cos(place) ** 2;
  const ends = smooth((long / 2 - Math.abs(x)) / 0.2 + 0.25);
  const crumpled = Math.sin(x * 19 + z * 11) * 0.008;
  return Math.max(THIN, high * sag * ends + crumpled);
}

/** Makes a cloak. Its middle is at the origin, and the feet are toward +Z. */
export function makeCloak(
  over: CloakPlace['cloak']['over'],
  long: number,
  colour: string,
  look: Look,
): { readonly mesh: Mesh; readonly dispose: () => void } {
  const isRow = over === 'row';
  const [wide, deep] = isRow ? [long + SPREADS, 0] : [0.62 + SPREADS * 2, long + SPREADS];
  const [fromZ, toZ] = isRow ? [-0.3, 0.46] : [-deep / 2, deep / 2];
  const lies = { one: overOne, row: overRow, ground: onGround }[over];
  const across = Math.ceil(wide / FINE);
  const along = Math.ceil((toZ - fromZ) / FINE);
  const place: number[] = [];
  const tint: number[] = [];
  const index: number[] = [];
  const base = new Color(colour);
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      // The hem is no straight line.
      const [u, v] = [i / across - 0.5, j / along];
      const x = u * wide + Math.sin(v * 13) * 0.025 * Math.abs(u * 2) ** 3;
      const z = fromZ + (toZ - fromZ) * v + Math.sin(u * 21) * 0.02 * Math.abs(v * 2 - 1) ** 3;
      place.push(x, lies(x, z, long), z);
      // Worn unevenly, or it looks like paper.
      const shade = 0.88 + Math.sin(x * 7 + z * 13) * 0.05 + Math.sin(x * 31 - z * 23) * 0.04;
      tint.push(base.r * shade, base.g * shade, base.b * shade);
      if (i < across && j < along) {
        const a = j * (across + 1) + i;
        index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(place, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(tint, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, dress(material, look));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return {
    mesh,
    dispose: () => {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
