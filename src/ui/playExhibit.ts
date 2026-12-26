/**
 * The real game for the gallery, stopped at one moment, so that what lies over
 * the 3D world (bubbles, names, panels) can be judged from pictures. For
 * development only.
 *
 * Address options: seed, hour=15, distance=27 (metres of the camera),
 * at=<a building or thing of the first village, such as "well">, off=0 (metres
 * east of it), or a named spot such as north-cook, say=<remark ID>, by=player or folk-0 and so on, to=<who
 * answers>, second=1.5 (how long into the remark), size=small|medium|large,
 * live=3 (instead of say: seconds played after a long quiet, for whatever core
 * has somebody say), road=130 (instead of at: metres out on the main road in), before=7 (metres in front of
 * the thing), turn=90 (the way the camera looks from, in degrees), flags=a,b (what the story has set),
 * play=5 (seconds that go by), then=c (flags set after first=4 seconds of that), mark=1 (someone waiting beside the hero), press=Escape (a key, to open a
 * panel), click=Settings (a button of that panel), and race, trait, and hair
 * for the hero.
 *
 * Depends on: Svelte, App.svelte (for its page-wide styles), PlayScreen.svelte,
 * game.svelte.ts, remarks.svelte.ts, core (column, land, state, walking), content.
 */
import { mount, unmount } from 'svelte';
import { Group } from 'three';
import { gameData } from '../content/gameData';
import { HAIR_STYLES, randomAppearance } from '../core/appearance';
import { Dice } from '../core/dice';
import { marchOf } from '../core/column';
import { landOf } from '../core/land';
import { seedRng } from '../core/rng';
import { createGame, type GameState } from '../core/state';
import { applyAction } from '../core/reducer';
import { GameSession } from './game.svelte';
import { remarks, WORD_SIZES } from './remarks.svelte';
import type { Exhibit } from './stage/gallery';
import type { Stage } from './stage/stage';

/** Milliseconds between frames, and the most frames drawn while the village is built. */
const FRAME = 1000 / 60;
const MOST_FRAMES = 700;
/** Minutes of quiet after which anybody would speak. */
const LONG_QUIET = 5000;
/** Metres in front of the thing at which the hero stands. */
const BEFORE = 7;

/** Plays up to the moment that the address asks for, and stops there. */
export async function showPlay(): Promise<Exhibit> {
  // Of an option given twice the last counts: the pictures script puts its own hour first.
  const query = new URLSearchParams(location.search);
  const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
  const size = WORD_SIZES.find((s) => s === query.get('size'));
  // Set directly, so that looking at pictures never changes what is remembered.
  remarks.choices = { ...remarks.choices, often: 'off', ...(size && { size }) };

  const seed = query.get('seed') ?? 'ashen-crown';
  const session = new GameSession({
    content: gameData,
    store: {
      list: () => Promise.resolve([]),
      read: () => Promise.resolve(null),
      write: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    },
  });
  session.game = begin(seed, query, Number(query.getAll('hour').at(-1) ?? 15), number('off', 0));

  // The page-wide styles hang on the root component's own element.
  const { default: App } = await import('./App.svelte');
  const { default: PlayScreen } = await import('./PlayScreen.svelte');
  const target = document.createElement('main');
  const app = mount(App, { target });
  target.className = target.querySelector('main')?.className ?? '';
  await unmount(app);
  document.body.append(target);
  mount(PlayScreen, { target, props: { session } });
  // The stage begins in an effect, right after mounting.
  await new Promise((done) => setTimeout(done, 0));
  const { stage } = (window as unknown as { worldly: { stage: Stage } }).worldly;

  let now = performance.now() + 1e7;
  const draw = (): void => {
    now += FRAME;
    stage.draw(now);
  };
  stage.rig.goTo(number('distance', 27), true);
  if (query.has('turn')) stage.rig.face((number('turn', 0) * Math.PI) / 180);
  let calm = 0;
  for (let i = 0; i < MOST_FRAMES && calm < 40; i++) {
    draw();
    calm = stage.busy ? 0 : calm + 1;
  }
  const id = query.get('say');
  if (id !== null) {
    const { game } = session;
    const to = query.get('to');
    const about = query.get('at') === null ? undefined : spotOf(game, query.get('at') ?? '');
    const latest = {
      id,
      by: query.get('by') ?? 'player',
      ...(to !== null && { to }),
      ...(about && { about: { x: about.x, z: about.z } }),
    };
    session.game = { ...game, remarks: { ...game.remarks, count: 1, latest } };
    for (let i = 0; i < number('second', 1.5) * 60; i++) draw();
  }
  const live = number('live', 0);
  if (live > 0) {
    remarks.choices = { ...remarks.choices, often: 'normal' };
    const { game } = session;
    session.game = { ...game, remarks: { ...game.remarks, waited: LONG_QUIET } };
    for (let i = 0; i < live * 60; i++) draw();
  }
  const play = number('play', 0);
  if (play > 0) {
    if (query.has('then')) {
      for (let i = 0; i < number('first', 0) * 60; i++) draw();
      session.game = told(session.game, query.get('then'));
    }
    for (let i = 0; i < play * 60; i++) draw();
  }
  const key = query.get('press');
  if (key !== null) window.dispatchEvent(new KeyboardEvent('keydown', { code: key }));
  await new Promise((done) => setTimeout(done, 0));
  const wanted = query.get('click');
  [...target.querySelectorAll('button')]
    .find((b) => wanted !== null && b.textContent.trim() === wanted)
    ?.click();
  // Its own loop goes on drawing this moment: when the clock runs backward, nothing moves.
  const drawStage = stage.draw.bind(stage);
  Object.assign(stage, {
    draw: () => {
      now -= 1;
      drawStage(now);
    },
  });
  return { group: new Group() };
}

/** Tells the game that these things have happened, as a story would. */
function told(game: GameState, flags: string | null): GameState {
  const said = Object.fromEntries((flags ?? '').split(',').flatMap((f) => (f ? [[f, 0]] : [])));
  return { ...game, flags: { ...game.flags, ...said } };
}

/** A game in the first village at some hour, with the hero before something in it. */
function begin(seed: string, query: URLSearchParams, hour: number, off: number): GameState {
  const raceId = query.get('race') ?? 'human';
  const race = gameData.races[raceId];
  const hair = HAIR_STYLES.find((h) => h === query.get('hair'));
  const made = createGame(
    {
      seed,
      character: {
        givenName: 'Ada',
        familyName: 'Marsh',
        raceId,
        cultureId: race?.cultureId ?? 'aldermark',
        classId: 'wanderer',
        backgroundId: 'merchant',
        appearance: {
          ...randomAppearance(new Dice(seedRng('Ada')), 'aldermark', race?.looks),
          ...(hair && { hair: { style: hair, colour: '#6b4a2f' } }),
        },
        traits: ['kind', query.get('trait') ?? 'curious'],
        points: {
          might: 1,
          grace: 1,
          grit: 1,
          wits: 1,
          will: 1,
          charm: raceId === 'human' ? 3 : 1,
        },
      },
    },
    gameData,
  );
  const land = landOf(made);
  const road = query.get('road');
  const { x, z } =
    road === null
      ? spotOf(made, query.get('at') ?? 'well')
      : marchOf(made, { from: Number(road), until: 0 }).way.spot(
          marchOf(made, { from: Number(road), until: 0 }).starts,
        );
  // The clock starts at 17:00.
  const game = {
    ...made,
    scene: null,
    hour: (hour - 17 + 24) % 24,
    position: { x: x + off, z: z - Number(query.get('before') ?? BEFORE) },
  };
  // One step, so that the game knows where the hero is.
  const step = { x: game.position.x, z: game.position.z + 0.5 };
  const arrived = land.canWalk(game.position.x, game.position.z, step.x, step.z)
    ? applyAction(game, { type: 'walk', ...step }, gameData)
    : { ...game, inTown: true };
  const mark = { id: 'waiting', sceneId: 'road-white-rag', x: step.x + 0.9, z: step.z - 0.6 };
  return {
    ...told(arrived, query.get('flags')),
    notices: [],
    encounters: query.get('mark') === '1' ? [mark] : [],
  };
}

/** Where a building or thing of the first village is. */
function spotOf(game: GameState, name: string): { x: number; z: number } {
  const plan = landOf(game).planOf(game.world.startId);
  return (
    plan.fixtures.find((f) => f.kind === name) ??
    plan.buildings.find((b) => b.use === name) ??
    [...plan.spots, ...plan.camps.flatMap((c) => c.spots)].find((s) => s.id === name) ?? {
      x: plan.x,
      z: plan.z,
    }
  );
}
