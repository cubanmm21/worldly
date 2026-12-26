/**
 * Turns the hero back at the edge of the region. Core refuses the step and has
 * the hero say why (core/edge.ts); here they turn around and take a few steps
 * back, during which the keys do nothing. They flinch from a wall of fire in the same way.
 *
 * Depends on: core/edge.ts, core/blaze.ts, core/content.ts and core/state.ts (types), walker.ts.
 */
import { fireInTheWay } from '../../core/blaze';
import type { GameContent } from '../../core/content';
import { edgeInTheWay } from '../../core/edge';
import type { GameState } from '../../core/state';
import type { Steering, Walker } from './walker';

/** How far the hero walks back, in metres. */
const BACK = 4.5;
/** The same before a fire. */
const FLINCH = 1.6;
/** Seconds before the keys count again. */
const HELD = 1.3;
const FLINCHES = 0.55;
const STILL: Steering = { right: 0, up: 0, running: false };

/** Watches the hero's steps for the edge. */
export class EdgeGuard {
  readonly #game: () => GameState;
  readonly #content: GameContent;
  /** Where to go back to, once the step that was refused is over. */
  #back: { readonly x: number; readonly z: number } | undefined;
  #left = 0;
  /** How long the keys will not count this time, in seconds. */
  #holds = HELD;

  constructor(game: () => GameState, content: GameContent) {
    this.#game = game;
    this.#content = content;
  }

  /** Call with every step before core is told of it. Notes one that core will refuse. */
  note(x: number, z: number): void {
    const game = this.#game();
    const { position } = game;
    const burns = fireInTheWay(game, this.#content, position, { x, z });
    if (!burns && !edgeInTheWay(game, this.#content, position, { x, z })) return;
    const [dx, dz] = [x - position.x, z - position.z];
    const share = (burns ? FLINCH : BACK) / Math.max(0.01, Math.hypot(dx, dz));
    this.#back = { x: position.x - dx * share, z: position.z - dz * share };
    this.#holds = burns ? FLINCHES : HELD;
  }

  /** What the player steers, or nothing while the hero turns back. Call it every frame. */
  steer(seconds: number, wanted: Steering, walker: Walker): Steering {
    if (this.#back) {
      walker.placeAt(this.#game().position);
      walker.goTo(this.#back);
      this.#back = undefined;
      this.#left = this.#holds;
    }
    this.#left = Math.max(0, this.#left - seconds);
    return this.#left > 0 ? STILL : wanted;
  }
}
