/**
 * The game state: one plain, serializable object holding everything about a
 * game in progress. Saving a game writes this object; loading reads it back
 * after checking it (save.ts).
 *
 * `gameStateSchema` is the single definition: the `GameState` type comes from
 * it. Each system defines the schema of its own part. When the shape changes
 * after a release, `SAVE_FORMAT_VERSION` goes up (see docs/design/saves.md).
 *
 * Depends on: schema.ts (Zod), ids.ts, rng.ts, character.ts, world.ts,
 * encounters.ts, fog.ts, land.ts, remarks.ts, sites.ts, walking.ts,
 * scene.ts, text.ts, and turn.ts (to begin the game).
 */
import {
  createCharacter,
  characterSchema,
  lookup,
  PLAYER_ID,
  type CharacterChoices,
} from './character';
import type { GameContent } from './content';
import { encountersSchema } from './encounters';
import { bandsSchema, isGuards } from './bands';
import { brokenFightReference } from './fight';
import { gameFightSchema } from './fights';
import { clearFog, exploredSchema, unexplored } from './fog';
import { idSchema, nameSchema } from './ids';
import { landOf, outwardFrom, roadInto, worldFor } from './land';
import { noRemarks, remarksStateSchema } from './remarks';
import { devicesStateSchema, puzzlesStateSchema } from './deviceLog';
import { usedSchema } from './points';
import { questLogSchema } from './questLog';
import { packSchema } from './gear';
import { guardsStateSchema } from './guardLog';
import { guardOf } from './guards';
import { keptSchema } from './keepsakes';
import { PLACE_STATES } from './places';
import { seedRng } from './rng';
import { saidSchema } from './said';
import { sceneStateSchema } from './scene';
import { z } from './schema';
import { foundSchema } from './sites';
import { settleStory } from './story';
import { fillText } from './text';
import { MAX_NOTICES, notice, playTurn } from './turn';
import { moveTo } from './walking';
import { worldSchema, type World } from './world';

/**
 * Version of the saved-game format. A counter that goes up by one whenever
 * the shape of `GameState` changes after a release. It is separate from the
 * game's release version (see CHANGELOG.md, "Versioning").
 */
export const SAVE_FORMAT_VERSION = 2;

/**
 * The longest seed text allowed, in characters. Seeds are meant to be short
 * and shareable; the limit also keeps save files from holding huge strings.
 */
export const MAX_SEED_LENGTH = 100;

/** How far around the first town the hero knows the land, in times its radius. */
const KNOWN_HOME = 2;

/**
 * How far out on the road into the first village the story begins, in metres:
 * a little way north of Stowbridge, behind the soldiers' column.
 */
const WAY_HOME = 331;

/** What every hero sets out with. */
const STARTING_SUPPLIES = { bandages: 2, draughts: 1 };

/** An unsigned 32-bit integer, the unit of RNG state. */
const uint32 = z.int().min(0).max(0xffff_ffff);
const hour = z.int().min(0);

/**
 * Schema for a game state in the current save format. Unknown fields are
 * rejected, so a save cannot smuggle in data the game does not expect.
 */
export const gameStateSchema = z
  .strictObject({
    saveFormatVersion: z
      .literal(SAVE_FORMAT_VERSION)
      .describe('Version of the save format. Goes up when the shape of the game state changes.'),
    seed: z.string().max(MAX_SEED_LENGTH).describe('The seed text the world was generated from.'),
    luck: z
      .string()
      .max(MAX_SEED_LENGTH)
      .optional()
      .describe('The seed text of the dice. That of the world if left out.'),
    rng: z
      .tuple([uint32, uint32, uint32, uint32])
      .readonly()
      .describe('State of the seeded random number generator (sfc32).'),
    hour: hour.describe('Hours since the game began. See time.ts for the clock.'),
    minute: z.number().min(0).lt(60).describe('Minutes into the hour.'),
    world: worldSchema,
    characters: z.record(idSchema, characterSchema).describe('Everyone the game keeps track of.'),
    party: z.array(idSchema).min(1).max(8).describe('Who travels together, the player first.'),
    silver: z.int().min(0).describe('The money the party carries.'),
    position: z
      .strictObject({ x: z.number(), z: z.number() })
      .describe('Where the party stands, in metres from the north-west corner of the world.'),
    placeId: idSchema.describe('The settlement the party is in, or last left.'),
    inTown: z.boolean().describe('Whether the party is in that settlement now.'),
    explored: exploredSchema,
    lastSeen: z
      .record(idSchema, hour)
      .describe('The hour the player last saw each settlement. The world goes on without them.'),
    wandered: z
      .number()
      .min(0)
      .describe('Metres walked in the wild since something last could have turned up.'),
    encounters: encountersSchema.describe('Scenes waiting nearby for the player to walk up to.'),
    bands: bandsSchema.default([]).describe('Groups of enemies nearby.'),
    fight: gameFightSchema.nullable().default(null).describe('The fight under way, if any.'),
    supplies: z
      .strictObject({ bandages: z.int().min(0).max(99), draughts: z.int().min(0).max(99) })
      .default(STARTING_SUPPLIES)
      .describe('What the party can use in a fight.'),
    fallen: z
      .strictObject({ hour, to: nameSchema })
      .nullable()
      .default(null)
      .describe('When and to whom the hero fell. Nothing can be done in a game that is over.'),
    visited: z.array(idSchema).max(2000).describe('Settlements the player has been to.'),
    journey: z
      .strictObject({
        to: idSchema,
        hoursTotal: z.int().min(1),
        hoursDone: hour,
        sea: z.boolean(),
      })
      .nullable()
      .describe('The journey under way, if any. It began at placeId.'),
    scene: sceneStateSchema.nullable().describe('The scene being read, if any.'),
    sceneHistory: z
      .record(idSchema, hour)
      .describe('The hour each scene last began, so scenes do not repeat too soon.'),
    flags: z
      .record(idSchema, hour)
      .describe('What scenes remember: each flag, with the hour it was set.'),
    said: saidSchema
      .default({})
      .describe('Choices that can be made only once and were, with who made them.'),
    used: usedSchema.default({}).describe('Points that were used, with who did so first.'),
    devices: devicesStateSchema
      .default({})
      .describe('What became of chests, doors, traps, and other devices that were touched.'),
    puzzles: puzzlesStateSchema.default({}).describe('How far the puzzles have got.'),
    quests: questLogSchema.default({}).describe('Every quest that was begun.'),
    followed: idSchema
      .nullable()
      .default(null)
      .describe('The quest whose marks are shown, if any.'),
    guards: guardsStateSchema
      .default({})
      .describe('What became of the guards of places that were met.'),
    call: idSchema
      .nullable()
      .default(null)
      .describe('The band that a scene has attack. The fight begins at once.'),
    battle: z
      .strictObject({ id: idSchema, way: idSchema, site: idSchema })
      .nullable()
      .default(null)
      .describe('The battle that the story has called for. It begins at once, at this site.'),
    chapter: idSchema.nullable().default(null).describe('The chapter the story is in.'),
    cues: z.record(idSchema, hour).default({}).describe('The cues that have happened, and when.'),
    places: z
      .record(idSchema, z.enum(PLACE_STATES))
      .default({})
      .describe('Settlements (by layout) and sites that the story has changed.'),
    companions: z
      .record(
        idSchema,
        z.strictObject({ joined: hour, left: hour.nullable(), died: hour.nullable() }),
      )
      .default({})
      .describe('The companions who ever joined, and when they did, last left, or died.'),
    pack: packSchema.default({}).describe('Gear that nobody wears.'),
    counters: z.record(idSchema, z.int().min(0)).default({}).describe('What the story counts.'),
    evidence: keptSchema.default({}).describe('What is in the ledger, with who put it there.'),
    papers: keptSchema.default({}).describe('The papers that were read, with who did so first.'),
    reading: idSchema.nullable().default(null).describe('The paper that is open, if any.'),
    film: z
      .array(
        z.strictObject({
          words: z.string().max(400),
          title: z.string().max(200).optional(),
          x: z.number().optional(),
          z: z.number().optional(),
          view: z
            .strictObject({
              x: z.number(),
              z: z.number(),
              high: z.number().min(0).max(80),
              aim: z.number().min(-20).max(80),
              lens: z.number().min(5).max(60),
              drift: z.number().min(-3).max(3),
            })
            .optional()
            .describe('Where the camera stands meanwhile, if the story says so.'),
          stays: z.number().min(1).max(30).optional(),
          shows: idSchema.optional(),
        }),
      )
      .max(16)
      .default([])
      .describe('What is still to be shown between the black bars, the next first.'),
    ending: z.boolean().default(false).describe('Whether the end of the Prologue is being shown.'),
    // Saves from before there were sites begin with none found.
    found: foundSchema.default({}),
    // Saves from before there were remarks begin with none said.
    remarks: remarksStateSchema.default(noRemarks),
    notices: z
      .array(z.string().max(500))
      .max(MAX_NOTICES)
      .describe('What the last action changed, in words, shown below the text.'),
  })
  .describe('A Worldly save file: the complete state of one game.');

/** Everything about one game in progress. */
export type GameState = z.infer<typeof gameStateSchema>;

/** What a new game needs. */
export interface NewGameOptions {
  /** The world seed. The same seed always gives the same world. */
  readonly seed: string;
  /**
   * A seed for the dice alone, so that two games in the same world go
   * differently. The world's own if left out.
   */
  readonly luck?: string;
  /** Who the player will be. */
  readonly character: Omit<CharacterChoices, 'id'>;
}

/**
 * Creates a new game. Throws a RangeError, with a message for the player, if
 * the seed is too long, the name is empty or too long, or the character
 * breaks a rule.
 */
export function createGame(
  { seed, luck, character }: NewGameOptions,
  content: GameContent,
): GameState {
  if (Math.max(seed.length, luck?.length ?? 0) > MAX_SEED_LENGTH) {
    throw new RangeError(`Seeds may be at most ${MAX_SEED_LENGTH} characters long.`);
  }
  const player = createCharacter(content, { ...character, id: PLAYER_ID });
  const world = worldFor(seed, content);
  const state: GameState = {
    saveFormatVersion: SAVE_FORMAT_VERSION,
    seed,
    ...(luck !== undefined && { luck }),
    rng: seedRng(luck ?? seed),
    hour: 0,
    minute: 0,
    world,
    characters: { [PLAYER_ID]: player },
    party: [PLAYER_ID],
    silver: lookup(content.backgrounds, character.backgroundId, 'background').silver,
    position: startingSpot(seed, world),
    placeId: world.startId,
    inTown: false,
    explored: unexplored(),
    lastSeen: {},
    wandered: 0,
    encounters: [],
    bands: [],
    fight: null,
    supplies: { ...STARTING_SUPPLIES },
    fallen: null,
    visited: [],
    journey: null,
    scene: null,
    sceneHistory: {},
    flags: {},
    said: {},
    used: {},
    devices: {},
    puzzles: {},
    quests: {},
    followed: null,
    guards: {},
    call: null,
    battle: null,
    chapter: null,
    cues: {},
    places: {},
    companions: {},
    pack: {},
    counters: {},
    evidence: {},
    papers: {},
    reading: null,
    film: [],
    ending: false,
    found: {},
    remarks: noRemarks(),
    notices: [],
  };
  // Of the whole world, the hero knows the first town and the land around it.
  const land = landOf(state);
  const home = land.towns.find((t) => t.settlement.id === world.startId);
  if (home) clearFog(state.explored, home.x, home.z, home.radius * KNOWN_HOME);
  return playTurn(state, content, (turn) => {
    moveTo(turn, state.position.x, state.position.z);
    const { errand } = lookup(content.backgrounds, character.backgroundId, 'background');
    notice(turn, fillText(errand, turn.state, content));
    settleStory(turn);
  });
}

/** The seed text of a game's dice, for whatever draws from dice of its own. */
export const luckOf = ({ luck, seed }: Pick<GameState, 'luck' | 'seed'>): string => luck ?? seed;

/** Where the story begins: on the road home from the lodge in the next town. */
function startingSpot(seed: string, world: World): { x: number; z: number } {
  return roadIn(seed, world, WAY_HOME);
}

/**
 * The spot on the road into the first village that is some metres from its
 * middle, or the last one before the road comes to another settlement.
 */
function roadIn(seed: string, world: World, out: number): { x: number; z: number } {
  const land = landOf({ seed, world });
  const home = land.towns.find((t) => t.settlement.id === world.startId);
  if (!home) throw new Error('The first village is missing.');
  const points = outwardFrom(roadInto(land, world.startId), world.startId);
  const next = points.findIndex(({ x, z }) => {
    const town = land.townAt(x, z);
    return town !== undefined && town !== home;
  });
  const way = next > 0 ? points.slice(0, next) : points;
  const spot = way.find((p) => (p.x - home.x) ** 2 + (p.z - home.z) ** 2 >= out ** 2) ?? way.at(-1);
  return spot ? { x: spot.x, z: spot.z } : { x: home.x, z: home.z };
}

/**
 * The first thing in a loaded state that this version of the game does not
 * have, such as a scene that was removed, or undefined if all is well. The
 * schema checks shapes; this checks that IDs lead somewhere.
 */
export function brokenReference(state: GameState, content: GameContent): string | undefined {
  const { world } = state;
  const places = new Set(world.settlements.map((s) => s.id));
  const regions = new Set(world.regions.map((r) => r.id));
  const countries = new Set(world.countries.map((c) => c.id));

  if (state.party[0] !== PLAYER_ID) return 'the player';
  if (state.party.some((id) => !Object.hasOwn(state.characters, id))) return 'a party member';
  const ids = [
    state.placeId,
    ...state.visited,
    ...(state.journey ? [state.journey.to] : []),
    ...Object.keys(state.lastSeen),
  ];
  if (ids.some((id) => !places.has(id))) return 'a settlement';
  if (world.settlements.some((s) => !regions.has(s.regionId))) return 'a region';
  if (world.regions.some((r) => !countries.has(r.countryId))) return 'a country';
  if (!countries.has(world.realmId)) return 'the Realm';
  if (world.roads.some((r) => !places.has(r.from) || !places.has(r.to))) return 'a road';
  if (world.countries.some((c) => !Object.hasOwn(content.cultures, c.cultureId))) {
    return 'a culture';
  }
  for (const band of state.bands) {
    // Guards who no longer exist are taken out below, as scenes are.
    if (isGuards(band)) continue;
    if (!Object.hasOwn(content.bands, band.kindId)) return `the band "${band.kindId}"`;
    if (band.foes.some((f) => !Object.hasOwn(content.foes, f.foeId))) return 'an enemy';
  }
  if (state.fight) {
    const broken = brokenFightReference(state.fight.fight, content);
    if (broken !== undefined) return broken;
  }
  for (const c of Object.values(state.characters)) {
    if (!Object.hasOwn(content.classes, c.classId)) return `the class "${c.classId}"`;
    if (!Object.hasOwn(content.cultures, c.cultureId)) return `the culture "${c.cultureId}"`;
    if (!Object.hasOwn(content.races, c.raceId)) return `the race "${c.raceId}"`;
    if (!Object.hasOwn(content.backgrounds, c.backgroundId)) return 'a background';
    if (c.injuries.some((i) => !Object.hasOwn(content.injuries, i.id))) return 'an injury';
    if (c.traits.some((t) => !Object.hasOwn(content.traits, t))) return 'a trait';
  }
  return undefined;
}

/**
 * A loaded state without the scenes and quests this version of the game no longer
 * has. They come and go between versions, and losing one must not cost a campaign.
 */
export function withoutLostScenes(state: GameState, content: GameContent): GameState {
  const known = (id: string) => Object.hasOwn(content.scenes, id);
  const { scene } = state;
  // A quest whose stage is gone cannot go on, nor can one that is gone itself.
  const quests = Object.fromEntries(
    Object.entries(state.quests).filter(
      ([id, { stage }]) =>
        Object.hasOwn(content.quests, id) && content.quests[id]?.stages.some((s) => s.id === stage),
    ),
  );
  const { followed, call, battle, chapter, reading } = state;
  const bands = state.bands.filter(
    (b) =>
      !isGuards(b) ||
      (guardOf(content, b) && b.foes.every((f) => Object.hasOwn(content.foes, f.foeId))),
  );
  const passages = scene && known(scene.sceneId) ? content.scenes[scene.sceneId]?.passages : {};
  return {
    ...state,
    scene: scene && Object.hasOwn(passages ?? {}, scene.passageId) ? scene : null,
    encounters: state.encounters.filter((e) => known(e.sceneId)),
    quests,
    bands,
    call: bands.some((b) => b.id === call) ? call : null,
    battle: battle !== null && Object.hasOwn(content.battles, battle.id) ? battle : null,
    chapter: chapter !== null && Object.hasOwn(content.chapters, chapter) ? chapter : null,
    reading: reading !== null && Object.hasOwn(content.papers, reading) ? reading : null,
    followed: followed !== null && Object.hasOwn(quests, followed) ? followed : null,
  };
}
