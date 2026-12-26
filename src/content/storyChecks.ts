/**
 * Checks for the story as a whole: what scenes, people, and quests say of each
 * other. The checks of one scene alone are in sceneChecks.ts. Each problem is
 * a sentence that says where it is and what to write instead.
 *
 * Depends on: core (conditions, content, deviceLog, effects, said, scene; types mostly).
 */
import type { Condition } from '../core/conditions';
import type { GameContent } from '../core/content';
import { DEVICE_KINDS, statesOf, TRAP_KINDS } from '../core/deviceLog';
import type { Effect } from '../core/effects';
import { flagsOf } from '../core/fight';
import type { Place } from '../core/places';
import { spotIdsOf } from '../core/posts';
import { REMARK_SPEAKERS } from '../core/remarks';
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

/** A list that must have an entry somewhere for something to ever happen. */
type Has = (test: (effect: Effect) => boolean) => boolean;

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
    ...Object.values(data.posts).flatMap((p) =>
      p.stays.map((s) => ({ where: `Post "${p.id}"`, conditions: s.when ?? [] })),
    ),
    ...Object.values(data.animals).flatMap((a) =>
      (a.stays ?? []).map((s) => ({ where: `Animal "${a.id}"`, conditions: s.when })),
    ),
    ...Object.values(data.tableaux).map((t) => ({
      where: `Tableau "${t.id}"`,
      conditions: t.when ?? [],
    })),
    ...Object.values(data.region)
      .flatMap((region) => region.closed)
      .map((c) => ({ where: `Closed ground "${c.id}"`, conditions: c.when })),
    ...Object.values(data.escorts).map((e) => ({
      where: `Escort "${e.id}"`,
      conditions: e.when,
    })),
    ...Object.values(data.columns).map((c) => ({
      where: `Column "${c.id}"`,
      conditions: [...(c.when ?? []), ...(c.halts ?? []), ...(c.disperses ?? [])],
    })),
    ...Object.values(data.points).map((p) => ({
      where: `Point "${p.id}"`,
      conditions: p.when ?? [],
    })),
    ...Object.values(data.devices).flatMap((d) => [
      { where: `Device "${d.id}"`, conditions: d.when ?? [] },
      ...(d.uses ?? []).map((u) => ({
        where: `Device "${d.id}", "${u.does}"`,
        conditions: u.when ?? [],
      })),
    ]),
    ...Object.values(data.puzzles).map((p) => ({
      where: `Puzzle "${p.id}"`,
      conditions: p.when ?? [],
    })),
    ...Object.values(data.guards).map((g) => ({
      where: `Guards "${g.id}"`,
      conditions: g.when ?? [],
    })),
    ...Object.values(data.guards).flatMap((g) =>
      (g.allies ?? []).map((a) => ({ where: `Guards "${g.id}"`, conditions: a.when ?? [] })),
    ),
    ...Object.values(data.companions).flatMap((c) =>
      c.scenes.map((s) => ({ where: `Companion "${c.id}"`, conditions: s.when ?? [] })),
    ),
    ...Object.values(data.chapters).map((c) => ({
      where: `Chapter "${c.id}"`,
      conditions: c.when ?? [],
    })),
    ...Object.values(data.cues).map((c) => ({ where: `Cue "${c.id}"`, conditions: c.when })),
    ...Object.values(data.dressings).map((d) => ({
      where: `Dressing "${d.id}"`,
      conditions: d.when,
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
    ...Object.values(data.quests).flatMap((q) =>
      [...q.stages, ...(q.optional ?? [])].map((s) => ({
        where: `Quest "${q.id}", "${s.id}"`,
        conditions: s.doneWhen ?? [],
      })),
    ),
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
  const quests = Object.values(data.quests).flatMap((q) => [
    { where: `Quest "${q.id}", reward`, effects: q.reward ?? [] },
    ...[...q.stages, ...(q.optional ?? [])].map((s) => ({
      where: `Quest "${q.id}", "${s.id}"`,
      effects: s.effects ?? [],
    })),
  ]);
  const others = [
    ...Object.values(data.devices).flatMap(({ id, uses = [], trap }) => [
      ...uses.flatMap(({ does, effects = [], lock }) => [
        { where: `Device "${id}", "${does}"`, effects },
        { where: `Device "${id}", "${does}", lock`, effects: lock?.loud ?? [] },
      ]),
      { where: `Trap "${id}"`, effects: [...(trap?.effects ?? []), ...(trap?.salvage ?? [])] },
    ]),
    ...Object.values(data.puzzles).map(({ id, effects = [], wrong }) => ({
      where: `Puzzle "${id}"`,
      effects: [...effects, ...(wrong?.effects ?? [])],
    })),
    ...Object.values(data.guards).map((g) => ({
      where: `Guards "${g.id}"`,
      effects: g.effects ?? [],
    })),
    ...Object.values(data.chapters).map((c) => ({
      where: `Chapter "${c.id}"`,
      effects: c.effects ?? [],
    })),
    ...Object.values(data.cues).map((c) => ({
      where: `Cue "${c.id}"`,
      effects: c.effects ?? [],
    })),
  ];
  return [...points, ...scenes, ...quests, ...others];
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
    ...Object.values(data.devices).map((d) => ({ where: `Device "${d.id}"`, place: d.place })),
    ...Object.values(data.animals).flatMap((a) =>
      (a.stays ?? []).map(({ place }) => ({ where: `Animal "${a.id}"`, place })),
    ),
    ...Object.values(data.tableaux).flatMap((t) =>
      [...t.people, ...t.creatures, ...(t.cloaks ?? [])].map(({ place }) => ({
        where: `Tableau "${t.id}"`,
        place,
      })),
    ),
    ...Object.values(data.escorts).flatMap(({ id, way }) =>
      [way.from, way.to].map((place) => ({ where: `Escort "${id}"`, place })),
    ),
    ...Object.values(data.columns).flatMap(({ id, way, camp = [] }) =>
      [...(way ? [way.from, way.to] : []), ...camp].map((place) => ({
        where: `Column "${id}"`,
        place,
      })),
    ),
    ...Object.values(data.quests).flatMap((q) =>
      q.stages.flatMap(({ id, where }) => {
        if (!where || where.person !== undefined || where.point !== undefined) return [];
        return [{ where: `Quest "${q.id}", "${id}"`, place: where }];
      }),
    ),
    ...Object.values(data.guards).flatMap((g) =>
      g.foes.flatMap(({ place }) => (place ? [{ where: `Guards "${g.id}"`, place }] : [])),
    ),
    ...allEffects(data).flatMap(({ where, effects }) =>
      effects.flatMap((e) => {
        const places = 'moveTo' in e ? [e.moveTo] : 'film' in e ? [e.at, e.view?.from] : [];
        return places.flatMap((place) => (place ? [{ where, place }] : []));
      }),
    ),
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
    const made = Object.hasOwn(data.sites, site) ? data.sites[site] : undefined;
    if (!made) {
      const all = Object.keys(data.sites).join(', ');
      return `is in the site "${site}", which does not exist. There are: ${all}.`;
    }
    const spots = made.spots.map((s) => s.id);
    if (spot !== undefined && !spots.includes(spot)) {
      return `is at the spot "${spot}", which the site "${site}" does not have. It has: ${spots.join(', ')}.`;
    }
    if (
      building !== undefined &&
      !made.buildings.some((b) => b.id === building || b.use === building)
    ) {
      return `is by the building "${building}", which the site "${site}" does not have.`;
    }
    if (thing !== undefined && !made.things.some((t) => t.kind === thing)) {
      return `is by the thing "${thing}", which the site "${site}" does not have.`;
    }
    return undefined;
  }
  const layout = Object.hasOwn(data.layouts, settlement) ? data.layouts[settlement] : undefined;
  if (!layout) {
    const all = Object.keys(data.layouts).join(', ');
    return `is in the settlement "${settlement}", which does not exist. There are: ${all}.`;
  }
  const camps = [...layout.camps, layout.checkpoint?.camp, layout.hidden?.camp].filter(
    (c) => c !== undefined,
  );
  const spots = spotIdsOf(layout);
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

/** What is wrong with a quest: what it names, and stages or an end that can never come. */
function questProblems(data: GameContent, has: Has): string[] {
  return Object.values(data.quests).flatMap((q) => {
    const problems: string[] = [];
    const where = `Quest "${q.id}"`;
    const { stages, optional = [], giver } = q;
    const targets = stages.flatMap((s) => s.where ?? []);
    for (const id of [giver, ...targets.map((t) => t.person)]) {
      if (id !== undefined && !Object.hasOwn(data.residents, id)) {
        problems.push(`${where} names the resident "${id}", who does not exist.`);
      }
    }
    for (const { point } of targets) {
      if (point !== undefined && !Object.hasOwn(data.points, point)) {
        problems.push(`${where} names the point "${point}", which does not exist.`);
      }
    }
    const begins = has(
      (e) =>
        ('startQuest' in e && e.startQuest === q.id) ||
        ('advanceQuest' in e && e.advanceQuest === q.id),
    );
    if (!begins) problems.push(`${where} is never begun. An effect "startQuest" must name it.`);
    stages.forEach(({ id }, i) => {
      const comes =
        i === 0 ||
        stages[i - 1]?.doneWhen ||
        has((e) => 'advanceQuest' in e && e.advanceQuest === q.id && e.to === id);
      if (comes) return;
      problems.push(
        `${where} can never reach "${id}". Give the stage before it "doneWhen", or use the effect "advanceQuest".`,
      );
    });
    if (!stages.at(-1)?.doneWhen && !has((e) => 'endQuest' in e && e.endQuest === q.id)) {
      problems.push(
        `${where} can never end. Give its last stage "doneWhen", or use the effect "endQuest".`,
      );
    }
    for (const { id, from, doneWhen } of optional) {
      if (from !== undefined && !stages.some((s) => s.id === from)) {
        problems.push(`${where}, "${id}" is from the stage "${from}", which does not exist.`);
      }
      if (!doneWhen && !has((e) => 'doneTask' in e && e.of === q.id && e.doneTask === id)) {
        problems.push(
          `${where}, "${id}" can never be done. Give it "doneWhen", or use the effect "doneTask".`,
        );
      }
    }
    const texts = [
      ...stages.flatMap((s) => [s.task, s.journal]),
      ...optional.map((t) => t.task),
      ...Object.values(q.endings ?? {}).flatMap((text) => text ?? []),
    ];
    for (const name of texts.flatMap(unknownPlaceholders)) {
      problems.push(`${where} uses the unknown placeholder {${name}}.`);
    }
    return problems;
  });
}

/** What is wrong with devices and puzzles: states that are not there or can never come. */
function deviceProblems(data: GameContent, caused: readonly Effect[]): string[] {
  const problems: string[] = [];
  const all = Object.values(data.devices);
  /** Records a problem unless a device exists and has a state. */
  const needState = (id: string, is: string | undefined, where: string): void => {
    const device = Object.hasOwn(data.devices, id) ? data.devices[id] : undefined;
    if (!device) problems.push(`${where} names the device "${id}", which does not exist.`);
    else if (is !== undefined && !statesOf(device).includes(is)) {
      const has = statesOf(device).join(', ');
      problems.push(
        `${where} asks for the state "${is}", which the device "${id}" does not have. It has: ${has}.`,
      );
    }
  };
  for (const { where, conditions } of allConditions(data)) {
    for (const c of conditions.flatMap(simpleOnes)) {
      if ('device' in c) needState(c.device, c.is, where);
      if ('solved' in c && !Object.hasOwn(data.puzzles, c.solved)) {
        problems.push(`${where} names the puzzle "${c.solved}", which does not exist.`);
      }
    }
  }
  for (const { where, effects } of allEffects(data)) {
    for (const e of effects) if ('device' in e) needState(e.device, e.becomes, where);
  }
  for (const d of all) {
    const where = `Device "${d.id}"`;
    const { kind, trap, uses = [], blocks = [], looks = {}, states } = d;
    const own = DEVICE_KINDS[kind];
    const known: readonly string[] = own.looks;
    if (TRAP_KINDS.includes(kind) !== (trap !== undefined)) {
      problems.push(`${where} needs "trap" if it is a ${TRAP_KINDS.join(', ')}, and only then.`);
    }
    if (trap && (states || uses.length > 0)) {
      problems.push(`${where} is a trap, which has "states" and "uses" of its own.`);
    }
    for (const state of statesOf(d)) {
      const look = looks[state] ?? state;
      if (!known.includes(look)) {
        problems.push(
          `${where} looks like "${look}", which a ${kind} cannot. Use "looks" to choose one of: ${known.join(', ')}.`,
        );
      }
    }
    for (const state of [...blocks, ...Object.keys(looks)]) needState(d.id, state, where);
    const counts = Object.values(data.puzzles).some(({ solved }) =>
      'order' in solved ? solved.order.includes(d.id) : solved.tried === d.id,
    );
    for (const { from, to, does, lock, says, sceneId, effects } of uses) {
      const at = `${where}, "${does}"`;
      if (!counts && (to ?? says ?? sceneId ?? effects) === undefined) {
        problems.push(`${at} does nothing. Give it a "to", or have a puzzle ask for it.`);
      }
      for (const state of [from, to ?? []].flat()) needState(d.id, state, at);
      if (lock?.key !== undefined && !Object.hasOwn(data.gear, lock.key)) {
        problems.push(`${at} has the key "${lock.key}", which is no gear.`);
      }
      if (lock && lock.pick !== undefined && lock.key === undefined && lock.force === undefined) {
        problems.push(`${at} can only be picked. Give its lock a "key" or "force" as well.`);
      }
      if (sceneId !== undefined && !Object.hasOwn(data.scenes, sceneId)) {
        problems.push(`${at} names the scene "${sceneId}", which does not exist.`);
      }
      for (const name of [says ?? '', lock?.says ?? ''].flatMap(unknownPlaceholders)) {
        problems.push(`${at} uses the unknown placeholder {${name}}.`);
      }
    }
    for (const name of Object.values(trap?.says ?? {}).flatMap(unknownPlaceholders)) {
      problems.push(`${where} uses the unknown placeholder {${name}}.`);
    }
    // Whatever shuts a way must open again somehow, or whoever is behind it stays there.
    const opens = (blocks.length < statesOf(d).length ? statesOf(d) : [])
      .filter((s) => !blocks.includes(s))
      .some(
        (s) =>
          uses.some((u) => u.to === s) ||
          caused.some((e) => 'device' in e && e.device === d.id && e.becomes === s),
      );
    if (blocks.length > 0 && !opens) {
      problems.push(`${where} blocks the way, and nothing ever opens it.`);
    }
  }
  for (const p of Object.values(data.puzzles)) {
    const where = `Puzzle "${p.id}"`;
    const { solved, parts, sceneId } = p;
    for (const id of parts) {
      needState(id, undefined, where);
      if (Object.values(data.puzzles).some((q) => q !== p && q.parts.includes(id))) {
        problems.push(`${where} shares the device "${id}" with another puzzle.`);
      }
    }
    if (sceneId !== undefined && !Object.hasOwn(data.scenes, sceneId)) {
      problems.push(`${where} names the scene "${sceneId}", which does not exist.`);
    }
    for (const name of [p.says ?? '', p.wrong?.says ?? ''].flatMap(unknownPlaceholders)) {
      problems.push(`${where} uses the unknown placeholder {${name}}.`);
    }
    const asked = 'states' in solved ? Object.keys(solved.states) : solved.order;
    for (const id of asked) {
      if (!parts.includes(id))
        problems.push(`${where} asks for "${id}", which is none of its parts.`);
    }
    if ('order' in solved) {
      const twice = solved.order.filter((id, i) => solved.order.indexOf(id) !== i);
      for (const id of new Set(twice)) {
        if (!data.devices[id]?.uses?.some((u) => u.to !== undefined)) continue;
        problems.push(
          `${where} uses "${id}" twice, which changes it back. Leave "to" out of its uses.`,
        );
      }
      continue;
    }
    for (const [id, is] of Object.entries(solved.states)) needState(id, is, where);
    if (solved.tried !== undefined) {
      needState(solved.tried, undefined, where);
      if (parts.includes(solved.tried)) {
        problems.push(`${where} is tried with one of its own parts, "${solved.tried}".`);
      }
    }
    const begins = Object.entries(solved.states).every(
      ([id, is]) => data.devices[id] && statesOf(data.devices[id])[0] === is,
    );
    if (begins) problems.push(`${where} is solved from the beginning.`);
  }
  return problems;
}

/** Everything wrong between the parts of the story, as readable sentences. */
export function storyProblems(data: GameContent): string[] {
  const problems: string[] = [];
  /** Records a problem unless a table has an entry. */
  const need = (table: Readonly<Record<string, unknown>>, id: string, where: string): void => {
    if (!Object.hasOwn(table, id)) problems.push(`${where} names "${id}", which does not exist.`);
  };
  /** Records a problem unless a quest exists and has a stage. */
  const needStage = (questId: string, stage: string | undefined, where: string): void => {
    const quest = Object.hasOwn(data.quests, questId) ? data.quests[questId] : undefined;
    if (!quest) problems.push(`${where} names the quest "${questId}", which does not exist.`);
    else if (stage !== undefined && !quest.stages.some((s) => s.id === stage)) {
      const all = quest.stages.map((s) => s.id).join(', ');
      problems.push(
        `${where} names the stage "${stage}", which the quest "${questId}" does not have. It has: ${all}.`,
      );
    }
  };
  const caused = allEffects(data).flatMap(({ effects }) => effects);
  problems.push(...questProblems(data, (test) => caused.some(test)));
  problems.push(...deviceProblems(data, caused));
  const setFlags = new Set([
    ...caused.flatMap((e) => ('setFlag' in e ? [e.setFlag] : [])),
    ...Object.values(data.guards).flatMap((g) => g.flag ?? []),
    ...Object.values(data.battles).flatMap(flagsOf),
  ]);
  /** Records a problem unless a settlement or site can have a state. */
  const needPlace = (id: string, where: string): void => {
    if (Object.hasOwn(data.layouts, id) || Object.hasOwn(data.sites, id)) return;
    problems.push(`${where} names the settlement or site "${id}", which does not exist.`);
  };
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
      if ('beaten' in c) need(data.guards, c.beaten, where);
      if ('place' in c) needPlace(c.place, where);
      if ('chapter' in c) need(data.chapters, c.chapter, where);
      if ('count' in c) {
        need(data.counters, c.count, where);
        const most = data.counters[c.count]?.most ?? Infinity;
        if ((c.atLeast ?? 0) > most) {
          problems.push(`${where} asks for ${c.atLeast} of "${c.count}", which stops at ${most}.`);
        }
      }
      if ('companion' in c) need(data.companions, c.companion, where);
      if ('dead' in c) need(data.residents, c.dead, where);
      if ('has' in c) need(data.gear, c.has, where);
      if ('evidence' in c) need(data.evidence, c.evidence, where);
      if ('evidence' in c && !caused.some((e) => 'evidence' in e && e.evidence === c.evidence)) {
        problems.push(`${where} asks for the evidence "${c.evidence}", which nothing ever gives.`);
      }
      if ('read' in c) need(data.papers, c.read, where);
      if ('quest' in c) needStage(c.quest, c.stage ?? c.reached, where);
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
    for (const e of effects) {
      if ('becomeClass' in e) need(data.classes, e.becomeClass, where);
      if ('hearOf' in e) need(data.sites, e.hearOf, where);
      if ('place' in e) needPlace(e.place, where);
      if ('fight' in e) need(data.guards, e.fight, where);
      if ('battle' in e) {
        need(data.sites, e.site, where);
        need(data.battles, e.battle, where);
        if (data.battles[e.battle]?.ways.every((w) => w.id !== e.way)) {
          problems.push(`${where} begins the battle "${e.battle}" in an unknown way "${e.way}".`);
        }
      }
      if ('count' in e) need(data.counters, e.count, where);
      if ('join' in e) need(data.companions, e.join, where);
      if ('leave' in e) need(data.companions, e.leave, where);
      if ('gear' in e) need(data.gear, e.gear, where);
      if ('loseGear' in e) need(data.gear, e.loseGear, where);
      if ('evidence' in e) need(data.evidence, e.evidence, where);
      if ('loseEvidence' in e) need(data.evidence, e.loseEvidence, where);
      if ('read' in e) need(data.papers, e.read, where);
      if ('film' in e) {
        if (e.shows !== undefined && !data.tableaux[e.shows]?.film) {
          problems.push(`${where} shows "${e.shows}", which is no tableau for a film.`);
        }
        for (const name of unknownPlaceholders(`${e.film} ${e.title ?? ''}`)) {
          problems.push(`${where} uses the unknown placeholder {${name}}.`);
        }
      }
      if ('startQuest' in e) needStage(e.startQuest, undefined, where);
      if ('advanceQuest' in e) needStage(e.advanceQuest, e.to, where);
      if ('endQuest' in e) needStage(e.endQuest, undefined, where);
      if ('doneTask' in e) {
        needStage(e.of, undefined, where);
        const tasks = data.quests[e.of]?.optional?.map((t) => t.id) ?? [];
        if (!tasks.includes(e.doneTask)) {
          problems.push(
            `${where} names the task "${e.doneTask}", which the quest "${e.of}" does not have.`,
          );
        }
      }
    }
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
    for (const [passageId, { choices }] of Object.entries(s.passages)) {
      for (const c of choices) {
        if ('fight' in c) need(data.guards, c.fight, `Scene "${s.id}", passage "${passageId}"`);
      }
    }
  }
  for (const g of Object.values(data.guards)) {
    const where = `Guards "${g.id}"`;
    if (g.sceneId !== undefined) need(data.scenes, g.sceneId, where);
    for (const { foeId, as } of [...g.foes, ...(g.allies ?? [])]) {
      need(data.foes, foeId, where);
      if (as !== undefined) need(data.residents, as, where);
    }
    const isCalled =
      caused.some((e) => 'fight' in e && e.fight === g.id) ||
      Object.values(data.scenes).some((s) =>
        Object.values(s.passages).some((p) =>
          p.choices.some((c) => 'fight' in c && c.fight === g.id),
        ),
      );
    if (!isCalled && g.foes.every((f) => !f.place)) {
      problems.push(
        `${where} can never be met. Give one of them a "place", or have a "fight" name them.`,
      );
    }
  }
  for (const c of Object.values(data.companions)) {
    const where = `Companion "${c.id}"`;
    need(data.residents, c.id, where);
    need(data.classes, c.classId, where);
    need(data.races, c.raceId, where);
    need(data.cultures, c.cultureId, where);
    need(data.backgrounds, c.backgroundId, where);
    for (const id of c.traits) need(data.traits, id, where);
    for (const { sceneId } of c.scenes) need(data.scenes, sceneId, where);
    problems.push(...neverReached(c.scenes, 'scenes', where));
    if (!caused.some((e) => 'join' in e && e.join === c.id)) {
      problems.push(`${where} never joins. An effect "join" must name them.`);
    }
  }
  for (const r of Object.values(data.remarks)) {
    const speakers = r.by.filter((by) => !(REMARK_SPEAKERS as readonly string[]).includes(by));
    for (const id of [...speakers, ...(r.to === undefined ? [] : [r.to])]) {
      need(data.residents, id, `Remark "${r.id}"`);
    }
    if (r.moment === 'chat' && speakers.length > 0 && r.to === undefined) {
      problems.push(`Remark "${r.id}" needs "to": a resident chats with somebody by name.`);
    }
    if (r.who?.companion !== undefined) {
      need(data.companions, r.who.companion, `Remark "${r.id}"`);
    }
    if (r.who?.resident !== undefined) {
      need(data.residents, r.who.resident, `Remark "${r.id}"`);
    }
  }
  Object.values(data.chapters).forEach((c, i) => {
    if (i > 0 && !c.when) {
      problems.push(`Chapter "${c.id}" would begin at once. Only the first needs no "when".`);
    }
  });
  for (const c of Object.values(data.cues)) {
    if (c.sceneId === undefined) continue;
    need(data.scenes, c.sceneId, `Cue "${c.id}"`);
    // Nobody was talked to, so whoever calls out would stay where they are, out of the picture.
    const teller = Object.values(data.residents).find((r) =>
      r.scenes.some((s) => s.sceneId === c.sceneId),
    );
    if (teller && data.scenes[c.sceneId]?.with === undefined) {
      problems.push(
        `Scene "${c.sceneId}" is begun by a cue and needs "with", as for "${teller.id}".`,
      );
    }
  }
  for (const d of Object.values(data.dressings)) need(data.sites, d.site, `Dressing "${d.id}"`);
  for (const c of Object.values(data.counters)) {
    for (const id of c.shownIn ?? []) need(data.chapters, id, `Counter "${c.id}"`);
    if ((c.start ?? 0) > c.most) {
      problems.push(`Counter "${c.id}" starts at ${c.start}, above its "most", ${c.most}.`);
    }
  }
  for (const e of Object.values(data.evidence)) {
    if (e.paperId !== undefined) need(data.papers, e.paperId, `Evidence "${e.id}"`);
  }
  return problems;
}
