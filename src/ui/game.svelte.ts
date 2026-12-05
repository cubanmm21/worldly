/**
 * The UI's game session: which screen is showing, the list of characters,
 * and the game being played. Screens read it and call its methods.
 *
 * It holds no game rules. A choice goes to core's reducer, which decides what
 * happens; this file only stores the result and autosaves it. Saves are
 * written one at a time, in order, so a slow write can never overwrite a
 * newer one.
 *
 * Depends on: core (state, reducer, scene, save), content/scenes.ts (the
 * scene library is passed in), platform/saveStore.ts (the store is passed
 * in), seed.ts, and Svelte 5 runes ($state).
 */
import { applyAction } from '../core/reducer';
import { currentPassage, type Passage, type Scene, type SceneLibrary } from '../core/scene';
import { parseSave, serializeSave } from '../core/save';
import { createGame, type GameState } from '../core/state';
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
      /** Where the character is, e.g. the scene title. */
      readonly place: string;
      readonly turn: number;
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
  readonly scenes: SceneLibrary;
  /** The scene every new game begins in. */
  readonly startScene: Scene;
  /** Random source for seeds and save IDs. Defaults to the Web Crypto API. */
  readonly random?: RandomInts;
}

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
  /** A message to show the player when something went wrong, if any. */
  problem = $state<string | undefined>(undefined);

  readonly #store: SaveStore;
  readonly #scenes: SceneLibrary;
  readonly #startScene: Scene;
  readonly #random: RandomInts;
  /** The save ID of the game being played. */
  #saveId: string | undefined;
  /** The latest queued save write; each write waits for the one before. */
  #writes: Promise<void> = Promise.resolve();

  constructor(options: SessionOptions) {
    this.#store = options.store;
    this.#scenes = options.scenes;
    this.#startScene = options.startScene;
    this.#random = options.random ?? cryptoRandom;
  }

  /** The scene the current game is in. */
  get scene(): Scene | undefined {
    return this.game ? this.#scenes[this.game.sceneId] : undefined;
  }

  /** The passage the current game is at. */
  get passage(): Passage | undefined {
    return this.game ? currentPassage(this.game, this.#scenes) : undefined;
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
   * Starts a new game and saves it. A blank seed picks a random one. Returns
   * false, with `problem` set, if the game could not be started.
   */
  async startNewGame(characterName: string, seed: string): Promise<boolean> {
    this.problem = undefined;
    let game: GameState;
    try {
      game = createGame({
        seed: seed.trim() === '' ? randomSeed(this.#random) : seed.trim(),
        characterName,
        startScene: this.#startScene,
      });
    } catch (error) {
      this.problem = describeError(error);
      return false;
    }
    this.#saveId = newSaveId(game.characterName, this.#random);
    this.game = game;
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
    this.game = loaded.game;
    this.screen = 'playing';
  }

  /** Makes a choice in the current passage, then autosaves. */
  choose(choiceId: string): void {
    if (!this.game) return;
    try {
      this.game = applyAction(this.game, { type: 'choose', choiceId }, this.#scenes);
    } catch (error) {
      this.problem = describeError(error);
      return;
    }
    this.#queueSave();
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
    const parsed = parseSave(text);
    if (!parsed.ok) {
      return { ok: false, problem: parsed.error.message };
    }
    if (!currentPassage(parsed.state, this.#scenes)) {
      return {
        ok: false,
        problem: 'This save is at a part of the story that does not exist in this version.',
      };
    }
    return { ok: true, game: parsed.state };
  }

  /** Describes a save for the character list. */
  async #describe(saveId: string): Promise<CharacterEntry> {
    const loaded = await this.#load(saveId);
    if (!loaded.ok) {
      return { saveId, ok: false, problem: loaded.problem };
    }
    const { characterName, sceneId, turn } = loaded.game;
    const place = this.#scenes[sceneId]?.title ?? sceneId;
    return { saveId, ok: true, name: characterName, place, turn };
  }
}

/** A readable message for an unknown error. */
function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
