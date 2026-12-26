/**
 * A short quest that uses every part of the story systems, for tests and for
 * trying them on screen. It is a sample, not part of the game: nothing in the
 * game imports it, except the address `?story=sample` while developing.
 *
 * Wren, by the inn, has lost a satchel at the well. Whoever brings it back can
 * have Wren come along.
 *
 * Depends on: content/gameData.ts and the schemas of what it holds, so that the
 * sample is written exactly as data files are.
 */
import { gameData } from '../content/gameData';
import type { GameContent } from './content';
import { pointSchema } from './points';
import { questSchema } from './quests';
import { residentSchema } from './residents';
import { sceneSchema } from './scene';
import type { z } from './schema';

const byId = <T extends { readonly id: string }>(list: readonly T[]): Record<string, T> =>
  Object.fromEntries(list.map((one) => [one.id, one]));
/** Checks sample data as if it came from a file. */
const read = <T extends { readonly id: string }>(
  schema: z.ZodType<T>,
  list: readonly unknown[],
): Record<string, T> => byId(list.map((one) => schema.parse(one)));

const { appearance, outfit } = gameData.residents['angelle'] ?? {};

const residents = read(residentSchema, [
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
        choices: [{ id: 'leave', text: 'Farewell.', end: true }],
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
]);

/** The real game data with the sample story added. */
export const storyContent: GameContent = {
  ...gameData,
  residents: { ...gameData.residents, ...residents },
  points: { ...gameData.points, ...points },
  quests: { ...gameData.quests, ...quests },
  scenes: { ...gameData.scenes, ...scenes },
};
