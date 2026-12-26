/**
 * Tests for the draft of the World room: each act gives the right handwork
 * and the plan that follows from it, undoing gives back exactly what was, and
 * unsaved work is kept.
 *
 * Depends on: vitest, the files of this folder without three.js, core, and
 * the real game data.
 */
import { describe, expect, it } from 'vitest';
import { drawnLayouts, gameData } from '../../../content/gameData';
import { handworkSchema, noHandwork, type Handwork } from '../../../core/handwork';
import { firstLayout } from '../../../core/land';
import { isIndoors, type TownPlan } from '../../../core/townPlan';
import { another, shelvesOf } from './catalogue';
import { add, begin, canCopy, change, countOf, did, redo, remove, undo, type Edit } from './draft';
import { differenceOf, DraftLand } from './draftLand';
import {
  degreesOf,
  inWorld,
  isSameRef,
  itemsOf,
  nameOf,
  sizeOfThing,
  troublesOf,
  wayOf,
  type Item,
  type Ref,
} from './items';
import { findKept, keep, type Shelf } from './keeping';

const layout = firstLayout(drawnLayouts);
const land = new DraftLand(layout, gameData);
const none = noHandwork(layout.id);
const taken = layout.buildings.map((b) => b.id);

const planOf = (work: Handwork): TownPlan => land.planWith(work).plan;
const itemsWith = (work: Handwork): Item[] => itemsOf(layout, work, land.clutterOf(planOf(work)));
const find = (work: Handwork, fits: (item: Item) => boolean): Item => {
  const item = itemsWith(work).find(fits);
  if (!item) throw new Error('There is no such item.');
  return item;
};
const at = (work: Handwork, ref: Ref | undefined): Item =>
  find(work, (i) => ref !== undefined && isSameRef(i.ref, ref));
const isClutter = ({ ref }: Item): boolean => 'target' in ref && 'beside' in ref.target;
const inCamp = (i: Item): boolean => i.camp === 'staging-field' && i.what === 'tent';
/** Every place in a plan, as text and in no order. */
const spotsOf = (plan: TownPlan): string[] =>
  // What stands in a room goes where its building goes, and is not picked by itself.
  [
    ...plan.buildings,
    ...plan.fixtures.filter((f) => !isIndoors(plan, f)),
    ...plan.fields,
    ...plan.camps.flatMap((c) => c.fixtures),
  ]
    .map((t) => [t.x, t.z, t.faceX, t.faceZ, t.variety].map((n) => n.toFixed(2)).join(' '))
    .sort();
/** Checks that a handwork may be saved and finds all that it changes. */
const isSound = (work: Handwork): void => {
  handworkSchema.parse(work);
  expect(land.planWith(work).lost).toEqual([]);
};

describe('what can be picked', () => {
  it('is everything that the plan holds, where the plan has it', () => {
    const plan = planOf(none);
    const maps = land.mapsOf(plan);
    const spots = itemsWith(none)
      .filter((i) => i.kind !== 'camp')
      .map((i) => ({ ...inWorld(maps, i), variety: i.variety }))
      .map((t) => [t.x, t.z, t.faceX, t.faceZ, t.variety].map((n) => n.toFixed(2)).join(' '))
      .sort();
    expect(spots).toEqual(spotsOf(plan));
  });

  it('has a name of its own', () => {
    expect(nameOf(find(none, (i) => i.id === 'smithy'))).toBe('Smith (smithy)');
    expect(nameOf(find(none, (i) => i.id === 'house-3'))).toBe('House 3');
    expect(nameOf(find(none, inCamp))).toBe('Tent');
  });
});

describe('moving', () => {
  it('makes one entry however often a thing is moved, and none if it is put back', () => {
    const house = find(none, (i) => i.id === 'house-3');
    const once = change(none, house, { at: [40, 40.123], faces: [2, 0] }).work;
    expect(once.moved).toEqual([
      { target: { building: 'house-3' }, at: [40, 40.12], faces: [1, 0] },
    ]);
    const twice = change(once, at(once, house.ref), { at: [50, 40] }).work;
    expect(twice.moved).toHaveLength(1);
    isSound(twice);
    const back = change(twice, at(twice, house.ref), { at: house.at, faces: house.faces }).work;
    expect(back).toEqual(none);
  });

  it('moves one tent of a row on the map of its camp', () => {
    const tent = itemsWith(none).filter(inCamp)[3] as Item;
    const { work } = change(none, tent, { at: [tent.at[0], tent.at[1] + 1] });
    isSound(work);
    const [was, is] = [planOf(none), planOf(work)].map((plan) => new Set(spotsOf(plan)));
    expect([...(was ?? [])].filter((s) => !is?.has(s))).toHaveLength(1);
    const moved = inWorld(land.mapsOf(planOf(work)), at(work, tent.ref));
    const all = planOf(work).camps.flatMap((c) => c.fixtures);
    expect(all.some((f) => Math.hypot(f.x - moved.x, f.z - moved.z) < 0.02)).toBe(true);
  });

  it('takes a camp along with everything in it', () => {
    const camp = find(none, (i) => i.what === 'east-camp');
    const { work } = change(none, camp, { at: [camp.at[0] + 10, camp.at[1]] });
    isSound(work);
    const [was, is] = [planOf(none), planOf(work)].map((p) =>
      p.camps.find((c) => c.id === 'east-camp'),
    );
    const step = Math.hypot(
      (is?.fixtures[0]?.x ?? 0) - (was?.fixtures[0]?.x ?? 0),
      (is?.fixtures[0]?.z ?? 0) - (was?.fixtures[0]?.z ?? 0),
    );
    expect(step).toBeCloseTo(10, 1);
  });

  it('makes a thing of its own of what chance left beside a house', () => {
    const barrels = find(none, isClutter);
    const { work, ref } = change(none, barrels, { at: [barrels.at[0], barrels.at[1] + 2] });
    expect(work.removed).toEqual(['target' in barrels.ref && barrels.ref.target]);
    expect(work.things).toMatchObject([{ kind: barrels.what, variety: barrels.variety }]);
    isSound(work);
    // It is one thing now, so moving it again changes the same entry.
    const again = change(work, at(work, ref), { faces: [1, 0] }).work;
    expect(again.removed).toHaveLength(1);
    expect(again.things).toHaveLength(1);
    expect(itemsWith(again)).toHaveLength(itemsWith(none).length);
  });

  it('cuts down and plants anew what grew by chance', () => {
    const oak: Item = {
      ref: { grown: [30, 40.004] },
      kind: 'plant',
      what: 'oak',
      at: [30, 40],
      faces: wayOf(90),
      variety: 2,
      size: [1, 1],
    };
    const { work, ref } = change(none, oak, { at: [35, 40] });
    expect(work.cleared).toEqual([{ at: [30, 40], radius: 0.5 }]);
    expect(work.plants).toEqual([{ species: 'oak', at: [35, 40], turn: 90, size: 1, variety: 2 }]);
    expect(ref).toEqual({ own: 'plants', index: 0 });
    expect(remove(none, oak).work.plants).toEqual([]);
    isSound(work);
  });
});

describe('copying and taking away', () => {
  it('copies anything but a camp, under an ID of its own', () => {
    for (const item of itemsWith(none).filter((i) => canCopy(i) && i.camp === undefined)) {
      const first = add(none, { ...item, at: [100, 100] }, taken);
      const second = add(first.work, { ...item, at: [120, 100] }, taken);
      isSound(second.work);
      expect(countOf(second.work)).toBe(2);
      const [a, b] = second.work.buildings;
      if (a && b) expect(new Set([...taken, a.id, b.id]).size).toBe(taken.length + 2);
    }
  });

  it('drops what is new, and notes what was there before', () => {
    const cart = find(none, (i) => i.what === 'cart');
    const made = add(none, { ...cart, at: [0, 30] }, taken);
    expect(remove(made.work, at(made.work, made.ref)).work).toEqual(none);
    const house = find(none, (i) => i.id === 'house-5');
    const moved = change(none, house, { at: [60, 60] }).work;
    const gone = remove(moved, at(moved, house.ref)).work;
    expect(gone).toEqual({ ...none, removed: [{ building: 'house-5' }] });
    isSound(gone);
  });

  it('forgets what was done to the things of a camp that goes', () => {
    const tent = itemsWith(none).filter(inCamp)[0] as Item;
    const { work } = change(none, tent, { faces: [1, 0] });
    const gone = remove(
      work,
      find(work, (i) => i.what === 'staging-field'),
    ).work;
    expect(gone).toEqual({ ...none, removed: [{ camp: 'staging-field' }] });
    isSound(gone);
  });

  it('leaves the ID of a new building alone when it is changed', () => {
    const inn = find(none, (i) => i.id === 'inn');
    let work = add(none, { ...inn, at: [100, 100] }, taken).work;
    work = add(work, { ...inn, at: [130, 100] }, taken).work;
    const ids = work.buildings.map((b) => b.id);
    const own = at(work, { own: 'buildings', index: 1 });
    const next = change(work, own, { size: [10, 9], floors: 1 }).work;
    expect(next.buildings.map((b) => b.id)).toEqual(ids);
    expect(next.buildings[1]).toMatchObject({ size: [10, 9], floors: 1 });
  });
});

describe('undoing', () => {
  it('gives back exactly what was, step by step, and does it again', () => {
    let history = begin(none);
    const seen = [none];
    const act = (edit: Edit): void => {
      history = did(history, edit);
      seen.push(history.now.work);
    };
    act(
      change(
        none,
        find(none, (i) => i.id === 'hall'),
        { at: [1, 20] },
      ),
    );
    act(change(history.now.work, find(history.now.work, isClutter), { at: [0, 40] }));
    act(add(history.now.work, { ...find(none, (i) => i.what === 'cart'), at: [9, 9] }, taken));
    act(
      remove(
        history.now.work,
        find(history.now.work, (i) => i.id === 'inn'),
      ),
    );
    for (const work of [...seen].reverse().slice(1)) {
      history = undo(history);
      expect(history.now.work).toBe(work);
    }
    expect(undo(history).now.work).toBe(none);
    for (const work of seen.slice(1)) {
      history = redo(history);
      expect(history.now.work).toBe(work);
    }
    expect(redo(history).now.work).toBe(history.now.work);
  });

  it('takes acts of one gesture back together', () => {
    const well = find(none, (i) => i.what === 'well');
    let history = begin(none);
    for (const degrees of [15, 30, 45]) {
      const now = at(history.now.work, well.ref);
      history = did(history, change(history.now.work, now, { faces: wayOf(degrees) }), 'turn');
    }
    expect(degreesOf(at(history.now.work, well.ref).faces)).toBeCloseTo(45, 0);
    expect(history.past).toHaveLength(1);
    expect(undo(history).now.work).toBe(none);
  });
});

describe('what differs between two plans', () => {
  it('is only what was changed', () => {
    const before = planOf(none);
    expect(differenceOf(before, planOf(none), sizeOfThing)).toMatchObject({ gone: [], around: [] });
    const cart = find(none, (i) => i.what === 'cart' && !isClutter(i));
    const after = planOf(change(none, cart, { at: [60, 30] }).work);
    const { gone, added, isBuilt, around } = differenceOf(before, after, sizeOfThing);
    expect([gone.length, added.fixtures.length, isBuilt, around.length]).toEqual([1, 1, true, 2]);
  });

  it('leaves the buildings alone when only plants change', () => {
    const work: Handwork = {
      ...none,
      plants: [{ species: 'oak', at: [70, 40], turn: 0, size: 1 }],
      cleared: [{ at: [70, 60], radius: 5 }],
    };
    const { isBuilt, around } = differenceOf(planOf(none), planOf(work), sizeOfThing);
    expect(isBuilt).toBe(false);
    expect(around).toHaveLength(2);
  });
});

describe('what stands in the way', () => {
  const troubles = (work: Handwork, ref: Ref | undefined): string[] => {
    const plan = planOf(work);
    const maps = land.mapsOf(plan);
    const all = itemsWith(work).map((item) => ({ item, box: inWorld(maps, item) }));
    const one = all.find(({ item }) => ref !== undefined && isSameRef(item.ref, ref));
    return one ? troublesOf(one, all, land.waysOf(plan)) : ['It is gone.'];
  };

  it('is nothing in the village as it was drawn', () => {
    // Worked out once: the village holds hundreds of things.
    const plan = planOf(none);
    const [maps, ways] = [land.mapsOf(plan), land.waysOf(plan)];
    const all = itemsWith(none).map((item) => ({ item, box: inWorld(maps, item) }));
    const troubled = all.map((one) => [one.item.what, one.item.at, ...troublesOf(one, all, ways)]);
    expect(troubled.filter(([, , ...found]) => found.length > 0)).toEqual([]);
  });

  it('is said of a house put into another, and onto the street', () => {
    const house = find(none, (i) => i.id === 'house-3');
    const onInn = change(none, house, { at: [-17, -8] });
    expect(troubles(onInn.work, onInn.ref)).toContain('It touches: inn.');
    const onStreet = change(none, house, { at: [0, -30] });
    expect(troubles(onStreet.work, onStreet.ref)).toContain('It blocks a street or path.');
  });

  it('is said of a camp laid over houses', () => {
    const camp = find(none, (i) => i.kind === 'camp');
    const { work, ref } = change(none, camp, { at: [-17, -8] });
    expect(troubles(work, ref)).toContain('In it stands: inn.');
  });
});

describe('the list of what can be put down', () => {
  it('gives only what may be saved', () => {
    const offers = shelvesOf(layout).flatMap((s) => s.offers);
    expect(new Set(offers.map((o) => o.id)).size).toBe(offers.length);
    for (const { item } of offers) {
      const { work } = add(none, { ...another(item, () => 0.7), at: [90, 90] }, taken);
      isSound(work);
      expect(countOf(work)).toBe(1);
    }
  });
});

describe('unsaved work', () => {
  const shelf = (): Shelf & { readonly held: Map<string, string> } => {
    const held = new Map<string, string>();
    return {
      held,
      getItem: (key) => held.get(key) ?? null,
      setItem: (key, value) => void held.set(key, value),
      removeItem: (key) => void held.delete(key),
    };
  };
  const cleared: Handwork = { ...none, cleared: [{ at: [1, 2], radius: 3 }] };

  it('is found again, and forgotten once it is saved', () => {
    const own = shelf();
    keep(own, none, cleared);
    expect(findKept(own, none)).toEqual({ work: cleared, isBehind: false });
    keep(own, cleared, cleared);
    expect(own.held.size).toBe(0);
  });

  it('says when the file has changed since', () => {
    const own = shelf();
    keep(own, none, cleared);
    const newer: Handwork = { ...none, removed: [{ building: 'inn' }] };
    expect(findKept(own, newer)).toEqual({ work: cleared, isBehind: true });
  });

  it('is not used if it is broken', () => {
    const own = shelf();
    keep(own, none, cleared);
    for (const key of own.held.keys()) own.held.set(key, '{"from":1}');
    expect(findKept(own, none)).toBeUndefined();
  });
});
