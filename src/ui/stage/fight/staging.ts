/**
 * Staging: plays what happened in a fight as movement. Core hands over a list
 * of events; each becomes a short script, played one after another, or at the
 * same time where the events say so. A script moves actors, shows words over
 * heads, and tells when what it shows has become true.
 *
 * Turns of those whom nobody plays may overlap: each turn is a lane, and the next
 * one begins early if nobody in it has a part in those still going on. Whatever
 * concerns everyone (`ALONE`) has the stage to itself.
 *
 * To play a new kind of event: a case in `#script`.
 *
 * Depends on: core/fight, actor.ts.
 */
import {
  isPlayed,
  type Ability,
  type Fight,
  type FightContent,
  type Fighter,
  type FightEvent,
  type Shown,
  type Spot,
} from '../../../core/fight';
import type { Actor, Deed, DeedOptions } from './actor';

/** Metres a second over a battlefield: brisk, so that turns do not drag. */
const PACE = { walk: 4.6, run: 6.5, swim: 1.6, jump: 7, charge: 9.5, drag: 1.7 } as const;
/** From this speed they run. */
const RUNS = 3;
/** How quickly someone who is pushed slides, in metres a second. */
const PUSHED = 7;
/**
 * When the feet leave the ground in a jump, as a share of the time until it
 * lands. Jumpers raise their own bodies by `HOP`; only a jump that must go
 * higher, by `ARC` for each metre of its length, is lifted further.
 */
const LEAVES = 0.4;
const HOP = 0.45;
const ARC = 0.16;
/** How long before a blow someone begins to block it or leap aside, in seconds. */
const FORESEEN = 0.19;
/** How fast things fall. */
const GRAVITY = 14;
/** How fast arrows and stones fly, in metres a second. */
const FLIGHT = 34;
/** How far dirt flies about when it is kicked up, in metres. */
const KICKED_UP = 0.8;
/** How far the view leans from whoever's turn it is towards their enemies, at most, in metres. */
const LEAN = 6;
/** Seconds between a blow landing and what follows, and of quiet between turns. */
const BEAT = { blow: 0.28, turn: 0.25, word: 0.35, fall: 0.6 } as const;
/** Seconds of quiet after someone has fallen for good because the story says so. */
const HUSH = 1.7;
/** How long a line is up before the fight goes on, in seconds, and for each letter. */
const LINE = { least: 0.7, letter: 0.022 } as const;
/** How fast goats run, and fire pots fly, in metres a second. */
const GOATS = 8;
const LOBBED = 13;
/** Turns of others that may go on at once, and from how many fighters on they do. */
const LANES = 3;
const CROWD = 8;
/** How much faster turns go in a crowd while nobody whom the player plays acts. */
const BRISK = 1.3;
/** How quickly someone turns, per second. */
const TURNING = 11;

/** Someone on the stage. */
export interface Seat {
  readonly id: string;
  readonly actor: Actor;
  x: number;
  z: number;
  /** How far off the ground, in metres. */
  up: number;
  /** The way they are turning to, in radians. */
  facing: number;
  /** Seconds until they are done with what they do. */
  busy: number;
  /** What they were last told to do. */
  doing: Deed | undefined;
  /** Whether the story has them fall now. */
  fated?: boolean;
  /** How they were last hit, which is how they fall if they die of it. */
  blow?: DeedOptions;
}

/** How words over a head look. */
export type WordKind = 'harm' | 'grave' | 'heal' | 'miss' | 'note';

/** What the staging needs from around it. */
export interface StagingHost {
  /** The fight as shown so far. */
  readonly shown: () => Fight | undefined;
  readonly content: FightContent;
  readonly seat: (id: string) => Seat | undefined;
  readonly heightAt: (x: number, z: number) => number;
  /** An event has become visible. */
  readonly onShown: (event: FightEvent) => void;
  /** Words rise from over someone. */
  readonly say: (at: Spot, up: number, words: string, kind: WordKind) => void;
  /** Something flies from one spot to another, and is there after some seconds. */
  readonly fly: (from: Spot, at: Spot, seconds: number, weapon: string) => void;
  /** Dirt, light, or frost where an ability lands, this many metres around. */
  readonly puff: (at: Spot, radius: number, kind: Shown) => void;
  /** Someone comes into the fight, and needs a seat. */
  readonly enter: (fighter: Fighter) => void;
  /** Someone says something aloud. */
  readonly speak: (id: string, text: string) => void;
  /** Goats run along some ways, for some seconds. */
  readonly herd: (ways: readonly (readonly Spot[])[], pace: number) => void;
  /** What the view should follow. */
  readonly watch: (spot: Spot) => void;
}

/** A script gives control back each frame, and gets the seconds that went by. */
type Script = Generator<undefined, void, number>;

function* wait(seconds: number): Script {
  for (let left = seconds; left > 0;) left -= yield;
}

/** Plays scripts at the same time, until all are over. */
function* together(scripts: Script[]): Script {
  let going = scripts.filter((s) => !s.next().done);
  while (going.length > 0) {
    const seconds = yield;
    going = going.filter((s) => !s.next(seconds).done);
  }
}

/** What happens in one turn, or something that concerns everyone. */
interface Lane {
  readonly groups: FightEvent[][];
  /** Everyone who has a part in it. */
  readonly ids: Set<string>;
  /** Whether nothing else may go on at the same time. */
  readonly alone: boolean;
  now?: Script | undefined;
}

/** Plays the events of a fight. */
export class Staging {
  readonly #host: StagingHost;
  /** What is still to begin, and what is going on. The first of those leads the view. */
  #waiting: Lane[] = [];
  #going: Lane[] = [];
  /** The one that is being moved on. */
  #at: Lane | undefined;
  /** How many times faster than usual it plays. */
  speed = 1;
  #blows = 0;

  constructor(host: StagingHost) {
    this.#host = host;
  }

  /** Whether something is still to be shown. */
  get isPlaying(): boolean {
    return this.#going.length > 0 || this.#waiting.length > 0;
  }

  /** Turns that have not begun to be shown. */
  get behind(): number {
    return this.#waiting.length;
  }

  /** Adds what happened to what is to be shown. */
  play(events: readonly FightEvent[]): void {
    for (const event of events) {
      let lane = this.#waiting.at(-1) ?? this.#going.at(-1);
      const group = lane?.groups.at(-1);
      if (event.together && lane && group) {
        group.push(event);
      } else {
        const alone = ALONE.has(event.type) || (event.type === 'turn' && this.#isPlayed(event.who));
        if (!lane || alone || lane.alone || event.type === 'turn') {
          lane = { groups: [], ids: new Set(), alone };
          this.#waiting.push(lane);
        }
        lane.groups.push([event]);
      }
      for (const id of partsIn(event)) lane.ids.add(id);
    }
  }

  /** Forgets whatever was still to be shown. */
  clear(): void {
    this.#waiting = [];
    this.#going = [];
  }

  #isPlayed(id: string): boolean {
    const fighter = this.#host.shown()?.fighters.find((f) => f.id === id);
    return fighter !== undefined && isPlayed(fighter);
  }

  get #isCrowd(): boolean {
    const standing = this.#host.shown()?.fighters.filter((f) => f.state === 'standing');
    return (standing?.length ?? 0) > CROWD;
  }

  /** Moves everyone on by some seconds. */
  update(seconds: number, seats: Iterable<Seat>): void {
    const isBrisk = this.#isCrowd && this.#going.length > 0 && !this.#going.some((l) => l.alone);
    const quick = seconds * this.speed * (isBrisk ? BRISK : 1);
    for (const lane of [...this.#going]) this.#move(lane, quick);
    this.#begin();
    const fighters = this.#host.shown()?.fighters ?? [];
    for (const seat of seats) this.#settle(seat, quick, fighters);
  }

  /** Moves a lane on, and takes it away when it is over. */
  #move(lane: Lane, seconds: number): void {
    this.#at = lane;
    if (lane.now?.next(seconds).done) lane.now = undefined;
    // No frame is lost between two events.
    while (!lane.now) {
      const group = lane.groups.shift();
      if (!group) {
        this.#going = this.#going.filter((l) => l !== lane);
        break;
      }
      const script = together(group.map((event) => this.#script(event)));
      if (!script.next().done) lane.now = script;
    }
    this.#at = undefined;
  }

  /** Begins what may begin now, in order. */
  #begin(): void {
    for (;;) {
      const [next] = this.#waiting;
      if (!next || !this.#mayBegin(next)) return;
      this.#waiting.shift();
      this.#going.push(next);
      this.#move(next, 0);
    }
  }

  #mayBegin(next: Lane): boolean {
    if (this.#going.length === 0) return true;
    // The last one may still grow, until another comes after it.
    const isWhole = this.#waiting.length > 1;
    if (!isWhole || next.alone || this.#going.length >= LANES || !this.#isCrowd) return false;
    return !this.#going.some((l) => l.alone || [...next.ids].some((id) => l.ids.has(id)));
  }

  /** Has the view follow a spot, if what goes on there leads. */
  #watch(spot: Spot): void {
    if (this.#at === undefined || this.#at === this.#going[0]) this.#host.watch(spot);
  }

  /** Puts someone where they are, and back to standing, guarding, or lying when they are done. */
  #settle(seat: Seat, seconds: number, fighters: readonly Fighter[]): void {
    const { actor } = seat;
    seat.busy = Math.max(0, seat.busy - seconds);
    const fighter = fighters.find((f) => f.id === seat.id);
    if (seat.busy === 0 && actor.speed === 0 && fighter) {
      const rest = restOf(fighter);
      // Whoever is dead without having been seen to die has lain there since before.
      if (seat.doing !== rest) this.#do(seat, rest, { already: true });
    }
    const { group } = actor;
    const turn = seat.facing - group.rotation.y;
    const short = Math.atan2(Math.sin(turn), Math.cos(turn));
    group.rotation.y += short * (1 - Math.exp(-seconds * TURNING));
    const ground = Math.max(this.#host.heightAt(seat.x, seat.z), WADING);
    group.position.set(seat.x, ground + seat.up, seat.z);
    actor.update(seconds);
  }

  /** Has someone do something, and returns when what happens. */
  #do(seat: Seat, deed: Deed, options?: DeedOptions): { lasts: number; lands: number } {
    const timing = seat.actor.do(deed, options);
    seat.doing = deed;
    seat.busy = KEPT.has(deed) ? 0 : timing.lasts;
    return timing;
  }

  #face(seat: Seat, spot: Spot): void {
    if (Math.hypot(spot.x - seat.x, spot.z - seat.z) < 0.05) return;
    seat.facing = Math.atan2(spot.x - seat.x, spot.z - seat.z);
  }

  /** Waits until someone is done with what they did before. */
  *#ready(seat: Seat): Script {
    while (seat.busy > 0) yield;
  }

  /** Between someone and their nearest enemy, but near enough to them that both are in view. */
  #facedBy(who: Seat): Spot {
    const fighters = this.#host.shown()?.fighters ?? [];
    const side = fighters.find((f) => f.id === who.id)?.side;
    const enemies = fighters.filter((f) => f.side !== side && f.state === 'standing');
    const away = (f: Spot): number => Math.hypot(f.x - who.x, f.z - who.z);
    const nearest = enemies.sort((a, b) => away(a) - away(b))[0];
    if (!nearest) return who;
    const far = away(nearest);
    const share = Math.min(far / 2, LEAN) / Math.max(far, 0.01);
    return { x: who.x + (nearest.x - who.x) * share, z: who.z + (nearest.z - who.z) * share };
  }

  /** Words over someone's head. */
  #say(id: string, words: string, kind: WordKind): void {
    const seat = this.#host.seat(id);
    const height = this.#host.shown()?.fighters.find((f) => f.id === id)?.height ?? 1.75;
    if (seat) this.#host.say(seat, height + seat.up, words, kind);
  }

  /** What one event looks like. Whatever it shows has become true once `shown` was called. */
  *#script(event: FightEvent): Script {
    const { seat } = this.#host;
    const watch = (spot: Spot): void => {
      this.#watch(spot);
    };
    const shown = (): void => {
      this.#host.onShown(event);
    };
    switch (event.type) {
      case 'began':
        shown();
        yield* wait(BEAT.word);
        return;
      case 'round':
      case 'bled':
        shown();
        return;
      case 'turn': {
        yield* wait(BEAT.turn);
        shown();
        const who = seat(event.who);
        if (who) watch(this.#facedBy(who));
        yield* wait(BEAT.turn);
        return;
      }
      case 'turn-lost':
        shown();
        if (event.why === 'stunned') {
          this.#say(event.who, 'Stunned', 'note');
          yield* wait(BEAT.word);
        }
        return;
      case 'moved': {
        const who = seat(event.who);
        if (who) {
          yield* this.#ready(who);
          if (event.manner === 'jump') yield* this.#leap(who, event.way);
          else yield* this.#go(who, event.way, PACE[event.manner], event.manner === 'charge');
        }
        shown();
        return;
      }
      case 'stopped': {
        shown();
        const by = seat(event.by);
        const who = seat(event.who);
        if (by && who) this.#face(by, who);
        this.#say(event.who, 'Stopped', 'note');
        return;
      }
      case 'struck':
      case 'missed':
        yield* this.#blow(event, shown);
        return;
      case 'shoved': {
        const who = seat(event.who);
        if (who) {
          yield* this.#ready(who);
          watch(middle(event.from, event.at));
          this.#face(who, event.at);
          yield* wait(this.#do(who, 'shove').lands);
        }
        shown();
        if (event.worked) return;
        const target = seat(event.target);
        if (target) this.#do(target, 'stagger', { force: 0.2 });
        this.#say(event.target, 'Holds firm', 'miss');
        yield* wait(BEAT.word);
        return;
      }
      case 'pushed': {
        const who = seat(event.who);
        const end = event.way.at(-1);
        if (who && end) {
          const [start] = event.way;
          // Pushed from the front, they go backwards.
          if (start) this.#face(who, { x: 2 * start.x - end.x, z: 2 * start.z - end.z });
          this.#do(who, 'stagger', { force: 1 });
          watch(end);
          yield* this.#slide(who, event.way, PUSHED);
        }
        shown();
        return;
      }
      case 'collided':
        shown();
        if (event.into.kind === 'fighter') {
          const other = seat(event.into.id);
          if (other) this.#do(other, 'stagger', { force: 0.6 });
        }
        return;
      case 'fell': {
        const who = seat(event.who);
        if (who) {
          this.#do(who, 'fall');
          yield* this.#drop(who, event.at, event.height);
        }
        shown();
        return;
      }
      case 'splashed': {
        const who = seat(event.who);
        if (who) Object.assign(who, { x: event.at.x, z: event.at.z });
        shown();
        this.#say(event.who, 'Splash!', 'note');
        yield* wait(BEAT.word);
        return;
      }
      case 'hurt': {
        const who = seat(event.who);
        if (who && !LYING.has(who.doing)) this.#do(who, 'hurt', { force: 0.5 });
        shown();
        this.#say(event.who, `−${event.damage}`, 'harm');
        yield* wait(BEAT.blow);
        return;
      }
      case 'condition':
        shown();
        if (!event.gained) return;
        if (event.condition === 'prone') {
          const who = seat(event.who);
          if (who && who.doing !== 'fall') this.#do(who, 'fall');
        }
        if (event.condition !== 'guarding') {
          this.#say(event.who, CONDITION_WORDS[event.condition], 'note');
        }
        yield* wait(BEAT.word);
        return;
      case 'ability': {
        const who = seat(event.who);
        const ability = this.#host.content.abilities[event.ability];
        this.#say(event.who, ability?.name ?? '', 'note');
        shown();
        if (who && ability) yield* this.#use(who, ability, event.to);
        return;
      }
      case 'resisted':
        shown();
        this.#say(event.who, 'Resists', 'miss');
        yield* wait(BEAT.word);
        return;
      case 'switched':
        shown();
        yield* wait(BEAT.word);
        return;
      case 'healed': {
        const by = seat(event.by);
        const who = seat(event.who);
        if (by) {
          yield* this.#ready(by);
          if (who && who !== by) this.#face(by, who);
          const ability = this.#host.content.abilities[event.ability ?? ''];
          // Catching one's breath takes no hands.
          const isWork = ability === undefined || ability.heals?.bandage === true;
          const isDrink = ability === undefined && event.by === event.who;
          if (isWork) yield* wait(this.#do(by, isDrink ? 'drink' : 'help').lands);
        }
        shown();
        this.#say(event.who, `+${event.amount}`, 'heal');
        yield* wait(BEAT.word);
        return;
      }
      case 'downed':
      case 'died': {
        const who = seat(event.who);
        if (who) {
          this.#do(who, event.type === 'died' ? 'dead' : 'downed', who.blow);
          // The dead do not turn to anyone.
          who.facing = who.actor.group.rotation.y;
          who.actor.speed = 0;
        }
        shown();
        if (event.type === 'downed') this.#say(event.who, 'Down', 'grave');
        yield* wait(who?.fated ? HUSH : BEAT.fall);
        return;
      }
      case 'steadied': {
        const by = seat(event.by);
        const who = seat(event.who);
        if (by && who) {
          yield* this.#ready(by);
          this.#face(by, who);
          yield* wait(this.#do(by, 'help').lands);
        }
        shown();
        this.#say(
          event.who,
          event.worked ? 'Steadied' : 'Still bleeding',
          event.worked ? 'heal' : 'miss',
        );
        yield* wait(BEAT.word);
        return;
      }
      case 'rose': {
        const who = seat(event.who);
        if (who) {
          Object.assign(who, { x: event.at.x, z: event.at.z });
          watch(who);
          const { lasts } = this.#do(who, 'rise');
          if (event.alone) this.#say(event.who, 'Not yet!', 'heal');
          yield* wait(lasts * 0.8);
        }
        shown();
        return;
      }
      case 'yielded': {
        const who = seat(event.who);
        if (who) this.#do(who, 'yield');
        shown();
        this.#say(event.who, 'Yields', 'note');
        yield* wait(BEAT.word);
        return;
      }
      case 'escaped':
        shown();
        this.#say(event.who, 'Gets away', 'note');
        yield* wait(BEAT.word);
        return;
      case 'ground':
        shown();
        return;
      case 'used': {
        const who = seat(event.who);
        if (who) {
          yield* this.#ready(who);
          watch(event.at);
          this.#face(who, event.at);
          yield* wait(this.#do(who, 'shove').lands);
        }
        shown();
        this.#say(event.who, event.does === 'save' ? 'Safe' : 'Open', 'heal');
        yield* wait(BEAT.word);
        return;
      }
      case 'stampede':
        shown();
        this.#host.herd(event.ways, GOATS);
        yield* wait(BEAT.fall);
        return;
      case 'drummed': {
        const who = seat(event.who);
        if (who) {
          yield* this.#ready(who);
          this.#watch(who);
          yield* wait(this.#do(who, 'cast').lands);
        }
        shown();
        return;
      }
      case 'entered': {
        this.#host.enter(event.fighter);
        shown();
        return;
      }
      case 'stage':
        shown();
        yield* wait(BEAT.fall);
        return;
      case 'said': {
        shown();
        const who = seat(event.who);
        if (who) watch(who);
        this.#host.speak(event.who, event.text);
        yield* wait(LINE.least + event.text.length * LINE.letter);
        return;
      }
      case 'fated':
        yield* this.#fate(event);
        shown();
        return;
      case 'routed':
        shown();
        yield* wait(BEAT.fall);
        return;
      case 'breathed':
        shown();
        yield* wait(BEAT.word);
        return;
      case 'ended':
        yield* wait(BEAT.fall);
        shown();
    }
  }

  /** How someone falls whom the story takes: slower than a blow, and without a number. */
  *#fate(event: Extract<FightEvent, { type: 'fated' }>): Script {
    const { seat, fly, puff } = this.#host;
    const who = seat(event.who);
    if (!who) return;
    yield* this.#ready(who);
    who.fated = true;
    this.#watch(event.at);
    const far = Math.hypot(event.at.x - event.from.x, event.at.z - event.from.z);
    switch (event.by) {
      case 'bolt':
        yield* wait(BEAT.turn);
        fly(event.from, event.at, far / FLIGHT, FATAL.bolt);
        yield* wait(far / FLIGHT);
        break;
      case 'flame': {
        // They put themselves in the way, and hold there.
        this.#face(who, event.from);
        this.#do(who, 'guard');
        const flight = Math.max(BEAT.fall, far / LOBBED);
        fly(event.from, event.at, flight, FATAL.flame);
        yield* wait(flight);
        puff(event.at, 1.4, 'flash');
        break;
      }
      case 'blades': {
        this.#face(who, event.from);
        this.#do(who, 'block');
        const others = event.others.flatMap((id) => seat(id) ?? []);
        for (const other of others) {
          yield* this.#ready(other);
          this.#face(other, event.at);
          yield* wait(this.#do(other, 'strike', { variant: this.#blows++ }).lands);
          this.#do(who, 'stagger', { force: 0.6 });
        }
        yield* wait(BEAT.blow);
      }
    }
    const from = Math.atan2(event.from.x - who.x, event.from.z - who.z);
    who.blow = { from: from - who.actor.group.rotation.y, force: 0.5 };
    this.#do(who, 'stagger', who.blow);
    yield* wait(BEAT.fall);
  }

  /** The beginning of an ability, up to where its blows or what it leaves follow. */
  *#use(who: Seat, ability: Ability, to: Spot | undefined): Script {
    yield* this.#ready(who);
    if (to) {
      this.#face(who, to);
      this.#watch(middle(who, to));
    }
    if (ability.does === 'whirl') yield* wait(this.#do(who, 'whirl').lands);
    else if (ability.gives?.condition === 'holding') this.#do(who, 'guard');
    if (ability.does !== 'hinder' || !to) return;
    const { radius, shows } = ability;
    if (radius !== undefined) {
      yield* wait(this.#do(who, 'cast').lands);
      this.#host.puff(to, radius, shows ?? 'dirt');
    } else if (shows) {
      // Up from the ground between the two, where the foot goes through.
      yield* wait(this.#do(who, 'strike-off').lands);
      this.#host.puff(middle(who, to), KICKED_UP, shows);
    }
    yield* wait(BEAT.word);
  }

  /** A blow or a shot, up to the moment it lands. The rest of the swing goes on by itself. */
  *#blow(event: Extract<FightEvent, { type: 'struck' | 'missed' }>, shown: () => void): Script {
    const { seat, fly } = this.#host;
    const who = seat(event.who);
    const target = seat(event.target);
    if (who) {
      yield* this.#ready(who);
      this.#face(who, event.at);
      this.#watch(middle(event.from, event.at));
      // A whirl has begun already, and strikes everyone in one movement.
      if (who.doing !== 'whirl') {
        const deed = event.ranged ? 'shoot' : event.hand === 'off' ? 'strike-off' : 'strike';
        const { lands } = this.#do(who, deed, { variant: this.#blows++ });
        yield* this.#foresee(event, lands, !event.ranged);
      }
    }
    if (event.ranged) {
      const flight = Math.hypot(event.at.x - event.from.x, event.at.z - event.from.z) / FLIGHT;
      fly(event.from, event.at, flight, event.weapon);
      yield* this.#foresee(event, flight, true);
    }
    shown();
    if (target) {
      const from = Math.atan2(event.from.x - target.x, event.from.z - target.z);
      const options = { from: from - target.actor.group.rotation.y };
      if (event.type === 'struck') {
        const health = this.#host.shown()?.fighters.find((f) => f.id === event.target)?.maxHealth;
        const force = Math.min(1, (event.damage / (health ?? 30)) * 3 + (event.critical ? 0.4 : 0));
        target.blow = { ...options, force };
        if (!LYING.has(target.doing)) {
          this.#do(target, event.critical ? 'stagger' : 'hurt', { ...options, force });
        }
      }
    }
    if (event.type === 'struck') {
      const words = event.critical ? `−${event.damage}!` : `−${event.damage}`;
      this.#say(event.target, words, event.critical ? 'grave' : 'harm');
    } else this.#say(event.target, MISS_WORDS[event.by], 'miss');
    yield* wait(BEAT.blow);
  }

  /** Waits for a blow. If it is going to miss, whoever it is meant for begins to foil it in time. */
  *#foresee(
    event: Extract<FightEvent, { type: 'struck' | 'missed' }>,
    seconds: number,
    isLast: boolean,
  ): Script {
    const target = event.type === 'missed' && isLast ? this.#host.seat(event.target) : undefined;
    if (event.type !== 'missed' || !target || LYING.has(target.doing)) return yield* wait(seconds);
    yield* wait(seconds - FORESEEN);
    if (event.by === 'dodge' || !(event.by in FOILS)) {
      const from = Math.atan2(event.from.x - target.x, event.from.z - target.z);
      this.#do(target, 'dodge', { from: from - target.actor.group.rotation.y });
    } else {
      this.#face(target, event.from);
      this.#do(target, FOILS[event.by as keyof typeof FOILS]);
    }
    yield* wait(Math.min(seconds, FORESEEN));
  }

  /** Walks someone along a way. */
  *#go(who: Seat, way: readonly Spot[], pace: number, isCharge: boolean): Script {
    const length = lengthOf(way);
    if (length < 0.05) return;
    this.#do(who, isCharge ? 'charge' : pace > RUNS ? 'run' : 'walk');
    who.busy = 0;
    who.actor.speed = pace;
    for (let gone = 0; gone < length;) {
      gone = Math.min(length, gone + (yield) * pace);
      const { spot, facing } = along(way, gone);
      who.x = spot.x;
      who.z = spot.z;
      who.facing = facing;
      this.#watch(who);
    }
    who.actor.speed = 0;
  }

  /** Moves someone along a way without steps of their own, keeping the way they face. */
  *#slide(who: Seat, way: readonly Spot[], pace: number): Script {
    const length = lengthOf(way);
    for (let gone = 0; gone < length;) {
      // Fast at first, and dragging at the end.
      const left = 1 - gone / length;
      gone = Math.min(length, gone + (yield) * pace * (0.35 + 0.65 * left));
      Object.assign(who, along(way, gone).spot);
    }
  }

  /** A jump: a curve over whatever is in between. */
  *#leap(who: Seat, way: readonly Spot[]): Script {
    const length = lengthOf(way);
    const [start, end] = [way[0], way.at(-1)];
    if (!start || !end || length < 0.05) return;
    this.#face(who, end);
    const { lands } = this.#do(who, 'jump');
    yield* wait(lands * LEAVES);
    const pace = Math.max(PACE.jump, length / (lands * (1 - LEAVES)));
    const from = this.#host.heightAt(start.x, start.z);
    const to = this.#host.heightAt(end.x, end.z);
    for (let gone = 0; gone < length;) {
      gone = Math.min(length, gone + (yield) * pace);
      const part = gone / length;
      const { spot } = along(way, gone);
      who.x = spot.x;
      who.z = spot.z;
      const lift = Math.max(0, 0.5 + length * ARC - HOP);
      const height = from + (to - from) * part + 4 * part * (1 - part) * lift;
      who.up = Math.max(0, height - this.#host.heightAt(who.x, who.z));
      this.#watch(who);
    }
    who.up = 0;
  }

  /** A fall from a ledge. */
  *#drop(who: Seat, at: Spot, height: number): Script {
    who.x = at.x;
    who.z = at.z;
    who.up = height;
    for (let speed = 0; who.up > 0;) {
      const seconds = yield;
      speed += GRAVITY * seconds;
      who.up = Math.max(0, who.up - speed * seconds);
    }
    this.#watch(who);
  }
}

/** What flies at someone whom the story takes: weapons by id, for how they look. */
const FATAL = { bolt: 'goblinCrossbow', flame: 'firePots' } as const;
/** What concerns everyone, and has the stage to itself. */
const ALONE: ReadonlySet<FightEvent['type']> = new Set<FightEvent['type']>([
  'began',
  'round',
  'ground',
  'used',
  'stampede',
  'entered',
  'stage',
  'said',
  'fated',
  'routed',
  'breathed',
  'ended',
]);

/** Everyone who has a part in an event. */
function partsIn(event: FightEvent): string[] {
  const parts: string[] = [];
  if ('who' in event) parts.push(event.who);
  if ('target' in event) parts.push(event.target);
  if ('by' in event && typeof event.by === 'string') parts.push(event.by);
  if (event.type === 'collided' && event.into.kind === 'fighter') parts.push(event.into.id);
  return parts;
}

/** Nobody stands deeper in water than this, in metres below its surface. */
const WADING = -1.1;
/** What goes on until something else is done. */
const KEPT: ReadonlySet<Deed> = new Set<Deed>([
  'ready',
  'walk',
  'run',
  'guard',
  'prone',
  'downed',
  'dead',
  'charge',
]);
/** Deeds of those who lie down, who do not start up when they are hit. */
const LYING: ReadonlySet<Deed | undefined> = new Set<Deed>(['downed', 'dead', 'prone', 'fall']);
/** How each way to be missed looks, if it is not a dodge. */
const FOILS = { shield: 'block', parry: 'parry', guard: 'block' } as const;
const MISS_WORDS = {
  cover: 'Cover',
  shield: 'Blocked',
  parry: 'Parried',
  guard: 'Fended off',
  dark: 'Missed',
  far: 'Missed',
  blind: 'Missed',
  dodge: 'Dodged',
} as const;
const CONDITION_WORDS = {
  bleeding: 'Bleeding',
  stunned: 'Stunned',
  prone: 'Knocked down',
  guarding: 'On guard',
  holding: 'Holds the line',
  fleeing: 'Flees',
  marked: 'Weak spot known',
  blinded: 'Blinded',
  pinned: 'Pinned',
  nimble: 'Light on their feet',
  drumming: 'The drum beats',
} as const;

/** What someone does when they do nothing. */
export function restOf(fighter: Fighter): Deed {
  if (fighter.state === 'dead') return 'dead';
  if (fighter.state === 'downed') return 'downed';
  if (fighter.state === 'yielded') return 'yield';
  const has = (id: string): boolean => fighter.conditions.some((c) => c.id === id);
  if (has('prone')) return 'prone';
  return has('guarding') || has('holding') ? 'guard' : 'ready';
}

const middle = (a: Spot, b: Spot): Spot => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });

function lengthOf(way: readonly Spot[]): number {
  let length = 0;
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1] as Spot, way[i] as Spot];
    length += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return length;
}

/** The spot some metres along a way, and the direction it has there. */
export function along(way: readonly Spot[], metres: number): { spot: Spot; facing: number } {
  let left = metres;
  let facing = 0;
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1] as Spot, way[i] as Spot];
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    if (long < 1e-6) continue;
    facing = Math.atan2(b.x - a.x, b.z - a.z);
    if (left <= long) {
      const part = left / long;
      return { spot: { x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part }, facing };
    }
    left -= long;
  }
  const end = way.at(-1) ?? { x: 0, z: 0 };
  return { spot: { x: end.x, z: end.z }, facing };
}
