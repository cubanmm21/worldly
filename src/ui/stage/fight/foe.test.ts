/**
 * Tests that every enemy in the data has a body within the budget of
 * triangles, does every deed and comes back to being ready, stays out of the
 * ground while it does, and looks the same each time for a seed.
 *
 * Depends on: vitest, three.js, foes.json, core (appearance, fight/foes),
 * actor.ts, beast.ts, foe.ts, outlaw.ts, goblin.ts, animal/wolf.ts.
 */
import { SkinnedMesh, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import data from '../../../content/data/foes.json';
import { OUTFIT_SLOTS } from '../../../core/appearance';
import { foeSchema } from '../../../core/fight/foes';
import { wolfLooks } from '../animal/wolf';
import { PIECES } from '../figure/pieces';
import { createLook } from '../look';
import { finishNow } from '../work';
import { DEEDS, type Deed } from './actor';
import { raiseFoe, type FoeActor } from './foe';
import { outlaw } from './outlaw';

/** The most triangles one enemy may have, seen from nearby and from afar. */
const MOST = { near: 11_000, far: 3500 } as const;
/** Deeds that go on until another is told. */
const KEPT = new Set<Deed>(['ready', 'walk', 'run', 'guard', 'downed', 'dead', 'prone']);
/** How deep a claw or an ear may dip into the ground, in metres: less than shows in grass. */
const DEEPEST = 0.08;
/** The height those depths are meant for, in metres. */
const USUAL = 0.95;
/** The same for one that lies on its back: the bristles there are pressed flat. */
const BRISTLES = 0.26;
const LYING = new Set<Deed>(['prone', 'downed', 'dead', 'fall', 'rise']);
const FRAME = 1 / 30;

const look = createLook();
const foes = data.foes.map((entry) => foeSchema.parse(entry));
const raise = (id: string, seed = 1): FoeActor => {
  const foe = foes.find((one) => one.id === id);
  if (!foe) throw new Error(`No ${id}`);
  return finishNow(raiseFoe(foe, id, seed, look));
};
const run = (actor: FoeActor, seconds: number): void => {
  for (let t = 0; t < seconds; t += FRAME) actor.update(FRAME);
};

/** The lowest and highest point of a body as it now is, by every few of its points. */
function reach(actor: FoeActor): { low: number; high: number } {
  actor.group.updateMatrixWorld(true);
  let [low, high] = [Infinity, -Infinity];
  const at = new Vector3();
  actor.group.traverse((part) => {
    if (!(part instanceof SkinnedMesh)) return;
    part.skeleton.update();
    const points = (part.geometry as BufferGeometry).getAttribute('position').count;
    for (let i = 0; i < points; i += 5) {
      part.getVertexPosition(i, at).applyMatrix4(part.matrixWorld);
      low = Math.min(low, at.y);
      high = Math.max(high, at.y);
    }
  });
  return { low, high };
}

describe.each(foes.map(({ id }) => id))('%s', (id) => {
  const actor = raise(id);

  it('stays within its budget', () => {
    expect(actor.triangles).toBeLessThanOrEqual(MOST.near);
    actor.coarse = true;
    expect(actor.triangles).toBeLessThanOrEqual(MOST.far);
    actor.coarse = false;
  });

  it('knows every deed', () => {
    for (const deed of DEEDS) {
      const { lasts, lands } = actor.do(deed);
      if (KEPT.has(deed)) continue;
      expect(lands, deed).toBeLessThanOrEqual(Math.max(lasts, 0));
      run(actor, 0.1);
    }
  });
});

describe.each(foes.filter(({ kind }) => kind !== 'person').map(({ id }) => id))('%s', (id) => {
  it('stays out of the ground, and on it when at rest', () => {
    const actor = raise(id);
    // Bigger ones sink in as much for their size.
    const size = Math.max(1, (foes.find((f) => f.id === id)?.height ?? 1) / USUAL);
    for (const deed of DEEDS) {
      actor.speed = deed === 'walk' ? 1.2 : deed === 'run' || deed === 'charge' ? 5 : 0;
      actor.do('ready');
      run(actor, 1);
      const { lasts } = actor.do(deed, { from: 1, force: 1 });
      const whole = lasts || 1.2;
      for (let t = 0; t < whole; t += whole / 6) {
        run(actor, whole / 6);
        expect(reach(actor).low, `${deed} at ${t.toFixed(2)}`).toBeGreaterThan(
          (LYING.has(deed) ? -BRISTLES : -DEEPEST) * size,
        );
      }
      if (deed === 'ready' || deed === 'dead' || deed === 'prone') {
        expect(reach(actor).low, deed).toBeLessThan(0.05);
      }
    }
  });

  it('comes back to where it stood after a blow, and lies low when dead', () => {
    const actor = raise(id);
    run(actor, 1);
    const standing = reach(actor).high;
    actor.do('strike');
    run(actor, 3);
    expect(reach(actor).high).toBeCloseTo(standing, 0);
    actor.do('dead');
    run(actor, 1.5);
    expect(reach(actor).high).toBeLessThan(standing * 0.8);
  });
});

describe('looks', () => {
  it('are the same each time for a seed, and differ between seeds', () => {
    expect(wolfLooks(0.8, false, 4)).toEqual(wolfLooks(0.8, false, 4));
    const bandit = foes[0];
    if (!bandit) throw new Error('No enemies');
    expect(outlaw(bandit, 'a')).toEqual(outlaw(bandit, 'a'));
    expect(outlaw(bandit, 'a')).not.toEqual(outlaw(bandit, 'b'));
  });

  it('dress bandits in pieces that exist, and never change what they are armed with', () => {
    for (const foe of foes.filter(({ kind }) => kind === 'person')) {
      for (let seed = 0; seed < 20; seed++) {
        const { outfit } = outlaw(foe, seed);
        for (const slot of OUTFIT_SLOTS) {
          const worn = outfit[slot];
          if (worn) expect(PIECES[slot][worn.piece], `${slot} ${worn.piece}`).toBeDefined();
          const given = foe.outfit?.[slot];
          if (given) expect(worn?.piece).toBe(given.piece);
        }
      }
    }
  });
});
