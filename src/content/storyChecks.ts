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
import { saidKey } from '../core/said';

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
  return Object.values(data.scenes).flatMap((s) =>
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
