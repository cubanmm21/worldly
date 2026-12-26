/**
 * The stage: puts the 3D world together and runs it. It draws the game state
 * and turns the player's hands into actions; it holds no rules. Each part of
 * the picture (ground, sky, plants, towns, people) is its own file; this one
 * only decides what is near enough to need.
 *
 * Depends on: three.js, core (state, land, time, world, actions), and the
 * other files in this folder.
 */
import {
  ACESFilmicToneMapping,
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Action } from '../../core/actions';
import { MEETING_DISTANCE } from '../../core/encounters';
import { FOG_CELL, FOG_COLUMNS, FOG_ROWS, isSeen } from '../../core/fog';
import { landOf, METRES, type Land } from '../../core/land';
import { SECONDS_PER_HOUR } from '../../core/passTime';
import type { GameState } from '../../core/state';
import { clockAt } from '../../core/time';
import { exitsFrom } from '../../core/world';
import { CameraRig, FARTHEST, USUAL_DISTANCE } from './cameraRig';
import { Ground } from './ground';
import { groundColour } from './groundColour';
import { between, Labels, type Label } from './labels';
import { createLook, dress, showExplored } from './look';
import { Nature } from './nature/nature';
import { buildMotes } from './particles';
import { Finish } from './post';
import { buildBridges, buildRoadLines } from './roads';
import { Settlements } from './settlements';
import { Sky } from './sky';
import { Walker } from './walker';

/** Pixels a press may move and still be a click. */
const CLICK_SLOP = 6;
/** Real seconds between reports of passing time to core. */
const CLOCK_EVERY = 1;
/** The hour whose light falls on the world seen as a map. */
const MAP_HOUR = 11;
/** The camera may go this many times farther than the party has seen, and at least so far, in metres. */
const KNOWN_VIEW = 5;
const LEAST_VIEW = 1300;
/** Half the width of a walking person, which keeps them out of trees, in metres. */
const BODY = 0.25;
/** Houses are drawn up to this camera distance; beyond it names stand for them. */
const TOWN_VIEW = 2200;
/** From this camera distance, dragging moves the view over the map. */
const MAP_DRAG = 260;

/** Something near the player that can be used, for the prompt on screen. */
export interface Prompt {
  readonly text: string;
}

/** What the stage needs from the game around it. */
export interface StageHooks {
  /** The current game state. */
  readonly game: () => GameState;
  /** Applies an action to the game. */
  readonly act: (action: Action) => void;
  /** Shows what E would do now, or nothing. */
  readonly onPrompt: (prompt: Prompt | undefined) => void;
  /** The player clicked a settlement on the map. */
  readonly onPlace: (settlementId: string) => void;
  /** Something went wrong while drawing. */
  readonly onError: (error: unknown) => void;
}

/** The 3D world on the screen. */
export class Stage {
  readonly #hooks: StageHooks;
  readonly #host: HTMLElement;
  readonly #land: Land;
  readonly #look = createLook();
  readonly #renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  readonly #scene = new Scene();
  readonly #rig = new CameraRig();
  readonly #sky: Sky;
  readonly #ground: Ground;
  readonly #settlements: Settlements;
  readonly #nature: Nature;
  readonly #finish: Finish;
  readonly #labels: Labels;
  readonly #walker: Walker;
  readonly #hero = new Group();
  readonly #heroAt = new Vector3();
  readonly #cleanUp = new AbortController();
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
    shown: between(320, 40000),
  };
  #placeLabels: Label[] = [];
  #promptId: string | undefined;
  #sinceClock = 0;
  #last = 0;
  /** The time of day last shown, which eases after jumps in time. */
  #hour: number;

  constructor(host: HTMLElement, labelHost: HTMLElement, hooks: StageHooks) {
    this.#host = host;
    this.#hooks = hooks;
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

    this.#sky = new Sky(this.#look);
    this.#ground = new Ground(this.#land, this.#look);
    this.#finish = new Finish(renderer, this.#scene, this.#rig.camera);
    const surface = (x: number, z: number): number => this.#ground.surfaceAt(x, z);
    this.#settlements = new Settlements(this.#land, this.#look, surface);
    this.#nature = new Nature(
      this.#land,
      this.#look,
      (x, z) => cultureAt(this.#land, x, z),
      (x, z, into) => groundColour(this.#land.groundAt(x, z), x, z, into),
    );
    const body = new Mesh(
      new CapsuleGeometry(0.3, 1.1, 6, 12).translate(0, 0.85, 0),
      dress(new MeshStandardMaterial({ color: '#8a4b32' }), this.#look, { neverHides: true }),
    );
    body.castShadow = true;
    this.#hero.add(body);
    this.#scene.add(
      this.#sky.group,
      this.#ground.group,
      buildBridges(this.#land, this.#look),
      buildRoadLines(this.#land, this.#look),
      buildMotes(this.#look),
      this.#settlements.group,
      this.#nature.group,
      this.#hero,
    );
    this.#look.uReveal.value = 1;

    this.#walker = new Walker(
      this.#land,
      game.position,
      (x, z) => this.#nature.trunkNear(x, z, BODY),
      (x, z) => {
        hooks.act({ type: 'walk', x, z });
      },
    );
    this.#placeHero();
    this.#rig.jumpTo(this.#heroAt);
    this.#rig.goTo(USUAL_DISTANCE, true);
    this.#listen();
    this.#resize();
    this.#rig.update(0, this.#heroAt, (x, z) => this.#ground.surfaceAt(x, z));
    this.#ground.settle(this.#rig.camera.position);
    this.#nature.prepare(this.#heroAt.x, this.#heroAt.z, USUAL_DISTANCE);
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

  /** Stops drawing and frees everything. */
  dispose(): void {
    this.#walker.settle();
    this.#cleanUp.abort();
    this.#renderer.setAnimationLoop(null);
    this.#labels.dispose();
    this.#ground.dispose();
    this.#settlements.dispose();
    this.#nature.dispose();
    this.#finish.dispose();
    this.#renderer.dispose();
    this.#renderer.domElement.remove();
  }

  /** Uses whatever the prompt offers. */
  use(): void {
    if (this.#promptId !== undefined) this.#meet(this.#promptId);
  }

  /** Moves everything on to a moment, in milliseconds, and draws it. Called every frame. */
  draw(now: number): void {
    const seconds = Math.max(0, Math.min(0.1, (now - this.#last) / 1000 || 0));
    this.#last = now;
    const game = this.#hooks.game();
    const look = this.#look;
    look.uTime.value += seconds;

    if (game !== this.#seen) this.#notice(game);
    // Dialogue holds the world still; everything else lets it run.
    const free = game.scene === null;
    this.#walker.update(seconds, free ? this.#steering() : STILL, this.#rig.yaw);
    if (free) this.#runClock(seconds);
    this.#placeHero();

    const surface = (x: number, z: number): number => this.#ground.surfaceAt(x, z);
    this.#rig.update(seconds, this.#heroAt, surface);
    const { camera, focus, distance, map } = this.#rig;
    look.uMap.value = map;
    look.uPlayer.value.copy(this.#heroAt);
    look.uReveal.value = distance < 140 ? 1 : 0;
    look.uHazeDensity.value = 0.0011 / Math.max(1, distance / 120);
    this.#ground.update(camera.position);
    this.#settlements.update(seconds, this.#heroAt.x, this.#heroAt.z);
    this.#settlements.group.visible = distance < TOWN_VIEW;
    this.#nature.update(focus.x, focus.z, distance);

    // The clock can jump by hours; the sun then sweeps across instead.
    const target =
      hourOf(this.#hooks.game()) + (this.#sinceClock / SECONDS_PER_HOUR) * (free ? 1 : 0);
    const gap = ((((target - this.#hour) % 24) + 36) % 24) - 12;
    this.#hour =
      (this.#hour + (Math.abs(gap) < 0.05 ? gap : gap * (1 - Math.exp(-seconds * 2.2))) + 24) % 24;
    this.#sky.shadows = distance < 700;
    // A map is read by daylight, whatever the hour.
    this.#sky.update(
      this.#hour + (MAP_HOUR - this.#hour) * map,
      focus,
      Math.min(420, Math.max(26, distance * 1.15)),
    );

    this.#hero.visible = distance < 900;
    this.#finish.tilt = 1 - Math.min(1, Math.max(0, (distance - 60) / 500)) * 0.93;
    this.#finish.render(look.uNight.value, map);
    this.#labels.update(camera, distance, this.#host.clientWidth, this.#host.clientHeight);
  }

  /** Reacts to a new game state. */
  #notice(game: GameState): void {
    const before = this.#seen;
    this.#seen = game;
    // Every action copies the state, so this looks at what is in it.
    if (!before || game.explored.some((word, i) => word !== before.explored[i])) {
      showExplored(this.#look, game.explored);
      this.#rig.farthest = this.#viewOf(game);
    }
    const { x, z } = game.position;
    // Core moved the party farther than a walk would: a journey, for example.
    if (Math.hypot(x - this.#walker.x, z - this.#walker.z) > 14) this.#walker.placeAt({ x, z });
    if (
      !before ||
      game.visited.length !== before.visited.length ||
      game.placeId !== before.placeId
    ) {
      this.#placeLabels = this.#namePlaces(game);
    }
    if (
      !before ||
      game.encounters.length !== before.encounters.length ||
      !sameEncounters(game, before)
    ) {
      this.#encounterLabels = game.encounters.map((e) => ({
        at: new Vector3(e.x, this.#ground.surfaceAt(e.x, e.z) + 2.35, e.z),
        text: '!',
        kind: 'mark',
        rank: 0,
        shown: between(0, 110),
        onClick: () => {
          this.#meet(e.id);
        },
      }));
    }
    this.#labels.set([this.#you, ...this.#placeLabels, ...this.#encounterLabels]);
  }

  /** How far the camera may go to see all that is known, and little more. */
  #viewOf(game: GameState): number {
    const { x, z } = game.position;
    let farthest = 0;
    for (let row = 0; row < FOG_ROWS; row++) {
      for (let column = 0; column < FOG_COLUMNS; column++) {
        if (!isSeen(game.explored, column, row)) continue;
        farthest = Math.max(farthest, Math.hypot(column * FOG_CELL - x, row * FOG_CELL - z));
      }
    }
    return Math.max(LEAST_VIEW, Math.min(FARTHEST, farthest * KNOWN_VIEW));
  }

  /** Names for the places the player knows, and for every country in sight. */
  #namePlaces(game: GameState): Label[] {
    const { world } = game;
    const known = new Set([
      ...game.visited,
      ...game.visited.flatMap((id) => exitsFrom(world, id).map((e) => e.to.id)),
      ...world.settlements.filter((s) => s.kind === 'city').map((s) => s.id),
    ]);
    const at = (p: { x: number; y: number }, up: number): Vector3 =>
      new Vector3(p.x * METRES, up, p.y * METRES);
    return [
      ...world.countries.map((c) => ({
        at: at(c.site, 30),
        text: c.name,
        kind: 'country',
        rank: 1,
        shown: between(5200, 30000),
      })),
      ...world.regions
        .filter((r) =>
          isSeen(
            game.explored,
            Math.floor((r.site.x * METRES) / FOG_CELL),
            Math.floor((r.site.y * METRES) / FOG_CELL),
          ),
        )
        .map((r) => ({
          at: at(r.site, 30),
          text: r.name,
          kind: 'region',
          rank: 5,
          shown: between(1500, 4600),
        })),
      ...world.settlements
        .filter((s) => known.has(s.id))
        .map((s) => ({
          at: at(s, 26),
          text: s.name,
          kind: `${s.kind}${game.visited.includes(s.id) ? ' visited' : ''}`,
          rank: { city: 2, town: 3, village: 4 }[s.kind],
          shown: between(190, { city: 30000, town: 7500, village: 3400 }[s.kind]),
          onClick: () => {
            this.#hooks.onPlace(s.id);
          },
        })),
    ];
  }

  /** Lets the game's clock run with real time. */
  #runClock(seconds: number): void {
    this.#sinceClock += seconds;
    if (this.#sinceClock < CLOCK_EVERY) return;
    const minutes = (this.#sinceClock / SECONDS_PER_HOUR) * 60;
    this.#sinceClock = 0;
    this.#hooks.act({ type: 'pass-time', minutes });
  }

  #placeHero(): void {
    const { x, z, facing } = this.#walker;
    const y = Math.max(this.#ground.surfaceAt(x, z), -0.6);
    this.#heroAt.set(x, y, z);
    this.#hero.position.copy(this.#heroAt);
    this.#hero.rotation.y = facing;

    // Offer to talk to whoever is closest.
    const game = this.#hooks.game();
    let nearest: string | undefined;
    let best = MEETING_DISTANCE - 0.4;
    for (const e of game.scene ? [] : game.encounters) {
      const away = Math.hypot(e.x - x, e.z - z);
      if (away < best) [best, nearest] = [away, e.id];
    }
    if (nearest !== this.#promptId) {
      this.#promptId = nearest;
      this.#hooks.onPrompt(nearest === undefined ? undefined : { text: 'Talk' });
    }
  }

  /** Walks over to an encounter and begins it. */
  #meet(id: string): void {
    const encounter = this.#hooks.game().encounters.find((e) => e.id === id);
    if (!encounter) return;
    const begin = (): void => {
      this.#walker.settle();
      const { position, encounters, scene } = this.#hooks.game();
      const waiting = encounters.find((e) => e.id === id);
      if (scene || !waiting) return;
      if (Math.hypot(waiting.x - position.x, waiting.z - position.z) > MEETING_DISTANCE) return;
      this.#walker.facing = Math.atan2(waiting.x - position.x, waiting.z - position.z);
      this.#hooks.act({ type: 'meet', encounterId: id });
    };
    const dx = this.#walker.x - encounter.x;
    const dz = this.#walker.z - encounter.z;
    const away = Math.hypot(dx, dz) || 1;
    if (away < 2.4) begin();
    else {
      this.#rig.goTo(Math.min(this.#rig.distance, 60));
      this.#walker.goTo(
        { x: encounter.x + (dx / away) * 1.7, z: encounter.z + (dz / away) * 1.7 },
        begin,
      );
    }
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
        if (event.repeat) return;
        if (MOVES.has(event.code)) this.#rig.offset.set(0, 0, 0);
        if (event.code === 'KeyE') this.use();
        if (event.code === 'KeyM') {
          this.#rig.offset.set(0, 0, 0);
          this.#rig.goTo(
            this.#rig.distance > MAP_DRAG ? USUAL_DISTANCE : Math.min(this.#rig.farthest, 2600),
          );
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
        this.#rig.zoom(Math.exp(Math.max(-240, Math.min(240, pixels)) * 0.0022));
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
    } else if (this.#rig.distance > MAP_DRAG && this.#dragged > CLICK_SLOP) {
      // One pixel of drag moves the map by one pixel.
      const metres =
        (this.#rig.distance * 2 * Math.tan((14 * Math.PI) / 180)) / this.#host.clientHeight;
      const { yaw, offset } = this.#rig;
      offset.x -= (dx * Math.cos(yaw) + dy * Math.sin(yaw)) * metres;
      offset.z -= (-dx * Math.sin(yaw) + dy * Math.cos(yaw)) * metres;
    }
    last.set(event.clientX, event.clientY);
  }

  /** Walks to the clicked spot, or uses the person there. */
  #click(event: PointerEvent): void {
    const game = this.#hooks.game();
    if (game.scene || this.#rig.distance > MAP_DRAG) return;
    const spot = this.#groundUnder(event.clientX, event.clientY);
    if (!spot) return;
    const person = game.encounters.find((e) => Math.hypot(e.x - spot.x, e.z - spot.z) < 1.8);
    if (person) this.#meet(person.id);
    else this.#walker.goTo({ x: spot.x, z: spot.z });
  }

  /** The spot of ground under a point on the screen. */
  #groundUnder(clientX: number, clientY: number): Vector3 | undefined {
    const box = this.#renderer.domElement.getBoundingClientRect();
    const { camera, distance } = this.#rig;
    const way = new Vector3(
      ((clientX - box.left) / box.width) * 2 - 1,
      1 - ((clientY - box.top) / box.height) * 2,
      0.5,
    )
      .unproject(camera)
      .sub(camera.position)
      .normalize();
    const spot = camera.position.clone();
    const step = Math.max(0.25, distance / 120);
    // Walks along the line of sight until it is under the ground.
    for (let far = 0; far < distance * 6; far += step) {
      spot.addScaledVector(way, step);
      if (spot.y < Math.max(0, this.#ground.surfaceAt(spot.x, spot.z))) {
        return spot.addScaledVector(way, -step / 2);
      }
    }
    return undefined;
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#host;
    if (width === 0 || height === 0) return;
    const ratio = Math.min(window.devicePixelRatio, 1.5);
    this.#renderer.setPixelRatio(ratio);
    this.#renderer.setSize(width, height);
    this.#finish.resize(width, height, ratio);
    this.#rig.camera.aspect = width / height;
    this.#rig.camera.updateProjectionMatrix();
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
const STILL = { right: 0, up: 0, running: false } as const;

/** The time of day, 0 to 24, with minutes as a fraction. */
function hourOf(game: GameState): number {
  return clockAt(game.hour).hour + game.minute / 60;
}

/** The culture whose land a spot is in. */
function cultureAt({ world }: Land, x: number, z: number): string {
  let best = Infinity;
  let id = '';
  for (const { site, cultureId } of world.countries) {
    const away = (site.x * METRES - x) ** 2 + (site.y * METRES - z) ** 2;
    if (away < best) [best, id] = [away, cultureId];
  }
  return id;
}

/** Whether the same people are waiting in both states. */
function sameEncounters(a: GameState, b: GameState): boolean {
  return a.encounters.every((e, i) => e.id === b.encounters[i]?.id);
}
