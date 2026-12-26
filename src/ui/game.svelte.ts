/**
 * The UI's game session: which screen is showing, the list of characters,
 * and the game being played. Screens read it and call its methods.
 *
 * It holds no game rules. An action goes to core's reducer, which decides
 * what happens; this file only stores the result and autosaves it. Saves are
 * written one at a time, in order, so a slow write can never overwrite a
 * newer one.
 *
 * Depends on: core (state, reducer, scene, save), content/gameData.ts (passed
 * in), platform/saveStore.ts (the store is passed in), seed.ts, and Svelte 5
 * runes ($state).
 */
import type { Action } from '../core/actions';
import type { GameContent } from '../core/content';
import { playerOf } from '../core/party';
import { applyAction, modeOf, type Mode } from '../core/reducer';
import { viewPassage, type PassageView } from '../core/scene';
import { parseSave, serializeSave } from '../core/save';
import { TEMPLATE_SEED } from '../core/handwork';
import { createGame, type GameState, type NewGameOptions } from '../core/state';
import { clockAt } from '../core/time';
import { onSolidGround } from '../core/walking';
import { settlementById } from '../core/world';
import type { SaveStore } from '../platform/saveStore';
import { cryptoRandom, newSaveId, randomSeed, type RandomInts } from './seed';

/** The screens of the game. */
export type Screen = 'title' | 'new-game' | 'playing';

/** One saved character, as listed on the title screen. */
export type CharacterEntry =
  | {
      readonly saveId: string;
      readonly ok: true;
      readonly name: string;
      /** The settlement the character is in or near. */
      readonly place: string;
      /** Whether their story is over: it can be read, and not played on. */
      readonly fallen: boolean;
      /** The day of their story, counting from 1. */
      readonly day: number;
    }
  | {
      readonly saveId: string;
      readonly ok: false;
      /** Why the save cannot be played, in words a player can read. */
      readonly problem: string;
    };

/** What a session needs from the outside world. */
export interface SessionOptions {
  readonly store: SaveStore;
  readonly content: GameContent;
  /** Random source for seeds and save IDs. Defaults to the Web Crypto API. */
  readonly random?: RandomInts;
}

/** Actions that happen all the time. They are saved now and then, not every time. */
const CONSTANT: ReadonlySet<Action['type']> = new Set(['walk', 'pass-time', 'remark']);
/** The longest a constant action waits to be saved, in milliseconds. */
const SAVE_EVERY = 60_000;

/** The game session behind the screens. */
export class GameSession {
  /** The screen showing now. */
  screen = $state<Screen>('title');
  /** Saved characters, sorted by save ID. Filled by `refresh`. */
  characters = $state<CharacterEntry[]>([]);
  /** True while the character list is loading. */
  loading = $state(true);
  /** The game being played, if any. Replaced, never changed in place. */
  game = $state.raw<GameState | undefined>(undefined);
  /** True while the opening of a new campaign is told over the map. The world waits for it. */
  opening = $state(false);
  /** The part of the window's height that the words of a dialogue cover, from the bottom, for the camera. */
  covered = 0;
  /** A message to show the player when something went wrong, if any. */
  problem = $state<string | undefined>(undefined);

  /** All game data, for screens that look things up. */
  readonly content: GameContent;

  readonly #store: SaveStore;
  readonly #random: RandomInts;
  /** The save ID of the game being played. */
  #saveId: string | undefined;
  /** When the game was last saved, and whether it has changed since. */
  #savedAt = 0;
  #unsaved = false;
  /** The latest queued save write; each write waits for the one before. */
  #writes: Promise<void> = Promise.resolve();

  constructor(options: SessionOptions) {
    this.#store = options.store;
    this.content = options.content;
    this.#random = options.random ?? cryptoRandom;
  }

  /** What the player is doing in the current game. */
  get mode(): Mode | undefined {
    return this.game ? modeOf(this.game) : undefined;
  }

  /** The passage the player is reading, ready to show. None while a fight it led to goes on. */
  get passage(): PassageView | undefined {
    return this.game && this.mode === 'scene' ? viewPassage(this.game, this.content) : undefined;
  }

  /** Reloads the character list from the save store. */
  async refresh(): Promise<void> {
    this.loading = true;
    try {
      const ids = await this.#store.list();
      this.characters = await Promise.all(ids.map((id) => this.#describe(id)));
    } catch (error) {
      this.problem = `The saved characters could not be read. ${describeError(error)}`;
    } finally {
      this.loading = false;
    }
  }

  /** Shows the new game form. */
  showNewGame(): void {
    this.problem = undefined;
    this.screen = 'new-game';
  }

  /**
   * Starts a new game and saves it, in the template world, where the story
   * plays, or in another. Its dice fall differently each time. The save keeps
   * its seeds for good. Returns false, with `problem` set, if the game could
   * not be started.
   */
  async startNewGame(
    character: NewGameOptions['character'],
    seed = TEMPLATE_SEED,
  ): Promise<boolean> {
    this.problem = undefined;
    let game: GameState;
    try {
      game = createGame({ seed, luck: randomSeed(this.#random), character }, this.content);
    } catch (error) {
      this.problem = describeError(error);
      return false;
    }
    this.#saveId = newSaveId(playerOf(game).name, this.#random);
    this.game = game;
    this.opening = true;
    this.screen = 'playing';
    this.#queueSave();
    await this.#writes;
    return this.problem === undefined;
  }

  /** Loads a saved character and shows the story. */
  async continueGame(saveId: string): Promise<void> {
    this.problem = undefined;
    const loaded = await this.#load(saveId);
    if (!loaded.ok) {
      this.problem = loaded.problem;
      return;
    }
    this.#saveId = saveId;
    this.game = onSolidGround(loaded.game);
    this.opening = false;
    this.screen = 'playing';
  }

  /** Performs an action, then autosaves. */
  act(action: Action): void {
    if (!this.game) return;
    this.problem = undefined;
    try {
      this.game = applyAction(this.game, action, this.content);
    } catch (error) {
      this.problem = describeError(error);
      return;
    }
    this.#unsaved = true;
    // Arriving somewhere is worth saving at once; so is anything the player chose.
    const quiet = CONSTANT.has(action.type) && this.game.notices.length === 0;
    if (!quiet || Date.now() - this.#savedAt > SAVE_EVERY) this.#queueSave();
  }

  /** Saves now, if anything changed since the last save. */
  saveNow(): void {
    if (this.#unsaved) this.#queueSave();
  }

  /** Deletes a character's save for good, then reloads the list. */
  async deleteCharacter(saveId: string): Promise<void> {
    this.problem = undefined;
    try {
      await this.#store.delete(saveId);
    } catch (error) {
      this.problem = `The character could not be deleted. ${describeError(error)}`;
    }
    await this.refresh();
  }

  /** Waits for pending saves, then returns to the title screen. */
  async returnToTitle(): Promise<void> {
    this.saveNow();
    await this.#writes;
    this.game = undefined;
    this.#saveId = undefined;
    this.screen = 'title';
    await this.refresh();
  }

  /** Resolves once every queued save has been written (or has failed). */
  whenSaved(): Promise<void> {
    return this.#writes;
  }

  /** Queues a save of the current game after any writes already queued. */
  #queueSave(): void {
    const saveId = this.#saveId;
    const game = this.game;
    if (saveId === undefined || game === undefined) return;
    this.#savedAt = Date.now();
    this.#unsaved = false;
    const text = serializeSave(game);
    this.#writes = this.#writes.then(async () => {
      try {
        await this.#store.write(saveId, text);
      } catch (error) {
        this.problem = `Your progress could not be saved. ${describeError(error)}`;
      }
    });
  }

  /** Reads and checks a save. */
  async #load(
    saveId: string,
  ): Promise<{ ok: true; game: GameState } | { ok: false; problem: string }> {
    let text: string | null;
    try {
      text = await this.#store.read(saveId);
    } catch (error) {
      return { ok: false, problem: `This save could not be read. ${describeError(error)}` };
    }
    if (text === null) {
      return { ok: false, problem: 'This save no longer exists.' };
    }
    const parsed = parseSave(text, this.content);
    if (!parsed.ok) {
      return { ok: false, problem: parsed.error.message };
    }
    return { ok: true, game: parsed.state };
  }

  /** Describes a save for the character list. */
  async #describe(saveId: string): Promise<CharacterEntry> {
    const loaded = await this.#load(saveId);
    if (!loaded.ok) {
      return { saveId, ok: false, problem: loaded.problem };
    }
    const { game } = loaded;
    return {
      saveId,
      ok: true,
      name: playerOf(game).name,
      place: settlementById(game.world, game.placeId).name,
      day: clockAt(game.hour).day,
      fallen: game.fallen !== null,
    };
  }
}

/** A readable message for an unknown error. */
function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
