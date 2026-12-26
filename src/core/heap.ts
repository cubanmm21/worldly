/**
 * A heap: a list that quickly gives back its smallest item. Searches for the
 * best way (roadPaths.ts, wayfinding.ts) use it.
 *
 * Depends on: nothing.
 */

/** A list that always gives back its smallest item first (a binary heap). */
export class Heap<T> {
  readonly #items: { readonly item: T; readonly order: number }[] = [];
  readonly #orderOf: (item: T) => number;

  constructor(orderOf: (item: T) => number) {
    this.#orderOf = orderOf;
  }

  /** Adds an item. */
  push(item: T): void {
    const items = this.#items;
    const entry = { item, order: this.#orderOf(item) };
    let i = items.length;
    items.push(entry);
    while (i > 0) {
      const up = (i - 1) >> 1;
      const parent = items[up];
      if (!parent || parent.order <= entry.order) break;
      items[i] = parent;
      i = up;
    }
    items[i] = entry;
  }

  /** Takes out the smallest item, or returns undefined if the list is empty. */
  pop(): T | undefined {
    const items = this.#items;
    const top = items[0];
    const last = items.pop();
    if (!top || !last || items.length === 0) return top?.item;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      const left = items[child];
      const right = items[child + 1];
      if (!left) break;
      if (right && right.order < left.order) child += 1;
      const smaller = items[child];
      if (!smaller || smaller.order >= last.order) break;
      items[i] = smaller;
      i = child;
    }
    items[i] = last;
    return top.item;
  }
}
