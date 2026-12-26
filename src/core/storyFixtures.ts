/**
 * A short quest that uses every part of the story systems, for tests and for
 * trying them on screen. It is a sample, not part of the game: nothing in the
 * game imports it, except the address `?story=sample` while developing.
 *
 * Wren, by the inn, has lost a satchel at the well. Whoever brings it back can
 * have Wren come along. Bram, by the board, comes for the asking. Under the cart
 * hide two thieves: whoever beats them finds a tally, a hood, and a film of the
 * village burning, which ends the sample.
 *
 * Depends on: content/gameData.ts and the schemas of what it holds, so that the
 * sample is written exactly as data files are.
 */
import type { Condition } from './conditions';
import { gameData } from '../content/gameData';
import { companionSchema } from './companions';
import type { GameContent } from './content';
import { gearSchema } from './gear';
import { guardSchema } from './guards';
import { counterSchema, evidenceSchema, paperSchema } from './keepsakes';
import { pointSchema } from './points';
import { questSchema } from './quests';
import { dressed, residentSchema } from './residents';
import { sceneSchema, type Scene } from './scene';
import { chapterSchema, cueSchema } from './story';
import type { z } from './schema';

const byId = <T extends { readonly id: string }>(list: readonly T[]): Record<string, T> =>
  Object.fromEntries(list.map((one) => [one.id, one]));
/** Checks sample data as if it came from a file. */
const read = <T extends { readonly id: string }>(
  schema: z.ZodType<T>,
  list: readonly unknown[],
): Record<string, T> => byId(list.map((one) => schema.parse(one)));

const { appearance, outfit } = gameData.residents['angelle'] ?? {};

const entries = read(residentSchema, [
  {
    id: 'wren',
    name: 'Wren',
    appearance,
    outfit,
    stays: [{ day: { settlement: 'ashfield', building: 'inn', aside: 3 } }],
    scenes: [
      { when: [{ quest: 'lost-satchel', is: 'done' }], sceneId: 'wren-after' },
      { sceneId: 'wren' },
    ],
  },
  {
    id: 'bram',
    name: 'Bram Holt',
    appearance: gameData.residents['jake']?.appearance,
    outfit: { ...gameData.residents['jake']?.outfit, mainHand: { piece: 'spear', colours: [] } },
    stays: [{ day: { settlement: 'ashfield', thing: 'board', aside: 2 } }],
    scenes: [{ sceneId: 'bram' }],
  },
  {
    id: 'the-thief',
    name: 'Sly Tam',
    appearance: gameData.residents['christian']?.appearance,
    outfit: gameData.residents['christian']?.outfit,
    stays: [],
    scenes: [],
  },
]);
const residents = byId(Object.values(entries).map((entry) => dressed(entry, gameData.looks)));

const companions = read(companionSchema, [
  {
    id: 'wren',
    givenName: 'Wren',
    familyName: 'Alder',
    cultureId: 'aldermark',
    raceId: 'human',
    classId: 'ranger',
    backgroundId: Object.keys(gameData.backgrounds)[0],
    traits: [Object.keys(gameData.traits)[0]],
    level: 2,
    attributes: { might: 3, grace: 5, grit: 4, wits: 4, will: 3, charm: 4 },
    skills: { archery: 3, stealth: 2 },
    scenes: [{ sceneId: 'wren-after' }],
  },
  {
    id: 'bram',
    givenName: 'Bram',
    familyName: 'Holt',
    cultureId: 'aldermark',
    raceId: 'human',
    classId: 'fighter',
    backgroundId: Object.keys(gameData.backgrounds)[0],
    traits: [Object.keys(gameData.traits)[1]],
    level: 2,
    attributes: { might: 5, grace: 3, grit: 6, wits: 3, will: 4, charm: 3 },
    skills: { melee: 2 },
    scenes: [{ sceneId: 'bram-with-you' }],
  },
]);

const gear = read(gearSchema, [
  {
    id: 'thiefs-hood',
    name: "Thief's Hood",
    about: 'Dark wool, and deep enough to hide a face.',
    slot: 'head',
    worn: { piece: 'hood', colours: ['#3a3634'] },
  },
]);

const chapters = read(chapterSchema, [
  { id: 'before', title: 'Before the thieves', effects: [{ setFlag: 'begun' }] },
  { id: 'after', title: 'After them', when: [{ beaten: 'cart-thieves' }] },
]);

const cues = read(cueSchema, [
  {
    id: 'the-burning',
    when: [{ chapter: 'after' }, { read: 'tally' }],
    effects: [
      { place: 'ashfield', becomes: 'burning' },
      {
        film: 'By nightfall it was seen from the coast.',
        at: { settlement: 'ashfield', thing: 'well' },
      },
      { film: 'Nobody rang the bell.', title: 'The End of the Sample' },
      { endPrologue: true },
    ],
  },
]);

const guards = read(guardSchema, [
  {
    id: 'cart-thieves',
    name: 'Thieves',
    foes: [{ foeId: 'bandit', as: 'the-thief' }, { foeId: 'goblin' }],
    allies: [{ foeId: 'bandit-spearman', as: 'bram' }],
    flag: 'thieves-beaten',
    silver: 12,
  },
]);

const counters = read(counterSchema, [
  { id: 'patience', name: 'Patience', start: 3, most: 5, shownIn: ['before'] },
]);

const papers = read(paperSchema, [
  {
    id: 'tally',
    title: 'The thieves\u2019 tally',
    hand: 'handwritten',
    rows: [
      ['Taken', 'Of'],
      ['1 satchel', '1'],
      ['2 geese', '9'],
    ],
    text: 'More when the moon is down.',
    signed: 'T.',
  },
  {
    id: 'notice',
    title: 'A notice on the board',
    hand: 'official',
    heading: 'By order of the Crown',
    text: 'No cart is to stand on the green after dark.\n\nWhoever sees one is to say so.',
    signed: 'The Provost',
  },
]);

const evidence = read(evidenceSchema, [
  {
    id: 'the-tally',
    name: 'The tally',
    proves: 'They have been taking from the village since spring.',
    from: 'Under the cart',
    paperId: 'tally',
  },
]);

const points = read(pointSchema, [
  {
    id: 'satchel',
    name: 'The satchel',
    does: 'Take the satchel',
    place: { settlement: 'ashfield', thing: 'well' },
    when: [{ quest: 'lost-satchel', stage: 'find' }],
    once: true,
    says: 'A satchel, wet but whole.',
    effects: [{ setFlag: 'has-satchel' }],
  },
  {
    id: 'the-cart',
    name: 'The cart',
    does: 'Look under the cart',
    place: { settlement: 'ashfield', thing: 'cart' },
    when: [{ not: { beaten: 'cart-thieves' } }],
    sceneId: 'under-the-cart',
  },
  {
    id: 'the-notice',
    name: 'The notice',
    does: 'Read the notice',
    place: { settlement: 'ashfield', thing: 'board', aside: -1 },
    effects: [{ read: 'notice' }],
  },
]);

const quests = read(questSchema, [
  {
    id: 'lost-satchel',
    title: 'The Lost Satchel',
    kind: 'side',
    giver: 'wren',
    stages: [
      {
        id: 'find',
        task: 'Look for the satchel at the well',
        journal: 'Wren left a satchel at the well, and is afraid to go back for it.',
        where: { point: 'satchel' },
        doneWhen: [{ flag: 'has-satchel' }],
      },
      {
        id: 'return',
        task: 'Bring the satchel to Wren',
        journal: 'The satchel was still there.',
        where: { person: 'wren' },
      },
    ],
    optional: [{ id: 'peek', task: 'Look inside', from: 'return' }],
    endings: { done: 'Wren has the satchel back.' },
    reward: [{ silver: 5 }],
  },
]);

const scenes = read(sceneSchema, [
  {
    id: 'wren',
    title: 'Wren',
    start: 'ask',
    starts: [
      { when: [{ quest: 'lost-satchel', stage: 'return' }], passage: 'back' },
      { when: [{ quest: 'lost-satchel', is: 'under-way' }], passage: 'waiting' },
    ],
    passages: {
      ask: {
        text: 'I left my satchel at the well, {name}.',
        choices: [
          {
            id: 'help',
            text: 'I will get it.',
            effects: [{ startQuest: 'lost-satchel' }],
            end: true,
          },
          { id: 'no', text: 'Not now.', end: true },
        ],
      },
      waiting: {
        text: 'Is it still there?',
        choices: [{ id: 'leave', text: 'I will look.', end: true }],
      },
      back: {
        text: 'You found it!',
        choices: [
          {
            id: 'peek',
            text: 'What is in it?',
            once: true,
            effects: [{ doneTask: 'peek', of: 'lost-satchel' }],
            goto: 'back',
          },
          { id: 'give', text: 'Here.', goto: 'thanks' },
        ],
      },
      thanks: {
        text: 'Thank you, {name}.',
        effects: [{ endQuest: 'lost-satchel', as: 'done' }],
        choices: [
          {
            id: 'come',
            text: 'Come with me.',
            when: [{ partyRoom: true }],
            effects: [{ join: 'wren' }],
            end: true,
          },
          { id: 'leave', text: 'Farewell.', end: true },
        ],
      },
    },
  },
  {
    id: 'bram',
    title: 'Bram',
    start: 'hello',
    passages: {
      hello: {
        text: 'A quiet morning. Do you need a spear?',
        choices: [
          {
            id: 'come',
            text: 'Come with me.',
            when: [{ partyRoom: true }],
            effects: [{ join: 'bram' }],
            end: true,
          },
          {
            id: 'wait',
            text: 'Wait a little.',
            effects: [{ count: 'patience', by: -1 }],
            end: true,
          },
        ],
      },
    },
  },
  {
    id: 'bram-with-you',
    title: 'Bram',
    start: 'hello',
    passages: {
      hello: {
        text: 'Where to?',
        choices: [
          { id: 'on', text: 'On.', end: true },
          { id: 'go', text: 'Go home, Bram.', effects: [{ leave: 'bram' }], end: true },
        ],
      },
    },
  },
  {
    id: 'under-the-cart',
    title: 'Under the Cart',
    start: 'look',
    passages: {
      look: {
        text: 'Two pairs of eyes look back.',
        choices: [
          {
            id: 'drag',
            text: 'Drag them out.',
            fight: 'cart-thieves',
            won: 'won',
            otherwise: 'lost',
          },
          { id: 'leave', text: 'Leave them.', end: true },
        ],
      },
      won: {
        text: 'Where they lay there is a hood, and a tally.',
        choices: [
          {
            id: 'take',
            text: 'Take both.',
            effects: [
              { gear: 'thiefs-hood' },
              { bandages: 2 },
              { evidence: 'the-tally' },
              { read: 'tally' },
            ],
            end: true,
          },
        ],
      },
      lost: {
        text: 'They are gone, and so is the cart\u2019s wheel.',
        choices: [{ id: 'leave', text: 'Go.', end: true }],
      },
    },
  },
  {
    id: 'wren-after',
    title: 'Wren',
    start: 'hello',
    passages: {
      hello: {
        text: 'Hello again.',
        versions: [
          { when: [{ said: 'wren/back/peek', by: 'speaker' }], text: 'You are a curious one.' },
          { when: [{ said: 'wren/back/peek' }], text: 'Your friend is a curious one.' },
        ],
        choices: [{ id: 'leave', text: 'Farewell.', end: true }],
      },
    },
  },
  {
    // His own talk belongs to a quest of the game.
    id: 'miguel-sample',
    title: 'Miguel',
    start: 'hello',
    passages: {
      hello: {
        text: '"Later! I have a notice about a goose to finish."',
        choices: [{ id: 'leave', text: 'Leave Miguel to the goose.', end: true }],
      },
    },
  },
]);

/** Whether something is said or done whatever the story of the game has come to, while the village stands. */
const always = ({ when = [] }: { readonly when?: readonly Condition[] | undefined }): boolean =>
  when.every((c) => 'place' in c && c.is === 'whole');

/** Who lives in Ashfield whatever happens there: the dogs are theirs. */
const LIVE_HERE: readonly string[] = ['miguel', 'angelle', 'christian', 'jake'];
/** The people of the game as they are without its story, so that the sample stands on its own. */
const bystanders = Object.fromEntries(
  Object.values(gameData.residents)
    .filter((r) => r.stays.some(always) && LIVE_HERE.includes(r.id))
    .map((r) => [
      r.id,
      {
        ...r,
        stays: r.stays.filter(always),
        scenes: r.id === 'miguel' ? [{ sceneId: 'miguel-sample' }] : r.scenes.filter(always),
      },
    ]),
);
/** Everybody of the game whom the sample leaves out. */
const absent = [...Object.keys(gameData.companions), ...Object.keys(gameData.residents)].filter(
  (id) => !LIVE_HERE.includes(id),
);
const chatter = Object.fromEntries(
  Object.entries(gameData.remarks).filter(
    ([, r]) => always(r) && !absent.some((id) => JSON.stringify(r).includes(`"${id}"`)),
  ),
);
/** Soldiers and animals keep to their places, too. */
const posts = Object.fromEntries(
  Object.values(gameData.posts).map((p) => [
    p.id,
    { ...p, stays: p.stays.map((s) => ({ ...s, when: s.when?.filter((c) => 'place' in c) })) },
  ]),
);
const animals = Object.fromEntries(
  Object.values(gameData.animals).map((a) => [a.id, { ...a, stays: undefined }]),
);
/** What they and the animals have to say then. Animals behave differently only later in the real story. */
const small: Record<string, Scene> = Object.fromEntries([
  ...Object.values(bystanders)
    .flatMap((r) => r.scenes.map((x) => x.sceneId))
    .flatMap((id) => (gameData.scenes[id] ? [[id, gameData.scenes[id]] as const] : [])),
  ...Object.values(gameData.animals).flatMap(({ sceneId: id }) =>
    gameData.scenes[id] ? [[id, { ...gameData.scenes[id], starts: undefined }] as const] : [],
  ),
]);

/** The real game data with the sample story added. */
export const storyContent: GameContent = {
  ...gameData,
  residents: { ...bystanders, ...residents },
  remarks: chatter,
  posts,
  animals,
  points,
  devices: {},
  puzzles: {},
  quests,
  scenes: { ...small, ...scenes },
  companions,
  gear,
  chapters,
  cues,
  battles: {},
  // The great fire follows cues that the sample does not have.
  fires: {},
  // The sample has no soldiers on the march: its cues do not lead them.
  columns: {},
  escorts: {},
  tableaux: {},
  // The real region, without the grounds that its own story closes.
  region: Object.fromEntries(
    Object.entries(gameData.region).map(([id, region]) => [id, { ...region, closed: [] }]),
  ),
  dressings: {},
  guards,
  counters,
  papers,
  evidence,
};
