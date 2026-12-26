/**
 * Small made-up battlefields for tests: a map drawn in text, one letter for
 * each square metre. Used only by *.test.ts and *.testing.ts files.
 *
 *   .  grass          #  a house wall      o  a barrel
 *   :  rubble         ~  a ford            =  deep water
 *   *  a lamp         1 to 9  ground that many metres high
 *
 * The first letter of the first line is the square from (0, 0) to (1, 1); x
 * runs to the right and z downward. Whatever is not drawn is grass.
 *
 * Depends on: field.ts.
 */
import type { Battlefield, Standing } from './field';

const WALL: Standing = { kind: 'house', name: 'a house', top: Infinity, solid: true };
const BARREL: Standing = { kind: 'barrels', name: 'a barrel', top: 1, solid: true };
/** How far a lamp shines on these fields. */
const LAMP_LIGHT = 5;

/** A battlefield drawn as lines of text, reaching `radius` metres from its middle. */
export function sketch(lines: readonly string[], radius = 40): Battlefield {
  const middle = { x: (lines[0]?.length ?? 0) / 2, z: lines.length / 2 };
  const at = (x: number, z: number): string => lines[Math.floor(z)]?.[Math.floor(x)] ?? '.';
  const lamps = lines.flatMap((line, z) =>
    [...line].flatMap((c, x) => (c === '*' ? [{ x: x + 0.5, z: z + 0.5 }] : [])),
  );
  const waterAt = (x: number, z: number): number => ({ '~': 0.4, '=': 2 })[at(x, z)] ?? 0;
  return {
    waterAt,
    heightAt: (x, z) => {
      const c = at(x, z);
      return c >= '1' && c <= '9' ? Number(c) : -waterAt(x, z);
    },
    standsAt: (x, z) => ({ '#': WALL, o: BARREL })[at(x, z)],
    isRough: (x, z) => at(x, z) === ':',
    isLit: (x, z) => lamps.some((l) => (l.x - x) ** 2 + (l.z - z) ** 2 < LAMP_LIGHT ** 2),
    holds: (x, z) => (x - middle.x) ** 2 + (z - middle.z) ** 2 <= radius ** 2,
  };
}
