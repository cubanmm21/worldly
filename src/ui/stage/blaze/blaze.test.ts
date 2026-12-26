/**
 * Tests for what the great fire looks like, as far as numbers can say it: its
 * light, the ground it scorches, and what is left of the houses.
 *
 * Depends on: vitest, light.ts, ruins.ts, fire.ts, core/blaze.ts, core/land.ts, gameData.ts.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../../../content/gameData';
import { catchesAt } from '../../../core/blaze';
import { TEMPLATE_SEED } from '../../../core/handwork';
import { landOf } from '../../../core/land';
import { newTestGame } from '../../../core/testFixtures';
import { finishNow } from '../work';
import { FIRE, LIGHT_NET, SCORCH_NET, TAGS } from './fire';
import { FireLight, heatOf, scorchGround, type Source } from './light';
import { buildRuins } from './ruins';

const game = newTestGame(TEMPLATE_SEED);
const plan = landOf(game).planOf(game.world.startId);
const fire = gameData.fires['ashfield']!;
const catches = catchesAt(fire, plan.buildings);
const sources = plan.buildings.flatMap((b): Source[] => {
  const from = catches(b);
  return from === undefined ? [] : [{ x: b.x, z: b.z, size: 1, from, lasts: fire.lasts }];
});

/** A byte of a picture that lies over the village, at a spot. */
function read(
  map: { image: { data: unknown } },
  net: { readonly spots: number; readonly step: number },
  channels: number,
  spot: { readonly x: number; readonly z: number },
): number {
  const cell = (at: number, middle: number): number =>
    Math.floor((at - middle) / net.step + net.spots / 2);
  const at = cell(spot.z, plan.z) * net.spots + cell(spot.x, plan.x);
  return (map.image.data as Uint8Array)[at * channels] ?? 0;
}

describe('the look of the great fire', () => {
  it('flares up, and goes on burning low', () => {
    expect(heatOf(0)).toBe(0);
    expect(heatOf(0.4)).toBe(1);
    expect(heatOf(1)).toBeGreaterThan(0.2);
    expect(heatOf(1)).toBeLessThan(0.7);
  });

  it('lights the village more than the land around it, and nothing before it burns', () => {
    const light = new FireLight(plan, sources);
    const at = (x: number): number =>
      read(FIRE.uFireMap.value, LIGHT_NET, 4, { x: plan.x + x, z: plan.z });
    light.update(0, true);
    expect(at(0)).toBeLessThan(40);
    light.update(0.65, true);
    expect(at(0)).toBeGreaterThan(at(200));
    expect(at(200)).toBeGreaterThan(0);
  });

  it('blackens the ground beside houses, and leaves the far fields', () => {
    finishNow(scorchGround(plan, sources));
    const [house] = sources;
    const much = (x: number, z: number): number =>
      read(FIRE.uScorch.value, SCORCH_NET, 2, { x, z });
    expect(much(house!.x, house!.z)).toBeGreaterThan(180);
    expect(much(plan.x + 270, plan.z + 270)).toBe(0);
  });

  it('leaves something of every house, and numbers of its own for what comes and goes', () => {
    expect(plan.buildings.length).toBeLessThan(TAGS.barrier);
    expect(fire.barriers.length).toBeLessThan(TAGS.after - TAGS.barrier);
    const ruins = finishNow(
      buildRuins(
        plan,
        (b) => catches(b) !== undefined,
        [],
        () => 0,
      ),
    );
    expect(ruins).toBeDefined();
  });
});
