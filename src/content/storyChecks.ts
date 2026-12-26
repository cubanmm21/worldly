/**
 * Checks for the story as a whole: what scenes, people, and quests say of each
 * other. The checks of one scene alone are in sceneChecks.ts. Each problem is
 * a sentence that says where it is and what to write instead.
 *
 * Depends on: core (conditions, content, effects, said, scene; types mostly).
 */
import type { Condition } from '../core/conditions';
import type { GameContent } from '../core/content';
import type { Effect } from '../core/effects';
import { knownSites, type Place } from '../core/places';
import { saidKey } from '../core/said';
import { unknownPlaceholders } from '../core/text';

/** A list of conditions somewhere in the data, and where that is, in words. */
interface Asked {
  readonly where: string;
  readonly conditions: readonly Condition[];
}

/** A list of effects somewhere in the data, and where that is, in words. */
interface Caused {
  readonly where: string;
  readonly effects: readonly Effect[];
}

/** A place somewhere in the data, and where that is, in words. */
interface Named {
  readonly where: string;
  readonly place: Place;
}

/** The conditions inside a condition that combines others, or just itself. */
export function simpleOnes(condition: Condition): Condition[] {
  if ('not' in condition) return [condition.not];
  if ('any' in condition) return condition.any;
  return [condition];
}

/** Every list of conditions in the game data. */
export function allConditions(data: GameContent): Asked[] {
  return [
    ...Object.values(data.remarks).map((r) => ({
      where: `Remark "${r.id}"`,
      conditions: r.when ?? [],
    })),
    ...Object.values(data.residents).flatMap((r) =>
      [...r.stays, ...r.scenes].map((s) => ({
        where: `Resident "${r.id}"`,
        conditions: s.when ?? [],
      })),
    ),
    ...Object.values(data.points).map((p) => ({
      where: `Point "${p.id}"`,
      conditions: p.when ?? [],
    })),
    ...Object.values(data.scenes).flatMap((s) => [
      { where: `Scene "${s.id}"`, conditions: s.event?.when ?? [] },
      ...(s.starts ?? []).map((o) => ({ where: `Scene "${s.id}"`, conditions: o.when })),
      ...Object.entries(s.passages).flatMap(([passageId, p]) => {
        const where = `Scene "${s.id}", passage "${passageId}"`;
        return [
          ...(p.versions ?? []).map((v) => ({ where, conditions: v.when })),
          ...p.choices.map((c) => ({
            where: `${where}, choice "${c.id}"`,
            conditions: c.when ?? [],
          })),
        ];
      }),
    ]),
  ];
}

/** Every list of effects in the game data. */
export function allEffects(data: GameContent): Caused[] {
  const points = Object.values(data.points).map((p) => ({
    where: `Point "${p.id}"`,
    effects: p.effects ?? [],
  }));
  const scenes = Object.values(data.scenes).flatMap((s) =>
    Object.entries(s.passages).flatMap(([passageId, p]) => {
      const where = `Scene "${s.id}", passage "${passageId}"`;
      return [
        { where, effects: p.effects ?? [] },
        ...p.choices.map((c) => ({
          where: `${where}, choice "${c.id}"`,
          effects: c.effects ?? [],
        })),
      ];
    }),
  );
  return [...points, ...scenes];
}

/** Every place that the game data names. */
export function allPlaces(data: GameContent): Named[] {
  return [
    ...Object.values(data.residents).flatMap((r) =>
      r.stays
        .flatMap(({ day, evening, night }) => [day, evening, night])
        .flatMap((stay) => stay?.patrol ?? stay ?? [])
        .map((place) => ({ where: `Resident "${r.id}"`, place })),
    ),
    ...Object.values(data.points).map((p) => ({ where: `Point "${p.id}"`, place: p.place })),
    ...allConditions(data).flatMap(({ where, conditions }) =>
      conditions
        .flatMap(simpleOnes)
        .flatMap((c) => ('near' in c ? [{ where, place: c.near }] : [])),
    ),
  ];
}

/** What is wrong with a place, to follow its owner in a sentence, or undefined. */
function brokenPlace(data: GameContent, place: Place): string | undefined {
  const { settlement = '', site, spot, building, thing } = place;
  if (site !== undefined) {
    const sites = knownSites();
    // Not handed over yet: nothing can be said about them.
    if (!sites) return undefined;
    const spots = Object.hasOwn(sites, site) ? sites[site] : undefined;
    if (!spots) return `is in the site "${site}", which does not exist.`;
    return spot !== undefined && !spots.includes(spot)
      ? `is at the spot "${spot}", which the site "${site}" does not have. It has: ${spots.join(', ')}.`
      : undefined;
  }
  const layout = Object.hasOwn(data.layouts, settlement) ? data.layouts[settlement] : undefined;
  if (!layout) {
    const all = Object.keys(data.layouts).join(', ');
    return `is in the settlement "${settlement}", which does not exist. There are: ${all}.`;
  }
  const camps = [...layout.camps, layout.checkpoint.camp, layout.hidden.camp];
  const spots = [...layout.spots, ...camps.flatMap((c) => c.spots)].map((s) => s.id);
  if (spot !== undefined && !spots.includes(spot)) {
    return `is at the spot "${spot}", which "${settlement}" does not have. It has: ${spots.join(', ')}.`;
  }
  const { buildings } = layout;
  if (building !== undefined && !buildings.some((b) => b.id === building || b.use === building)) {
    const all = buildings.map((b) => b.id).join(', ');
    return `is by the building "${building}", which "${settlement}" does not have. It has: ${all}.`;
  }
  if (
    thing !== undefined &&
    ![layout, ...camps].some((c) => c.things.some((t) => t.kind === thing))
  ) {
    return `is by the thing "${thing}", which "${settlement}" does not have.`;
  }
  return undefined;
}

/** Entries of a list that can never count, since one before them always does. */
function neverReached(
  list: readonly { readonly when?: readonly Condition[] | undefined }[],
  name: string,
  where: string,
): string[] {
  const always = list.findIndex((one) => one.when === undefined);
  return always >= 0 && always < list.length - 1
    ? [`${where} has "${name}" after one without "when", which always counts. Put that one last.`]
    : [];
}

/** Everything wrong between the parts of the story, as readable sentences. */
export function storyProblems(data: GameContent): string[] {
  const problems: string[] = [];
  /** Records a problem unless a table has an entry. */
  const need = (table: Readonly<Record<string, unknown>>, id: string, where: string): void => {
    if (!Object.hasOwn(table, id)) problems.push(`${where} names "${id}", which does not exist.`);
  };
  const setFlags = new Set(
    allEffects(data).flatMap(({ effects }) =>
      effects.flatMap((e) => ('setFlag' in e ? [e.setFlag] : [])),
    ),
  );
  const onceKeys = new Set(
    Object.values(data.scenes).flatMap((s) =>
      Object.entries(s.passages).flatMap(([passageId, p]) =>
        p.choices.filter((c) => c.once).map((c) => saidKey(s.id, passageId, c.id)),
      ),
    ),
  );

  for (const { where, conditions } of allConditions(data)) {
    for (const c of conditions.flatMap(simpleOnes)) {
      if ('trait' in c) need(data.traits, c.trait, where);
      if ('class' in c) need(data.classes, c.class, where);
      if ('background' in c) need(data.backgrounds, c.background, where);
      if ('culture' in c) need(data.cultures, c.culture, where);
      if ('race' in c) need(data.races, c.race, where);
      if ('localCulture' in c) need(data.cultures, c.localCulture, where);
      if ('heard' in c) need(data.scenes, c.heard, where);
      if ('used' in c) need(data.points, c.used, where);
      if ('flag' in c && !setFlags.has(c.flag)) {
        problems.push(`${where} asks for the flag "${c.flag}", which nothing ever sets.`);
      }
      if ('said' in c && !onceKeys.has(c.said)) {
        problems.push(
          `${where} asks who said "${c.said}", but there is no such choice marked "once".`,
        );
      }
    }
  }
  for (const { where, effects } of allEffects(data)) {
    for (const e of effects) if ('becomeClass' in e) need(data.classes, e.becomeClass, where);
  }
  for (const { where, place } of allPlaces(data)) {
    const broken = brokenPlace(data, place);
    if (broken !== undefined) problems.push(`${where} ${broken}`);
  }
  for (const r of Object.values(data.residents)) {
    const where = `Resident "${r.id}"`;
    for (const { sceneId } of r.scenes) need(data.scenes, sceneId, where);
    problems.push(...neverReached(r.stays, 'stays', where));
    problems.push(...neverReached(r.scenes, 'scenes', where));
  }
  for (const p of Object.values(data.points)) {
    const where = `Point "${p.id}"`;
    if (p.sceneId !== undefined) need(data.scenes, p.sceneId, where);
    for (const name of unknownPlaceholders(p.says ?? '')) {
      problems.push(`${where} uses the unknown placeholder {${name}}.`);
    }
  }
  for (const s of Object.values(data.scenes)) {
    if (s.with !== undefined) need(data.residents, s.with, `Scene "${s.id}"`);
    for (const [passageId, { voice }] of Object.entries(s.passages)) {
      if (voice !== undefined) {
        need(data.residents, voice, `Scene "${s.id}", passage "${passageId}"`);
      }
    }
  }
  return problems;
}
