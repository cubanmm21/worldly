/**
 * Battles as data (src/content/data/battles.json): fights that a story tells,
 * in stages, on one battlefield and without a break. A battle says who takes
 * part, who comes in when and where, what is said, what is set on fire, who
 * falls at a set point, and what is remembered afterwards. How it is played is
 * in battle.ts, and docs/design/combat.md explains it with an example.
 *
 * Places are names. The ground may know them (a camp that somebody built); where
 * it does not, `points` says where they lie from the middle.
 *
 * To add something that can happen: a line in `deedSchema`, and a case in
 * battle.ts, where TypeScript asks for it. The same for conditions.
 *
 * Depends on: schema.ts (Zod), ids.ts.
 */
import { idSchema, nameSchema } from '../ids';
import { z } from '../schema';

/** The most people that come in at one place at once. */
const MOST_AT_ONCE = 10;

const metres = z.number().min(-60).max(60);
const rounds = z.int().min(1).max(30);

/** Schema for a place: a named point, or somewhere beside one. */
const placeSchema = z.union([
  idSchema.describe('A named point.'),
  z
    .strictObject({ from: idSchema, x: metres, z: metres })
    .describe('Beside a named point: metres to the east (x) and to the south (z) of it.'),
]);
/** A place on a battlefield. */
export type Place = z.infer<typeof placeSchema>;

const simpleConditions = [
  z.strictObject({ round: rounds.describe('This many rounds of the stage have begun.') }),
  z.strictObject({
    fallen: z.int().min(1).max(40).describe('This many enemies are out of it since it began.'),
  }),
  z.strictObject({ left: z.int().min(0).max(40).describe('No more enemies than this stand.') }),
  z.strictObject({ down: idSchema.describe('This person is no longer on their feet.') }),
  z.strictObject({ way: idSchema.describe('The battle was begun this way.') }),
  z.strictObject({
    flag: idSchema.describe('This battle has set this flag, now or when it was tried before.'),
  }),
  z.strictObject({ saved: z.int().min(1).describe('This many things were dragged to safety.') }),
  z.strictObject({ burning: z.int().min(1).describe('This many things burn now.') }),
  z.strictObject({ burnt: z.int().min(1).describe('This many things have burnt up.') }),
  z.strictObject({ opened: idSchema.describe('This thing has been opened.') }),
] as const;
const simple = z.union(simpleConditions);
/** Schema for something that must be so. */
const conditionSchema = z.union([
  ...simpleConditions,
  z.strictObject({ not: simple.describe('The condition inside does not hold.') }),
  z.strictObject({ any: z.array(simple).min(2).describe('At least one of these holds.') }),
]);
/** Something that must be so in a battle. */
export type BattleCondition = z.infer<typeof conditionSchema>;
const conditions = z.array(conditionSchema).describe('All of these must hold.');

/** Schema for those who come in together. */
const enterSchema = z.strictObject({
  kind: idSchema.optional().describe('A kind of fighter, from foes.json, as an enemy.'),
  person: idSchema.optional().describe('Or someone named in `people`.'),
  count: z.int().min(1).max(MOST_AT_ONCE).optional().describe('How many of a kind; 1 if not said.'),
  at: placeSchema,
  when: conditions.optional().describe('Only then. Asked when they would come in.'),
});
/** Those who come in together. */
export type Enter = z.infer<typeof enterSchema>;

/** The ways someone can fall at a set point. */
export const FATES = ['bolt', 'flame', 'blades'] as const;

/** Schema for something that happens in a battle. */
const deedSchema = z.union([
  z.strictObject({ enter: z.array(enterSchema).min(1).describe('These come in.') }),
  z.strictObject({
    say: z
      .strictObject({
        who: z.array(idSchema).min(1).describe('The first of these on their feet says it.'),
        text: z.string().min(1).max(140),
      })
      .describe('A line said aloud, in a bubble over whoever says it.'),
  }),
  z.strictObject({
    fall: z
      .strictObject({
        who: idSchema.describe('Someone named in `people`.'),
        by: z
          .enum(FATES)
          .describe(
            '"bolt": shot from afar. "flame": caught in fire. "blades": cut down by the nearest enemies.',
          ),
        from: placeSchema.optional().describe('Where the bolt or the flame comes from.'),
        at: placeSchema.optional().describe('They run there first, and make their stand.'),
        shielding: z
          .literal('hero')
          .optional()
          .describe('They run to the hero first, and take what was meant for them.'),
      })
      .describe('Someone falls, for good, because the story says so. It is played out, not told.'),
  }),
  z.strictObject({
    ignite: z.array(idSchema).min(1).describe('These things catch fire.'),
  }),
  z.strictObject({ flag: idSchema.describe('Remembered in the game, for scenes to ask.') }),
  z.strictObject({
    rally: z
      .strictObject({ most: z.int().min(1).max(MOST_AT_ONCE), at: placeSchema })
      .describe('Enemies who got away come back, no more than this many.'),
  }),
  z.strictObject({
    rout: placeSchema.describe('The enemies break, and all run for this place and away.'),
  }),
  z.strictObject({
    breathe: z
      .int()
      .min(0)
      .max(100)
      .describe(
        'A moment to breathe: the party and their friends get back this share of their health, in percent, and their stamina, and those who were downed get up.',
      ),
  }),
  z.strictObject({
    scene: idSchema.describe('The fight waits for this conversation, and goes on after it.'),
    when: conditions.optional().describe('Only then.'),
  }),
]);
/** Something that happens in a battle. */
export type BattleDeed = z.infer<typeof deedSchema>;

/** Schema for something that happens at some point of a stage. */
const momentSchema = z.strictObject({
  id: idSchema.describe('Unique in its battle.'),
  when: conditions.describe('The moment comes as soon as all of these hold.'),
  only: conditions.optional().describe('It is passed over unless these hold too.'),
  sure: z
    .boolean()
    .optional()
    .describe('Happens before the stage ends even if its moment never came.'),
  every: rounds.optional().describe('Happens again after this many rounds, while `when` holds.'),
  do: z.array(deedSchema).min(1),
});
/** Something that happens at some point of a stage. */
export type Moment = z.infer<typeof momentSchema>;

/** Schema for one stage. */
const stageSchema = z.strictObject({
  id: idSchema.describe('Unique in its battle.'),
  goal: z.string().min(1).max(80).describe('What the player is after, shown while it lasts.'),
  only: conditions.optional().describe('The stage is passed over unless these hold.'),
  enter: z.array(enterSchema).describe('Who is there, or comes in, as it begins.'),
  moments: z.array(momentSchema),
  until: conditions.describe('What ends it. It also ends when no enemy is left.'),
  after: z.array(deedSchema).optional().describe('What happens then, before the next begins.'),
});

/** Schema for one battle. */
export const battleSchema = z
  .strictObject({
    id: idSchema.describe('Unique ID, e.g. "rooks-camp".'),
    name: nameSchema.describe('Name shown to the player.'),
    points: z
      .record(
        idSchema,
        z.strictObject({ x: metres, z: metres }).describe('Metres east and south of the middle.'),
      )
      .describe('The places of this battle, for ground that does not know them.'),
    retreat: placeSchema
      .optional()
      .describe('Where the party finds itself if it does not win, to try again when it is ready.'),
    people: z
      .record(
        idSchema,
        z.strictObject({
          kind: idSchema.describe('What kind of fighter they are, from foes.json.'),
          name: nameSchema.optional().describe('Their own name, if not that of the kind.'),
          side: z.enum(['party', 'foes']),
          resident: idSchema
            .optional()
            .describe('Someone known from elsewhere, whose looks they have.'),
          kept: z
            .boolean()
            .optional()
            .describe('Chance cannot kill them: they go down, and get up again after the stage.'),
        }),
      )
      .describe('Those with a part of their own.'),
    props: z.array(
      z.strictObject({
        id: idSchema.describe('Unique in its battle.'),
        kind: idSchema.describe('From props.json.'),
        at: placeSchema,
        turned: z.number().min(-360).max(360).optional().describe('In degrees.'),
        stands: idSchema
          .optional()
          .describe(
            'A kind of thing that places have. If the place has one near there, it is that one.',
          ),
      }),
    ),
    ways: z
      .array(
        z.strictObject({
          id: idSchema,
          name: nameSchema.describe('What the choice is called.'),
          about: z.string().min(1).max(300).describe('What it means, for whoever chooses.'),
          party: placeSchema.describe('Where the hero and companions begin.'),
          people: z
            .record(idSchema, placeSchema)
            .optional()
            .describe('Those who begin elsewhere than the first stage says.'),
          unnoticed: z
            .enum(['party', 'foes'])
            .optional()
            .describe('The side that acts first, because nobody expected it.'),
        }),
      )
      .min(1)
      .describe('The ways to begin it. The first is the usual one.'),
    stages: z.array(stageSchema).min(1).max(12),
    won: idSchema.optional().describe('A flag that is set when it is won.'),
  })
  .describe('A fight that a story tells, in stages.');
/** A fight that a story tells, in stages. */
export type Battle = z.infer<typeof battleSchema>;

/** Schema for how far a battle has got. */
export const battleStateSchema = z.strictObject({
  id: idSchema,
  way: idSchema.describe('The way it was begun.'),
  stage: z.int().min(0).max(12).describe('The stage under way, or how many there are, at the end.'),
  since: z.int().min(1).describe('The round in which the stage began.'),
  points: z.record(idSchema, z.strictObject({ x: z.number(), z: z.number() })),
  north: z
    .strictObject({ x: z.number(), z: z.number() })
    .default({ x: 0, z: -1 })
    .describe('Which way the north of its place is.'),
  gone: z.int().min(0).describe('Enemies out of it when the stage began.'),
  entered: z.int().min(0).describe('How many have come in, for their ids.'),
  done: z
    .array(z.strictObject({ id: idSchema, round: z.int().min(1) }))
    .max(200)
    .describe('The moments that have come, and in which round they last did.'),
  flags: z.array(idSchema).max(100),
  rout: z
    .strictObject({ x: z.number(), z: z.number(), round: z.int().min(1) })
    .nullable()
    .describe('Where the enemies run to since they broke, or null.'),
  scene: idSchema.nullable().describe('The conversation the fight waits for.'),
  between: z
    .boolean()
    .default(false)
    .describe('The stage is over, and the next begins when the conversation has ended.'),
});
/** How far a battle has got. */
export type BattleState = z.infer<typeof battleStateSchema>;

/** Problems within one battle that its shape does not show, as sentences. */
export function battleProblems(battle: Battle): string[] {
  const problems: string[] = [];
  const need = (known: boolean, what: string): void => {
    if (!known) problems.push(what);
  };
  const place = (at: Place): void => {
    const name = typeof at === 'string' ? at : at.from;
    need(Object.hasOwn(battle.points, name), `has no point "${name}".`);
  };
  const person = (id: string): void => {
    need(Object.hasOwn(battle.people, id), `has nobody called "${id}".`);
  };
  const prop = (id: string): void => {
    need(
      battle.props.some((p) => p.id === id),
      `has no thing "${id}".`,
    );
  };
  const check = (list: readonly BattleCondition[] | undefined): void => {
    for (const c of (list ?? []).flatMap((one) =>
      'not' in one ? [one.not] : 'any' in one ? one.any : [one],
    )) {
      if ('down' in c) person(c.down);
      if ('opened' in c) prop(c.opened);
      if ('way' in c) {
        need(
          battle.ways.some((w) => w.id === c.way),
          `has no way "${c.way}".`,
        );
      }
    }
  };
  const enter = (list: readonly Enter[]): void => {
    for (const one of list) {
      need(
        (one.kind === undefined) !== (one.person === undefined),
        'has someone who is neither a kind nor a person, or both.',
      );
      if (one.person !== undefined) person(one.person);
      place(one.at);
      check(one.when);
    }
  };
  const deeds = (list: readonly BattleDeed[]): void => {
    for (const deed of list) {
      if ('enter' in deed) enter(deed.enter);
      if ('say' in deed) deed.say.who.forEach(person);
      if ('fall' in deed) {
        person(deed.fall.who);
        if (deed.fall.from !== undefined) place(deed.fall.from);
        if (deed.fall.at !== undefined) place(deed.fall.at);
      }
      if ('ignite' in deed) deed.ignite.forEach(prop);
      if ('rally' in deed) place(deed.rally.at);
      if ('rout' in deed) place(deed.rout);
    }
  };
  if (battle.retreat !== undefined) place(battle.retreat);
  battle.props.forEach((p) => {
    place(p.at);
  });
  for (const way of battle.ways) {
    place(way.party);
    for (const [id, at] of Object.entries(way.people ?? {})) {
      person(id);
      place(at);
    }
  }
  const moments = battle.stages.flatMap((s) => s.moments.map((m) => m.id));
  for (const [what, ids] of [
    ['stage', battle.stages.map((s) => s.id)],
    ['moment', moments],
    ['thing', battle.props.map((p) => p.id)],
    ['way', battle.ways.map((w) => w.id)],
  ] as const) {
    need(new Set(ids).size === ids.length, `uses the ID of a ${what} twice.`);
  }
  for (const stage of battle.stages) {
    check(stage.only);
    enter(stage.enter);
    check(stage.until);
    deeds(stage.after ?? []);
    for (const moment of stage.moments) {
      check(moment.when);
      check(moment.only);
      deeds(moment.do);
    }
  }
  return problems;
}

/** Every flag that a battle can set. */
export function flagsOf(battle: Battle): string[] {
  const deeds = battle.stages.flatMap((s) => [
    ...s.moments.flatMap((m) => m.do),
    ...(s.after ?? []),
  ]);
  return [
    ...deeds.flatMap((d) => ('flag' in d ? [d.flag] : [])),
    ...(battle.won ? [battle.won] : []),
  ];
}

/** Every kind of fighter, every person's looks, and every scene that a battle names. */
export function namedIn(battle: Battle): { foes: string[]; residents: string[]; scenes: string[] } {
  const deeds = battle.stages.flatMap((s) => [
    ...s.moments.flatMap((m) => m.do),
    ...(s.after ?? []),
  ]);
  const enters = [
    ...battle.stages.flatMap((s) => s.enter),
    ...deeds.flatMap((d) => ('enter' in d ? d.enter : [])),
  ];
  const people = Object.values(battle.people);
  return {
    foes: [...enters.flatMap((e) => e.kind ?? []), ...people.map((p) => p.kind)],
    residents: people.flatMap((p) => p.resident ?? []),
    scenes: deeds.flatMap((d) => ('scene' in d ? [d.scene] : [])),
  };
}
