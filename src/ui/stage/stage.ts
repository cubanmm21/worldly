/**
 * The stage: puts the 3D world together and runs it. It draws the game state
 * and turns the player's hands into actions; it holds no rules. Each part of
 * the picture (ground, sky, plants, towns, people) is its own file; this one
 * only decides what is near enough to need.
 *
 * Depends on: three.js, core (state, land, time, world, actions, remarks), and the
 * other files in this folder.
 */
import {
  ACESFilmicToneMapping,
  Frustum,
  Group,
  Matrix4,
  PCFShadowMap,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Action } from '../../core/actions';
import { emptyOutfit, randomAppearance, townsfolkOutfit } from '../../core/appearance';
import { outfitOf } from '../../core/gear';
import type { BattleCall } from '../../core/fights';
import { isElsewhere } from '../../core/guardLog';
import { modeOf } from '../../core/reducer';
import type { GameContent } from '../../core/content';
import { Dice } from '../../core/dice';
import { FOG_CELL, isSeen } from '../../core/fog';
import { squareOf } from '../../core/walking';
import { smoothstep } from '../../core/noise';
import { dressingsNow } from '../../core/dressing';
import { landOf, METRES, type Land } from '../../core/land';
import { PLAYER_ID } from '../../core/character';
import { partyMembers, playerOf } from '../../core/party';
import { SECONDS_PER_HOUR } from '../../core/passTime';
import { randomRace } from '../../core/race';
import { animalPlaces, type AnimalPlace } from '../../core/animals';
import { columnNow, marchOf, tentsFor } from '../../core/column';
import { pointPlaces, type PointPlace } from '../../core/points';
import { postPlaces, type PostPlace } from '../../core/posts';
import { placeState, settlementOf } from '../../core/places';
import {
  castPlaces,
  cloakPlaces,
  creaturePlaces,
  type CastPlace,
  type CloakPlace,
  type CreaturePlace,
} from '../../core/tableaux';
import { escortNow } from '../../core/escorts';
import { goalOf, hasQuestToGive } from '../../core/quests';
import { residentPlaces, sceneWith, type ResidentPlace } from '../../core/residents';
import { isOnMap } from '../../core/sites';
import { luckOf, type GameState } from '../../core/state';
import { clockAt } from '../../core/time';
import { nextRemark, pointedOut, wordsOf, type Around, type Pace } from '../../core/remarks';
import { seedRng } from '../../core/rng';
import { viewPassage } from '../../core/scene';
import { countryOf, exitsFrom } from '../../core/world';
import { CameraRig, MAP_HEIGHT, USUAL_DISTANCE, type Sight } from './cameraRig';
import { CaveView } from './caveView';
import { Chart, SIGN_PIXELS } from './chart/chart';
import { Clouds } from './clouds';
import { BlazeView } from './blaze/blaze';
import { EdgeGuard } from './edge';
import { Followers, type Handed } from './followers';
import { Gauge } from './gauge';
import { Pack, type PackAnimal } from './animal/pack';
import { Camp } from './cast/camp';
import { Cast } from './cast/cast';
import { Crowd, type Person } from './crowd';
import { Escorting } from './escort';
import { Garrison } from './garrison';
import { Marching } from './marching';
import { Person as PersonActor } from './fight/person';
import { FightStage } from './fight/fightStage';
import { Figure } from './figure/figure';
import { Ground } from './ground';
import { groundColour } from './groundColour';
import { HemmedIn } from './hemmedIn';
import { between, Labels, type Label } from './labels';
import { createLook, showExplored } from './look';
import { Nature } from './nature/nature';
import { buildMotes } from './particles';
import { Finish } from './post';
import type { FightControls, FightView, Told } from '../fight/view';
import { plainWords } from '../slanted';
import type { Quality } from './quality';
import { buildBridges } from './roads';
import { Settlements } from './settlements';
import { Sky } from './sky';
import { Speech, type Speaker } from './speech';
import { Steady } from './steady';
import type { Light } from './talk/conversation';
import { TalkStage, type Partner } from './talk/talkStage';
import { Walker } from './walker';

/** Pixels a press may move and still be a click. */
const CLICK_SLOP = 6;
/** Real seconds between reports of passing time to core. */
const CLOCK_EVERY = 1;
/** The hour whose light falls on land far from the hero, so that its shape can be read. */
const AWAY_HOUR = 8;
/** From this height of the camera names show, which is to say on the map. */
const NAMES_FROM = 1000;
/** How fast the camera turns around what a film shows, in radians a second. */
const FILM_TURNS = 0.035;
/** Core puts the party somewhere if it is this far from where the hero walks, in metres. */
const PUT = 2;
/** The hero moving farther than this at once is a journey, in metres. A shorter move is just a step. */
const JOURNEY = 60;
/** Where the opening is told from: over the map, near enough to read it, in metres. */
const OPENING_HEIGHT = 1900;
/** How far the camera is in a fight: a little higher than usual, in metres. */
const FIGHT_DISTANCE = 23;
/** How near someone who called out comes to talk, in metres. */
const TALKING_DISTANCE = 1.9;
/** From how far on somebody who called out walks over to the hero, in metres. */
const COMES_OVER = 3;
/** How far the hero goes before someone they have talked to is taken out of the world, in metres. */
const LEFT_BEHIND = 90;
/** Seconds the words about a new place stay longer, for the camera to get there first. */
const ARRIVES = 2;
/** The share of the haze that lifts from what the camera turns to. */
const CLEARS = 0.6;
/** How fast the light changes on the way into a dim wood, per second. */
const GLOOM_EASE = 0.8;
/** The gloom of a wood fades between these distances of the camera, in metres. */
const GLOOM_WITHIN = [45, 110] as const;
/** Where on the picture something is plain to see without moving the camera, from the middle, of 1. */
const PLAIN = 0.8;
/** Half the width of a walking person, which keeps them out of trees, in metres. */
const BODY = 0.25;
/** How high the face of somebody is who lies on the ground, in metres. */
const LOW = 0.35;
/** How near someone must be to talk to, in metres. */
const REACH = 3.4;
/** By how much a thing may be farther than a person and still be offered first: people walk along, in metres. */
const THING_LEAD = 1.8;
/** How far down the camera must have come to people who talk for walls to stay whole. */
const LOW_FROM = 0.75;
/** Metres of camera distance within which things in front of the hero open up. */
const REVEAL_WITHIN = 140;
/** Faster than this the hero walks, in metres a second, and the camera may turn along a lane. */
const WALKS = 1;
/** Milliseconds of each frame for building the world, and the shares of it by which each part stops. */
const BUILDING = 4;
/** The same while clouds hide the view, and while the map lies over it. */
const BUILDING_UNSEEN = 14;
const BUILDING_MAP = 7;
const GROUND_SHARE = 0.5;
const TOWN_SHARE = 0.7;
const NATURE_SHARE = 0.85;
/** Room left around people when deciding whether they are in view, in metres. */
const ROOM = 3;
/** Someone to talk to is looked for every so many frames. */
const OFFER_EVERY = 6;
/** From this speed the hero runs, in metres a second. */
const RUNNING = 4.4;

/** How near a thing to use must be for its mark to show, in metres. */
const POINTS_WITHIN = 22;
/** How high above the ground marks over people are, in metres. */
const OVERHEAD = 2.45;

/** Someone or something near the player that can be used. */
interface Target {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** What E would do. */
  readonly text: string;
  readonly use: () => void;
  /** Not offered with a prompt, only by clicking: companions are always near. */
  readonly isQuiet?: true;
  /** A thing that waits to be used, not a person. */
  readonly isThing?: true;
}

/** Something near the player that can be used, for the prompt on screen. */
export interface Prompt {
  readonly text: string;
}

/** A place shown as in a film: its name, and what the hero says of it. */
export interface Cinema {
  readonly name: string;
  readonly words: string;
}

/** What the stage needs from the game around it. */
export interface StageHooks {
  /** The current game state. */
  readonly game: () => GameState;
  /** All game data. */
  readonly content: GameContent;
  /** How finely to draw, at first. `configure` changes it. */
  readonly quality: Quality;
  /** Whether the world waits, as it does while the opening is told over the map. */
  readonly waits: () => boolean;
  /** The player did one of the things that hints teach. */
  readonly onDone: (lesson: Lesson) => void;
  /** How often people speak unasked, as the player set it. */
  readonly remarks: () => Pace | 'off';
  /** Whether the camera may turn to what people speak of. */
  readonly cinematic: () => boolean;
  /** The part of the picture's height that the words of a dialogue cover, from the bottom. */
  readonly covered: () => number;
  /** A place begins to be shown as in a film, or no longer is. */
  readonly onCinema: (cinema: Cinema | undefined) => void;
  /** Applies an action to the game. */
  readonly act: (action: Action) => void;
  /** Shows what E would do now, or nothing. */
  readonly onPrompt: (prompt: Prompt | undefined) => void;
  /** The player clicked a settlement on the map. */
  readonly onPlace: (settlementId: string) => void;
  /** What is seen changed: the world around the hero, the map, or bare land elsewhere. */
  readonly onSight: (sight: Sight) => void;
  /** What the player sees of a fight changed. Nothing when there is none. */
  readonly onFight: (view: FightView | undefined) => void;
  /** Something went wrong while drawing. */
  readonly onError: (error: unknown) => void;
}

/** The things that hints teach. */
export type Lesson = 'walk' | 'run' | 'look' | 'map';

/** The 3D world on the screen. */
export class Stage {
  readonly #hooks: StageHooks;
  readonly #host: HTMLElement;
  readonly #land: Land;
  readonly #look = createLook();
  readonly #renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  readonly #scene = new Scene();
  /** Measures every frame. F3 shows it. */
  readonly gauge: Gauge;
  readonly #rig = new CameraRig();
  readonly #hemmed = new HemmedIn();
  readonly #sky: Sky;
  readonly #ground: Ground;
  readonly #caves: CaveView;
  readonly #settlements: Settlements;
  readonly #blaze: BlazeView;
  readonly #nature: Nature;
  readonly #finish: Finish;
  readonly #chart: Chart;
  readonly #clouds: Clouds;
  /** How dark the clouds are, which eases as the view goes elsewhere. */
  #dusk = 0;
  /** Everything that is only seen near the hero. */
  readonly #near = new Group();
  /** What was seen in the last frame. */
  #sight: Sight = 'hero';
  readonly #labels: Labels;
  readonly #walker: Walker;
  readonly #edge: EdgeGuard;
  readonly #crowd: Crowd;
  readonly #followers: Followers;
  readonly #garrison: Garrison;
  readonly #cast: Cast;
  readonly #camp: Camp;
  readonly #escort: Escorting;
  /** Where everyone on foot was in the last frame. */
  readonly #stood = new WeakMap<object, { x: number; z: number }>();
  readonly #pack: Pack;
  readonly #fights: FightStage;
  readonly #hero: Figure;
  readonly #heroSpeaks: Speaker;
  /** People waiting with something to say, by encounter. */
  readonly #waiting = new Map<string, Figure>();
  /** Who of them the hero is talking to, and how they walk up to do so. */
  #talking: { readonly figure: Figure; readonly walker: Walker } | undefined;
  /** Whoever the hero is talking to. */
  #partner: Partner | undefined;
  readonly #talk: TalkStage;
  /** The passage being told. Worked out anew only when the game changes. */
  #passage = { id: '', text: '' };
  #residents: readonly ResidentPlace[] = [];
  #posts: readonly PostPlace[] = [];
  #castAt: readonly CastPlace[] = [];
  #creaturesAt: readonly CreaturePlace[] = [];
  #cloaksAt: readonly CloakPlace[] = [];
  #marching: Marching | undefined;
  #marchingDoes: 'march' | 'halt' | 'disperse' | undefined;
  #animals: readonly AnimalPlace[] = [];
  #points: readonly PointPlace[] = [];
  /** Where the quest that is followed leads, and marks over those with one to give. */
  #questLabels: { readonly label: Label; readonly personId?: string }[] = [];
  /** The marks over things to use nearby, by their IDs. */
  #pointLabels = new Map<string, Label>();
  readonly #heroAt = new Vector3();
  /** The spot that a film shows instead of the hero, if it is on and has one. */
  #filmed: Vector3 | undefined;
  /** Whether the camera is held on a fire that is seen from a hill, and if the player has had enough of it. */
  #watches: 'not' | 'now' | 'no more' = 'not';
  /** The picture of the film that is on. */
  #picture: GameState['film'][number] | undefined;
  readonly #cleanUp = new AbortController();
  readonly #steady = new Steady();
  #quality: Quality;
  readonly #view = new Frustum();
  readonly #viewMatrix = new Matrix4();
  readonly #ball = new Sphere(new Vector3(), ROOM);
  #frame = 0;
  /** Keys held down. */
  readonly #keys = new Set<string>();
  readonly #pointers = new Map<number, Vector2>();
  #dragged = 0;
  #dragButton = 0;
  /** The state last drawn, to notice what changed. */
  #seen: GameState | undefined;
  #encounterLabels: Label[] = [];
  /** Marks the player when they are too small to see. Its position is kept up to date. */
  readonly #you: Label = {
    at: this.#heroAt,
    text: '',
    kind: 'you',
    rank: 0,
    shown: between(NAMES_FROM, 60000),
  };
  #placeLabels: Label[] = [];
  #offered: Target | undefined;
  /** The place that is being shown as in a film. */
  #cinema: Cinema | undefined;
  /** What anyone nearby is saying, and the bubble last put among the labels. */
  readonly #speech = new Speech();
  #bubble: Label | undefined;
  #sinceClock = 0;
  #last = 0;
  /** The time of day last shown, which eases after jumps in time. */
  #hour: number;
  /** How dim and misty it is around the hero. It eases after them. */
  #gloom = 0;

  constructor(host: HTMLElement, labelHost: HTMLElement, hooks: StageHooks) {
    this.#host = host;
    this.#hooks = hooks;
    this.#quality = hooks.quality;
    const game = hooks.game();
    this.#land = landOf(game);
    this.#hour = hourOf(game);
    this.#labels = new Labels(labelHost);

    const renderer = this.#renderer;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    host.append(renderer.domElement);
    this.gauge = new Gauge(renderer, labelHost);

    this.#sky = new Sky(this.#look);
    this.#ground = new Ground(this.#land, this.#look);
    this.#caves = new CaveView(this.#land, this.#look, this.#ground);
    this.#finish = new Finish(renderer, this.#scene, this.#rig.camera);
    // Settlements stand on the ground; everyone else on it, or on the floor of a room.
    this.#settlements = new Settlements(
      this.#land,
      this.#look,
      (x, z) => this.#ground.surfaceAt(x, z),
      Object.values(hooks.content.dressings),
    );
    this.#settlements.dress(dressingsNow(game, hooks.content));
    const surface = (x: number, z: number): number => this.#surfaceAt(x, z);
    this.#blaze = new BlazeView(this.#look, hooks.content, this.#settlements, (x, z) =>
      this.#ground.surfaceAt(x, z),
    );
    this.#nature = new Nature(
      this.#land,
      this.#look,
      (x, z) => cultureAt(this.#land, x, z),
      (x, z, into) => groundColour(this.#land.groundAt(x, z), x, z, into),
      surface,
      hooks.quality,
    );
    this.#crowd = new Crowd(this.#land, this.#look, surface, hooks.content.races, hooks.quality);
    this.#followers = new Followers(this.#land, this.#look, hooks.content, surface, (x, z) =>
      this.#isBarred(x, z),
    );
    this.#garrison = new Garrison(
      this.#land,
      this.#look,
      surface,
      hooks.content.looks,
      hooks.quality,
    );
    this.#cast = new Cast(
      this.#land,
      this.#look,
      surface,
      hooks.content,
      cultureOfHome(this.#land, game),
      hooks.quality,
    );
    this.#camp = new Camp(this.#look, surface, hooks.content.foes, hooks.quality.figureRange);
    this.#escort = new Escorting(
      this.#land,
      this.#look,
      surface,
      (x, z) => this.#nature.trunkNear(x, z, BODY),
      hooks.quality,
    );
    this.#pack = new Pack(this.#land, this.#look, surface);
    this.#talk = new TalkStage(this.#land, surface, (x, z, reach) =>
      this.#nature.thingsNear(x, z, reach),
    );
    const player = playerOf(game);
    this.#hero = new Figure(player.appearance, outfitOf(hooks.content, player), this.#look);
    this.#hero.heightAt = surface;
    // `heroAt` is moved every frame, so this always says where the hero is.
    this.#heroSpeaks = new HeroSpeaker(this.#hero, this.#heroAt);
    this.#fights = new FightStage({
      content: hooks.content,
      look: this.#look,
      hero: new PersonActor(this.#hero),
      heightAt: surface,
      thingsNear: (x, z, reach) => this.#nature.thingsNear(x, z, reach),
      memberOf: (id) => {
        // A game that was saved in the middle of a fight begins with nobody there yet.
        this.#gather(hooks.game());
        const person = this.#followers.need(id);
        return person && new PersonActor(person.figure, { owned: true });
      },
      places: () =>
        Object.fromEntries(this.#followers.people.map(({ id, x, z }) => [id, { x, z }])),
      take: (id) => this.#take(id),
      isShownDead: (id) => this.#cast.shows(id),
      giveBack: (id, handed) => {
        this.#giveBack(id, handed);
      },
      settle: (id, seat) => {
        if (seat) this.#followers.settle(id, seat, seat.facing);
        else this.#followers.release(id);
      },
      act: hooks.act,
      onView: hooks.onFight,
      onLabels: () => {
        this.#relabel();
      },
    });
    this.#chart = new Chart(this.#land, this.#look, game.seed);
    this.#rig.explored = this.#chart.explored;
    this.#clouds = new Clouds(this.#look);
    this.#scene.add(this.#sky.group, this.#ground.group, this.#settlements.group, this.#near);
    this.#near.add(
      this.#caves.group,
      buildBridges(this.#land, this.#look),
      buildMotes(this.#look),
      this.#blaze.group,
      this.#nature.group,
      this.#crowd.group,
      this.#followers.group,
      this.#garrison.group,
      this.#cast.group,
      this.#camp.group,
      this.#escort.group,
      this.#pack.group,
      this.#fights.group,
      this.#hero.group,
    );

    this.#edge = new EdgeGuard(hooks.game, hooks.content);
    this.#walker = new Walker(
      this.#land,
      game.position,
      (x, z) => this.#isBarred(x, z),
      (x, z) => {
        this.#edge.note(x, z);
        // The step before may have made someone call out: then the hero stays where that was.
        if (!isTalking(hooks.game())) hooks.act({ type: 'walk', x, z });
      },
    );
    // Outside a settlement, begin by looking the way on: to whoever is about to call out, or
    // to the nearest settlement.
    if (!game.inTown) {
      const way = game.encounters.find((e) => e.hails) ?? squareOf(game, game.placeId);
      this.#walker.facing = Math.atan2(way.x - this.#walker.x, way.z - this.#walker.z);
      this.#rig.face(this.#walker.facing + Math.PI);
    }
    this.#placeHero();
    this.#rig.jumpTo(this.#heroAt);
    this.#rig.goTo(hooks.waits() ? OPENING_HEIGHT : USUAL_DISTANCE, true);
    this.#listen();
    this.configure(hooks.quality);
    this.#caves.settle(this.#heroAt.x, this.#heroAt.z);
    this.#rig.update(0, this.#heroAt, (x, z) => this.#caves.seenAt(x, z));
    this.#ground.settle(this.#rig.camera.position);
    this.#settlements.settle(this.#heroAt.x, this.#heroAt.z);
    this.#nature.prepare(this.#heroAt.x, this.#heroAt.z, USUAL_DISTANCE);
    this.#finish.warmUp();
    this.#chart.warmUp(renderer);
    renderer.setAnimationLoop((now) => {
      try {
        this.draw(now);
      } catch (error) {
        // Stop instead of failing sixty times a second.
        renderer.setAnimationLoop(null);
        hooks.onError(error);
      }
    });
  }

  /** The camera, for moves such as the opening. */
  get rig(): CameraRig {
    return this.#rig;
  }

  /** What the controls of a fight can do. */
  get fight(): FightControls {
    return this.#fights.controls;
  }

  /** Whether something of a fight is still being shown. */
  get isFightPlaying(): boolean {
    return this.#fights.isPlaying;
  }

  /** What a fight has shown so far. */
  get fightTold(): readonly Told[] {
    return this.#fights.told;
  }

  /** Changes how finely the world is drawn. */
  configure(quality: Quality): void {
    this.#quality = quality;
    this.#sky.configure(quality);
    this.#settlements.configure(quality);
    this.#blaze.configure(quality);
    this.#nature.configure(quality);
    this.#crowd.configure(quality);
    this.#garrison.configure(quality);
    this.#cast.configure(quality);
    this.#camp.configure(quality.figureRange);
    this.#escort.configure(quality);
    this.#marching?.configure(quality);
    this.#finish.configure(quality);
    this.#steady.share = 1;
    this.#resize();
  }

  /** Whether part of what is in view is still being built. */
  get busy(): boolean {
    if (this.#rig.sight === 'map') return this.#chart.busy;
    if (this.#rig.sight === 'away') return this.#ground.busy;
    const parts = [
      this.#ground,
      this.#caves,
      this.#settlements,
      this.#blaze,
      this.#nature,
      this.#crowd,
      this.#garrison,
      this.#cast,
      this.#camp,
      this.#escort,
    ];
    return parts.some((part) => part.busy) || (this.#marching?.busy ?? false);
  }

  /** Brings the view back to the hero. */
  comeHome(): void {
    this.#rig.comeHome();
  }

  /** What it draws with, for the trials to wait on. */
  get gl(): WebGLRenderingContext | WebGL2RenderingContext {
    return this.#renderer.getContext();
  }

  /** Stops drawing and frees everything. */
  dispose(): void {
    this.#walker.settle();
    this.#cleanUp.abort();
    this.#renderer.setAnimationLoop(null);
    this.#labels.dispose();
    this.#caves.dispose();
    this.#ground.dispose();
    this.#blaze.dispose();
    this.#settlements.dispose();
    this.#nature.dispose();
    this.#crowd.dispose();
    this.#followers.dispose();
    this.#garrison.dispose();
    this.#cast.dispose();
    this.#camp.dispose();
    this.#escort.dispose();
    this.#marching?.dispose();
    this.#pack.dispose();
    this.#fights.dispose();
    this.#hero.dispose();
    for (const figure of this.#waiting.values()) figure.dispose();
    this.#finish.dispose();
    this.#chart.dispose();
    this.#clouds.dispose();
    this.gauge.dispose();
    this.#renderer.dispose();
    // Browsers allow only a few of these at once, and free them late by themselves.
    this.#renderer.forceContextLoss();
    this.#renderer.domElement.remove();
  }

  /** Uses whatever the prompt offers. */
  use(): void {
    if (this.#offered) this.#approach(this.#offered.id);
  }

  /** Moves everything on to a moment, in milliseconds, and draws it. Called every frame. */
  draw(now: number): void {
    // A limit leaves out frames of a faster screen; half a frame early still counts.
    const wanted = 1000 / this.#quality.mostFrames;
    const since = now - this.#last;
    if (since >= 0 && since < wanted - 6) return;
    this.gauge.begin();
    const began = performance.now();
    const seconds = Math.max(0, Math.min(0.1, since / 1000 || 0));
    this.#last = now;
    const game = this.#hooks.game();
    const look = this.#look;
    look.uTime.value += seconds;

    if (game !== this.#seen) this.#notice(game);
    // The camera looks for as long as the words last, unless the player takes it back sooner.
    this.#watchFire();
    if (this.#rig.looking && !this.#speech.label && this.#watches !== 'now') {
      this.#rig.look(undefined);
    }
    if (this.#cinema && !this.#rig.looking) this.#show(undefined);
    // Dialogue holds the world still; everything else lets it run.
    const fighting = this.#fights.isOn;
    const isOut = ['town', 'wild', 'journey'].includes(modeOf(game));
    const free = isOut && !this.#hooks.waits() && !fighting;
    const steering = free ? this.#edge.steer(seconds, this.#steering(), this.#walker) : STILL;
    this.#walker.update(seconds, steering, this.#hemmed.heading(this.#rig.heading, steering));
    if (free) {
      this.#runClock(seconds);
      if (this.#fights.checkNoticed(game)) this.#walker.stop();
    } else if (modeOf(game) === 'called' && !this.#hooks.waits()) {
      this.#walker.settle();
      if (game.call !== null) this.#fights.start(this.#hooks.game(), game.call, 'them');
      else this.#fights.startCalled(this.#hooks.game());
    }
    this.#placeHero();

    const surface = (x: number, z: number): number =>
      this.#settlements.floorAt(x, z) ?? this.#caves.seenAt(x, z);
    this.#converse(seconds, game);
    if (this.#filmed) this.#rig.turn(seconds * FILM_TURNS);
    const watched = fighting ? this.#fights.watched : (this.#filmed ?? this.#heroAt);
    this.#findRoom(seconds, free);
    this.#rig.update(seconds, watched, surface);
    const { camera, focus, distance, sight, cloud, height } = this.#rig;
    const near = sight === 'hero';
    if (sight !== this.#sight) this.#lookAt(sight);
    look.uPlayer.value.copy(fighting ? this.#fights.watched : this.#heroAt);
    // Walls and roofs open up in front of the hero, for as long as the hero can be made out.
    look.uReveal.value =
      !near || this.#filmed || distance > REVEAL_WITHIN ? 0 : this.#rig.close > LOW_FROM ? 2 : 1;
    look.uHazeDensity.value =
      (0.0011 / Math.max(1, distance / 120)) * (1 - CLEARS * (near ? this.#rig.shown : 0));
    this.#frame += 1;
    camera.updateMatrixWorld();
    this.#view.setFromProjectionMatrix(
      this.#viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    // One allowance for everything that is built, so that parts of it never add up to a late frame.
    const start = performance.now();
    const allowed = cloud >= 1 ? BUILDING_UNSEEN : sight === 'map' ? BUILDING_MAP : BUILDING;
    // Under the map nothing of the land is needed. Where the hero is stays as it was.
    // Elsewhere there is nothing but ground to build.
    const share = near ? GROUND_SHARE : 1;
    if (sight !== 'map') this.#ground.update(camera.position, start + allowed * share);
    this.#caves.update(seconds, this.#heroAt.x, this.#heroAt.z, start + allowed * TOWN_SHARE);
    this.#settlements.update(camera, this.#heroAt.x, this.#heroAt.z, start + allowed * TOWN_SHARE);
    this.#blaze.update(seconds, start + allowed * TOWN_SHARE);
    // A film may look at something far away, but the grass before the lens belongs to the picture.
    const by = this.#rig.isFilming ? camera.position : focus;
    const away = this.#rig.isFilming ? USUAL_DISTANCE : distance;
    if (near) this.#nature.update(by.x, by.z, away, start + allowed * NATURE_SHARE);

    // The clock can jump by hours; the sun then sweeps across instead.
    const target =
      hourOf(this.#hooks.game()) + (this.#sinceClock / SECONDS_PER_HOUR) * (free ? 1 : 0);
    const gap = ((((target - this.#hour) % 24) + 36) % 24) - 12;
    this.#hour =
      (this.#hour + (Math.abs(gap) < 0.05 ? gap : gap * (1 - Math.exp(-seconds * 2.2))) + 24) % 24;
    this.#sky.burn(this.#blaze, camera.position);
    this.#sky.update(
      sight === 'away' ? AWAY_HOUR : this.#hour,
      focus,
      Math.min(420, Math.max(26, distance * 1.15)),
      this.#gloomHere(seconds, near, distance),
    );

    this.#followers.work(start + allowed);
    this.#escort.work(start + allowed);
    this.#fights.update(seconds, this.#heroAt, start + allowed);
    if (!fighting) this.#pose(seconds);
    else this.#heroAt.copy(this.#hero.group.position);
    this.#crowd.update({
      seconds,
      x: this.#heroAt.x,
      z: this.#heroAt.z,
      hour: this.#hour,
      residents: this.#residents,
      isElsewhere: this.#isAway,
      filmed: this.#filmed,
      isDeserted: this.#isDeserted,
      talking: isTalking(game) ? this.#partner : undefined,
      seenFrom: this.#seenFrom,
      deadline: start + allowed,
    });
    if (!fighting) {
      this.#followers.update({
        seconds,
        x: this.#heroAt.x,
        z: this.#heroAt.z,
        facing: this.#walker.facing,
        speed: this.#walker.speed,
        talking: isTalking(game) ? (this.#partner ?? {}) : undefined,
        seenFrom: this.#seenFrom,
      });
    }
    const soldiers = {
      seconds,
      x: this.#heroAt.x,
      z: this.#heroAt.z,
      seenFrom: this.#seenFrom,
      deadline: start + allowed,
    };
    this.#garrison.update({ ...soldiers, posts: this.#posts });
    this.#cast.update({
      ...soldiers,
      places: this.#castAt,
      cloaks: this.#cloaksAt,
      filmed: this.#filmed,
    });
    this.#camp.update({ ...soldiers, places: this.#creaturesAt, isHidden: cloud > 0.4 });
    if (!fighting) {
      this.#escort.update({
        ...soldiers,
        speed: this.#walker.speed,
        talking: isTalking(game) ? (this.#partner ?? {}) : undefined,
      });
    }
    if (this.#marching && this.#marchingDoes) {
      this.#marching.update({ ...soldiers, doing: this.#marchingDoes });
    }
    this.#pack.update({
      seconds,
      x: this.#heroAt.x,
      z: this.#heroAt.z,
      hour: this.#hour,
      animals: this.#animals,
      people: this.#crowd.people,
      talking: isTalking(this.#hooks.game()),
      deadline: start + allowed,
    });
    if (near) this.#tread(seconds);
    this.#followPeople();
    this.#speech.update(seconds);
    if (this.#speech.label !== this.#bubble) this.#relabel();
    this.#chart.work(start + allowed);
    this.#rig.ready = !this.busy;

    const { clientWidth: wide, clientHeight: high } = this.#host;
    if (sight === 'map') this.#chart.render(this.#renderer, focus, this.#rig.half, wide, high);
    else {
      const flat = near ? Math.min(1, Math.max(0, (distance - 60) / 500)) : 1;
      this.#finish.centre = this.#rig.centre;
      // What the camera turned to stands high on the picture, and must be sharp there.
      const still = near ? Math.max(this.#rig.shown, this.#rig.close) : 0;
      this.#finish.tilt = (1 - flat * 0.93) * (1 - 0.9 * still);
      const heat = near && !this.#filmed ? this.#blaze.heatAt(this.#heroAt.x, this.#heroAt.z) : 0;
      this.#finish.heat += (Math.min(1, heat) - this.#finish.heat) * (1 - Math.exp(-seconds * 4));
      if (this.#finish.heat < 0.004) this.#finish.heat = 0;
      this.#finish.render(look.uNight.value, look.uTime.value);
    }
    const dusk = near ? look.uNight.value : 0;
    this.#dusk += (dusk - this.#dusk) * (1 - Math.exp(-seconds * 3));
    this.#clouds.render(this.#renderer, cloud, height, this.#dusk);
    this.#labels.update(
      sight === 'map' ? this.#chart.camera : camera,
      height,
      // No marks over a film.
      sight === 'away' || this.#picture ? 0 : 1 - cloud,
      wide,
      high,
    );
    this.gauge.end();
    const work = performance.now() - began;
    if (this.#steady.note(since, work, Math.max(wanted, 1000 / 60), this.#quality.leastSharpness)) {
      this.#resize();
    }
  }

  /** Brings the camera out from behind houses, unless something else has the say over it. */
  #findRoom(seconds: number, free: boolean): void {
    const rig = this.#rig;
    if (!free || !rig.isFollowing || this.#filmed) {
      rig.nearer = this.#hemmed.rest(seconds);
      return;
    }
    const { x, y, z } = this.#heroAt;
    const { facing, speed } = this.#walker;
    const { turn, nearer } = this.#hemmed.update(
      {
        ...{ seconds, x, y, z, facing, walks: speed > WALKS },
        ...{ yaw: rig.yaw, untouched: rig.untouched, ...rig.free },
      },
      this.#settlements.standing(),
    );
    rig.drift(turn);
    rig.nearer = nearer;
  }

  /** How high one stands at a spot: on the ground, or on the floor of a room. */
  #surfaceAt(x: number, z: number): number {
    return this.#settlements.floorAt(x, z) ?? this.#ground.surfaceAt(x, z);
  }

  /**
   * How far a spot is from the camera, or infinity if it is out of view. Through the long
   * lens of a film it counts as nearer, as it looks: people there are not to be drawn coarsely.
   */
  readonly #seenFrom = (x: number, y: number, z: number): number => {
    if (this.#sight !== 'hero') return Infinity;
    this.#ball.center.set(x, y + 1, z);
    if (!this.#view.intersectsSphere(this.#ball)) return Infinity;
    return this.#ball.center.distanceTo(this.#rig.camera.position) * this.#rig.remoteness;
  };

  /** Changes from one view to another. Clouds hide it. */
  #lookAt(sight: Sight): void {
    this.#sight = sight;
    const near = sight === 'hero';
    this.#look.uAway.value = sight === 'away' ? 1 : 0;
    this.#near.visible = near;
    this.#settlements.shown = near;
    this.#offer();
    this.#hooks.onSight(sight);
  }

  /** Reacts to a new game state. */
  #notice(game: GameState): void {
    const before = this.#seen;
    this.#seen = game;
    this.#settlements.dress(dressingsNow(game, this.#hooks.content));
    // Every action copies the state, so this looks at what is in it.
    if (!before || game.explored.some((word, i) => word !== before.explored[i])) {
      showExplored(this.#look, game.explored);
      this.#chart.note(game);
      this.#rig.open = this.#chart.open;
    } else if (game.visited.length !== before.visited.length) this.#chart.note(game);
    if (game.flags !== before?.flags) this.#settlements.notice(game.flags);
    // The morning after comes behind closed clouds.
    if (this.#blaze.notice(game)) this.#rig.cutTo(this.#heroAt);
    this.#noticeFight(game, before);
    const { x, z } = game.position;
    // Core moved the party farther than a walk would: a journey, for example, or a scene that
    // puts them somewhere near by.
    const moved = Math.hypot(x - this.#walker.x, z - this.#walker.z);
    const old = before?.position;
    const isPut = !game.fight && !before?.fight && old && (old.x !== x || old.z !== z);
    if (moved > (isPut ? PUT : 14)) {
      this.#walker.placeAt({ x, z });
      this.#followers.gather({ x, z });
    }
    if (before && moved > JOURNEY) {
      this.#rig.cutTo(new Vector3(x, Math.max(0, this.#ground.surfaceAt(x, z)), z));
    }
    // Something wants the hero's attention, or they have arrived.
    if (before && ((isTalking(game) && !before.scene) || (!game.journey && before.journey))) {
      this.#rig.comeHome();
    }
    this.#film(game, before);
    if (
      !before ||
      game.visited.length !== before.visited.length ||
      game.placeId !== before.placeId ||
      this.#sitesKnown(game) !== this.#sitesKnown(before)
    ) {
      this.#placeLabels = this.#namePlaces(game);
    }
    if (
      !before ||
      game.encounters.length !== before.encounters.length ||
      !sameEncounters(game, before)
    ) {
      this.#encounterLabels = game.encounters.map((e) => ({
        at: new Vector3(e.x, this.#surfaceAt(e.x, e.z) + 2.35, e.z),
        text: '!',
        kind: 'mark',
        rank: 0,
        shown: between(0, 110),
        onClick: () => {
          this.#approach(e.id);
        },
      }));
    }
    const player = playerOf(game);
    this.#hero.setOutfit(outfitOf(this.#hooks.content, player));
    this.#attend(game);
    this.#residents = residentPlaces(game, this.#hooks.content);
    this.#castAt = castPlaces(game, this.#hooks.content);
    this.#cloaksAt = cloakPlaces(game, this.#hooks.content);
    this.#creaturesAt = creaturePlaces(game, this.#hooks.content);
    this.#escort.attend(
      escortNow(game, this.#hooks.content),
      this.#hooks.content.residents,
      (id) => !this.#isElsewhere(id),
      (id) => this.#crowd.release(id),
      (id, handed) => this.#giveBack(id, handed),
    );
    this.#animals = animalPlaces(game, this.#hooks.content);
    this.#points = pointPlaces(game, this.#hooks.content);
    this.#markQuests(game);
    this.#posts = postPlaces(game, this.#hooks.content);
    this.#noticeColumn(game);
    this.#placeWaiting(game, before);
    if (game.scene && !before?.scene) this.#beckon(game);
    if (!game.scene) {
      this.#partner = undefined;
      if (before?.scene) this.#crowd.call(undefined);
    }
    // Whoever joins in the middle of a dialogue goes from the crowd to the followers.
    else if (game.party.length !== before?.party.length) {
      this.#partner = this.#partnerIn(game) ?? this.#partner;
    }
    this.#passage = {
      id: game.scene ? `${game.scene.sceneId}/${game.scene.passageId}` : '',
      text: plainWords(viewPassage(game, this.#hooks.content)?.text ?? ''),
    };
    if (game.scene) this.#speech.hush();
    else if (before && game.remarks.count !== before.remarks.count) this.#hear(game);
    this.#relabel();
  }

  /** Whether something that core does not know of is in the way: a trunk, or what the story put there. */
  #isBarred(x: number, z: number): boolean {
    return this.#nature.trunkNear(x, z, BODY) || this.#settlements.isBarred(x, z);
  }

  /** How much the trees around the hero dim what is shown. Whoever looks from high above sees over them. */
  #gloomHere(seconds: number, near: boolean, distance: number): number {
    const { x, z } = this.#filmed ?? this.#heroAt;
    const gloom = this.#land.gloomAt(x, z);
    this.#gloom += (gloom - this.#gloom) * (1 - Math.exp(-seconds * GLOOM_EASE));
    return near ? this.#gloom * (1 - smoothstep(GLOOM_WITHIN[0], GLOOM_WITHIN[1], distance)) : 0;
  }

  /** Shows the conversation of the hero, if there is one. */
  #converse(seconds: number, game: GameState): void {
    const talking = isTalking(game);
    // A game that was saved in the middle of a dialogue goes on with it.
    if (talking) this.#partner ??= this.#partnerIn(game);
    // In a battle, what has just happened is shown first.
    const them = talking && !this.#fights.isPlaying ? this.#partner : undefined;
    this.#rig.converse(them);
    if (!them) {
      this.#talk.end(this.#speech);
      return;
    }
    const isElse = (p: { readonly x: number; readonly z: number }): boolean =>
      p !== them && Math.abs(p.x - them.x) < 12 && Math.abs(p.z - them.z) < 12;
    this.#talk.update(
      {
        seconds,
        hero: this.#heroSpeaks,
        them,
        text: this.#passage.text,
        passage: this.#passage.id,
        covered: this.#hooks.covered(),
        light: this.#lightAt(them.x, them.z),
        isLively: this.#hooks.cinematic(),
        others: [
          ...this.#folk.filter(isElse),
          ...this.#followers.people.filter(isElse),
          ...this.#pack.near.filter(isElse),
        ],
      },
      this.#rig,
      this.#speech,
    );
    const { uFaces } = this.#look;
    uFaces.value[0].set(this.#heroAt.x, this.#heroAt.y + 1.5, this.#heroAt.z);
    const ground = this.#ground.surfaceAt(them.x, them.z);
    uFaces.value[1].set(them.x, ground + (them.figure ? 1.5 : (them.tall ?? 0.5)), them.z);
  }

  /** Looks at a village on fire from where all of it is seen, until the player takes the camera or walks on. */
  #watchFire(): void {
    const seen = this.#blaze.seenFrom(this.#heroAt.x, this.#heroAt.z);
    if (!seen || this.#filmed || this.#cinema) {
      this.#watches = 'not';
      return;
    }
    if (this.#watches === 'not' && this.#rig.sight === 'hero' && this.#rig.cloud === 0) {
      this.#watches = 'now';
      this.#rig.look(seen, 'grand');
    } else if (this.#watches === 'now' && !this.#rig.looking) this.#watches = 'no more';
  }

  /** Takes the camera to what a film shows, and back to the hero after it. */
  #film(game: GameState, before: GameState | undefined): void {
    const [picture] = modeOf(game) === 'film' ? game.film : [];
    if (!picture) {
      if (this.#filmed) this.#rig.cutTo(this.#heroAt);
      this.#filmed = this.#picture = undefined;
      return;
    }
    if (!before || modeOf(before) !== 'film') this.#rig.comeHome();
    // One without a spot goes on with what is seen already.
    const { x, z, view } = picture;
    if (x === undefined || z === undefined) return;
    // The state is copied with every action, so the picture is told by what it says.
    if (this.#filmed && picture.words === this.#picture?.words) return;
    const [wasOn, isSame] = [this.#filmed, this.#filmed?.x === x && this.#filmed.z === z];
    this.#picture = picture;
    if (isSame && !view) return;
    const on = (px: number, pz: number, up: number): Vector3 =>
      new Vector3(px, Math.max(0, this.#ground.surfaceAt(px, pz)) + up, pz);
    this.#filmed = on(x, z, 0);
    const shot = view && {
      from: on(view.x, view.z, view.high),
      aim: on(x, z, view.aim),
      lens: view.lens,
      drift: view.drift,
    };
    // Clouds hide the way there. From then on one picture simply follows the other.
    if (wasOn && shot) this.#rig.followWith(this.#filmed, shot);
    else this.#rig.cutTo(this.#filmed, shot);
  }

  /** Has a resident who called out from some way off come to the hero to talk. */
  #beckon(game: GameState): void {
    const partner = this.#partnerIn(game);
    const person = this.#crowd.people.find((p) => p === partner);
    if (!person || this.#partner) return;
    const { x, z } = this.#walker;
    const far = Math.hypot(person.x - x, person.z - z);
    this.#walker.stop();
    this.#walker.facing = Math.atan2(person.x - x, person.z - z);
    if (far < COMES_OVER) return;
    // Straight ahead, or a little to one side where something stands in the way.
    const ahead = Math.atan2(person.x - x, person.z - z);
    const to = [0, 0.5, -0.5, 1, -1, 1.6, -1.6]
      .map((aside) => ({
        x: x + Math.sin(ahead + aside) * TALKING_DISTANCE,
        z: z + Math.cos(ahead + aside) * TALKING_DISTANCE,
      }))
      .find((spot) => this.#land.canWalk(x, z, spot.x, spot.z));
    if (to) this.#crowd.call(person, to, x, z);
  }

  /** Whom the dialogue under way is with, if they are on the stage. */
  #partnerIn({ scene, bands }: GameState): Partner | undefined {
    const whom = scene?.with;
    switch (whom?.kind) {
      case 'person':
        // In the middle of a battle they are among those who fight.
        return (
          this.#fights.friend(whom.id) ??
          this.#partnerOf(
            [...this.#followers.people, ...this.#escort.people, ...this.#crowd.people].find(
              (p) => p.resident?.id === whom.id,
            ),
          )
        );
      case 'point': {
        const at = this.#points.find((p) => p.point.id === whom.id);
        return at && { x: at.x, z: at.z };
      }
      case 'guard': {
        const first = bands.find((b) => b.kindId === whom.id)?.foes[0];
        return first && this.#fights.partner(first.id);
      }
      default:
        return undefined;
    }
  }

  /** Whom the camera shows while the hero talks to someone. Whoever lies on the ground does not get up. */
  #partnerOf(person: Person | undefined): Partner | undefined {
    const place = this.#residents.find((r) => r.resident === person?.resident);
    return person && place?.doing === 'sleep' ? { x: person.x, z: person.z, tall: LOW } : person;
  }

  /** Whether a resident is not in the crowd: elsewhere, or walking along with the hero. */
  readonly #isAway = (id: string): boolean => this.#isElsewhere(id) || this.#escort.has(id);

  /** Whether nobody walks the lanes of a settlement any more, because the story has burnt it. */
  readonly #isDeserted = (settlementId: string): boolean => {
    const game = this.#hooks.game();
    return Object.keys(game.places).some(
      (id) =>
        placeState(game, id) !== 'whole' &&
        settlementOf(game, this.#hooks.content, id) === settlementId,
    );
  };

  /** Takes the figure of a resident out of the crowd, or from those who walk along. */
  #take(id: string): Handed | undefined {
    return this.#escort.release(id) ?? this.#crowd.release(id);
  }

  readonly #isElsewhere = (id: string): boolean =>
    isElsewhere(this.#hooks.game(), this.#hooks.content, id);

  /** Has the companions of the party there, and lets those go who left it. */
  #attend(game: GameState): void {
    // In a fight they are where the fight has them.
    if (!game.fight) this.#gather(game);
  }

  #gather(game: GameState): void {
    this.#followers.attend(
      partyMembers(game).filter((m) => m.id !== PLAYER_ID),
      this.#walker,
      (id) => this.#take(id),
      (id, handed) => this.#giveBack(id, handed),
    );
  }

  /** Gives the crowd a resident who is no longer elsewhere. Returns whether there is one. */
  #giveBack(id: string, handed: Handed): boolean {
    const resident = this.#hooks.content.residents[id];
    if (!resident || this.#isElsewhere(id)) return false;
    this.#crowd.adopt(resident, handed);
    return true;
  }

  /** Talks to a companion, wherever they are. */
  talkTo(id: string): void {
    const person = this.#followers.people.find((p) => p.id === id);
    if (!person || !this.#hasWords(person)) return;
    this.#walker.settle();
    this.#walker.stop();
    this.#walker.facing = Math.atan2(person.x - this.#walker.x, person.z - this.#walker.z);
    this.#followers.turnTo(id, this.#walker);
    this.#partner = person;
    this.#hooks.act({ type: 'talk', residentId: id });
  }

  /** The way to what lights a face: the sun, the nearest lamp by night, or else the moon. */
  #lightAt(x: number, z: number): Light {
    const night = this.#look.uNight.value;
    const lamp = night > 0.5 ? this.#settlements.lampNear(x, z) : undefined;
    if (lamp) {
      const way = lamp.clone().sub(new Vector3(x, this.#ground.surfaceAt(x, z) + 1.5, z));
      return { ...way.normalize(), glare: 0.3 };
    }
    const { x: east, y: up, z: south } = this.#sky.direction;
    return { x: east, y: up, z: south, glare: 1 - night * 0.8 };
  }

  /** Whether a fight waits for the player to decide. */
  get isYourTurn(): boolean {
    return this.#fights.isYours;
  }

  /** Begins a battle of the story around a spot, such as the middle of a camp. */
  startBattle(call: Omit<BattleCall, 'things'>): void {
    this.#fights.startBattle(call);
  }

  /** Sees to it that the column core wants on the road is there, and no other. */
  #noticeColumn(game: GameState): void {
    const now = columnNow(game, this.#hooks.content);
    this.#marchingDoes = now?.doing;
    if (now?.column === this.#marching?.column) return;
    this.#marching?.dispose();
    this.#marching = undefined;
    if (!now) return;
    this.#marching = new Marching(now.column, marchOf(game, now.column, this.#hooks.content), {
      land: this.#land,
      look: this.#look,
      heightAt: (x, z) => this.#ground.surfaceAt(x, z),
      looks: this.#hooks.content.looks,
      tents: tentsFor(game, this.#hooks.content, now.column.camp),
      cultureId: cultureOfHome(this.#land, game),
      quality: this.#quality,
    });
    this.#near.add(this.#marching.group);
  }

  /** Everyone on foot around the hero who is no companion and no foe. */
  get #folk(): readonly Person[] {
    const marching = this.#marching?.people ?? [];
    return [
      ...this.#crowd.people,
      ...this.#escort.people,
      ...this.#garrison.people,
      ...this.#cast.people,
      ...marching,
    ];
  }

  /** Goes over to a fight that has begun, or back from one that is over. */
  #noticeFight(game: GameState, before: GameState | undefined): void {
    if (game.fight && !before?.fight) {
      this.#walker.stop();
      this.#speech.hush();
      this.#rig.comeHome();
      this.#rig.goTo(FIGHT_DISTANCE);
    }
    this.#fights.notice(game);
    if (game.fight || !before?.fight) return;
    this.#walker.placeAt(game.position);
    this.#walker.facing = this.#hero.group.rotation.y;
    this.#rig.goTo(USUAL_DISTANCE);
  }

  /**
   * Names for the map: places the hero has seen, those they have heard of
   * because a road or a ship leads there from a place they visited, and the
   * countries and regions they have been to.
   */
  #namePlaces(game: GameState): Label[] {
    const { world } = game;
    const heardOf = new Set(
      game.visited.flatMap((id) => exitsFrom(world, id).map(({ to }) => to.id)),
    );
    const visited = world.settlements.filter((s) => game.visited.includes(s.id));
    const countries = new Set(visited.map((s) => countryOf(world, s).id));
    const at = (p: { x: number; y: number }): Vector3 => new Vector3(p.x * METRES, 0, p.y * METRES);
    const seen = (p: { x: number; y: number }): boolean =>
      isSeen(
        game.explored,
        Math.floor((p.x * METRES) / FOG_CELL),
        Math.floor((p.y * METRES) / FOG_CELL),
      );
    return [
      ...world.countries
        .filter((c) => countries.has(c.id))
        .map((c) => ({
          at: at(c.site),
          text: c.name,
          kind: 'country',
          rank: 1,
          shown: between(5200, 60000),
        })),
      ...world.regions
        .filter((r) => seen(r.site))
        .map((r) => ({
          at: at(r.site),
          text: r.name,
          kind: 'region',
          rank: 5,
          shown: between(1500, 5200),
        })),
      ...world.settlements.flatMap((s): Label[] => {
        const known = Chart.knows(game, s.id, s.x * METRES, s.y * METRES);
        if (!known && !heardOf.has(s.id)) return [];
        return [
          {
            at: at(s),
            text: s.name,
            kind: `${s.kind}${known ? '' : ' heard'}`,
            rank: { city: 2, town: 3, village: 4 }[s.kind] + (known ? 0 : 2),
            shown: between(NAMES_FROM, { city: 60000, town: 60000, village: 11000 }[s.kind]),
            drop: known ? SIGN_PIXELS[s.kind] * 0.3 + 8 : 0,
            onClick: () => {
              this.#hooks.onPlace(s.id);
            },
          },
        ];
      }),
      ...this.#land.sites.all
        .filter(({ site }) => isOnMap(game, site))
        .map(({ site, x, z }) => ({
          at: new Vector3(x, 0, z),
          text: site.name,
          kind: 'site',
          rank: 6,
          shown: between(NAMES_FROM, 5200),
        })),
    ];
  }

  /** How many sites the map shows. It never gets fewer. */
  #sitesKnown(game: GameState): number {
    return this.#land.sites.all.filter(({ site }) => isOnMap(game, site)).length;
  }

  /** Lets the game's clock run with real time. */
  #runClock(seconds: number): void {
    this.#sinceClock += seconds;
    if (this.#sinceClock < CLOCK_EVERY) return;
    const minutes = (this.#sinceClock / SECONDS_PER_HOUR) * 60;
    this.#sinceClock = 0;
    this.#hooks.act({ type: 'pass-time', minutes });
    this.#listenFor();
  }

  /** Asks core whether someone has something to say about what is around. */
  #listenFor(): void {
    const pace = this.#hooks.remarks();
    if (pace === 'off' || this.#sight !== 'hero') return;
    const { facing } = this.#walker;
    const around: Around = {
      facing: { x: Math.sin(facing), z: Math.cos(facing) },
      // Residents say only what is written for them. Out of view nobody would see it.
      people: this.#folk
        .filter((p) => this.#seenFrom(p.x, this.#heroAt.y, p.z) !== Infinity)
        .map(({ id, x, z }) => ({ id, x, z })),
      animals: this.#pack.near.map(({ id, x, z, doing }) => ({ id, x, z, doing })),
    };
    // Asked first, because nearly always nobody does, and an action copies the whole game.
    if (nextRemark(this.#hooks.game(), this.#hooks.content, around, pace)) {
      this.#hooks.act({ type: 'remark', around, pace });
    }
  }

  /** Shows what core had someone say. */
  #hear(game: GameState): void {
    const saying = game.remarks.latest;
    const words = saying && wordsOf(saying, game, this.#hooks.content);
    const speaker = saying && this.#speakerOf(saying.by);
    if (!words || !speaker) return;
    const other = saying.to === undefined ? undefined : this.#speakerOf(saying.to);
    const about = saying.about ?? other;
    const seen = this.#hooks.cinematic() ? pointedOut(game, this.#hooks.content) : undefined;
    const site = seen?.site?.site;
    const place = seen?.settlement ?? (site?.view === 'film' ? site : undefined);
    const isNew = place !== undefined && !game.visited.includes(place.id);
    const longer = isNew ? ARRIVES : 0;
    this.#speech.say(
      { who: speaker, text: plainWords(words.text), longer, ...(about && { about }) },
      ...(other && words.answer !== undefined
        ? [{ who: other, text: plainWords(words.answer), about: speaker }]
        : []),
    );
    if (!seen) return;
    if (isNew) this.#rig.look(seen.about, 'grand');
    else if (!this.#isPlain(seen.about)) this.#rig.look(seen.about);
    if (isNew && this.#rig.looking) this.#show({ name: place.name, words: words.text });
  }

  /** Begins or ends showing a place as in a film. The words are then below the picture. */
  #show(cinema: Cinema | undefined): void {
    this.#cinema = cinema;
    this.#hooks.onCinema(cinema);
    this.#relabel();
  }

  /** Whether a spot is well inside the picture. */
  #isPlain({ x, z }: { readonly x: number; readonly z: number }): boolean {
    const at = new Vector3(x, this.#ground.surfaceAt(x, z) + 1, z).project(this.#rig.camera);
    return Math.max(Math.abs(at.x), Math.abs(at.y)) < PLAIN && at.z < 1;
  }

  /** The figure of someone who speaks, and where they are from now on. */
  #speakerOf(id: string): Speaker | undefined {
    if (id === PLAYER_ID) return this.#heroSpeaks;
    return [...this.#followers.people, ...this.#folk].find((p) => p.id === id);
  }

  #placeHero(): void {
    if (this.#fights.isOn) {
      if (this.#offered) this.#offer();
      return;
    }
    const { x, z, facing } = this.#walker;
    const y = Math.max(this.#surfaceAt(x, z), -0.6);
    this.#heroAt.set(x, y, z);
    this.#hero.group.position.copy(this.#heroAt);
    this.#hero.group.rotation.y = facing;
    if (this.#frame % OFFER_EVERY !== 0) return;
    this.#offer();
    this.#markPoints();
  }

  /** Marks where the followed quest leads, and whoever has one to give. */
  #markQuests(game: GameState): void {
    const { content } = this.#hooks;
    const goal = goalOf(game, content);
    const mark = (spot: { x: number; z: number }, label: Omit<Label, 'at'>): Label => ({
      ...label,
      at: new Vector3(spot.x, this.#ground.surfaceAt(spot.x, spot.z) + OVERHEAD, spot.z),
    });
    const givers = this.#residents.filter(
      (r) =>
        !r.indoors && r.resident.id !== goal?.personId && hasQuestToGive(game, content, r.resident),
    );
    this.#questLabels = givers.map((r) => ({
      personId: r.resident.id,
      label: mark(r, {
        text: '!',
        name: `${r.resident.name} has a task for you`,
        kind: 'mark quest',
        rank: 0,
        shown: between(0, 110),
        onClick: () => {
          this.#approach(`person:${r.resident.id}`);
        },
      }),
    }));
    if (!goal) return;
    this.#questLabels.push({
      ...(goal.personId !== undefined && { personId: goal.personId }),
      label: mark(goal, { text: '', name: goal.task, kind: 'goal', rank: 0, shown: () => 1 }),
    });
  }

  /** Keeps the marks of quests over people who walk about. */
  #followPeople(): void {
    for (const { label, personId } of this.#questLabels) {
      const person =
        personId === undefined
          ? undefined
          : [...this.#followers.people, ...this.#folk].find((p) => p.id === personId);
      if (person) label.at.copy(person.figure.group.position).y += OVERHEAD;
    }
  }

  /** Puts a mark over each thing to use nearby. */
  #markPoints(): void {
    const near = this.#points.filter(
      (p) => Math.hypot(p.x - this.#walker.x, p.z - this.#walker.z) < POINTS_WITHIN,
    );
    const { size } = this.#pointLabels;
    if (near.length === size && near.every((p) => this.#pointLabels.has(p.point.id))) return;
    this.#pointLabels = new Map(
      near.map(({ point: { id, does }, x, z }) => [
        id,
        {
          at: new Vector3(x, this.#ground.surfaceAt(x, z) + 1.5, z),
          text: '',
          name: does,
          kind: 'point',
          rank: 1,
          shown: between(0, 90),
          onClick: () => {
            this.#approach(`point:${id}`);
          },
        },
      ]),
    );
    this.#relabel();
  }

  /** Offers to talk to whoever is closest. */
  #offer(): void {
    let nearest: Target | undefined;
    let best = REACH;
    const away =
      this.#sight !== 'hero' || modeOf(this.#hooks.game()) === 'scene' || this.#fights.isOn;
    for (const target of away ? [] : this.#targets().filter((t) => !t.isQuiet)) {
      const far = Math.hypot(target.x - this.#walker.x, target.z - this.#walker.z);
      const counts = target.isThing ? far - THING_LEAD : far;
      if (far < REACH && counts < best) [best, nearest] = [counts, target];
    }
    if (nearest?.id === this.#offered?.id) return;
    this.#offered = nearest;
    this.#hooks.onPrompt(nearest && { text: nearest.text });
  }

  /** Everyone and everything that can be used now. */
  #targets(): Target[] {
    return [
      ...this.#points.map(({ point: { id, does }, x, z }) => ({
        id: `point:${id}`,
        x,
        z,
        text: does,
        isThing: true as const,
        use: () => {
          this.#partner = { x, z };
          this.#hooks.act({ type: 'use', pointId: id });
        },
      })),
      ...this.#hooks.game().encounters.map((e) => ({
        id: e.id,
        x: e.x,
        z: e.z,
        text: 'Talk',
        use: () => {
          this.#hooks.act({ type: 'meet', encounterId: e.id });
        },
      })),
      ...this.#folk.map((person) => ({
        id: `person:${person.id}`,
        x: person.x,
        z: person.z,
        text: this.#hasWords(person)
          ? `Talk to ${person.resident?.name ?? ''}`
          : person.resident
            ? `Greet ${person.resident.name}`
            : 'Greet',
        use: () => {
          this.#speakTo(person);
        },
      })),
      ...this.#followers.people
        .filter((person) => this.#hasWords(person))
        .map((person) => ({
          id: `member:${person.id}`,
          x: person.x,
          z: person.z,
          text: `Talk to ${person.resident?.name ?? ''}`,
          use: () => {
            this.talkTo(person.id);
          },
          isQuiet: true as const,
        })),
      ...this.#pack.near.map((animal) => ({
        id: `animal:${animal.id}`,
        x: animal.x,
        z: animal.z,
        text: `Pet ${animal.name}`,
        use: () => {
          this.#pet(animal);
        },
      })),
    ];
  }

  /** Whether someone has a dialogue for the hero now. */
  #hasWords({ resident }: Person): boolean {
    if (!resident) return false;
    const isHere =
      this.#hooks.game().party.includes(resident.id) ||
      this.#residents.some((r) => r.resident === resident && !r.indoors);
    if (!isHere) return false;
    return sceneWith(this.#hooks.game(), this.#hooks.content, resident) !== undefined;
  }

  /** Pets an animal, which comes to a stop for it. */
  #pet(animal: PackAnimal): void {
    if (!this.#hooks.game().inTown) return;
    this.#pack.greet(animal.id, this.#walker.x, this.#walker.z);
    this.#partner = animal;
    this.#hooks.act({ type: 'pet', animalId: animal.id });
  }

  /** Talks to someone: a dialogue for residents, a line in passing for others. */
  #speakTo(person: Person): void {
    const { x, z } = this.#walker;
    const isElsewhere =
      this.#garrison.greet(person, x, z) ||
      this.#cast.greet(person, x, z) ||
      this.#escort.greet(person) ||
      this.#marching?.greet(person);
    if (!isElsewhere) this.#crowd.greet(person, x, z);
    if (person.resident && this.#hasWords(person)) {
      this.#partner = this.#partnerOf(person);
      this.#hooks.act({ type: 'talk', residentId: person.resident.id });
      return;
    }
    this.#hooks.act({ type: 'greet', personId: person.id });
  }

  /** Walks over to someone and talks to them. */
  #approach(id: string): void {
    const find = (): Target | undefined => this.#targets().find((t) => t.id === id);
    const target = find();
    if (!target) return;
    const dx = this.#walker.x - target.x;
    const dz = this.#walker.z - target.z;
    const away = Math.hypot(dx, dz) || 1;
    if (away < 2.4) {
      this.#walker.settle();
      this.#walker.facing = Math.atan2(-dx, -dz);
      target.use();
      return;
    }
    this.#rig.goTo(Math.min(this.#rig.distance, 60));
    this.#walker.goTo({ x: target.x + (dx / away) * 1.6, z: target.z + (dz / away) * 1.6 }, () => {
      // They may have walked on in the meantime.
      const now = find();
      if (!now) return;
      const left = Math.hypot(now.x - this.#walker.x, now.z - this.#walker.z);
      if (left < REACH) {
        this.#walker.settle();
        this.#walker.facing = Math.atan2(now.x - this.#walker.x, now.z - this.#walker.z);
        now.use();
      } else if (left < away) this.#approach(id);
    });
  }

  /** Chooses the hero's pose from what they are doing. */
  #pose(seconds: number): void {
    const { speed } = this.#walker;
    const hero = this.#hero;
    if (speed > RUNNING) hero.play('run');
    else if (speed > 0.15) hero.play('walk');
    else if (hero.pose !== 'use') hero.play('stand');
    if (speed > 1) this.#hooks.onDone(this.#steering().running && speed > RUNNING ? 'run' : 'walk');
    hero.speed = speed;
    hero.update(seconds);
    this.#comeCloser(seconds);
    for (const figure of this.#waiting.values()) figure.update(seconds);
  }

  /** Brings whoever is talking to the hero within a few steps, and then lets them talk. */
  #comeCloser(seconds: number): void {
    if (!this.#talking) return;
    const { figure, walker } = this.#talking;
    walker.update(seconds, { right: 0, up: 0, running: false }, 0);
    figure.group.position.set(walker.x, this.#surfaceAt(walker.x, walker.z), walker.z);
    figure.speed = walker.speed;
    if (walker.isGoing) {
      figure.group.rotation.y = walker.facing;
      figure.play(walker.speed > RUNNING ? 'run' : 'walk');
      return;
    }
    const { position } = figure.group;
    figure.group.rotation.y = Math.atan2(this.#walker.x - position.x, this.#walker.z - position.z);
    figure.speed = 0;
    figure.play('stand');
    this.#talking = undefined;
  }

  /** Bends grass and moves stones under everyone's feet. */
  #tread(seconds: number): void {
    const { x, z } = this.#heroAt;
    const list: { x: number; z: number; vx: number; vz: number; size: number }[] = [];
    const add = (
      key: object,
      at: { readonly x: number; readonly z: number },
      size: number,
    ): void => {
      const was = this.#stood.get(key) ?? { x: at.x, z: at.z };
      const [dx, dz] = [at.x - was.x, at.z - was.z];
      // A jump is not a step.
      const pace = seconds > 0 && Math.hypot(dx, dz) < 1 ? 1 / seconds : 0;
      if (Math.abs(at.x - x) < 16 && Math.abs(at.z - z) < 16) {
        list.push({ x: at.x, z: at.z, vx: dx * pace, vz: dz * pace, size });
      }
      was.x = at.x;
      was.z = at.z;
      this.#stood.set(key, was);
    };
    add(this.#hero, this.#heroAt, 1);
    for (const person of this.#folk) add(person, person, 1);
    if (!this.#fights.isOn) for (const person of this.#followers.people) add(person, person, 1);
    for (const seat of this.#fights.walkers) add(seat, seat, 1);
    for (const animal of this.#pack.near) add(animal, animal, 0.6);
    this.#nature.tread(seconds, x, z, list);
  }

  /** Someone on their way from a spot to the hero, to talk. */
  #walkUp(from: { readonly x: number; readonly z: number }): Walker {
    const { x, z } = this.#walker;
    const far = Math.max(TALKING_DISTANCE, Math.hypot(from.x - x, from.z - z));
    const near = TALKING_DISTANCE / far;
    const walker = new Walker(
      this.#land,
      { x: from.x, z: from.z },
      (atX, atZ) => this.#isBarred(atX, atZ),
      () => undefined,
    );
    walker.goTo({ x: x + (from.x - x) * near, z: z + (from.z - z) * near });
    return walker;
  }

  /**
   * Puts a person in the world for each encounter waiting there. Whoever is
   * talked to turns to the hero, and stays where they are until left behind.
   */
  #placeWaiting(game: GameState, before: GameState | undefined): void {
    for (const [id, figure] of this.#waiting) {
      if (game.encounters.some((e) => e.id === id)) continue;
      const { x, z } = figure.group.position;
      const [dx, dz] = [this.#walker.x - x, this.#walker.z - z];
      if (dx * dx + dz * dz < LEFT_BEHIND ** 2) {
        if (!isTalking(game)) {
          figure.speed = 0;
          figure.play('stand');
          this.#talking = undefined;
        } else if (before?.encounters.some((e) => e.id === id)) {
          const walker = this.#walkUp(figure.group.position);
          this.#talking = { figure, walker };
          this.#partner = new Comer(figure, walker);
          this.#walker.stop();
          this.#walker.facing = Math.atan2(-dx, -dz);
        }
        continue;
      }
      figure.group.removeFromParent();
      figure.dispose();
      this.#waiting.delete(id);
    }
    for (const { id, x, z } of game.encounters) {
      if (this.#waiting.has(id)) continue;
      const dice = new Dice(seedRng(`waiting:${luckOf(game)}:${id}`));
      const culture = cultureAt(this.#land, x, z);
      const race = randomRace(dice, this.#hooks.content.races, culture);
      const appearance = randomAppearance(dice, culture, race.looks);
      const figure = new Figure(
        appearance,
        { ...emptyOutfit(), ...townsfolkOutfit(dice, culture, appearance.form) },
        this.#look,
      );
      figure.group.position.set(x, this.#surfaceAt(x, z), z);
      figure.group.rotation.y = Math.atan2(this.#walker.x - x, this.#walker.z - z);
      this.#waiting.set(id, figure);
      this.#near.add(figure.group);
    }
  }

  #relabel(): void {
    this.#bubble = this.#speech.label;
    const talking = isTalking(this.#hooks.game());
    this.#labels.set([
      this.#you,
      ...this.#placeLabels,
      ...(talking ? [] : this.#encounterLabels),
      ...(this.#fights.isOn ? [] : this.#pointLabels.values()),
      ...(this.#fights.isOn || talking ? [] : this.#questLabels.map((q) => q.label)),
      ...this.#fights.labels,
      ...(this.#bubble && !this.#cinema ? [this.#bubble] : []),
    ]);
  }

  /** Which way the held keys push. */
  #steering(): { right: number; up: number; running: boolean } {
    const held = (...codes: string[]): number => (codes.some((c) => this.#keys.has(c)) ? 1 : 0);
    return {
      right: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
      up: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
      running: !!held('ShiftLeft', 'ShiftRight'),
    };
  }

  /** Listens to the keyboard, the mouse, and touch. */
  #listen(): void {
    const { signal } = this.#cleanUp;
    const canvas = this.#renderer.domElement;
    const isTyping = (event: KeyboardEvent): boolean =>
      event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;

    window.addEventListener(
      'keydown',
      (event) => {
        if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.code.startsWith('Arrow')) event.preventDefault();
        this.#keys.add(event.code);
        if (event.repeat || this.#hooks.waits()) return;
        if (MOVES.has(event.code) && !isTalking(this.#hooks.game())) this.#rig.comeHome();
        if (event.code === 'KeyE') this.use();
        if (event.code === 'F3') {
          event.preventDefault();
          this.gauge.toggle();
        }
        if (event.code === 'KeyM') {
          if (this.#rig.sight !== 'hero') this.#rig.comeHome();
          else this.#rig.goTo(MAP_HEIGHT);
          this.#hooks.onDone('map');
        }
      },
      { signal },
    );
    window.addEventListener('keyup', (event) => this.#keys.delete(event.code), { signal });
    window.addEventListener(
      'blur',
      () => {
        this.#keys.clear();
        this.#pointers.clear();
      },
      { signal },
    );
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const pixels =
          event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 30 : event.deltaY;
        this.#rig.zoom(
          Math.exp(Math.max(-240, Math.min(240, pixels)) * 0.0022),
          this.#onScreen(event),
        );
        this.#hooks.onDone('look');
      },
      { signal, passive: false },
    );
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (this.#pointers.size === 0) {
          this.#dragged = 0;
          this.#dragButton = event.button;
        }
        this.#pointers.set(event.pointerId, new Vector2(event.clientX, event.clientY));
        canvas.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    canvas.addEventListener('pointermove', (event) => this.#drag(event), { signal });
    const release = (event: PointerEvent): void => {
      if (!this.#pointers.delete(event.pointerId) || this.#pointers.size > 0) return;
      if (event.type === 'pointerup' && this.#dragged < CLICK_SLOP && event.button === 0) {
        this.#click(event);
      }
    };
    canvas.addEventListener('pointerup', release, { signal });
    canvas.addEventListener('pointercancel', release, { signal });
    window.addEventListener('resize', () => this.#resize(), { signal });
  }

  #drag(event: PointerEvent): void {
    if (this.#fights.isOn) this.#aim(event);
    const last = this.#pointers.get(event.pointerId);
    if (!last) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    this.#dragged += Math.abs(dx) + Math.abs(dy);
    const other = [...this.#pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (after > 0) this.#rig.zoom(before / after);
    } else if (this.#dragButton === 2 || this.#dragButton === 1) {
      this.#rig.turn(-dx * 0.006);
      if (this.#dragged > 60) this.#hooks.onDone('look');
    } else if (this.#dragged > CLICK_SLOP) {
      const { clientHeight } = this.#host;
      this.#rig.drag(dx / clientHeight, dy / clientHeight);
    }
    last.set(event.clientX, event.clientY);
  }

  /** Tells the fight where the pointer is. */
  #aim(event: PointerEvent): void {
    const { x, y } = this.#onScreen(event);
    const box = this.#renderer.domElement.getBoundingClientRect();
    const { camera } = this.#rig;
    const way = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    this.#fights.point(
      { x: event.clientX - box.left, y: event.clientY - box.top },
      this.#groundUnder(event),
      { from: camera.position, way },
    );
  }

  /** Walks to the clicked spot, or uses the person there. */
  #click(event: PointerEvent): void {
    this.#rig.look(undefined);
    const game = this.#hooks.game();
    const { sight, focus, half, camera } = this.#rig;
    if (sight === 'map') {
      const { x, y } = this.#onScreen(event);
      const place = this.#chart.signAt(focus.x + x * half * camera.aspect, focus.z - y * half);
      if (place !== undefined) this.#hooks.onPlace(place);
    }
    if (isTalking(game) || sight !== 'hero') return;
    if (this.#fights.isOn) {
      this.#aim(event);
      this.#fights.click();
      return;
    }
    const spot = this.#groundUnder(event);
    if (!spot) return;
    const hostile = this.#fights.bandAt(spot, game);
    if (hostile && hostile.away <= FightStage.near) {
      this.#walker.settle();
      this.#fights.start(this.#hooks.game(), hostile.band.id, 'party');
      return;
    }
    const clicked = this.#targets()
      .map((t) => ({ t, away: Math.hypot(t.x - spot.x, t.z - spot.z) }))
      .sort((a, b) => a.away - b.away)[0];
    if (clicked && clicked.away < 1.6) this.#approach(clicked.t.id);
    else this.#walker.goTo({ x: spot.x, z: spot.z });
  }

  /** Where the pointer is on the picture, from -1 to 1, right and up. */
  #onScreen({ clientX, clientY }: MouseEvent): { x: number; y: number } {
    const box = this.#renderer.domElement.getBoundingClientRect();
    return {
      x: ((clientX - box.left) / box.width) * 2 - 1,
      y: 1 - ((clientY - box.top) / box.height) * 2,
    };
  }

  /** The spot of ground under a point on the screen. */
  #groundUnder(event: MouseEvent): Vector3 | undefined {
    const { x, y } = this.#onScreen(event);
    const { camera, distance } = this.#rig;
    const way = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    const spot = camera.position.clone();
    const step = Math.max(0.25, distance / 120);
    // Walks along the line of sight until it is under the ground.
    for (let far = 0; far < distance * 6; far += step) {
      spot.addScaledVector(way, step);
      if (spot.y < Math.max(0, this.#caves.seenAt(spot.x, spot.z))) {
        return spot.addScaledVector(way, -step / 2);
      }
    }
    return undefined;
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#host;
    if (width === 0 || height === 0) return;
    const { sharpness } = this.#quality;
    // The canvas keeps the size of the window; only what is drawn for it gets smaller.
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, Math.max(1, sharpness)));
    this.#renderer.setSize(width, height);
    const ratio = Math.min(window.devicePixelRatio, sharpness) * this.#steady.share;
    this.#finish.resize(width * ratio, height * ratio);
    this.#look.uHeight.value = height * ratio;
    this.#rig.camera.aspect = width / height;
    this.#rig.camera.updateProjectionMatrix();
  }
}

/** The hero, as someone who speaks from wherever they are. */
class HeroSpeaker implements Speaker {
  readonly figure: Figure;
  readonly #at: Vector3;

  constructor(figure: Figure, at: Vector3) {
    this.figure = figure;
    this.#at = at;
  }

  get x(): number {
    return this.#at.x;
  }

  get z(): number {
    return this.#at.z;
  }
}

/** Someone who comes to the hero to talk. */
class Comer implements Partner {
  readonly figure: Figure;
  readonly #walker: Walker;

  constructor(figure: Figure, walker: Walker) {
    this.figure = figure;
    this.#walker = walker;
  }

  get x(): number {
    return this.figure.group.position.x;
  }

  get z(): number {
    return this.figure.group.position.z;
  }

  get goal(): { readonly x: number; readonly z: number } | undefined {
    return this.#walker.destination;
  }
}

/** Keys that walk, which also bring the view back to the player. */
const MOVES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
]);
/** Whether a dialogue is on the screen. A scene also waits while a fight it led to goes on. */
const isTalking = (game: GameState): boolean => modeOf(game) === 'scene';

const STILL = { right: 0, up: 0, running: false } as const;

/** The time of day, 0 to 24, with minutes as a fraction. */
function hourOf(game: GameState): number {
  return clockAt(game.hour).hour + game.minute / 60;
}

/** The culture whose land a spot is in. */
export function cultureAt({ world }: Land, x: number, z: number): string {
  let best = Infinity;
  let id = '';
  for (const { site, cultureId } of world.countries) {
    const away = (site.x * METRES - x) ** 2 + (site.y * METRES - z) ** 2;
    if (away < best) [best, id] = [away, cultureId];
  }
  return id;
}

/** The culture of the land the game starts in, for people the story makes up. */
function cultureOfHome({ world }: Land, game: GameState): string {
  const home = world.settlements.find((s) => s.id === game.world.startId);
  return home ? countryOf(world, home).cultureId : 'aldermark';
}

/** Whether the same people are waiting in both states. */
function sameEncounters(a: GameState, b: GameState): boolean {
  return a.encounters.every((e, i) => e.id === b.encounters[i]?.id);
}
