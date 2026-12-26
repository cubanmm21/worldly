/**
 * The narrative engine: scenes, the choices in them, and when the world draws
 * them. The design is in docs/design/narrative.md.
 *
 * Scenes are data, loaded and checked by the content layer
 * (src/content/scenes.ts) and passed in.
 *
 * Whoever begins a scene leads it: conditions, tests, effects, and names ask
 * them, not the hero (docs/design/coop.md).
 *
 * Depends on: schema.ts (Zod), ids.ts, character.ts (tests), conditions.ts,
 * effects.ts, partner.ts, party.ts, passTime.ts, said.ts, text.ts, time.ts,
 * turn.ts; state.ts and content.ts (types).
 */
import {
  chanceOfSuccess,
  PLAYER_ID,
  practise,
  rollTest,
  SKILL_INFO,
  skillSchema,
} from './character';
import { allHold, conditionLabels, conditionSchema } from './conditions';
import type { GameContent } from './content';
import { applyEffects } from './applyEffects';
import { effectSchema } from './effects';
import { callGuards } from './guards';
import { idSchema } from './ids';
import { bestAt, memberOf, speakerOf } from './party';
import { named, partnerOf, partnerSchema, type Partner, type Voice } from './partner';
import { passTime } from './passTime';
import { saidKey, whoSaid } from './said';
import { tagged, z } from './schema';
import type { GameState } from './state';
import { fillText } from './text';
import { DAY } from './time';
import { notice, type Turn } from './turn';

const when = z.array(conditionSchema).min(1).describe('Every condition must hold.').optional();
const effects = z.array(effectSchema).min(1).optional();

/** Fields every choice has. */
const choiceFields = {
  id: idSchema.describe('Identifies the choice within its passage, e.g. "ask-the-price".'),
  text: z.string().min(1).max(200).describe('What the player reads, e.g. "Ask what it pays".'),
  when: when.describe('The choice is only shown if all of these hold.'),
  once: z
    .literal(true)
    .optional()
    .describe(
      'Once anyone has chosen it, it is offered to nobody again, and the condition "said" knows who it was.',
    ),
  hours: z.int().min(1).max(48).optional().describe('Hours it takes. None by default.'),
  effects: effects.describe('What happens when it is chosen, before moving on.'),
};

/** What tells the kinds of choices apart: where they lead. */
const OUTCOMES = ['goto', 'random', 'test', 'fight', 'end'];

/** Schema for a choice. Exactly one outcome of the five above. */
const choiceSchema = tagged(
  'where a choice leads',
  [
    z.strictObject({
      ...choiceFields,
      goto: idSchema.describe('The passage this choice leads to.'),
    }),
    z.strictObject({
      ...choiceFields,
      random: z
        .array(
          z.strictObject({
            passage: idSchema.describe('A passage this choice can lead to.'),
            weight: z
              .int()
              .min(1)
              .max(1000)
              .describe('Relative chance: 2 is twice as likely as 1.'),
          }),
        )
        .min(2)
        .describe('Passages to pick from at random, by weight.'),
    }),
    z.strictObject({
      ...choiceFields,
      test: z
        .strictObject({
          skill: skillSchema,
          difficulty: z.int().min(5).max(30).describe('10 easy, 15 fair, 20 hard, 25 desperate.'),
          success: idSchema.describe('The passage on success.'),
          failure: idSchema.describe('The passage on failure.'),
        })
        .describe('A skill test, rolled by the best of the speaker and those with them.'),
    }),
    z.strictObject({
      ...choiceFields,
      fight: idSchema.describe(
        'It comes to a fight with these guards, and the scene goes on after it.',
      ),
      won: idSchema.describe('The passage if the party wins.'),
      otherwise: idSchema
        .optional()
        .describe('The passage if they do not, and live. The scene is over if left out.'),
    }),
    z.strictObject({
      ...choiceFields,
      end: z.literal(true).describe('Leaves the scene.'),
    }),
  ],
  OUTCOMES,
);

/** Schema for one passage. */
const passageSchema = z
  .strictObject({
    text: z
      .string()
      .min(1)
      .max(5000)
      .describe('The story text. Separate paragraphs with a blank line. May use {placeholders}.'),
    versions: z
      .array(
        z.strictObject({
          when: z.array(conditionSchema).min(1).describe('Every condition must hold.'),
          text: z.string().min(1).max(5000).describe('The story text in that case.'),
        }),
      )
      .min(1)
      .optional()
      .describe('Other words for the same passage. The first that fits replaces the text.'),
    voice: idSchema
      .optional()
      .describe('Who says it, when it is not the one talked to: the ID of a resident.'),
    effects: effects.describe('What happens when the player reaches this passage.'),
    choices: z.array(choiceSchema).min(1).max(9).describe('The choices offered: 1 to 9.'),
  })
  .describe('One page of the scene: text and the choices that follow.');

/** The moments at which someone with a scene can be found waiting in the world. */
const MOMENTS = ['road', 'explore', 'arrive'] as const;
/** A moment at which the world can put someone with a scene in it. */
export type Moment = (typeof MOMENTS)[number];

/** Days before a scene can be drawn again, unless it says otherwise. */
const DEFAULT_COOLDOWN_DAYS = 10;

/** Schema for a scene file. */
export const sceneSchema = z
  .strictObject({
    $schema: z.string().optional().describe("Path to this file's JSON Schema, for editors."),
    id: idSchema.describe('Unique scene ID. Must match the file name, e.g. "road-vane".'),
    title: z
      .string()
      .min(1)
      .max(100)
      .describe('Title shown above the text. May use {placeholders}.'),
    event: z
      .strictObject({
        on: z.enum(MOMENTS).describe('The moment at which it can be drawn.'),
        weight: z.int().min(1).max(100).describe('Relative chance. 10 is usual.'),
        when: when.describe('It is only drawn if all of these hold.'),
        once: z.literal(true).optional().describe('It never happens twice in one game.'),
        cooldownDays: z
          .int()
          .min(1)
          .max(360)
          .optional()
          .describe('Days before it can happen again. Defaults to 10.'),
      })
      .optional()
      .describe('When the world can draw this scene. Without it, only other code starts it.'),
    with: idSchema
      .optional()
      .describe(
        'The resident it is with. Only needed where nobody was talked to, such as in a scene begun by a cue.',
      ),
    start: idSchema.describe('The passage the scene begins at.'),
    starts: z
      .array(
        z.strictObject({
          when: z.array(conditionSchema).min(1).describe('Every condition must hold.'),
          passage: idSchema.describe('The passage it begins at in that case.'),
        }),
      )
      .min(1)
      .optional()
      .describe('Other beginnings. The first that fits is taken instead of "start".'),
    passages: z.record(idSchema, passageSchema).describe('Every passage in the scene, by ID.'),
  })
  .describe('A Worldly scene: passages of story text linked by choices.');

/** A scene: passages linked by choices. */
export type Scene = z.infer<typeof sceneSchema>;
/** One page of a scene. */
export type Passage = Scene['passages'][string];
/** A choice the player can make in a passage. */
export type Choice = Passage['choices'][number];
/** All scenes the game knows, by scene ID. */
export type SceneLibrary = Readonly<Record<string, Scene>>;

/** Schema for the scene under way, as stored in a save. */
export const sceneStateSchema = z.strictObject({
  sceneId: idSchema,
  passageId: idSchema,
  speakerId: idSchema
    .default(PLAYER_ID)
    .describe('The member of the party who leads the conversation.'),
  with: partnerSchema.nullable().default(null).describe('Whom it is with, if anyone.'),
  after: z
    .strictObject({ won: idSchema, otherwise: idSchema.nullable() })
    .nullable()
    .default(null)
    .describe('Where it goes on after the fight that it led to.'),
});

/** The current passage, ready to show. */
export interface PassageView {
  readonly title: string;
  readonly text: string;
  /** Who leads the conversation for the party. */
  readonly speaker: { readonly id: string; readonly name: string };
  /** Who has the word: whom one talks to, or someone else who is there. */
  readonly voice?: Voice;
  readonly choices: readonly ChoiceView[];
}

/** A choice, ready to show. */
export interface ChoiceView {
  readonly id: string;
  readonly text: string;
  /** What opened it, such as "Lore 3" or "Samurai". */
  readonly labels: readonly string[];
  /** Hours it takes, or 0. */
  readonly hours: number;
  /** For a skill test: who rolls, which skill, and the chance in percent. */
  readonly test?: { readonly who: string; readonly skill: string; readonly chance: number };
}

/** The passage being read, or undefined if there is none or it does not exist. */
export function currentPassage(state: GameState, content: GameContent): Passage | undefined {
  if (!state.scene) return undefined;
  return content.scenes[state.scene.sceneId]?.passages[state.scene.passageId];
}

/** Whether a choice of a passage of the scene under way is open to the one who speaks. */
function isOffered(choice: Choice, state: GameState, content: GameContent): boolean {
  const { sceneId = '', passageId = '' } = state.scene ?? {};
  if (choice.once && whoSaid(state, saidKey(sceneId, passageId, choice.id))) return false;
  return allHold(choice.when, state, content);
}

/** The current passage as the player sees it: text filled in, closed choices left out. */
export function viewPassage(state: GameState, content: GameContent): PassageView | undefined {
  const passage = currentPassage(state, content);
  const scene = state.scene && content.scenes[state.scene.sceneId];
  if (!passage || !scene) return undefined;
  const { text } = passage.versions?.find((v) => allHold(v.when, state, content)) ?? passage;
  const { id, givenName } = speakerOf(state);
  const voice =
    passage.voice === undefined
      ? partnerOf(state, content)
      : named({ kind: 'person', id: passage.voice }, content);
  return {
    title: fillText(scene.title, state, content),
    text: fillText(text, state, content),
    speaker: { id, name: givenName },
    ...(voice && { voice }),
    choices: passage.choices
      .filter((choice) => isOffered(choice, state, content))
      .map((choice) => viewChoice(choice, state, content)),
  };
}

/** One choice as the player sees it. */
function viewChoice(choice: Choice, state: GameState, content: GameContent): ChoiceView {
  const base = {
    id: choice.id,
    text: fillText(choice.text, state, content),
    labels: conditionLabels(choice.when, state, content),
    hours: choice.hours ?? 0,
  };
  if (!('test' in choice)) return base;
  const { character, bonus } = bestAt(state, content, choice.test.skill);
  return {
    ...base,
    test: {
      who: character.givenName,
      skill: SKILL_INFO[choice.test.skill].name,
      chance: chanceOfSuccess(bonus, choice.test.difficulty),
    },
  };
}

/** How a scene begins: which member of the party leads it, and whom it is with. */
export interface Opening {
  /** The main player if left out. */
  readonly by?: string | undefined;
  readonly with?: Partner | undefined;
}

/** Starts a scene at its first passage. Throws if whoever leads it is not in the party. */
export function startScene(turn: Turn, sceneId: string, opening: Opening = {}): void {
  const { state, content } = turn;
  const scene = content.scenes[sceneId];
  if (!scene) throw new Error(`Unknown scene "${sceneId}".`);
  const speaker = memberOf(state, opening.by);
  // Asked before the scene is noted, so that "heard" tells a first meeting from a second.
  const start = scene.starts?.find((s) => allHold(s.when, state, content, speaker));
  const own = scene.with === undefined ? null : { kind: 'person' as const, id: scene.with };
  state.scene = {
    sceneId,
    passageId: start?.passage ?? scene.start,
    speakerId: speaker.id,
    with: opening.with ?? own,
    after: null,
  };
  state.sceneHistory[sceneId] = state.hour;
  enterPassage(turn);
}

/** Applies the effects of the passage just reached. */
function enterPassage(turn: Turn): void {
  applyEffects(turn, currentPassage(turn.state, turn.content)?.effects);
}

/** Makes a choice in the current passage. Throws if it is not offered. */
export function choose(turn: Turn, choiceId: string): void {
  const { state, content } = turn;
  const passage = currentPassage(state, content);
  if (!passage || !state.scene) throw new Error('No scene is being read.');
  const choice = passage.choices.find((c) => c.id === choiceId);
  if (!choice || !isOffered(choice, state, content)) {
    throw new Error(`The current passage offers no choice "${choiceId}".`);
  }

  // The test uses the state the player saw, before time passes.
  const next = outcome(turn, choice);
  if (choice.once) {
    const { sceneId, passageId, speakerId } = state.scene;
    state.said[saidKey(sceneId, passageId, choiceId)] = { by: speakerId, hour: state.hour };
  }
  if (choice.hours !== undefined) passTime(turn, choice.hours);
  applyEffects(turn, choice.effects);
  if ('fight' in choice) {
    callGuards(turn, choice.fight);
    state.scene.after = { won: choice.won, otherwise: choice.otherwise ?? null };
    // They were beaten before: then there is nobody left to win against.
    if (state.call === null) goOnAfterFight(turn, true);
    return;
  }
  if (next === undefined) {
    state.scene = null;
  } else {
    state.scene = { ...state.scene, passageId: next };
    enterPassage(turn);
  }
}

/** Goes on with the scene that led to a fight, now that it is over. */
export function goOnAfterFight(turn: Turn, won: boolean): void {
  const { scene } = turn.state;
  if (!scene?.after) return;
  const next = won ? scene.after.won : scene.after.otherwise;
  turn.state.scene = next === null ? null : { ...scene, passageId: next, after: null };
  if (next !== null) enterPassage(turn);
}

/** Decides where a choice leads: a passage ID, or undefined to leave the scene. */
function outcome(turn: Turn, choice: Choice): string | undefined {
  if ('goto' in choice) return choice.goto;
  if ('random' in choice) return turn.dice.weighted(choice.random, (o) => o.weight).passage;
  if ('end' in choice || 'fight' in choice) return undefined;

  const { skill, difficulty, success, failure } = choice.test;
  const { character, bonus } = bestAt(turn.state, turn.content, skill);
  const won = rollTest(turn.dice, bonus, difficulty);
  // Failure teaches more than success.
  if (practise(character, skill, won ? 1 : 2)) {
    const { name } = SKILL_INFO[skill];
    notice(turn, `${character.givenName}'s ${name} is now ${character.skills[skill].rank}.`);
  }
  return won ? success : failure;
}

/**
 * Picks a scene for a moment, from those whose conditions hold and that have
 * not happened too recently. Returns undefined if none fits. `except` lists
 * scenes that are already waiting somewhere.
 */
export function pickScene(
  turn: Turn,
  moment: Moment,
  except: readonly string[] = [],
): string | undefined {
  const { state, content } = turn;
  const fitting = Object.values(content.scenes).filter((scene) => {
    const { event } = scene;
    if (event?.on !== moment || except.includes(scene.id)) return false;
    const last = state.sceneHistory[scene.id];
    if (last !== undefined) {
      const wait = (event.cooldownDays ?? DEFAULT_COOLDOWN_DAYS) * DAY;
      if (event.once || state.hour - last < wait) return false;
    }
    return allHold(event.when, state, content);
  });
  if (fitting.length === 0) return undefined;
  return turn.dice.weighted(fitting, (scene) => scene.event?.weight ?? 0).id;
}
