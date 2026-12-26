/**
 * Tests for dressings: which are there, that they lie inside their site and
 * never block the way, and that the Hollow changes with the story as written.
 *
 * Depends on: vitest, dressing.ts, land.ts, state.ts, townPlan.ts, and the
 * real game data (testFixtures.ts).
 */
import { describe, expect, it } from 'vitest';
import { dressingPlan, dressingSchema, dressingsNow } from './dressing';
import { TEMPLATE_SEED } from './handwork';
import { landOf } from './land';
import { createGame, type GameState } from './state';
import { testCharacter, testContent as content } from './testFixtures';

const game = createGame({ seed: TEMPLATE_SEED, luck: 'a test', character: testCharacter }, content);
const land = landOf(game);
const dressings = Object.values(content.dressings);
/** The game with flags set. */
const after = (...flags: string[]): GameState => ({
  ...game,
  flags: Object.fromEntries(flags.map((flag) => [flag, 0])),
});

describe('dressings', () => {
  it('lie within their site', () => {
    for (const dressing of dressings) {
      const placed = land.sites.all.find((s) => s.site.id === dressing.site);
      expect(placed, dressing.id).toBeDefined();
      const plan = dressingPlan(land, dressing);
      expect(plan?.fixtures.length, dressing.id).toBe(dressing.things.length);
      for (const thing of plan?.fixtures ?? []) {
        const away = Math.sqrt(
          (thing.x - (placed?.x ?? 0)) ** 2 + (thing.z - (placed?.z ?? 0)) ** 2,
        );
        expect(away, `${dressing.id}: ${thing.kind}`).toBeLessThan(placed?.reach ?? 0);
      }
    }
  });

  it('refuse what would block the way', () => {
    const [first] = dressings;
    const things = [{ kind: 'well', at: [0, 0] }];
    expect(dressingSchema.safeParse({ ...first, things }).success).toBe(false);
  });

  it('are absent in a world without their site', () => {
    const elsewhere = landOf(createGame({ seed: 'another', character: testCharacter }, content));
    for (const d of dressings) expect(dressingPlan(elsewhere, d)).toBeUndefined();
  });

  it('change the Hollow once its fight is won, and show how the seven were left', () => {
    const inHollow = (state: GameState): string[] =>
      dressingsNow(state, content).filter((id) => id.startsWith('hollow-'));
    const won = ['a3-assault', 'a3-camp-taken'];
    expect(inHollow(game)).toEqual(['hollow-at-ease', 'hollow-goats']);
    // While they fight, the goats belong to the battle.
    expect(inHollow(after('a3-assault'))).toEqual(['hollow-at-ease']);
    expect(inHollow(after(...won))).toEqual(['hollow-after']);
    for (const [flag, id] of [
      ['a3-squad-buried', 'hollow-graves'],
      ['a3-squad-cairn', 'hollow-cairn'],
      ['a3-squad-covered', 'hollow-cloaks'],
    ] as const) {
      expect(inHollow(after(...won, flag))).toEqual(['hollow-after', id]);
    }
  });
});
