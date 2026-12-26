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
 * worldgen.ts, encounters.ts, fog.ts, land.ts, remarks.ts, walking.ts, scene.ts and
 * turn.ts (to begin the first scene).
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
import { clearFog, exploredSchema, unexplored } from './fog';
import { idSchema } from './ids';
import { landOf } from './land';
import { noRemarks, remarksStateSchema } from './remarks';
import { seedRng } from './rng';
import { startScene } from './scene';
import { z } from './schema';
import { MAX_NOTICES, playTurn } from './turn';
import { moveTo } from './walking';
import { worldSchema, type World } from './world';
import { generateWorld } from './worldgen';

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

/** The scene every new game begins in. */
export const STARTING_SCENE_ID = 'crossroads';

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
    scene: z
      .strictObject({ sceneId: idSchema, passageId: idSchema })
      .nullable()
      .describe('The scene being read, if any.'),
    sceneHistory: z
      .record(idSchema, hour)
      .describe('The hour each scene last began, so scenes do not repeat too soon.'),
    flags: z
      .record(idSchema, hour)
      .describe('What scenes remember: each flag, with the hour it was set.'),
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
  /** Who the player will be. */
  readonly character: Omit<CharacterChoices, 'id'>;
}

/**
 * Creates a new game. Throws a RangeError, with a message for the player, if
 * the seed is too long, the name is empty or too long, or the character
 * breaks a rule.
 */
export function createGame({ seed, character }: NewGameOptions, content: GameContent): GameState {
  if (seed.length > MAX_SEED_LENGTH) {
    throw new RangeError(`Seeds may be at most ${MAX_SEED_LENGTH} characters long.`);
  }
  const player = createCharacter(content, { ...character, id: PLAYER_ID });
  const world = generateWorld(seed, Object.values(content.cultures));
  const state: GameState = {
    saveFormatVersion: SAVE_FORMAT_VERSION,
    seed,
    rng: seedRng(seed),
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
    visited: [],
    journey: null,
    scene: null,
    sceneHistory: {},
    flags: {},
    remarks: noRemarks(),
    notices: [],
  };
  // Of the whole world, the hero knows the first town and the land around it.
  const land = landOf(state);
  const home = land.towns.find((t) => t.settlement.id === world.startId);
  if (home) clearFog(state.explored, home.x, home.z, home.radius * KNOWN_HOME);
  return playTurn(state, content, (turn) => {
    moveTo(turn, state.position.x, state.position.z);
    startScene(turn, STARTING_SCENE_ID);
  });
}

/** Where the story begins: on the road, within sight of the first village. */
function startingSpot(seed: string, world: World): { x: number; z: number } {
  const land = landOf({ seed, world });
  const home = land.towns.find((t) => t.settlement.id === world.startId);
  const road = land.roads.find((r) => r.from === world.startId || r.to === world.startId);
  if (!home || !road) throw new Error('The first village is missing its road.');
  const points = road.from === world.startId ? road.points : [...road.points].reverse();
  const spot = points.find(
    (p) => (p.x - home.x) ** 2 + (p.z - home.z) ** 2 > (home.radius + 25) ** 2,
  );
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
  for (const c of Object.values(state.characters)) {
    if (!Object.hasOwn(content.classes, c.classId)) return `the class "${c.classId}"`;
    if (!Object.hasOwn(content.cultures, c.cultureId)) return `the culture "${c.cultureId}"`;
    if (!Object.hasOwn(content.races, c.raceId)) return `the race "${c.raceId}"`;
    if (!Object.hasOwn(content.backgrounds, c.backgroundId)) return 'a background';
    if (c.traits.some((t) => !Object.hasOwn(content.traits, t))) return 'a trait';
  }
  if (state.encounters.some((e) => !Object.hasOwn(content.scenes, e.sceneId))) {
    return 'a part of the story';
  }
  if (state.scene) {
    const scene = Object.hasOwn(content.scenes, state.scene.sceneId)
      ? content.scenes[state.scene.sceneId]
      : undefined;
    if (!scene || !Object.hasOwn(scene.passages, state.scene.passageId)) {
      return 'a part of the story';
    }
  }
  return undefined;
}
