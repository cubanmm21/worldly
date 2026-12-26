/**
 * Plays the whole Prologue from the first step on the road to the closing words, with the real rules and
 * data: alone and with companions, down into the village, into the dark, and both.
 * Nobody strikes a blow here: whoever stands against the party has fallen when their turn comes.
 * That way the battle in the Hollow goes through all its stages, with its deaths and its scenes.
 *
 * Depends on: vitest, gameData.ts, testFixtures.ts, reducer.ts, places.ts,
 * points.ts, residents.ts, scene.ts, save.ts, fights.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Action } from '../core/actions';
import { TEMPLATE_SEED } from '../core/handwork';
import { calledBattle } from '../core/fights';
import { findPlace, placeState, type Place } from '../core/places';
import { pointPlaces } from '../core/points';
import { applyAction, modeOf } from '../core/reducer';
import { residentPlaces, sceneWith } from '../core/residents';
import { parseSave, serializeSave } from '../core/save';
import { viewPassage } from '../core/scene';
import { createGame, type GameState } from '../core/state';
import { testCharacter } from '../core/testFixtures';
import { gameData } from './gameData';

/** The template world, the only one with the sites. */
const begun = createGame(
  { seed: TEMPLATE_SEED, luck: 'prologue', character: testCharacter },
  gameData,
);

/** What a reader wants: whom to bring, choices to take whenever they are offered, and where to go at the end. */
interface Reader {
  readonly companions: readonly string[];
  readonly prefers: readonly string[];
  readonly never?: readonly string[];
  readonly down: 'village' | 'chase';
}

/** Everything that happened on the way. */
interface Walk {
  readonly end: GameState;
  readonly scenes: ReadonlySet<string>;
  /** The passages that were seen, as "scene/passage". */
  readonly passages: ReadonlySet<string>;
  readonly pace: number;
}

/** Everyone who can come along. */
const FOUR = ['idony-marsh', 'nell-ketch', 'garrick-stoll', 'sela-thorne'];
const QUEST = 'the-silent-village';
/** More steps than any walk needs. */
const MOST_STEPS = 3000;
/** How far the reader goes to talk to someone, in metres. */
const NEAR = 110;

/** What to say to have somebody come along. */
const JOINING = [
  'road-home/captain/join',
  'muster-nell/hub/join',
  'muster-nell/join/yes',
  'stow-garrick/hub/come',
  'stow-garrick/offer/yes',
  'wild-sela/who/fine',
  'wild-sela/fine/help',
  'wild-sela/paid/owe',
  'wild-sela/north/yes',
  'muster-pry/filed/fine',
  'muster-pry/fine/pay',
];
/** What Calt can be asked before the march and on it. The readers here ask on the march, or never. */
const KEPT_FOR_THE_MARCH = ['prints', 'six', 'cord', 'why'].flatMap((id) => [
  `muster-calt/hub/${id}`,
  `muster-calt-field/hub/${id}`,
]);
/** What to say to Calt when the days before the march are over. */
const READY = ['muster-calt/hub/ready', 'muster-calt/ready/now', 'muster-calt/night/sleep'];

/** Reads the story to its end, and sees all that it can on the way. */
function read({ companions, prefers, never = [], down }: Reader): Walk {
  let now = begun;
  let pace = 0;
  const scenes = new Set<string>();
  const passages = new Set<string>();
  const taken = new Map<string, number>();
  const done = new Set<string>();
  const act = (action: Action): void => {
    now = applyAction(now, action, gameData);
    pace = Math.max(pace, now.counters['pace'] ?? 0);
  };
  /** Goes somewhere, and lets a moment pass there. */
  const go = (place: Place): void => {
    const spot = findPlace(now, gameData, place);
    if (!spot) throw new Error(`There is no ${JSON.stringify(place)}.`);
    now = { ...now, position: { x: spot.x, z: spot.z }, bands: [] };
    act({ type: 'pass-time', minutes: 1 });
  };
  const choose = (): void => {
    const { sceneId, passageId } = now.scene!;
    scenes.add(sceneId);
    passages.add(`${sceneId}/${passageId}`);
    const key = (id: string): string => `${sceneId}/${passageId}/${id}`;
    const written = gameData.scenes[sceneId]?.passages[passageId]?.choices ?? [];
    /** Whether a choice changes who is in the party otherwise than this reader wants. */
    const spoils = (choiceId: string): boolean =>
      (written.find((c) => c.id === choiceId)?.effects ?? []).some(
        (e) => ('join' in e && !companions.includes(e.join)) || 'leave' in e,
      );
    const choices = viewPassage(now, gameData)!.choices.filter(
      (c) => !never.includes(key(c.id)) && !spoils(c.id),
    );
    const liked = choices.find((c) => prefers.includes(key(c.id)) && !taken.has(key(c.id)));
    const choice =
      liked ??
      [...choices].sort((a, b) => (taken.get(key(a.id)) ?? 0) - (taken.get(key(b.id)) ?? 0))[0];
    if (!choice) throw new Error(`Nothing to choose in ${sceneId}/${passageId}.`);
    taken.set(key(choice.id), (taken.get(key(choice.id)) ?? 0) + 1);
    act({ type: 'choose', choiceId: choice.id });
  };
  const fight = (): void => {
    const { ending } = now.fight!.fight;
    if (ending) {
      expect(ending.kind).toBe('won');
      act({ type: 'leave-fight' });
      return;
    }
    const fight = structuredClone(now.fight!.fight);
    for (const f of fight.fighters) if (f.side === 'foes') f.state = 'dead';
    now = { ...now, fight: { ...now.fight!, fight } };
    act({ type: 'fight-on', action: { type: 'end' } });
  };
  /** Something new to do at this stage: someone to talk to, or something to look at. */
  const next = (): (() => void) | undefined => {
    const stage = `${now.chapter}/${now.quests[QUEST]?.stage}`;
    const once = (key: string, run: () => void): (() => void) | undefined =>
      done.has(`${stage}/${key}`)
        ? undefined
        : () => {
            done.add(`${stage}/${key}`);
            run();
          };
    for (const id of companions) {
      const resident = gameData.residents[id]!;
      const scene = now.party.includes(id) && sceneWith(now, gameData, resident);
      const talk = scene && once(`${id}/${scene}`, () => act({ type: 'talk', residentId: id }));
      if (talk) return talk;
    }
    for (const place of residentPlaces(now, gameData)) {
      const { resident } = place;
      if (place.indoors || now.party.includes(resident.id)) continue;
      const [dx, dz] = [place.x - now.position.x, place.z - now.position.z];
      if (dx * dx + dz * dz > NEAR * NEAR) continue;
      if (!sceneWith(now, gameData, resident)) continue;
      const talk = once(resident.id, () => {
        now = { ...now, position: { x: place.x, z: place.z }, bands: [] };
        act({ type: 'talk', residentId: resident.id });
      });
      if (talk) return talk;
    }
    // Beds and the way to the end come last.
    const last = /blanket|well|rim$/;
    for (const { point } of [...pointPlaces(now, gameData)].sort(
      (a, b) => Number(last.test(a.point.id)) - Number(last.test(b.point.id)),
    )) {
      const use = once(point.id, () => {
        go(point.place);
        if (modeOf(now) === 'town' || modeOf(now) === 'wild')
          act({ type: 'use', pointId: point.id });
      });
      if (use) return use;
    }
    return undefined;
  };
  /** The ways between the places where something happens by itself. */
  const WAYS: Readonly<Record<string, readonly Place[]>> = {
    'march-out': [
      { site: 'north-road', spot: 'milestone' },
      { site: 'crest', spot: 'overlook' },
    ],
    home: [
      { site: 'rooks-hollow', spot: 'south-way' },
      { site: 'ford', spot: 'south-bank' },
    ],
    'the-last-hill': [
      { site: 'first-camp' },
      { site: 'first-camp', at: [22, -47] },
      { site: 'crest', spot: 'from-the-north' },
      { site: 'crest', spot: 'overlook' },
    ],
    'the-hill': [
      down === 'village'
        ? { settlement: 'ashfield', thing: 'well' }
        : { site: 'dark-fields', at: [0, 0] },
    ],
    'the-ash': [{ settlement: 'ashfield', thing: 'well' }],
  };

  /** Goes on with a conversation, and lays down what is read, until it is over. */
  const talkOn = (): void => {
    for (let step = 0; now.scene ?? now.reading; step++) {
      if (step > MOST_STEPS) throw new Error(`${now.scene?.sceneId} does not end.`);
      if (now.reading !== null) act({ type: 'read', paperId: null });
      else choose();
    }
  };
  /** Finds someone, waiting until they are about, and talks to them until they have nothing more to say. */
  const visit = (residentId: string): void => {
    for (let hours = 0; hours < 24; hours++) {
      const them = residentPlaces(now, gameData).find((r) => r.resident.id === residentId);
      if (them && !them.indoors) {
        now = { ...now, position: { x: them.x, z: them.z }, bands: [] };
        if (!now.scene) act({ type: 'talk', residentId });
        return talkOn();
      }
      act({ type: 'pass-time', minutes: 60 });
    }
    throw new Error(`${residentId} cannot be met.`);
  };

  // The first half, by its main road; prologueOne.test.ts walks the rest of it.
  prefers = [...JOINING, ...prefers];
  never = [...never, ...KEPT_FOR_THE_MARCH];
  // Enough for a fine.
  now = { ...now, silver: 60 };
  for (const at of [
    [0, -304],
    [-6, -289],
    [8, -262],
    [0, -222],
  ] as [number, number][]) {
    go({ settlement: 'ashfield', at });
    while (modeOf(now) === 'film') act({ type: 'watched' });
    talkOn();
  }
  expect(now.quests[QUEST]?.stage).toBe('clerk');
  for (const id of ['ansel-pry', 'hest', 'calt']) visit(id);
  for (const id of companions) {
    for (let times = 0; times < 6 && !now.party.includes(id); times++) {
      visit(id);
      // Sela comes once somebody has seen to her fine.
      if (id === 'sela-thorne' && !now.party.includes(id)) visit('ansel-pry');
    }
  }
  expect([...now.party].sort()).toEqual(['player', ...companions].sort());
  prefers = [...READY, ...prefers];
  taken.clear();
  for (let times = 0; times < 6 && now.chapter === 'muster'; times++) visit('calt');
  expect(now.chapter).toBe('briefing');

  for (let step = 0; step < MOST_STEPS; step++) {
    const mode = modeOf(now);
    if (mode === 'ending') return { end: now, scenes, passages, pace };
    if (mode === 'film') act({ type: 'watched' });
    else if (mode === 'reading') act({ type: 'read', paperId: null });
    else if (mode === 'scene') choose();
    else if (mode === 'called')
      act({ type: 'battle', ...calledBattle(now, gameData)!, things: [] });
    else if (mode === 'fight') fight();
    else {
      const stage = now.quests[QUEST]?.stage ?? '';
      const way = (WAYS[stage] ?? []).find((_, i) => !done.has(`${stage}/way/${i}`));
      const something = next();
      if (something) something();
      else if (way) {
        done.add(`${stage}/way/${WAYS[stage]!.indexOf(way)}`);
        go(way);
      } else {
        const { person, point, ...where } = gameData.quests[QUEST]!.stages.find(
          (s) => s.id === stage,
        )!.where ?? { settlement: 'ashfield', thing: 'well' };
        expect([person, point]).toEqual([undefined, undefined]);
        go(where);
        // Nothing left to see here: a bed or a scene that was put off can be tried again.
        for (const key of done)
          if (key.includes(`/${stage}/`) && !key.startsWith(stage)) done.delete(key);
      }
    }
  }
  throw new Error(`It does not end. Chapter ${now.chapter}, stage ${now.quests[QUEST]?.stage}.`);
}

const BOND = [
  'march-calt/point/why',
  'march-calt/why/how',
  'march-calt/point/cord',
  'march-calt/again/cord',
];

describe('the Prologue', () => {
  it('can be walked to its end alone, down into the village', () => {
    const { end, scenes, pace } = read({ companions: [], prefers: BOND, down: 'village' });
    expect(end.chapter).toBe('after');
    expect(end.party).toHaveLength(1);
    expect(end.flags).toHaveProperty('a5-hill-choice-village');
    expect(end.flags).not.toHaveProperty('a5-hill-choice-chase');
    expect(end.flags).toHaveProperty('a3-calt-last-words-cord');
    expect(end.evidence).toHaveProperty('elders-records');
    expect(placeState(end, 'ashfield')).toBe('burnt');
    // The clock has always run out at the fourth sign.
    expect(pace).toBe(8);
    for (const id of ['ash-miguel', 'ash-angelle', 'ash-christian', 'ash-jake']) {
      expect(scenes).toContain(id);
    }
    for (const id of ['after-records', 'after-family', 'after-report', 'after-end']) {
      expect(scenes).toContain(id);
    }
    // Day six, at dusk or later: the fourth dawn is the fight, and there are two nights after it.
    expect(end.flags['a5-hill-choice-village']! - end.flags['a1-ready']!).toBeGreaterThan(24 * 5);
    expect(end.flags['a5-hill-choice-village']! - end.flags['a1-ready']!).toBeLessThan(24 * 7);
    const saved = parseSave(serializeSave(end), gameData);
    expect(saved.ok).toBe(true);
  });

  it('can be walked with companions, who have something to say on every night', () => {
    for (const companions of [FOUR.slice(0, 3), FOUR.slice(1)]) {
      const { scenes } = read({
        companions,
        prefers: [],
        never: companions.map((c) => `hill-${c.split('-')[0]}/hello/chase`),
        down: 'village',
      });
      for (const name of companions.map((c) => c.split('-')[0])) {
        for (const part of [
          'march-night',
          'wood-night',
          'recon-night',
          'silence',
          'walk-night',
          'hill',
          'ash',
        ]) {
          expect(scenes, `${part}-${name}`).toContain(`${part}-${name}`);
        }
      }
    }
  });

  it('honours going after them, and never lets them be caught', () => {
    const { end, scenes } = read({ companions: [], prefers: [], down: 'chase' });
    expect(end.flags).toHaveProperty('a5-hill-choice-chase');
    expect(end.flags).toHaveProperty('a5-chase-over');
    expect(end.evidence).toHaveProperty('unmarked-buckle');
    expect(end.flags).not.toHaveProperty('a5-elder-alive');
    expect(scenes).toContain('ash-jory');
  });

  it('honours both at once', () => {
    const { end, scenes } = read({
      companions: ['garrick-stoll', 'sela-thorne'],
      prefers: ['hill-garrick/hello/village'],
      down: 'chase',
    });
    expect(end.flags).toHaveProperty('a5-hill-choice-split');
    expect(end.flags).toHaveProperty('a5-elder-alive');
    expect(scenes).toContain('ash-word-village');
    const other = read({
      companions: ['sela-thorne'],
      prefers: ['hill-sela/hello/chase'],
      down: 'village',
    });
    expect(other.end.flags).toHaveProperty('a5-hill-choice-split');
    expect(other.scenes).toContain('ash-word-chase');
  });

  it('gives Calt other last words by how well he was known', () => {
    const { passages, end } = read({
      companions: [],
      prefers: [],
      never: [
        'march-calt/point/why',
        'march-calt/again/why',
        'march-calt/camp/why',
        'march-calt/point/cord',
        'march-calt/again/cord',
        'march-calt/camp/cord',
        'wood-morning/light/calt',
        'wood-pit/board/name',
        'wood-night-calt/book/wrong',
        'wood-night-calt/again/wrong',
      ],
      down: 'village',
    });
    expect(passages).toContain('hollow-quiet/gone');
    expect(end.flags).toHaveProperty('a3-calt-last-words-counted');
  });
});
