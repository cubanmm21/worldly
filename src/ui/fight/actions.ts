/**
 * What the one whose turn it is can do, as the entries of the action bar: their
 * names, what they cost, what they do, and why they cannot be done now. The
 * rules themselves are asked through core's `problemWith`; nothing here decides
 * whether something is allowed.
 *
 * Something that needs a target or a spot is possible if it is for at least one
 * of them; otherwise the reason shown is the one for the nearest.
 *
 * To add an action: an entry in `itemsOf`, and an icon with the ID `fight.<id>`.
 *
 * Depends on: tell.ts (counting), view.ts (types), core/fight.
 */
import {
  aimedAt,
  currentFighter,
  DRAUGHT_HEALS,
  jumpLength,
  problemWith,
  weaponOf,
  type Bout,
  type FightAction,
  type Fighter,
  type Spot,
} from '../../core/fight';
import { count } from './tell';
import type { Aim } from './view';

/** How many entries are on the bar itself, one for each of the keys 1 to 9. */
export const KEYS = 9;

/** The eight directions, by name, as unit vectors. North is up on the map. */
export const DIRECTIONS: readonly {
  readonly name: string;
  readonly x: number;
  readonly z: number;
}[] = [
  { name: 'North', x: 0, z: -1 },
  { name: 'North-east', x: Math.SQRT1_2, z: -Math.SQRT1_2 },
  { name: 'East', x: 1, z: 0 },
  { name: 'South-east', x: Math.SQRT1_2, z: Math.SQRT1_2 },
  { name: 'South', x: 0, z: 1 },
  { name: 'South-west', x: -Math.SQRT1_2, z: Math.SQRT1_2 },
  { name: 'West', x: -1, z: 0 },
  { name: 'North-west', x: -Math.SQRT1_2, z: -Math.SQRT1_2 },
];

/** What something costs, besides movement. */
export interface Cost {
  readonly action?: true;
  readonly quick?: true;
  readonly stamina?: number;
}

/** One entry of the action bar. */
export interface ActionItem {
  readonly id: string;
  readonly name: string;
  /** The asset ID of its picture. */
  readonly icon: string;
  /** What it does, for the tooltip. */
  readonly about: string;
  readonly cost: Cost;
  /** Why it cannot be done now, as a sentence; undefined if it can. */
  readonly problem: string | undefined;
  /** What choosing it does: aim for a spot or a target, or act at once. */
  readonly does:
    | { readonly aim: Aim; readonly action?: never }
    | { readonly action: FightAction; readonly aim?: never };
  /** A question to answer before it is done. */
  readonly ask?: { readonly question: string; readonly yes: string; readonly no: string };
}

/** What the hint above a button says. */
export interface Hint {
  readonly title: string;
  readonly about: string;
  readonly cost?: string;
  readonly problem?: string | undefined;
}

/** The entries of the bar: those with a key, and those behind "More". */
export interface Bar {
  readonly main: readonly ActionItem[];
  readonly more: readonly ActionItem[];
}

/** The asset ID of the picture of an action or an ability. */
export function iconOf(id: string): string {
  return `fight.${id}`;
}

/** How far apart two spots are. */
export function metresBetween(a: Spot, b: Spot): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
}

/** A spot some metres from another in a direction. */
export function spotToward(from: Spot, way: Spot, metres: number): Spot {
  return { x: from.x + way.x * metres, z: from.z + way.z * metres };
}

/** Why none of several actions is possible, or undefined if one is. The first is the one meant. */
function problemWithAll(
  bout: Bout,
  actions: Iterable<FightAction>,
  none: string,
): string | undefined {
  let first: string | undefined;
  for (const action of actions) {
    const problem = problemWith(bout, action);
    if (problem === undefined) return undefined;
    first ??= problem;
  }
  return first ?? none;
}

/** What can be done with the nearest thing on the field that is of any use, if there is one. */
function useOf(bout: Bout): ActionItem | undefined {
  const { fight, content } = bout;
  const who = currentFighter(fight);
  const [nearest] = fight.ground.props
    .filter((p) => content.props[p.kind]?.use && (p.state === 'whole' || p.state === 'burning'))
    .sort((a, b) => metresBetween(who, a) - metresBetween(who, b));
  if (!nearest) return undefined;
  const kind = content.props[nearest.kind];
  if (!kind?.use) return undefined;
  const isBurning = nearest.state === 'burning' ? ', which is burning' : '';
  const far = Math.round(metresBetween(who, nearest));
  return {
    id: 'use',
    icon: iconOf('use'),
    name: kind.use.word,
    about: `The nearest is ${kind.name}${isBurning}, ${count(far, 'metre')} away.`,
    cost: { action: true },
    does: { action: { type: 'use', propId: nearest.id } },
    problem: problemWith(bout, { type: 'use', propId: nearest.id }),
  };
}

/** Everything the one whose turn it is may ever do, with whether it is possible now. */
export function itemsOf(bout: Bout): Bar {
  const { fight, content } = bout;
  const who = currentFighter(fight);
  const others = fight.fighters
    .filter((f) => f.id !== who.id && (f.state === 'standing' || f.state === 'downed'))
    .sort((a, b) => metresBetween(who, a) - metresBetween(who, b));
  // Whoever still stands comes first: nobody means the one who lies there.
  const enemies = others
    .filter((f) => f.side !== who.side)
    .sort((a, b) => Number(a.state === 'downed') - Number(b.state === 'downed'));
  const friends = others.filter((f) => f.side === who.side);
  const down = friends.filter((f) => f.state === 'downed');
  const forEach = (targets: readonly Fighter[], make: (id: string) => FightAction, none: string) =>
    problemWithAll(
      bout,
      targets.map((f) => make(f.id)),
      none,
    );

  const weapon = weaponOf(content, who);
  const second = weaponOf(content, who, 'off');
  const training = who.abilities
    .map((id) => content.abilities[id])
    .find((a) => a?.does === 'shove');
  const trained = training && who.stamina >= training.stamina ? training.stamina : 0;
  const next = (who.grip + 1) % who.grips.length;
  const nextMain = who.grips[next]?.main ?? undefined;

  const usual: (ActionItem | undefined)[] = [
    {
      id: 'attack',
      icon: iconOf(weapon?.range ? 'shoot' : 'attack'),
      name: weapon?.range ? 'Shoot' : 'Attack',
      about: `With the ${(weapon?.name ?? 'weapon').toLowerCase()}. Point at an enemy and click.`,
      cost: { action: true },
      does: { aim: { kind: 'go' } },
      problem: forEach(enemies, (targetId) => ({ type: 'attack', targetId }), 'Nobody is left.'),
    },
    second && {
      id: 'off-hand',
      icon: iconOf('off-hand'),
      name: 'Off hand',
      about: `A second blow, with the ${second.name.toLowerCase()}. It has no strength of skill behind it.`,
      cost: { quick: true },
      does: { aim: { kind: 'off-hand' } },
      problem: forEach(
        enemies,
        (targetId) => ({ type: 'attack', targetId, hand: 'off' }),
        'Nobody is left.',
      ),
    },
    {
      id: 'shove',
      icon: iconOf('shove'),
      name: 'Shove',
      about:
        training?.description ??
        'Push someone up to 2 metres: into things, off ledges, or into the water.',
      cost: { action: true, ...(trained > 0 && { stamina: trained }) },
      does: { aim: { kind: 'shove' } },
      problem: forEach(enemies, (targetId) => ({ type: 'shove', targetId }), 'Nobody is left.'),
    },
    useOf(bout),
    ...who.abilities.map((abilityId): ActionItem | undefined => {
      const ability = content.abilities[abilityId];
      // Shoving with training is part of the shove above.
      if (!ability || ability.does === 'shove') return undefined;
      const at = aimedAt(ability);
      // Alone there is nobody to choose from.
      const aimed = at !== 'nothing' && !(at === 'friend' && friends.length === 0);
      const use = (more: { to?: Spot; targetId?: string } = {}): FightAction => ({
        type: 'ability',
        abilityId,
        ...more,
      });
      const spots = enemies.map((f) => ({ x: f.x, z: f.z }));
      const ways = DIRECTIONS.map((way) => spotToward(who, way, ability.metres));
      const uses: Readonly<Record<typeof at, readonly FightAction[]>> = {
        nothing: [use()],
        friend: [who, ...friends].map((f) => use({ targetId: f.id })),
        enemy: enemies.map((f) => use({ targetId: f.id })),
        spot: spots.map((to) => use({ to })),
        way: [...spots, ...ways].map((to) => use({ to })),
      };
      return {
        id: abilityId,
        icon: iconOf(abilityId),
        name: ability.name,
        about: ability.description,
        cost: { [ability.takes]: true, stamina: ability.stamina },
        does: aimed ? { aim: { kind: 'ability', abilityId } } : { action: use() },
        problem: problemWithAll(bout, uses[at], 'Nobody is left.'),
      };
    }),
    {
      id: 'run',
      icon: iconOf('run'),
      name: 'Run',
      about: `${String(who.speed)} more metres this turn, instead of doing anything else.`,
      cost: { action: true },
      does: { action: { type: 'run' } },
      problem: problemWith(bout, { type: 'run' }),
    },
    {
      id: 'jump',
      icon: iconOf('jump'),
      name: 'Jump',
      about: `Up to ${jumpLength(who).toFixed(1)} metres, over gaps and low things, or down from a ledge. Takes no movement.`,
      cost: { quick: true },
      does: { aim: { kind: 'jump' } },
      problem: problemWithAll(
        bout,
        [0.95, 0.5].flatMap((share) =>
          DIRECTIONS.map((way): FightAction => {
            return { type: 'jump', to: spotToward(who, way, jumpLength(who) * share) };
          }),
        ),
        'There is no room there.',
      ),
    },
    {
      id: 'guard',
      icon: iconOf('guard'),
      name: 'Guard',
      about: 'Harder to hit, and harder to shove, until your next turn.',
      cost: { quick: true },
      does: { action: { type: 'guard' } },
      problem: problemWith(bout, { type: 'guard' }),
    },
    who.grips.length > 1
      ? {
          id: 'switch',
          icon: iconOf('switch'),
          name: 'Switch',
          about: `Take the ${(content.weapons[nextMain ?? 'fists']?.name ?? 'other weapon').toLowerCase()} in hand.`,
          cost: { quick: true },
          does: { action: { type: 'switch', grip: next } },
          problem: problemWith(bout, { type: 'switch', grip: next }),
        }
      : undefined,
    {
      id: 'drink',
      icon: iconOf('drink'),
      name: 'Drink',
      about: `Heals ${String(DRAUGHT_HEALS)} health. You carry ${String(who.draughts)}.`,
      cost: { quick: true },
      does: { action: { type: 'drink' } },
      problem: problemWith(bout, { type: 'drink' }),
    },
  ];

  const helping: ActionItem[] = [
    {
      id: 'steady',
      icon: iconOf('steady'),
      name: 'Steady',
      about:
        who.bandages > 0
          ? `Stop a friend beside you from bleeding, with a bandage, which never fails. You carry ${String(who.bandages)}.`
          : 'Stop a friend beside you from bleeding, by skill alone: a test of Medicine.',
      cost: { action: true },
      does: { aim: { kind: 'steady' } },
      problem: forEach(
        [...down, ...friends],
        (targetId) => ({ type: 'steady', targetId, bandage: who.bandages > 0 }),
        'Nobody is there to help.',
      ),
    },
    {
      id: 'give',
      icon: iconOf('give'),
      name: 'Give',
      about: `Give a draught to a friend beside you: ${String(DRAUGHT_HEALS)} health, and they get up if they were down. You carry ${String(who.draughts)}.`,
      cost: { action: true },
      does: { aim: { kind: 'give' } },
      problem: forEach(
        [...down, ...friends],
        (targetId) => ({ type: 'give', targetId }),
        'Nobody is there to help.',
      ),
    },
    {
      id: 'drag',
      icon: iconOf('drag'),
      name: 'Drag',
      about: 'Drag a friend who is down behind cover. Costs twice the movement.',
      cost: { quick: true },
      does: { aim: { kind: 'drag' } },
      problem: problemWithAll(
        bout,
        down.flatMap((f) =>
          [2, 1].flatMap((metres) =>
            DIRECTIONS.map((way): FightAction => {
              return { type: 'drag', targetId: f.id, to: spotToward(who, way, metres) };
            }),
          ),
        ),
        'No friend is down.',
      ),
    },
  ];

  const leaving: ActionItem[] = [
    {
      id: 'flee',
      icon: iconOf('flee'),
      name: 'Flee',
      about: `${String(who.speed)} more metres this turn, to get out of the fight. You are away at the edge of the field, or once you are far enough from everyone.`,
      cost: { action: true },
      does: { action: { type: 'flee' } },
      problem: problemWith(bout, { type: 'flee' }),
      ask: { question: 'Turn and run from this fight?', yes: 'Flee', no: 'Stay' },
    },
    {
      id: 'yield',
      icon: iconOf('yield'),
      name: 'Yield',
      about: 'Lay down your arms, and take no more part in this fight.',
      cost: {},
      does: { action: { type: 'yield' } },
      problem: problemWith(bout, { type: 'yield' }),
      ask: {
        question: 'Lay down your arms? You cannot take them up again.',
        yes: 'Yield',
        no: 'Fight on',
      },
    },
  ];

  const known = usual.filter((item) => item !== undefined);
  // Helping comes to the bar only when someone needs it, and always at its end,
  // so that the keys of everything else stay the same.
  const wanted = down.length > 0 ? [...known, ...helping] : known;
  return {
    main: wanted.slice(0, KEYS),
    more: [
      ...wanted.slice(KEYS),
      ...(friends.length > 0 && down.length === 0 ? helping : []),
      ...leaving,
    ],
  };
}

/** What something costs, in words. */
export function costInWords({ action, quick, stamina }: Cost): string {
  const parts = [
    action && 'your action',
    quick && 'your quick action',
    stamina !== undefined && stamina > 0 && `${String(stamina)} stamina`,
  ].filter((part) => typeof part === 'string');
  return parts.length === 0 ? 'Costs nothing.' : `Costs ${parts.join(' and ')}.`;
}
