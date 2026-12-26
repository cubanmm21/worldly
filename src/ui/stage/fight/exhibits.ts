/**
 * Enemies for the model gallery (gallery.html), for development only:
 * - ?show=foe: every enemy of foes.json side by side.
 * - &foe=wolf&deed=strike&at=0.3&seed=2: one, frozen that many seconds into a
 *   deed. Without `at` it repeats. &variant=, &from= (degrees), &force=.
 * - &strip=0.1,0.3,0.5: several moments of the deed side by side.
 * - &seeds=6: as many of the same kind, each with a seed of its own.
 * - &speed=, &face= (degrees), &gap= (metres between them), &far=1 (as drawn far away).
 *
 * Depends on: three.js, foes.json, core/fight/foes.ts, foe.ts, work.ts.
 */
import { Group } from 'three';
import data from '../../../content/data/foes.json';
import { foeSchema, type Foe } from '../../../core/fight/foes';
import type { Look } from '../look';
import { finishNow } from '../work';
import { DEEDS } from './actor';
import { raiseFoe, type FoeActor } from './foe';

/** How long each settles before its deed, in seconds. */
const SETTLES = 1.5;
const FRAME = 1 / 60;

/** Enemies, chosen by the address. */
export function showFoes(look: Look): Promise<{ group: Group; update: (seconds: number) => void }> {
  const query = new URLSearchParams(location.search);
  const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
  const foes = data.foes.map((entry) => foeSchema.parse(entry));
  const kinds = query.has('foe')
    ? foes.filter(({ id }) => query.get('foe')?.split(',').includes(id))
    : foes;
  const deed = DEEDS.find((name) => name === query.get('deed')) ?? 'ready';
  const at = query.get('strip')?.split(',').map(Number) ?? [
    query.has('at') ? number('at', 0) : null,
  ];
  const seed = query.get('seed') ?? '1';
  const seeds = query.has('seeds')
    ? Array.from({ length: number('seeds', 1) }, (_, i) => String(Number(seed) + i))
    : [seed];
  const options = {
    variant: number('variant', 0),
    from: (number('from', 0) * Math.PI) / 180,
    force: number('force', 0.7),
  };
  const group = new Group();
  const shown: { actor: FoeActor; moment: number | null; lasts: number; age: number }[] = [];
  const gap = number('gap', 1.4);
  const many = kinds.length * seeds.length * at.length;
  const make = (foe: Foe, self: string, moment: number | null): void => {
    const actor = finishNow(raiseFoe(foe, `${foe.id}-${self}`, self, look));
    actor.coarse = number('far', 0) > 0;
    // Before anything else, so that feet are where the body is.
    actor.group.position.x = (shown.length - (many - 1) / 2) * gap;
    actor.group.rotation.y = (number('face', 0) * Math.PI) / 180;
    const moving = deed === 'walk' || deed === 'run' || deed === 'charge';
    actor.speed = number('speed', deed === 'walk' ? 1.2 : moving ? 5 : 0);
    if (deed === 'rise') actor.do('prone');
    for (let t = 0; t < SETTLES; t += FRAME) actor.update(FRAME);
    const { lasts } = actor.do(deed, options);
    for (let t = 0; moment !== null && t < moment - 1e-6; t += FRAME) actor.update(FRAME);
    group.add(actor.group);
    shown.push({ actor, moment, lasts, age: 0 });
  };
  for (const foe of kinds)
    for (const self of seeds) for (const moment of at) make(foe, self, moment);
  return Promise.resolve({
    group,
    update: (seconds) => {
      for (const one of shown) {
        if (one.moment !== null) continue;
        one.actor.update(seconds);
        one.age += seconds;
        if (one.lasts > 0 && one.age > one.lasts + 0.6) {
          one.actor.do(deed, options);
          one.age = 0;
        }
      }
    },
  });
}
