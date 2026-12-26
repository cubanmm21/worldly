/**
 * The goblins of a camp, up close in the gallery (?show=camp). For developers
 * only: it is not part of the game.
 *
 * - &doing=stir,scold: only these doings, in this order. Usually all of them.
 * - &foe=goblin-pyro: who does them. Usually each has somebody who suits it.
 * - &face=60: turned that many degrees. &at=3: frozen after that many seconds.
 *
 * Depends on: three.js, core (foes, tableaux), camp.ts, foes.json, look.ts.
 */
import type { Group } from 'three';
import data from '../../../content/data/foes.json';
import { foeSchema } from '../../../core/fight/foes';
import { CREATURE_DOINGS, type CreatureDoing, type CreaturePlace } from '../../../core/tableaux';
import type { Look } from '../look';
import { Camp } from './camp';

/** Who does what, unless the address says otherwise. */
const SUITS: Partial<Record<CreatureDoing, string>> = {
  stand: 'skreel',
  haul: 'skreel',
  drum: 'nib-the-drum',
  dangle: 'goblin-archer',
  sleep: 'goblin-archer',
  watch: 'goblin-forker',
  scold: 'goblin-warrior',
};
const FRAME = 1 / 30;
/** Metres between one and the next. */
const GAP = 1.5;

/** Goblins side by side, each at something peaceful. */
export function showCamp(look: Look): Promise<{ group: Group; update: (s: number) => void }> {
  const query = new URLSearchParams(location.search);
  const foes = data.foes.map((entry) => foeSchema.parse(entry));
  const wanted = query.get('doing')?.split(',');
  const doings = wanted
    ? wanted.flatMap((name) => CREATURE_DOINGS.filter((doing) => doing === name))
    : CREATURE_DOINGS;
  const face = (Number(query.get('face') ?? 0) * Math.PI) / 180;
  const places = doings.map((doing, i): CreaturePlace => {
    const x = (i - (doings.length - 1) / 2) * GAP;
    const foe = query.get('foe') ?? SUITS[doing] ?? 'goblin';
    return {
      ...{ x, z: 0, faceX: Math.sin(face), faceZ: Math.cos(face), id: `${doing}-${String(i)}` },
      creature: { foe, doing, place: { site: 'here' }, high: doing === 'dangle' ? 0.3 : 0 },
      by: [],
    };
  });
  const camp = new Camp(look, () => 0, Object.fromEntries(foes.map((f) => [f.id, f])), 100);
  const update = (seconds: number): void => {
    const deadline = performance.now() + 1000;
    camp.update({ seconds, x: 0, z: 0, seenFrom: () => 5, places, isHidden: false, deadline });
  };
  do update(FRAME);
  while (camp.busy);
  const at = query.get('at');
  for (let t = 0; t < Number(at ?? 1); t += FRAME) update(FRAME);
  return Promise.resolve({ group: camp.group, update: at === null ? update : () => undefined });
}
