/**
 * A real fight for the gallery, on a flat, made-up field, to try and to judge
 * the controls: gallery.html?show=fight. For development only.
 *
 * Address options: seed, field=varied or clearing, dark=1,
 * party=fighter,ranger (classes), foes=bandit,wolf, rank=6 (of everyone's
 * class), near=2 (enemies begin this many metres from the first of the party),
 * down=1 (the second of the party lies downed), play=10 (so many things have
 * been done by the minds of enemies, for both sides, and on to the player's
 * turn), ending=fled (as if it had ended so), aim=shove, or an ability such as
 * aim=charge, point=foe-1 or point=12,5 (where the pointer is), and press=0 or
 * press=KeyT (a key).
 *
 * Depends on: Svelte, App.svelte (for its page-wide styles), Tryout.svelte,
 * core/fight with its robots and made-up fields for tests.
 */
import { mount, unmount } from 'svelte';
import { Group } from 'three';
import { gameData } from '../../content/gameData';
import {
  act,
  currentFighter,
  decide,
  isPlayed,
  type Fight,
  type FightEvent,
  type Spot,
} from '../../core/fight';
import { ENDINGS } from '../../core/fight/fight';
import {
  clearing,
  EARLY_CLASSES,
  heroFighter,
  meeting,
  varied,
} from '../../core/fight/robots.testing';
import type { Exhibit } from '../stage/gallery';
import type { Aim } from './view';

/** Names for the party, in order. */
const PARTY = ['Ada Marsh', 'Corin Vale', 'Hild Thorne', 'Wat Fenner'];

/** Shows a fight as the address asks for it, and lets it be played. */
export async function showFight(): Promise<Exhibit> {
  const query = new URLSearchParams(location.search);
  const listed = (name: string, usual: string): string[] => (query.get(name) ?? usual).split(',');
  const rank = Number(query.get('rank') ?? 1);
  const field = query.get('field') === 'clearing' ? clearing() : varied();
  const party = listed('party', 'fighter,ranger').map((wanted, i) => {
    const classId = EARLY_CLASSES.find((c) => c === wanted) ?? 'fighter';
    return {
      ...heroFighter(classId, { x: 0, z: 0 }, 1, rank),
      id: i === 0 ? 'player' : `friend-${String(i)}`,
      name: PARTY[i] ?? 'Someone',
      hero: i === 0,
    };
  });
  let { fight, events } = meeting(
    query.get('seed') ?? 'tryout',
    field,
    party,
    listed('foes', 'bandit,bandit,bandit-archer,wolf'),
    query.get('dark') === '1',
  );
  fight = arranged(fight, query);

  const wanted = Number(query.get('play') ?? 0);
  for (let i = 0; !fight.ending; i++) {
    if (i >= wanted && (wanted === 0 || isPlayed(currentFighter(fight)))) break;
    const deciding = decide({ fight, field, content: gameData });
    let step = deciding.next();
    while (!step.done) step = deciding.next();
    const next = act(fight, field, gameData, step.value[0] ?? { type: 'end' });
    fight = next.fight;
    events = [...events, ...next.events];
  }
  const ending = ENDINGS.find((kind) => kind === query.get('ending'));
  if (ending) {
    const last: FightEvent = { type: 'ended', ending: { kind: ending, robbed: false } };
    fight = { ...fight, ending: last.ending };
    events = [...events, last];
  }

  await dressPage(async (target) => {
    const { default: Tryout } = await import('./Tryout.svelte');
    mount(Tryout, {
      target,
      props: {
        begun: { fight, events },
        field,
        content: gameData,
        aimed: aimOf(query.get('aim')),
        pointAt: spotOf(query.get('point')),
      },
    });
  });
  const key = query.get('press');
  if (key !== null) {
    // Once the effects of mounting are over.
    await new Promise((done) => setTimeout(done, 50));
    window.dispatchEvent(new KeyboardEvent('keydown', { key, code: key }));
  }
  return { group: new Group() };
}

/** Moves people about before the fight, as the address asks. */
function arranged(fight: Fight, query: URLSearchParams): Fight {
  const next = structuredClone(fight);
  const first = next.fighters.find((f) => f.side === 'party');
  const near = Number(query.get('near') ?? 0);
  if (first && near > 0) {
    next.fighters
      .filter((f) => f.side === 'foes')
      .forEach((f, i) => {
        f.x = first.x + near + (i % 2) * 0.6;
        f.z = first.z + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 1.3;
      });
  }
  const second = next.fighters.filter((f) => f.side === 'party')[1];
  if (second && query.get('down') === '1') {
    Object.assign(second, { state: 'downed', health: 0, bleedTurns: 2, conditions: [] });
  }
  return next;
}

/** An aim by its name; any other name is an ability. */
function aimOf(name: string | null): Aim {
  switch (name) {
    case null:
    case 'go':
      return { kind: 'go' };
    case 'off-hand':
    case 'shove':
    case 'jump':
    case 'give':
    case 'steady':
    case 'drag':
      return { kind: name };
    default:
      return { kind: 'ability', abilityId: name };
  }
}

/** A spot written as "12,5", or somebody's id. */
function spotOf(text: string | null): Spot | string | undefined {
  if (text === null) return undefined;
  const [x, z] = text.split(',').map(Number);
  return x !== undefined && z !== undefined ? { x, z } : text;
}

/** Puts something on the page in the game's page-wide styles, which hang on the root component. */
async function dressPage(fill: (target: HTMLElement) => Promise<void>): Promise<void> {
  const { default: App } = await import('../App.svelte');
  const target = document.createElement('main');
  const app = mount(App, { target });
  target.className = target.querySelector('main')?.className ?? '';
  await unmount(app);
  document.body.append(target);
  await fill(target);
}
