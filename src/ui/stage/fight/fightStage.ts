/**
 * Fights on the stage: the bands of enemies that stand about in the world, and
 * the fight with one of them. It puts actors in their places, has `Staging`
 * play what happened, lets enemies decide, and turns the pointer into aims.
 *
 * Rules are in core. What the player sees over the picture is ui/fight.
 *
 * Depends on: three.js, core (actions, bands, fight, fights, state), and
 * actor.ts, aiming.ts, battleground.ts, marks.ts, shown.ts, staging.ts of this folder;
 * labels.ts, look.ts, work.ts; ui/fight/view.ts (types).
 */
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Action } from '../../../core/actions';
import { noticingBand, STARTING_DISTANCE, type Band } from '../../../core/bands';
import { PLAYER_ID } from '../../../core/character';
import { emptyOutfit } from '../../../core/appearance';
import { isElsewhere, residentBehind } from '../../../core/guardLog';
import { bandName } from '../../../core/guards';
import type { GameContent } from '../../../core/content';
import {
  currentFighter,
  decide,
  goalOf,
  isPlayed,
  problemWith,
  reachOf,
  type Bout,
  type Fight,
  type FightAction,
  type FightEvent,
  type Fighter,
  type Reach,
  type Spot,
} from '../../../core/fight';
import {
  boutOf,
  MAX_THINGS,
  newsOf,
  type Beginner,
  type Places,
  type Thing,
  calledBattle,
  type BattleCall,
} from '../../../core/fights';
import type { GameState } from '../../../core/state';
import type { Aim, FightControls, FightView, Told } from '../../fight/view';
import { between, type Label } from '../labels';
import { readingTime } from '../speech';
import type { Look } from '../look';
import { finishNow, type Work } from '../work';
import type { Actor } from './actor';
import { aimAt, type Aimed, type Pointed } from './aiming';
import { Battleground } from './battleground';
import { raiseFoe, type FoeActor } from './foe';
import { Person } from './person';
import { raiseFigure, type Figure } from '../figure/figure';
import type { Handed } from '../followers';
import { Marks } from './marks';
import { Puff } from './puffs';
import { showEvent } from './shown';
import { Staging, type Seat, type WordKind } from './staging';

/** How far trees and rocks are noted when a fight begins, in metres. */
const THINGS_WITHIN = 46;
/** Milliseconds of each frame for enemies to think, and for making actors. */
const THINKING = 3;
const CASTING = 4;
/** More decisions in one turn than anyone needs: then the turn ends. */
const TOO_MANY = 14;
/** How many turns may be decided ahead of what is shown, so that others need not wait to act. */
const AHEAD = 4;
/** Metres between someone's head and what they say. */
const SAID_ABOVE = 0.35;
/** How long words rise over a head, in seconds, and how far, in metres. */
const WORDS = { lasts: 1.25, rise: 0.75 } as const;
/** How many lines of what happened are kept. */
const TOLD = 60;
/** How much faster things go when hurried. */
const HURRIED = 3;
/** How near the pointer must be to someone's body, in metres. */
const TOUCH = 0.55;
/** Seconds that enemies who live run on when a fight is over, and their speed. */
const RUNS_OFF = 7;
const RUNNING = 5.5;
/** How far the hero goes before the fallen are taken away, in metres. */
const LEFT_BEHIND = 80;
/** From how far enemies are drawn with fewer points, in metres; in a fight, the camera goes to them. */
const COARSE_FROM = 22;
const COARSE_IN_FIGHTS = 45;
/** From how near a band's name shows, in metres of the camera's height. */
const NAMED = 120;

/** What fights need from the stage. */
export interface FightHost {
  readonly content: GameContent;
  readonly look: Look;
  /** The hero as an actor. The stage owns the figure. */
  readonly hero: Actor;
  readonly heightAt: (x: number, z: number) => number;
  readonly thingsNear: (x: number, z: number, reach: number) => Thing[];
  /** A companion as an actor. The stage owns the figure while they live. */
  readonly memberOf: (id: string) => Actor | undefined;
  /** Where the companions stand. */
  readonly places: () => Places;
  /** The figure of a resident who stands in the crowd, which is then no longer theirs. */
  readonly take: (residentId: string) => Handed | undefined;
  /** Gives it back after a fight. */
  readonly giveBack: (residentId: string, handed: Handed) => void;
  /** Whether the story shows this resident dead where its words say, and not where they fell. */
  readonly isShownDead: (residentId: string) => boolean;
  /** A companion lives, and is here now; or has died, and their figure stays with the fight. */
  readonly settle: (id: string, seat: Seat | undefined) => void;
  readonly act: (action: Action) => void;
  readonly onView: (view: FightView | undefined) => void;
  /** Labels have changed. */
  readonly onLabels: () => void;
}

/** Words that rise and fade. */
interface Rising {
  readonly label: Label & { readonly at: Vector3 };
  age: number;
}

/** What someone says aloud. */
interface Said {
  readonly label: Label & { readonly at: Vector3 };
  readonly who: string;
  readonly stays: number;
  age: number;
}

/** Something in the air. */
interface Flying {
  readonly mesh: Mesh;
  readonly from: Vector3;
  readonly to: Vector3;
  readonly lasts: number;
  /** How high it goes, for each metre of its way. */
  readonly arc: number;
  age: number;
}

/** Bands and fights in the 3D world. */
export class FightStage {
  readonly group = new Group();
  /** What the camera should follow while a fight goes on. */
  readonly watched = new Vector3();
  /** The enemies among the actors. */
  readonly #foes = new Map<string, FoeActor>();
  readonly controls: FightControls;
  readonly #host: FightHost;
  readonly #seats = new Map<string, Seat>();
  /** Actors being made, by fighter. */
  readonly #coming = new Map<string, Work<Actor>>();
  readonly #marks = new Marks();
  readonly #staging: Staging;
  readonly #rising = new Set<Rising>();
  readonly #flying = new Set<Flying>();
  readonly #puffs = new Set<Puff>();
  readonly #ground: Battleground;
  /** At most one line of each fighter. */
  readonly #said = new Map<string, Said>();
  /** Those who are made, and come into the fight later. */
  readonly #hidden = new Set<string>();
  /** Which resident each one on the stage is, or null, so that it is looked up once. */
  readonly #residents = new Map<string, string | null>();
  #goal: string | undefined;
  /** Those who run off after a fight, and for how much longer. */
  readonly #leaving = new Map<Seat, number>();
  #bandLabels: Label[] = [];
  #bands: readonly Band[] = [];
  /** The latest fight in core, and as far as it has been shown. */
  #bout: Bout | undefined;
  /** What the controls were last given. Kept while only the pointer moves, so they rest. */
  #view: Bout | undefined;
  #shown: Fight | undefined;
  #reach: Reach | undefined;
  #aim: Aim = { kind: 'go' };
  #pointed: Pointed | undefined;
  #aimed: Aimed | undefined;
  /** What is still to be done of what someone decided. */
  #plan: FightAction[] = [];
  #thinking: ReturnType<typeof decide> | undefined;
  #decisions = 0;
  #told: Told[] = [];
  #count = 0;
  /** Whether the controls or the marks need to be brought up to date. */
  #stale = false;
  readonly #arrow = {
    shape: new BoxGeometry(0.03, 0.03, 0.75),
    stone: new BoxGeometry(0.09, 0.09, 0.09),
    pot: new BoxGeometry(0.16, 0.18, 0.16),
    clay: new MeshStandardMaterial({ color: '#a85a34', emissive: '#6b2408', roughness: 1 }),
    skin: new MeshStandardMaterial({ color: '#6b5238', roughness: 1 }),
  };

  /** Whether the fight waits for a conversation, and all before it has been shown. */
  #talks = false;

  constructor(host: FightHost) {
    this.#host = host;
    this.#ground = new Battleground(host.look, host.content.props, host.heightAt);
    this.group.add(this.#marks.mesh, this.#ground.group);
    this.#staging = new Staging({
      shown: () => this.#shown,
      content: host.content,
      seat: (id) => this.#seats.get(id),
      heightAt: host.heightAt,
      onShown: (event) => {
        this.#onShown(event);
      },
      say: (at, up, words, kind) => {
        this.#say(at, up, words, kind);
      },
      fly: (from, at, seconds, weapon) => {
        this.#fly(from, at, seconds, weapon);
      },
      puff: (at, radius, kind) => {
        const puff = new Puff(kind, at, radius, host.heightAt);
        this.#puffs.add(puff);
        this.group.add(puff.group);
      },
      enter: (fighter) => {
        this.#enter(fighter);
      },
      speak: (id, text) => {
        this.#speak(id, text);
      },
      herd: (ways, pace) => {
        this.#ground.herd(ways, pace);
      },
      watch: (spot) => {
        this.#watch(spot);
      },
    });
    this.controls = {
      aim: (aim) => {
        this.#aim = aim;
        this.#stale = true;
      },
      act: (action) => {
        if (this.isYours) this.#perform([action]);
      },
      lookAt: (id) => {
        const seat = this.#seats.get(id);
        if (seat) this.#watch(seat);
      },
      hurry: (on) => {
        this.#staging.speed = on ? HURRIED : 1;
      },
      leave: () => {
        if (this.#shown?.ending && !this.#staging.isPlaying) host.act({ type: 'leave-fight' });
      },
    };
  }

  /** Whether a fight is going on, or has ended and not been left yet. */
  get isOn(): boolean {
    return this.#bout !== undefined;
  }

  /** Whether what has happened is still being shown. A conversation waits for it. */
  get isPlaying(): boolean {
    return this.#staging.isPlaying;
  }

  /** What has been shown so far, at most the last 60. */
  get told(): readonly Told[] {
    return this.#told;
  }

  /** Whether the player decides now. */
  get isYours(): boolean {
    if (!this.#bout || this.#bout.fight.ending || this.#bout.fight.battle?.scene) return false;
    if (this.#staging.isPlaying || this.#plan.length > 0) return false;
    return isPlayed(currentFighter(this.#bout.fight));
  }

  /** Names of bands, and words over heads. */
  get labels(): Label[] {
    return [
      ...(this.isOn ? [] : this.#bandLabels),
      ...[...this.#rising].map((r) => r.label),
      ...[...this.#said.values()].map((s) => s.label),
    ];
  }

  /** Everyone in it but the hero, for grass to bend under. */
  get walkers(): Iterable<Seat> {
    return this.#seats.values();
  }

  /** Someone of a band or a fight as whoever the hero talks to, if they are there yet. */
  partner(
    id: string,
  ): { readonly x: number; readonly z: number; readonly figure?: Figure } | undefined {
    const seat = this.#seats.get(id);
    if (!seat) return undefined;
    const { x, z, actor } = seat;
    return { x, z, ...(actor instanceof Person && { figure: actor.figure }) };
  }

  /** Reacts to a new game state. */
  notice(game: GameState): void {
    if (game.bands !== this.#bands) this.#placeBands(game);
    const fight = game.fight?.fight;
    if (fight === this.#bout?.fight) return;
    if (!fight) {
      this.#end(game);
      return;
    }
    const before = this.#bout;
    this.#talks = false;
    this.#bout = boutOf(game, this.#host.content);
    if (!before) this.#begin(game, fight);
    const news = newsOf(fight);
    for (const event of news) {
      if (event.type !== 'entered' || event.fighter.foeId === null) continue;
      // They are made while the fight goes on, and wait unseen until it is their time.
      this.#hidden.add(event.fighter.id);
      this.#expect(event.fighter.id, event.fighter.foeId, event.fighter);
    }
    this.#staging.play(news);
    // Loaded in the middle, there is nothing to play.
    if (news.length === 0 && !this.#staging.isPlaying) this.#shown = structuredClone(fight);
    this.#view = undefined;
    this.#reach = undefined;
    this.#thinking = undefined;
    this.#stale = true;
  }

  /** Begins the fight with any band that has noticed the hero. Returns whether one has. */
  checkNoticed(game: GameState): boolean {
    const band = noticingBand(game, this.#host.content);
    if (band) this.start(game, band.id, 'them');
    return band !== undefined;
  }

  /** The band with a member near a spot, and how far that member is from the hero. */
  bandAt(spot: Spot, game: GameState): { band: Band; away: number } | undefined {
    for (const band of game.bands) {
      const foe = band.foes.find((f) => Math.hypot(f.x - spot.x, f.z - spot.z) < 1.3);
      if (!foe) continue;
      const { x, z } = game.position;
      return { band, away: Math.min(...band.foes.map((f) => Math.hypot(f.x - x, f.z - z))) };
    }
    return undefined;
  }

  /** Begins a fight, if it is near enough. */
  start(game: GameState, bandId: string, by: Beginner): void {
    const things = this.#thingsAround(game.position);
    this.#host.act({ type: 'fight', bandId, by, things, places: this.#host.places() });
  }

  /** Begins a battle of the story around a spot. */
  startBattle(call: Omit<BattleCall, 'things'>): void {
    this.#host.act({ type: 'battle', ...call, things: this.#thingsAround(call.at) });
  }

  /** A resident who fights here, to talk to in a pause; or another friend, if they have fallen. */
  friend(residentId: string): ReturnType<FightStage['partner']> {
    const friends = (this.#bout?.fight.fighters ?? []).filter(
      (f) => f.ally && f.state === 'standing',
    );
    const { content } = this.#host;
    const them = friends.find((f) => residentBehind(content, f.id) === residentId) ?? friends[0];
    return them && this.partner(them.id);
  }

  /** Begins the battle that the story has called for. */
  startCalled(game: GameState): void {
    const call = calledBattle(game, this.#host.content);
    if (!call) throw new Error('The battle that was called for has no place in this world.');
    this.startBattle(call);
  }

  /** The trees and rocks around a spot, for core to know. */
  #thingsAround({ x, z }: Spot): Thing[] {
    return (
      this.#host
        .thingsNear(x, z, THINGS_WITHIN)
        .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
        .slice(0, MAX_THINGS)
        // Rounded, so that a save is not longer than it needs to be.
        .map((t) => ({ kind: t.kind, x: round(t.x), z: round(t.z), radius: round(t.radius) }))
    );
  }

  /** How near the hero must be to begin one. */
  static readonly near = STARTING_DISTANCE - 2;

  /** The pointer is somewhere, or nowhere. */
  point(
    at: { readonly x: number; readonly y: number } | undefined,
    spot: Spot | undefined,
    ray: { readonly from: Vector3; readonly way: Vector3 } | undefined,
  ): void {
    const targetId = ray && this.#touched(ray.from, ray.way);
    this.#pointed = at && spot ? { at, spot, targetId } : undefined;
    this.#stale = true;
  }

  /** Does what the pointer aims at. */
  click(): void {
    if (!this.isYours) return;
    this.#refresh();
    const actions = this.#aimed?.actions ?? [];
    if (actions.length === 0) return;
    this.#aim = { kind: 'go' };
    this.#perform(actions);
  }

  /** Moves everything on. `deadline` is when this frame's time for making things is over. */
  update(seconds: number, hero: Spot, deadline: number): void {
    this.#cast(Math.min(deadline, performance.now() + CASTING));
    for (const [id, foe] of this.#foes) {
      const { x, z } = foe.group.position;
      foe.coarse =
        Math.hypot(x - hero.x, z - hero.z) > (this.#bout ? COARSE_IN_FIGHTS : COARSE_FROM);
      if (!this.#seats.has(id)) this.#foes.delete(id);
    }
    this.#staging.update(seconds, this.#seats.values());
    this.#ground.update(seconds);
    this.#speaking(seconds);
    this.#runOff(seconds);
    this.#raise(seconds);
    this.#soar(seconds);
    if (this.#bout) this.#goOn(this.#bout);
    else this.#clearAway(hero);
    if (this.#stale) this.#refresh();
    this.#layToRest();
  }

  /** Whom the story shows dead somewhere else, as its words say, no longer lies on the field. */
  #layToRest(): void {
    for (const [id, seat] of this.#seats) {
      let resident = this.#residents.get(id);
      if (resident === undefined) {
        resident = residentBehind(this.#host.content, id) ?? null;
        this.#residents.set(id, resident);
      }
      if (resident === null || !this.#host.isShownDead(resident)) continue;
      if (this.#bout) seat.actor.group.visible = false;
      else this.#remove(id);
    }
  }

  dispose(): void {
    for (const id of [...this.#seats.keys()]) this.#remove(id);
    this.#marks.dispose();
    this.#ground.clear();
    for (const puff of this.#puffs) puff.dispose();
    this.#puffs.clear();
    this.#arrow.shape.dispose();
    this.#arrow.stone.dispose();
    this.#arrow.pot.dispose();
    this.#arrow.clay.dispose();
    this.#arrow.skin.dispose();
  }

  // ---- Bands and actors

  /** Has an actor for each member of each band, and none for bands that are gone. */
  #placeBands(game: GameState): void {
    this.#bands = game.bands;
    const wanted = new Set(game.bands.flatMap((b) => b.foes.map((f) => f.id)));
    const fighting = new Set(game.fight?.fight.fighters.map((f) => f.id));
    for (const band of game.bands) {
      for (const foe of band.foes) this.#expect(foe.id, foe.foeId, foe);
    }
    for (const id of this.#coming.keys()) {
      if (!wanted.has(id) && !fighting.has(id)) this.#coming.delete(id);
    }
    this.#bandLabels = game.bands.map((band) => ({
      at: new Vector3(band.x, this.#host.heightAt(band.x, band.z) + 2.6, band.z),
      text: bandName(this.#host.content, band),
      kind: 'band',
      rank: 0,
      shown: between(0, NAMED),
    }));
    this.#host.onLabels();
  }

  /** Begins to make an actor, if there is none yet. */
  #expect(
    id: string,
    foeId: string,
    spot: Spot & { faceX?: number | undefined; faceZ?: number | undefined },
  ): void {
    if (this.#seats.has(id) || this.#coming.has(id)) return;
    const { content, look } = this.#host;
    const foe = content.foes[foeId];
    if (!foe) throw new Error(`There is no enemy "${foeId}".`);
    const { x, z, faceX, faceZ } = spot;
    // Each looks its own way until there is something to look at.
    const facing =
      faceX !== undefined && faceZ !== undefined
        ? Math.atan2(faceX, faceZ)
        : ((x * 12.9898 + z * 78.233) % 1) * Math.PI * 2;
    const residentId = residentBehind(content, id);
    const resident = residentId === undefined ? undefined : content.residents[residentId];
    if (!resident) {
      this.#coming.set(id, this.#raise1(id, raiseFoe(foe, id, id, look), spot, facing));
      return;
    }
    // They dress as they do, and hold what they fight with.
    const { mainHand = null, offHand = null } = foe.outfit;
    const outfit = { ...emptyOutfit(), ...foe.outfit, ...resident.outfit, mainHand, offHand };
    // What was in the sheath is in the hand.
    for (const slot of ['belt1', 'belt2'] as const) {
      if (outfit[slot]?.piece === 'sheathedSword') outfit[slot] = null;
    }
    const handed = this.#host.take(resident.id);
    if (!handed) {
      const work = raisePerson(raiseFigure(resident.appearance, outfit, look));
      this.#coming.set(id, this.#raise1(id, work, spot, facing));
      return;
    }
    handed.figure.setOutfit(outfit);
    this.#place(id, new Person(handed.figure, { owned: true }), spot, facing);
  }

  *#raise1(id: string, work: Work<FoeActor>, spot: Spot, facing: number): Work<FoeActor> {
    const actor = yield* work;
    this.#place(id, actor, spot, facing);
    return actor;
  }

  /** Puts an enemy or an ally on the stage. */
  #place(id: string, actor: FoeActor, spot: Spot, facing: number): void {
    actor.heightAt = this.#host.heightAt;
    this.#seat(id, actor, spot, facing);
    this.#foes.set(id, actor);
    actor.group.visible = !this.#hidden.has(id);
    this.group.add(actor.group);
  }

  #seat(id: string, actor: Actor, { x, z }: Spot, facing: number): Seat {
    const seat: Seat = { id, actor, x, z, up: 0, facing, busy: 0, doing: undefined };
    actor.group.rotation.y = facing;
    actor.group.position.set(x, this.#host.heightAt(x, z), z);
    actor.do('ready');
    this.#seats.set(id, seat);
    return seat;
  }

  /** Works on the actors that are being made, until some moment. */
  #cast(deadline: number): void {
    for (const [id, work] of this.#coming) {
      while (performance.now() < deadline) {
        if (!work.next().done) continue;
        this.#coming.delete(id);
        break;
      }
    }
  }

  #remove(id: string): void {
    const seat = this.#seats.get(id);
    this.#seats.delete(id);
    if (!seat || id === PLAYER_ID) return;
    this.#foes.delete(id);
    seat.actor.group.removeFromParent();
    seat.actor.dispose();
    this.#leaving.delete(seat);
  }

  /** Takes away those who are left behind: bands that are gone, and the fallen. */
  #clearAway(hero: Spot): void {
    if (this.#seats.size === 0) return;
    const wanted = new Set(this.#bands.flatMap((b) => b.foes.map((f) => f.id)));
    for (const [id, seat] of this.#seats) {
      if (wanted.has(id) || this.#leaving.has(seat)) continue;
      if (Math.hypot(seat.x - hero.x, seat.z - hero.z) > LEFT_BEHIND) this.#remove(id);
    }
  }

  // ---- A fight

  #begin(game: GameState, fight: Fight): void {
    this.#shown = structuredClone(fight);
    this.#goal = goalOf(this.#host.content, fight);
    this.#hidden.clear();
    this.#view = undefined;
    this.#told = [];
    this.#aim = { kind: 'go' };
    this.#decisions = 0;
    const { hero, heightAt } = this.#host;
    for (const f of fight.fighters) {
      const facing = Math.atan2(f.faceX, f.faceZ);
      if (f.id === PLAYER_ID) this.#seat(f.id, hero, f, facing);
      else if (f.foeId !== null) this.#expect(f.id, f.foeId, f);
      else {
        const actor = this.#host.memberOf(f.id);
        if (actor) this.#seat(f.id, actor, f, facing);
      }
      // Whoever is not ready yet is finished now: everyone must be seen.
      const coming = this.#coming.get(f.id);
      if (coming) finishNow(coming);
      this.#coming.delete(f.id);
      const seat = this.#seats.get(f.id);
      if (seat) Object.assign(seat, { x: f.x, z: f.z, facing });
    }
    // What the first events change has not been seen yet.
    const news = newsOf(fight);
    if (news.length > 0) {
      for (const f of this.#shown.fighters) f.conditions = [];
    }
    const { x = 0, z = -1 } = fight.battle?.north ?? {};
    this.#ground.north = Math.atan2(-x, -z);
    this.#ground.show(fight.ground);
    this.#marks.lay(fight.centre, heightAt);
    this.#watch(game.position);
    this.#host.onLabels();
  }

  /** The fight has been left. */
  #end(game: GameState): void {
    const fight = this.#shown;
    this.#bout = undefined;
    this.#shown = undefined;
    this.#view = undefined;
    this.#aimed = undefined;
    this.#plan = [];
    this.#staging.clear();
    this.#marks.hide();
    this.#said.clear();
    this.#goal = undefined;
    // What stood on the field belongs to the fight, and goes with it.
    this.#ground.clear();
    this.#seats.delete(PLAYER_ID);
    for (const f of fight?.fighters ?? []) {
      const seat = this.#seats.get(f.id);
      if (seat && f.foeId === null) {
        const lives = game.party.includes(f.id);
        this.#host.settle(f.id, lives ? seat : undefined);
        // The dead lie where they fell until the party is far away.
        if (lives) this.#seats.delete(f.id);
        else this.group.add(seat.actor.group);
        continue;
      }
      // Whoever has died in a battle lies where they fell.
      const isDead = fight?.battle && f.state === 'dead';
      if (seat && !isDead && f.side === 'party' && this.#goesHome(game, f.id, seat)) continue;
      if (!seat || f.state === 'dead' || f.state === 'downed') continue;
      if (f.state === 'escaped') this.#remove(f.id);
      else this.#sendOff(seat, game.position);
    }
    this.#host.onView(undefined);
    this.#host.onLabels();
  }

  /** An ally who is a resident goes back to where they belong. Returns whether they did. */
  #goesHome(game: GameState, id: string, seat: Seat): boolean {
    const { content } = this.#host;
    const residentId = residentBehind(content, id);
    if (residentId === undefined || isElsewhere(game, content, residentId)) return false;
    if (!(seat.actor instanceof Person)) return false;
    this.#seats.delete(id);
    this.#foes.delete(id);
    const { x, z, facing } = seat;
    this.#host.giveBack(residentId, { figure: seat.actor.figure, x, z, facing });
    return true;
  }

  /** Someone who is still alive runs away from a spot, and is gone. */
  #sendOff(seat: Seat, from: Spot): void {
    seat.facing = Math.atan2(seat.x - from.x, seat.z - from.z);
    seat.actor.do('run');
    seat.actor.speed = RUNNING;
    this.#leaving.set(seat, RUNS_OFF);
  }

  #runOff(seconds: number): void {
    for (const [seat, left] of this.#leaving) {
      if (left <= seconds) {
        this.#remove(seat.id);
        continue;
      }
      this.#leaving.set(seat, left - seconds);
      seat.x += Math.sin(seat.facing) * RUNNING * seconds;
      seat.z += Math.cos(seat.facing) * RUNNING * seconds;
    }
  }

  /** An event has been played as far as it changes anything. */
  #onShown(event: FightEvent): void {
    if (this.#shown) showEvent(this.#shown, event);
    this.#view = undefined;
    this.#told = [...this.#told.slice(1 - TOLD), { id: ++this.#count, event }];
    if (event.type === 'stage') this.#goal = event.goal;
    if (event.type === 'ground') this.#ground.show(event.ground);
    if (event.type === 'escaped') this.#remove(event.who);
    this.#stale = true;
  }

  /** Does the next thing that was decided, or lets someone decide whom nobody plays. */
  #goOn({ fight, field, content }: Bout): void {
    if (fight.ending) {
      if (!this.#staging.isPlaying) this.#catchUp(fight);
      return;
    }
    const bout = { fight, field, content };
    // Someone speaks, and waits for an answer.
    if (fight.battle?.scene) {
      if (!this.#staging.isPlaying && !this.#talks) {
        this.#talks = true;
        this.#stale = true;
      }
      return;
    }
    const isOther = !isPlayed(currentFighter(fight));
    if (isOther && this.#staging.behind >= AHEAD) return;
    if (isOther && this.#plan.length === 0) {
      // They think while what came before is still being shown.
      this.#thinking ??= decide(bout);
      const until = performance.now() + THINKING;
      while (performance.now() < until) {
        const step = this.#thinking.next();
        if (!step.done) continue;
        this.#plan = [...step.value];
        this.#thinking = undefined;
        break;
      }
    }
    // What others do may be worked out ahead; then their turns can overlap.
    if (this.#staging.isPlaying && !isOther) return;
    if (!this.#staging.isPlaying) this.#catchUp(fight);
    const [next, ...rest] = this.#plan;
    if (!next) return;
    this.#plan = rest;
    this.#decisions += 1;
    if (this.#decisions > TOO_MANY && isOther) this.#act({ type: 'end' });
    else if (problemWith(bout, next) === undefined) this.#act(next);
    // Something on the way changed it. Others think again; the player decides again.
    else this.#plan = [];
  }

  /** All has been played: what is shown is what is. */
  #catchUp(fight: Fight): void {
    if (this.#shown === fight) return;
    this.#shown = fight;
    this.#view = undefined;
    this.#stale = true;
  }

  #perform(actions: readonly FightAction[]): void {
    this.#plan = [...actions];
    this.#aimed = undefined;
    this.#stale = true;
  }

  #act(action: FightAction): void {
    if (action.type === 'end') this.#decisions = 0;
    this.#host.act({ type: 'fight-on', action });
  }

  /** Works out what is aimed at, paints the marks, and tells the controls. */
  #refresh(): void {
    this.#stale = false;
    const bout = this.#bout;
    const fight = this.#shown;
    if (!bout || !fight) return;
    const yours = this.isYours;
    if (yours) this.#reach ??= reachOf(bout, currentFighter(bout.fight));
    this.#aimed =
      yours && this.#pointed && this.#reach
        ? aimAt(bout, this.#aim, this.#pointed, this.#reach)
        : undefined;
    const acting = fight.order[fight.turn];
    const { preview, way = [], sent, burst } = this.#aimed ?? {};
    this.#marks.show({
      rings: fight.fighters
        .filter((f) => f.state === 'standing' || f.state === 'downed')
        .map((f) => {
          const { x, z } = this.#seats.get(f.id) ?? f;
          return {
            x,
            z,
            radius: f.radius,
            side: f.ally ? ('friends' as const) : f.side,
            acting: f.id === acting && !fight.ending,
            aimedAt: preview?.targetId === f.id && !!preview.action,
            down: f.state === 'downed',
          };
        }),
      reach: yours && this.#aim.kind === 'go' ? this.#reach : undefined,
      way,
      possible: preview?.problem === undefined,
      sent,
      burst,
    });
    this.#host.onView({
      bout: (this.#view ??= { ...bout, fight: structuredClone(fight) }),
      yours,
      talks: this.#talks,
      aim: this.#aim,
      preview,
      told: this.#told,
      goal: this.#goal,
    });
  }

  /** Who a line of sight touches: the nearest to the camera. */
  #touched(from: Vector3, way: Vector3): string | undefined {
    let best: string | undefined;
    let least = Infinity;
    for (const f of this.#shown?.fighters ?? []) {
      if (f.state !== 'standing' && f.state !== 'downed') continue;
      const seat = this.#seats.get(f.id);
      if (!seat) continue;
      const { position } = seat.actor.group;
      const height = f.state === 'downed' ? 0.4 : f.height;
      for (const part of [0.15, 0.4, 0.65, 0.9]) {
        POINT.copy(position).setY(position.y + height * part);
        const far = POINT.sub(from).dot(way);
        const off = Math.sqrt(Math.max(0, POINT.lengthSq() - far * far));
        if (off > Math.max(TOUCH, f.radius) || far > least) continue;
        least = far;
        best = f.id;
      }
    }
    return best;
  }

  #watch({ x, z }: Spot): void {
    this.watched.set(x, Math.max(0, this.#host.heightAt(x, z)), z);
    if (this.#staging.isPlaying) this.#stale = true;
  }

  // ---- Words and arrows

  #say({ x, z }: Spot, up: number, words: string, kind: WordKind): void {
    const at = new Vector3(x, this.#host.heightAt(x, z) + up + 0.3, z);
    const rising: Rising = {
      age: 0,
      label: {
        at,
        text: words,
        kind: `blow ${kind}`,
        rank: 0,
        shown: () => Math.min(1, (WORDS.lasts - rising.age) * 3),
      },
    };
    this.#rising.add(rising);
    this.#host.onLabels();
  }

  /** Has someone come into the fight whom nobody has seen yet. */
  #enter({ id, foeId, x, z, faceX, faceZ }: Fighter): void {
    this.#hidden.delete(id);
    if (foeId !== null) this.#expect(id, foeId, { x, z });
    const coming = this.#coming.get(id);
    if (coming) finishNow(coming);
    this.#coming.delete(id);
    const seat = this.#seats.get(id);
    if (!seat) return;
    Object.assign(seat, { x, z, facing: Math.atan2(faceX, faceZ) });
    seat.actor.group.visible = true;
  }

  /** Someone says a line, which stays over them for as long as it takes to read. */
  #speak(id: string, text: string): void {
    const said: Said = {
      who: id,
      age: 0,
      stays: readingTime(text),
      label: {
        at: new Vector3(),
        text,
        kind: 'speech',
        rank: 0,
        shown: () => Math.max(0, Math.min(1, said.age * 5, (said.stays - said.age) * 2)),
      },
    };
    this.#said.set(id, said);
    this.#hold(said);
    this.#host.onLabels();
  }

  /** Keeps a line over whoever says it. */
  #hold({ who, label }: Said): void {
    const seat = this.#seats.get(who);
    const height = this.#shown?.fighters.find((f) => f.id === who)?.height ?? 1.75;
    if (!seat) return;
    const { x, y, z } = seat.actor.group.position;
    label.at.set(x, y + height + SAID_ABOVE, z);
  }

  #speaking(seconds: number): void {
    for (const [id, said] of this.#said) {
      said.age += seconds * this.#staging.speed;
      this.#hold(said);
      if (said.age < said.stays) continue;
      this.#said.delete(id);
      this.#host.onLabels();
    }
  }

  #raise(seconds: number): void {
    for (const rising of this.#rising) {
      rising.age += seconds;
      // Quick at first, and then hanging in the air.
      rising.label.at.y +=
        (seconds * 2 * WORDS.rise * (1 - rising.age / WORDS.lasts)) / WORDS.lasts;
      if (rising.age < WORDS.lasts) continue;
      this.#rising.delete(rising);
      this.#host.onLabels();
    }
  }

  #fly(from: Spot, at: Spot, seconds: number, weapon: string): void {
    const { heightAt } = this.#host;
    const isStone = weapon === 'stones';
    const isPot = this.#host.content.weapons[weapon]?.ignites === true;
    const { shape, stone, pot, skin, clay } = this.#arrow;
    const mesh = new Mesh(isPot ? pot : isStone ? stone : shape, isPot ? clay : skin);
    this.#flying.add({
      mesh,
      from: new Vector3(from.x, heightAt(from.x, from.z) + (isStone ? 0.9 : 1.4), from.z),
      to: new Vector3(at.x, heightAt(at.x, at.z) + 1, at.z),
      lasts: Math.max(0.05, seconds),
      arc: isPot ? 0.16 : 0.035,
      age: 0,
    });
    this.group.add(mesh);
  }

  #soar(seconds: number): void {
    for (const puff of this.#puffs) {
      if (puff.update(seconds * this.#staging.speed)) continue;
      puff.dispose();
      this.#puffs.delete(puff);
    }
    for (const flying of this.#flying) {
      flying.age += seconds * this.#staging.speed;
      const { mesh, from, to, lasts, arc, age } = flying;
      if (age >= lasts) {
        mesh.removeFromParent();
        this.#flying.delete(flying);
        continue;
      }
      const place = (part: number, into: Vector3): Vector3 => {
        into.lerpVectors(from, to, part);
        into.y += 4 * part * (1 - part) * from.distanceTo(to) * arc;
        return into;
      };
      place(age / lasts, mesh.position);
      mesh.lookAt(place(Math.min(1, age / lasts + 0.05), POINT));
    }
  }
}

/** The figure of a resident, once made, as someone in a fight. */
function* raisePerson(work: Work<Figure>): Work<FoeActor> {
  return new Person(yield* work, { owned: true });
}

const POINT = new Vector3();
const round = (value: number): number => Math.round(value * 100) / 100;
