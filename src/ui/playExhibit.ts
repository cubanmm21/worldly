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
 * has somebody say), talk=<a resident or animal of the village, or of
 * another settlement> (a conversation, with the hero round=0
 * degrees around from in front of them, second=2 seconds into it, after the choices
 * choose=about,leave have been made, wait=5 seconds after each other; film=0 turns
 * Cinematic Camera off), road=130 (instead of at: metres out on the main road in), before=7 (metres in front of
 * the thing), turn=90 (the way the camera looks from, in degrees), flags=a,b (what the story has set),
 * place=ashfield:burning (what has become of a place), cue=the-hill (what has happened),
 * play=5 (seconds that go by), hold=KeyD (keys held meanwhile), then=c (flags set after first=4 seconds of that), mark=1 (someone waiting beside the hero), press=Escape (a key, to open a
 * panel), click=Settings (a button of that panel), and race, trait, and hair
 * for the hero. battle=rooks-camp begins a battle on open ground, with way=dawn (or
 * another of its ways), class=fighter, level=2, and three companions; minds play the
 * party for fight=20 seconds, or until=fated (the first event of that kind, and second=1
 * after it; or until=scene), nth=2 the second one. site=rooks-hollow has it fought there instead. free=1 then lets go: it is played with the mouse from there.
 *
 * site=rooks-hollow with spot=rim puts the hero there instead (or stand=20,890 on the map of the
 * region), with heading=0 degrees that the camera is turned from looking north, flags=a,b set, and
 * beaten=a,b guards beaten. measure=1 prints the time that frames take there, crowd=25 with so
 * many goblins around the middle of the site. town=place-67 with at=goat-gate, before=0, and off=0 puts
 * the hero there in another settlement.
 *
 * A moment of the story: chapter=ash, stage=first-camp (of the main quest), heard=march-calt,
 * burnt=ashfield, and shows=eight-turn, the picture of a film that shows this tableau, or
 * chosen=recon-look/rim/shelter, the film of that choice of a scene (scene/passage/choice).
 *
 * Depends on: Svelte, App.svelte (for its page-wide styles), PlayScreen.svelte,
 * game.svelte.ts, remarks.svelte.ts, core (column, fight, fights, land, reducer, scene, state), content.
 */
import { mount, unmount } from 'svelte';
import { Group } from 'three';
import { gameData } from '../content/gameData';
import { HAIR_STYLES, randomAppearance } from '../core/appearance';
import type { Band } from '../core/bands';
import { Dice } from '../core/dice';
import { marchOf } from '../core/column';
import { landOf } from '../core/land';
import { onMap } from '../core/layout';
import { TEMPLATE_SEED } from '../core/handwork';
import { seedRng } from '../core/rng';
import { createGame, type GameState } from '../core/state';
import { animalPlaces } from '../core/animals';
import { applyEffects } from '../core/applyEffects';
import { gainXp, PLAYER_ID, xpForLevel } from '../core/character';
import { decide, problemWith, type FightAction } from '../core/fight';
import { boutOf } from '../core/fights';
import { findPlace, PLACE_STATES } from '../core/places';
import { EARLY_CLASSES, newHero } from '../core/fight/robots.testing';
import { applyAction } from '../core/reducer';
import { residentPlaces } from '../core/residents';
import { viewPassage } from '../core/scene';
import { playTurn } from '../core/turn';
import { GameSession } from './game.svelte';
import { remarks, WORD_SIZES } from './remarks.svelte';
import type { Exhibit } from './stage/gallery';
import type { Stage } from './stage/stage';

/** Milliseconds between frames, and the most frames drawn while the village is built. */
const FRAME = 1000 / 60;
/** How many frames a battle is moved on by at a time while it is played up to a moment. */
const HASTE = 5;
const MOST_FRAMES = 700;
/** Minutes of quiet after which anybody would speak. */
const LONG_QUIET = 5000;
/** Metres in front of the thing at which the hero stands. */
const BEFORE = 7;

/** Plays up to the moment that the address asks for, and stops there. */
export async function showPlay(): Promise<Exhibit> {
  // Of an option given twice the first counts: the pictures script puts its own hour last.
  const query = new URLSearchParams(location.search);
  const number = (name: string, usual: number): number => Number(query.get(name) ?? usual);
  const size = WORD_SIZES.find((s) => s === query.get('size'));
  // Set directly, so that looking at pictures never changes what is remembered.
  remarks.choices = { ...remarks.choices, often: 'off', ...(size && { size }) };

  const seed = query.get('seed') ?? TEMPLATE_SEED;
  const session = new GameSession({
    content: gameData,
    store: {
      list: () => Promise.resolve([]),
      read: () => Promise.resolve(null),
      write: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    },
  });
  const talk = query.get('talk');
  const hour = Number(query.get('hour') ?? 15);
  session.game = atMoment(begin(seed, query, hour, number('off', 0)), query);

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
  const drawStage = stage.draw.bind(stage);
  const draw = (): void => {
    now += FRAME;
    drawStage(now);
  };
  // Its own loop goes on drawing the moment that was reached: when the clock runs backward,
  // nothing moves. Were it to run on, no two pictures of the same second would be alike.
  Object.assign(stage, { draw: () => undefined });
  /** Draws some seconds of the game, and lets what lies over the picture keep up with it. */
  const play = async (seconds: number): Promise<void> => {
    for (let i = 0; i < seconds * 60; i++) {
      draw();
      if (i % 6 === 0) await new Promise((done) => setTimeout(done, 0));
    }
  };
  stage.rig.goTo(number('distance', 27), true);
  if (query.has('turn')) stage.rig.face((number('turn', 0) * Math.PI) / 180);
  if (query.has('site')) {
    const { northX, northZ } = landOf(session.game).home;
    stage.rig.face(Math.atan2(-northX, -northZ) + (number('heading', 0) * Math.PI) / 180);
  }
  let calm = 0;
  for (let i = 0; i < MOST_FRAMES && calm < 40; i++) {
    draw();
    calm = stage.busy ? 0 : calm + 1;
  }
  if (query.get('measure') === '1') {
    // Draws are waited for, or the browser would only note them down.
    const gl = document.querySelector('canvas')?.getContext('webgl2');
    const times = Array.from({ length: 200 }, () => {
      const start = performance.now();
      draw();
      gl?.finish();
      return performance.now() - start;
    }).sort((a, b) => a - b);
    const { draws, triangles } = stage.gauge.read();
    console.warn(`frame ${times[100]?.toFixed(1)} ms, ${draws} draws, ${triangles} triangles`);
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
  if (talk !== null) {
    if (query.get('film') === '0') remarks.choices = { ...remarks.choices, cinematic: false };
    stage.use();
    for (const choiceId of query.get('choose')?.split(',') ?? []) {
      await play(number('wait', 5));
      session.act({ type: 'choose', choiceId });
    }
    await play(number('second', 2));
  }
  const live = number('live', 0);
  if (live > 0) {
    remarks.choices = { ...remarks.choices, often: 'normal' };
    const { game } = session;
    session.game = { ...game, remarks: { ...game.remarks, waited: LONG_QUIET } };
    for (let i = 0; i < live * 60; i++) draw();
  }
  const battle = query.get('battle');
  if (battle !== null) {
    const { position } = session.game;
    // At a site the story has called for it, and the stage begins it by itself.
    if (!query.has('site')) {
      stage.startBattle({ battleId: battle, way: query.get('way') ?? 'dawn', at: position });
    }
    const until = query.get('until');
    const most = number('fight', until === null ? 0 : 600);
    let left = number('nth', 1);
    let seen = 0;
    let plan: FightAction[] = [];
    // On the way there nobody watches, so a few longer steps will do.
    for (let i = 0; i < (most * 60) / HASTE && left > 0; i++) {
      now += FRAME * (HASTE - 1);
      draw();
      if (i % 10 === 0) await new Promise((done) => setTimeout(done, 0));
      // Core runs ahead of what is shown, so it is the shown events that count.
      for (const { id, event } of stage.fightTold) {
        if (id <= seen) continue;
        seen = id;
        if (event.type === until) left -= 1;
      }
      const { game } = session;
      const bout = boutOf(game, gameData);
      if (!bout || bout.fight.ending) break;
      if (game.scene) {
        // Whoever speaks in a pause is listened to, and answered with the last choice.
        if (stage.isFightPlaying) continue;
        if (until === 'scene' && (left -= 1) <= 0) break;
        const choiceId = viewPassage(game, gameData)?.choices.at(-1)?.id ?? '';
        session.act({ type: 'choose', choiceId });
        continue;
      }
      if (!stage.isYourTurn) continue;
      const next = plan.shift();
      if (next && problemWith(bout, next) === undefined) stage.fight.act(next);
      else {
        const deciding = decide(bout);
        let step = deciding.next();
        while (!step.done) step = deciding.next();
        plan = [...step.value];
      }
    }
    if (until !== null) await play(number('second', 1));
    if (query.get('free') === '1') {
      Object.assign(stage, { draw: drawStage });
      return { group: new Group() };
    }
  }
  const chosen = query.get('chosen');
  if (chosen !== null) session.game = filmed(session.game, chosen);
  const passing = number('play', 0);
  if (passing > 0) {
    if (query.has('then')) {
      for (let i = 0; i < number('first', 0) * 60; i++) draw();
      session.game = told(session.game, query.get('then'));
    }
    const held = query.get('hold')?.split(',') ?? [];
    for (const code of held) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    for (let i = 0; i < passing * 60; i++) draw();
    for (const code of held) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  }
  const key = query.get('press');
  if (key !== null) window.dispatchEvent(new KeyboardEvent('keydown', { code: key }));
  await new Promise((done) => setTimeout(done, 0));
  const wanted = query.get('click');
  [...target.querySelectorAll('button')]
    .find((b) => wanted !== null && b.textContent.trim() === wanted)
    ?.click();
  Object.assign(stage, {
    draw: () => {
      now -= 1;
      drawStage(now);
    },
  });
  return { group: new Group() };
}

/** The game at a moment of the story. */
function atMoment(game: GameState, query: URLSearchParams): GameState {
  const [chapter, stage, burnt, shows] = ['chapter', 'stage', 'burnt', 'shows'].map(
    (name) => query.get(name) ?? undefined,
  );
  const quest = {
    ...{ began: { by: 'player', hour: 0 }, reached: {}, tasks: {}, ended: null },
    stage: stage ?? '',
  };
  const heard = query.get('heard')?.split(',') ?? [];
  const now: GameState = {
    ...game,
    ...(chapter !== undefined && { chapter }),
    ...(stage !== undefined && { quests: { ...game.quests, 'the-silent-village': quest } }),
    ...(burnt !== undefined && { places: { ...game.places, [burnt]: 'burnt' } }),
    sceneHistory: { ...game.sceneHistory, ...Object.fromEntries(heard.map((id) => [id, 0])) },
    cues: happened(game, query).cues,
  };
  const picture = Object.values(gameData.cues)
    .flatMap((c) => c.effects ?? [])
    .find((e) => 'film' in e && e.shows !== undefined && e.shows === shows);
  if (!picture) return now;
  return playTurn(now, gameData, (turn) => {
    applyEffects(turn, [picture]);
  });
}

/** The game as the film of a choice begins, such as recon-look/rim/shelter. */
function filmed(game: GameState, chosen: string): GameState {
  const [sceneId = '', passage = '', choiceId = ''] = chosen.split('/');
  const choices = gameData.scenes[sceneId]?.passages[passage]?.choices ?? [];
  const film = choices.find((c) => c.id === choiceId)?.effects?.filter((e) => 'film' in e) ?? [];
  if (film.length === 0) throw new Error(`The choice "${chosen}" has no film.`);
  return playTurn(game, gameData, (turn) => {
    applyEffects(turn, film);
  });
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
  const talk = query.get('talk');
  if (query.has('battle')) return onOpenGround(made, query, hour);
  const land = landOf(made);
  if (talk !== null) {
    const early = { ...made, scene: null, encounters: [], hour: (hour - 17 + 24) % 24 };
    const places = [
      ...residentPlaces(early, gameData).map((p) => ({ ...p, id: p.resident.id })),
      ...animalPlaces(early, gameData).map((p) => ({ ...p, id: p.animal.id })),
    ];
    const them = places.find((p) => p.id === talk);
    if (!them) throw new Error(`Nobody here is called "${talk}".`);
    const round = Math.atan2(them.faceX, them.faceZ) + (Number(query.get('round')) * Math.PI) / 180;
    const position = { x: them.x + Math.sin(round) * 1.7, z: them.z + Math.cos(round) * 1.7 };
    return { ...early, position, placeId: made.world.startId, inTown: true, notices: [] };
  }
  if (query.has('site')) {
    const site = land.sites.all.find((s) => s.site.id === query.get('site'));
    const stand = (query.get('stand') ?? '').split(',').map(Number);
    const spot =
      stand.length === 2
        ? onMap(land.home, [stand[0] ?? 0, stand[1] ?? 0])
        : site?.plan.spots.find((s) => s.id === query.get('spot'));
    if (!spot) throw new Error('There is no such spot at that site.');
    const list = (name: string): string[] => query.get(name)?.split(',') ?? [];
    return {
      ...made,
      scene: null,
      encounters: [],
      notices: [],
      hour: (hour - 17 + 24) % 24,
      position: { x: spot.x, z: spot.z },
      placeId: made.placeId,
      inTown: false,
      // No fog over any of it.
      explored: made.explored.map(() => 0xffffffff),
      bands: site ? crowd(Number(query.get('crowd') ?? 0), site.plan) : [],
      flags: { ...made.flags, ...Object.fromEntries(list('flags').map((f) => [f, 0])) },
      guards: Object.fromEntries(
        list('beaten').map((g) => [g, { dead: [], beaten: 0, spoke: false, away: false }]),
      ),
    };
  }
  const town = query.get('town');
  if (town !== null) {
    const at = spotOf(made, query.get('at') ?? '', town);
    const before = Number(query.get('before') ?? 0);
    return {
      ...told(made, query.get('flags')),
      scene: null,
      encounters: [],
      notices: [],
      hour: (hour - 17 + 24) % 24,
      position: { x: at.x + off, z: at.z - before },
      placeId: town,
      inTown: true,
      explored: made.explored.map(() => 0xffffffff),
    };
  }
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
    ...happened(arrived, query),
    notices: [],
    encounters: query.get('mark') === '1' ? [mark] : [],
  };
}

/** What the address says has become of places, and which moments of the story are over. */
function happened(game: GameState, query: URLSearchParams): Pick<GameState, 'places' | 'cues'> {
  const [place = '', is] = (query.get('place') ?? '').split(':');
  const state = PLACE_STATES.find((s) => s === is);
  const cue = query.get('cue');
  return {
    places: { ...game.places, ...(state && { [place]: state }) },
    cues: { ...game.cues, ...(cue !== null && { [cue]: 0 }) },
  };
}

/** How wide the ground of a battle is, how far it is looked for, and in what steps, in metres. */
const FIELD = 28;
const LOOKED_FOR = { from: 130, to: 520, step: 26 } as const;

/** A party of four on the most level ground around the first village. */
function onOpenGround(made: GameState, query: URLSearchParams, hour: number): GameState {
  const land = landOf(made);
  const plan = land.planOf(made.world.startId);
  let best = { x: plan.x, z: plan.z };
  let least = Infinity;
  const { from, to, step } = LOOKED_FOR;
  for (let dx = -to; dx <= to; dx += step) {
    for (let dz = -to; dz <= to; dz += step) {
      if (Math.hypot(dx, dz) < from) continue;
      const [x, z] = [plan.x + dx, plan.z + dz];
      // Clear of every settlement, whose walls would be in the way.
      if (land.towns.some((town) => land.metresTo(town, x, z) < FIELD * 2)) continue;
      const middle = land.heightAt(x, z);
      let rough = 0;
      for (let i = 0; i < 16; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const far = i < 8 ? FIELD : FIELD / 2;
        const [px, pz] = [x + Math.sin(angle) * far, z + Math.cos(angle) * far];
        rough += Math.abs(land.heightAt(px, pz) - middle) + (land.canStand(px, pz) ? 0 : 99);
      }
      if (rough >= least) continue;
      least = rough;
      best = { x, z };
    }
  }
  const site = query.get('site');
  const way = query.get('way') ?? 'dawn';
  if (site !== null) best = findPlace(made, gameData, { site, spot: 'south-way' }) ?? best;
  const born = made.characters[PLAYER_ID];
  if (!born) throw new Error('There is no hero.');
  // Everyone begins as a Wanderer, and finds another class later.
  const classId = EARLY_CLASSES.find((c) => c === query.get('class')) ?? 'wanderer';
  const { id, name, appearance, cultureId } = born;
  const hero = { ...newHero(classId), id, name, appearance, cultureId };
  const others = EARLY_CLASSES.filter((c) => c !== hero.classId).map((classId, i) => ({
    ...newHero(classId),
    id: `friend-${classId}`,
    name: ['Corin Vale', 'Hild Thorne', 'Wat Fenner'][i] ?? 'Someone',
  }));
  const everyone = structuredClone([hero, ...others]);
  for (const one of everyone) {
    for (let l = 1; l < Number(query.get('level') ?? 1); l++) {
      gainXp(gameData, one, xpForLevel(l));
    }
  }
  const there = {
    ...made,
    scene: null,
    encounters: [],
    notices: [],
    bands: [],
    inTown: false,
    hour: (hour - 17 + 24) % 24,
    position: best,
    characters: Object.fromEntries(everyone.map((c) => [c.id, c])),
    party: everyone.map((c) => c.id),
  };
  // One step, so that the land around has been seen.
  const seen = applyAction(there, { type: 'walk', x: best.x, z: best.z + 0.5 }, gameData);
  const battle = query.get('battle') ?? '';
  return site === null ? seen : { ...seen, battle: { id: battle, way, site } };
}

/** Goblins in rings around a spot, to see what a full camp costs. */
function crowd(size: number, middle: { readonly x: number; readonly z: number }): Band[] {
  const foes = Array.from({ length: size }, (_, i) => {
    const [turn, far] = [i * 2.4, 4 + Math.sqrt(i) * 2.2];
    const [x, z] = [middle.x + Math.sin(turn) * far, middle.z + Math.cos(turn) * far];
    return { id: `crowd-${i}`, foeId: i % 4 === 0 ? 'goblin-slinger' : 'goblin', x, z };
  });
  const bands: Band[] = [];
  for (let i = 0; i < size; i += 12) {
    bands.push({
      id: `crowd-of-${i}`,
      kindId: 'crowd',
      x: middle.x,
      z: middle.z,
      foes: foes.slice(i, i + 12),
    });
  }
  return bands;
}

/** Where a building or thing of a settlement is, usually of the first village. */
function spotOf(
  game: GameState,
  name: string,
  town: string = game.world.startId,
): { x: number; z: number } {
  const plan = landOf(game).planOf(town);
  return (
    plan.fixtures.find((f) => f.kind === name) ??
    plan.buildings.find((b) => b.use === name) ??
    [...plan.spots, ...plan.camps.flatMap((c) => c.spots)].find((s) => s.id === name) ?? {
      x: plan.x,
      z: plan.z,
    }
  );
}
