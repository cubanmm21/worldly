/**
 * The trials: the same few scenes, measured the same way every time, so that
 * a change can be compared with what was before. For development only; the
 * game never loads it. From the browser's console, in a game:
 *
 *   (await import('/src/ui/stage/trials.ts')).runTrials()
 *
 * Every frame is drawn and then waited for, so the times hold the graphics
 * card's work as well, even in a window that is not in front.
 *
 * Depends on: three.js, stage.ts, game.svelte.ts, core (column, land, walking).
 */
import { Vector3 } from 'three';
import { marchOf } from '../../core/column';
import { landOf } from '../../core/land';
import { squareOf } from '../../core/walking';
import type { GameSession } from '../game.svelte';
import type { Stage } from './stage';

/** The most frames drawn before measuring, while everything near is built, and how many after that. */
const MOST_BUILDING = 900;
const SETTLE = 30;
/** Frames measured in each trial. */
const MEASURE = 60;
/** Milliseconds between frames, as the game sees them. */
const FRAME = 1000 / 60;

interface Trial {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly hour: number;
  readonly distance: number;
  /** Metres walked each frame, to measure building the land on the way. */
  readonly pace?: number;
  /** What the story has set, such as a column on the road. */
  readonly flags?: readonly string[];
}

/** One line of results. Times are in milliseconds. */
interface Result {
  readonly trial: string;
  readonly whole: string;
  readonly work: string;
  /** Frames until everything near was built, and the slowest of them. */
  readonly built: string;
  readonly draws: number;
  readonly triangles: string;
  readonly programs: number;
  readonly shapes: number;
  readonly textures: number;
}

/** Runs every trial, and returns the results as a table. */
export function runTrials(only?: string): Result[] {
  const { stage, session } = (
    window as unknown as { worldly: { stage: Stage; session: GameSession } }
  ).worldly;
  const { game } = session;
  if (!game) throw new Error('Start a game first.');
  const land = landOf(game);
  const near = (id: string): { x: number; z: number } => squareOf(game, id);
  const start = near(game.world.startId);
  const cities = land.towns.filter((t) => t.settlement.kind === 'city');
  const city = near((cities[0] ?? land.towns[0])?.settlement.id ?? game.world.startId);
  const woods = land.towns.find(
    (t) => game.world.regions.find((r) => r.id === t.settlement.regionId)?.terrain === 'forest',
  );
  const wood = woods ? { x: woods.x + woods.radius + 90, z: woods.z } : start;
  // The first camp of the first village stands on its road in.
  const camp = land.planOf(game.world.startId).camps[0] ?? start;
  const trials: Trial[] = [
    { name: 'camp, noon', x: camp.x, z: camp.z, hour: 12, distance: 27 },
    { name: 'camp, night', x: camp.x, z: camp.z, hour: 22, distance: 27 },
    {
      name: 'column',
      ...marchOf(game, { from: 300, until: 112 }).way.spot(
        marchOf(game, { from: 285, until: 112 }).starts,
      ),
      hour: 16,
      distance: 27,
      flags: ['column-on-road'],
    },
    { name: 'village, noon', ...start, hour: 12, distance: 27 },
    { name: 'city, noon', ...city, hour: 12, distance: 34 },
    { name: 'city, night', ...city, hour: 23, distance: 34 },
    { name: 'forest', ...wood, hour: 10, distance: 40 },
    { name: 'running', x: wood.x, z: wood.z + 60, hour: 10, distance: 40, pace: 0.1 },
    { name: 'under the clouds', ...start, hour: 12, distance: 75 },
    { name: 'map, near', ...start, hour: 12, distance: 2400 },
    { name: 'map, whole', ...start, hour: 12, distance: 15000 },
  ];
  const gl = stage.gl;
  const pixel = new Uint8Array(4);
  let now = performance.now() + 1e7;
  const results = trials
    .filter((t) => only === undefined || t.name.includes(only))
    .map((trial) => {
      const hour = Math.floor(game.hour / 24) * 24 + 24 + trial.hour - 8;
      const at = (x: number): void => {
        session.game = {
          ...game,
          scene: null,
          notices: [],
          encounters: [],
          hour,
          explored: game.explored.map(() => 0xffffffff),
          position: { x, z: trial.z },
          flags: Object.fromEntries((trial.flags ?? []).map((flag) => [flag, 0])),
        };
      };
      at(trial.x);
      const draw = (): void => {
        now += FRAME;
        stage.draw(now);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      };
      draw();
      stage.rig.jumpTo(new Vector3(trial.x, 0, trial.z));
      stage.rig.goTo(trial.distance, true);
      let building = 0;
      let slowest = 0;
      for (let calm = 0; calm < SETTLE && building < MOST_BUILDING;) {
        const began = performance.now();
        draw();
        slowest = Math.max(slowest, performance.now() - began);
        calm = stage.busy ? 0 : calm + 1;
        building += 1;
      }
      stage.gauge.reset();
      const times: number[] = [];
      for (let i = 0; i < MEASURE; i++) {
        if (trial.pace !== undefined) at(trial.x + i * trial.pace);
        const began = performance.now();
        draw();
        times.push(performance.now() - began);
      }
      times.sort((a, b) => a - b);
      const time = (share: number): string =>
        (times[Math.floor(times.length * share)] ?? 0).toFixed(1);
      const reading = stage.gauge.read();
      return {
        trial: trial.name,
        whole: `${time(0.5)} / ${time(0.95)} / ${time(0.99)}`,
        work: reading.work.map((t) => t.toFixed(1)).join(' / '),
        built: `${building - SETTLE} frames, slowest ${slowest.toFixed(0)}`,
        draws: reading.draws,
        triangles: `${(reading.triangles / 1e6).toFixed(2)}M`,
        programs: reading.programs,
        shapes: reading.geometries,
        textures: reading.textures,
      };
    });
  session.game = game;
  return results;
}
