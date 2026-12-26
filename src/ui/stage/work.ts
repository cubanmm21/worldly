/**
 * Work in small steps: things that take long to build are written as
 * generators that pause often, so building never holds up a frame.
 *
 * Depends on: nothing.
 */

/** Something being built, which gives a `T` when done. Each `yield` is a chance to stop until the next frame. */
export type Work<T = void> = Generator<void, T, void>;

/** Finishes something at once. For loading, when nobody is waiting for a frame. */
export function finishNow<T>(work: Work<T>): T {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

/** A layer of the world that is built piece by piece around the focus. */
export interface Layer {
  /** Notes where the focus is, and drops what is now too far away. Cheap. */
  follow(x: number, z: number): void;
  /** Starts on the most wanted missing piece, if any is missing. */
  next(): Work | undefined;
}

/**
 * The squares of a grid within `range` metres of a spot, nearest first.
 * `side` is the side of a square.
 */
export function squaresAround(
  x: number,
  z: number,
  range: number,
  side: number,
): { readonly i: number; readonly j: number; readonly away: number }[] {
  const found = [];
  for (let i = Math.floor((x - range) / side); i * side <= x + range; i++) {
    for (let j = Math.floor((z - range) / side); j * side <= z + range; j++) {
      const away = awayFrom(x, z, i, j, side);
      if (away <= range) found.push({ i, j, away });
    }
  }
  return found.sort((a, b) => a.away - b.away);
}

/** The distance from a spot to the nearest edge of a square. 0 inside it. */
export function awayFrom(x: number, z: number, i: number, j: number, side: number): number {
  const dx = Math.max(i * side - x, 0, x - (i + 1) * side);
  const dz = Math.max(j * side - z, 0, z - (j + 1) * side);
  return Math.hypot(dx, dz);
}
