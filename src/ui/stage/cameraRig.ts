/**
 * The camera: one movement of the scroll wheel, from over the player's
 * shoulder, up through the clouds, to a map of the whole world, and down again
 * anywhere on it.
 *
 * Its `height` says how far up that line it is. Below the clouds, that is the
 * distance to what it looks at in the 3D world. Above them it is the same for
 * the flat map (chart/chart.ts). In between nothing can be seen, so a notch of
 * the wheel goes farther there. The rig decides what is seen; it draws nothing.
 *
 * Scrolling out stops at `CEILING`, the highest view of the land. Only whoever
 * keeps on scrolling there goes on into the clouds, which gather from the edges
 * meanwhile, and draw back if they stop. The rig can also turn to something
 * worth seeing for a while (`look`), and back.
 *
 * In a conversation (`converse`) it looks at both people from above, or from
 * wherever talk/conversation.ts found best (`frame`), until the player moves it.
 *
 * Depends on: three.js, hemmedIn.ts (how near it comes among houses), talk/conversation.ts (views, and the way between two).
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { SHEET, type Area } from './chart/sheet';
import { COMES, HEMMED_BELOW } from './hemmedIn';
import { between, type Direction, type Shot } from './talk/conversation';

/** The nearest the camera goes to what it looks at, in metres. */
export const NEAREST = 7;
/** Where it is when a game begins, and the height at which the M key opens the map. */
export const USUAL_DISTANCE = 27;
export const MAP_HEIGHT = 4200;
/** The highest it rests over the land. The clouds begin there, and at `CLOUD_FULL` hide everything. */
export const CEILING = 70;
const CLOUD_FULL = 135;
/** Between these heights they part again over the map. */
const MAP_FROM = 900;
const MAP_CLEAR = 1700;
/** Inside the clouds the view changes from the land to the map here. */
const CHANGE = Math.sqrt(CLOUD_FULL * MAP_FROM);
/** One notch of the wheel goes this many times farther in full cloud. */
const RUSH = 5;
/** The fastest it moves along the line, in notches of `Math.E` a second. */
const FASTEST = 4;
/** Resting inside the clouds for this many seconds, it goes on by itself. */
const REST = 0.35;
/** Cloud thicker than this, of 1, is no place to rest. */
const THICK = 0.45;
/** Seconds of scrolling on at the ceiling, and the pause after it, that lead up into the clouds, and that they take to
 * draw back. A pause of up to `KEEPS` seconds between two notches still counts as scrolling. */
const PUSHES = 1.4;
const DRAWS_BACK = 0.6;
const KEEPS = 0.3;
/** How thick the clouds gather meanwhile, of 1, and how far up the line the camera is drawn. */
const GATHERED = 0.62;
const CREEP = 0.16;
/** So near the ceiling, along the line, scrolling on begins to count. */
const AT_CEILING = 0.12;
/** Landing this near the hero, in metres, is coming home. */
const HOME = 260;
/** Far from the hero the camera stays this many times farther up, where the shape of the land shows. */
const ALOOF = 6;
/** Its lowest height there. */
const LOWEST_AWAY = 30;
/** Seconds the clouds take to close when the view jumps, and to part. */
const CLOSING = 0.28;
const PARTING = 0.4;
/** The longest the clouds wait for the land below to be built, in seconds. */
const PATIENCE = 2.5;
/** The same when coming back to the hero, whose surroundings were there all along. */
const PATIENCE_HOME = 0.25;
/** Frames before the land's own word that it is ready counts. */
const SETTLING = 3;
/** In a conversation: how near it comes, in metres; how far round to the side of the hero's
 * back it goes, in radians; and how far up the screen the speakers stand, in parts of its
 * height, which leaves the lower half to their words. */
const TALK_DISTANCE = 13;
const TALK_SIDE = 1.15;
const TALK_LIFT = 0.2;
/** Seconds to go down to the people who talk, from one view of them to another, and back. */
const TALK_SPANS = { down: 1.7, over: 1.9, back: 1.3 } as const;
/** How far the camera stays above the ground between it and what it looks at: usually, and among people who talk. */
const ABOVE = { usual: 1.2, talk: 0.3 } as const;
/** Looking at something: seconds to turn to it, and back. */
const TURNS_TO = 1.5;
const TURNS_BACK = 1.2;
/** A glance: the share of the turn it makes, at most how far, in radians, how far it moves
 * toward the thing, as a share of the way and at most in metres, and how far down it tilts. */
const GLANCE = { share: 0.8, most: 1, nearer: 0.4, metres: 12, flatter: 9 } as const;
/** A grand view: low behind the hero, with what is seen on the horizon. In metres and degrees. */
const GRAND = { distance: 34, metres: 9, tilt: 8.5 } as const;
/** Half the usual room between two people talking, in metres. */
const HALF_APART = 0.95;
/** A narrow lens, like a photograph of a model. */
const LENS = 28;
/** The nearest a film sees, in metres: the grass before the lens. */
const NEAR_FILM = 0.4;
const HALF_LENS = Math.tan((LENS * Math.PI) / 360);
/** How tilted the camera is, in degrees, at some distances. Between them it is blended. */
const TILTS: readonly (readonly [distance: number, degrees: number])[] = [
  [NEAREST, 17],
  [14, 26],
  [27, 36],
  [70, 43],
  [CLOUD_FULL, 47],
];

/** What is seen: the world around the hero, the map, or bare land somewhere else. */
export type Sight = 'hero' | 'map' | 'away';

/** Where a height lies on the line that the wheel moves along, and back. */
const onLine = (height: number): number => {
  const [low, high] = [Math.log(CLOUD_FULL), Math.log(MAP_FROM)];
  const h = Math.log(height);
  if (h <= low) return h;
  return h <= high ? low + (h - low) / RUSH : low + (high - low) / RUSH + h - high;
};
const heightAt = (line: number): number => {
  const [low, high] = [Math.log(CLOUD_FULL), Math.log(MAP_FROM)];
  const wide = (high - low) / RUSH;
  if (line <= low) return Math.exp(line);
  return Math.exp(line <= low + wide ? low + (line - low) * RUSH : high + line - low - wide);
};
const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** A place on the ground, which may move. */
interface Spot {
  readonly x: number;
  readonly z: number;
}

/** A view that the story has chosen: where the camera stands, and what it looks at. */
export interface FilmView {
  readonly from: Vector3;
  readonly aim: Vector3;
  /** What it sees from top to bottom, in degrees. */
  readonly lens: number;
  /** Metres a second that it moves to the right. */
  readonly drift: number;
}

/** How something is shown: a turn of the head, or as in a film. */
export type Look = 'glance' | 'grand';

/** Moves the camera. Set what it should do; `update` eases it there. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(LENS, 1, 0.5, 6000);
  /** What the camera looks at, in metres. */
  readonly focus = new Vector3();
  /** The compass direction the camera looks from, in radians. 0 looks north. The map is always north up. */
  yaw = 0;
  /** Set by the stage: whether the land in view has been built. */
  ready = true;
  /** Set by the stage: the part of the map that may be looked at, and what of it is explored. */
  open: Area = SHEET;
  explored: (x: number, z: number) => boolean = () => true;
  #sight: Sight = 'hero';
  /** How far the view is from the player. Always 0 while the hero is in sight. */
  readonly #offset = new Vector3();
  /** Where it is on the line of heights, and where it is going. */
  #line = onLine(USUAL_DISTANCE);
  #goal = this.#line;
  #yawGoal = 0;
  readonly #follow = new Vector3();
  /** The point of the screen the map is zoomed in on, from -1 to 1 each way. */
  #aim: { readonly x: number; readonly y: number } | undefined;
  /** Going back to the hero over the map. */
  #homing = false;
  /** What to do once the clouds have closed. */
  #jump: (() => void) | undefined;
  /** How closed the clouds are for a jump or for land that is not ready. */
  #veil = 0;
  #waited = PATIENCE;
  #patience = PATIENCE;
  /** Whether the land around the hero has been seen since they were last put somewhere. */
  #known = false;
  /** The height to go back to when coming home. */
  #left = USUAL_DISTANCE;
  #frames = SETTLING;
  #rested = 0;
  #rising = false;
  /** Who the hero is talking to, and the view to go back to afterwards. */
  #other: Spot | undefined;
  #before: { readonly yaw: number; readonly goal: number } | undefined;
  /** The view of the conversation from up close, unless the player has moved the camera since. */
  #shot: Shot | undefined;
  #isTaken = false;
  /** The part of the picture that the words cover, if that is known. */
  #covered: number | undefined;
  /** The view it is on the way from, how long that takes, and how far it has come, from 0 to 1. */
  #from: Shot | undefined;
  #span = 1;
  #way = 1;
  /** The view of the last frame, and how much of it is that of the conversation, from 0 to 1. */
  #view: Shot = { aim: this.focus, yaw: 0, tilt: 0, distance: USUAL_DISTANCE };
  #close = 0;
  /** Seconds that scrolling on at the ceiling still counts, and how far that has led, from 0 to 1. */
  #keeps = 0;
  #push = 0;
  /** What it looks at or last looked at, whether it still does, and how far it has turned to it. */
  #seen: (Spot & { readonly look: Look }) | undefined;
  #looks = false;
  #turned = 0;
  /** The view of a film that is on, and the seconds it has lasted. */
  #film: FilmView | undefined;
  #filmed = 0;
  /** How far up the screen the middle of the view is, in parts of its height. */
  #lift = 0;
  /** How far it has come nearer because houses are in the way, from 0 to 1 (hemmedIn.ts). */
  nearer = 0;
  /** Seconds since the player last moved it. */
  #untouched = Infinity;

  /** How far up it is. See the top of this file. */
  get height(): number {
    return heightAt(this.#line);
  }

  /** Metres from the camera to what it looks at in the 3D world. It never leaves the clouds. */
  get distance(): number {
    if (this.#film) return this.#film.from.distanceTo(this.#film.aim);
    return this.#isClose ? this.#view.distance : this.#usualDistance;
  }

  /** The same, without regard to a view of a conversation from up close. */
  get #usualDistance(): number {
    const usual = Math.min(CLOUD_FULL, this.height) * (this.#sight === 'away' ? ALOOF : 1);
    const free = usual * (1 - COMES.nearer * this.#nearer);
    return this.#seen?.look === 'grand' ? free + (GRAND.distance - free) * this.shown : free;
  }

  /** How near it has come, which fades with height: from high up it sees over houses. */
  get #nearer(): number {
    return this.#sight === 'hero'
      ? this.nearer * (1 - smooth(HEMMED_BELOW, CEILING, this.height))
      : 0;
  }

  /** The view there would be if no house were in the way: how far from the hero, and how steep, in radians. */
  get free(): { readonly distance: number; readonly tilt: number } {
    const distance = Math.min(CLOUD_FULL, this.height);
    return { distance, tilt: (this.#tilt(distance) * Math.PI) / 180 };
  }

  /** Seconds since the player last moved it. */
  get untouched(): number {
    return this.#untouched;
  }

  /** Whether it follows the hero from above, and nothing else asks for its view. */
  get isFollowing(): boolean {
    return this.#sight === 'hero' && !this.#other && !this.#isClose && !this.#looks && !this.#jump;
  }

  /** Turns by itself, in radians. Unlike `turn`, this is not the player's doing. */
  drift(angle: number): void {
    this.yaw += angle;
    this.#yawGoal += angle;
  }

  /** Whether it stands where a film wants it. */
  get isFilming(): boolean {
    return this.#film !== undefined;
  }

  /** How much farther off things look than through the usual lens: less than 1 through a long one. */
  get remoteness(): number {
    return Math.tan((this.camera.fov * Math.PI) / 360) / HALF_LENS;
  }

  /** Whether it is at a view of a conversation from up close, or on the way there or back. */
  get #isClose(): boolean {
    return this.#sight === 'hero' && (this.#shot !== undefined || this.#way < 1);
  }

  /** How far it has come down to people who talk, from 0 to 1. */
  get close(): number {
    return this.#sight === 'hero' ? this.#close : 0;
  }

  /** The direction the picture is seen from, in radians, whatever it shows. */
  get seenFrom(): number {
    return this.#isClose ? this.#view.yaw : this.heading;
  }

  /** What is seen now. */
  get sight(): Sight {
    return this.#sight;
  }

  /** How much cloud is before the view: 0 for none, 1 if nothing else can be seen. */
  get cloud(): number {
    return Math.max(this.#veil, this.#cloudAt(this.height), GATHERED * smooth(0, 1, this.#push));
  }

  /** How it looks at something now, if it does. */
  get looking(): Look | undefined {
    return this.#looks ? this.#seen?.look : undefined;
  }

  /** How far it has turned to what it looks at, from 0 to 1. */
  get shown(): number {
    return smooth(0, 1, this.#turned);
  }

  /**
   * Turns to something near the hero, until it is called with nothing or the
   * player takes over the camera. It then keeps facing that way, so that whoever
   * walks meanwhile goes on straight.
   */
  look(at: Spot | undefined, look: Look = 'glance'): void {
    if (this.#looks) {
      this.yaw = this.heading;
      this.#yawGoal = this.yaw;
    }
    this.#looks = at !== undefined && this.#sight === 'hero' && this.#goal <= onLine(CEILING);
    if (at && this.#looks) this.#seen = { x: at.x, z: at.z, look };
  }

  /** Metres of the map from the middle of the screen to its upper edge. */
  get half(): number {
    return this.height * HALF_LENS;
  }

  /** The highest it goes: just enough to see all of the map that is open. */
  get highest(): number {
    const { width, height } = this.open;
    return Math.max(
      MAP_HEIGHT,
      (Math.max(height, width / this.camera.aspect) / 2 / HALF_LENS) * 1.04,
    );
  }

  /**
   * Moves closer (below 1) or farther (above 1). Over the map, closing in goes
   * toward `at`, a point of the screen from -1 to 1 each way. It goes down into
   * the land only where that has been explored.
   */
  zoom(factor: number, at?: { readonly x: number; readonly y: number }): void {
    this.#untouched = 0;
    this.#rising = factor > 1;
    this.#rested = 0;
    this.#homing = false;
    this.look(undefined);
    this.#letGo();
    const ceiling = onLine(CEILING);
    if (this.#sight !== 'map') {
      let lowest = onLine(this.#sight === 'hero' ? NEAREST : LOWEST_AWAY);
      // At the ceiling only time leads farther up (`#climb`), however fast the wheel turns.
      if (this.#rising && this.#goal >= ceiling) this.#keeps = KEEPS;
      else {
        // Coming down it stops here first. From there the player chooses how much nearer to go.
        if (this.#line > ceiling + AT_CEILING / 2 || this.#veil > 0.3) lowest = ceiling;
        this.#goal = Math.min(this.#goal, ceiling) + Math.log(factor);
        this.#goal = Math.max(lowest, Math.min(ceiling, this.#goal));
      }
      return;
    }
    this.#aim = this.#rising ? undefined : (at ?? { x: 0, y: 0 });
    const lowest = this.#canLand() ? ceiling : Math.min(this.#line, onLine(MAP_CLEAR));
    this.#goal = Math.max(lowest, Math.min(onLine(this.highest), this.#goal + Math.log(factor)));
  }

  /** Goes to a height, easing or at once. */
  goTo(height: number, atOnce = false): void {
    this.look(undefined);
    this.#letGo();
    if (this.#sight === 'hero' && height > CEILING && this.#goal <= onLine(CEILING)) {
      this.#left = heightAt(this.#goal);
    }
    this.#aim = undefined;
    this.#goal = onLine(Math.min(height, this.highest));
    this.#rising = this.#goal > this.#line;
    this.#rested = 0;
    if (!atOnce) return;
    this.#line = this.#goal;
    this.#sight = height > CHANGE ? 'map' : 'hero';
    if (this.#sight === 'hero') this.#offset.set(0, 0, 0);
  }

  /** Looks from one side at once, in radians. 0 looks from +Z. */
  face(yaw: number): void {
    this.look(undefined);
    this.#letGo();
    this.yaw = yaw;
    this.#yawGoal = yaw;
  }

  /**
   * Shows the hero and whoever they are talking to from the side, above where the words are.
   * Without anyone, goes back to the view there was before.
   */
  converse(other: Spot | undefined): void {
    if (other === this.#other) return;
    this.look(undefined);
    this.#letGo();
    if (other && !this.#before) {
      this.#before = { yaw: this.#yawGoal, goal: this.#goal };
      const back = Math.atan2(this.#follow.x - other.x, this.#follow.z - other.z);
      // Round to whichever side is nearer to where it is now.
      const [right, left] = [TALK_SIDE, -TALK_SIDE].map((side) => {
        const turn = back + side - this.yaw;
        return Math.atan2(Math.sin(turn), Math.cos(turn));
      });
      const turn = Math.abs(right ?? 0) < Math.abs(left ?? 0) ? right : left;
      this.#yawGoal = this.yaw + (turn ?? 0);
      if (this.#sight === 'hero') this.goTo(Math.min(this.height, TALK_DISTANCE));
    } else if (!other && this.#before) {
      const { yaw, goal } = this.#before;
      const turn = yaw - this.yaw;
      this.#yawGoal = this.yaw + Math.atan2(Math.sin(turn), Math.cos(turn));
      if (this.#sight === 'hero') this.goTo(heightAt(goal));
      this.#before = undefined;
    }
    this.#other = other;
    this.#isTaken = false;
    this.#covered = undefined;
  }

  /**
   * Shows the conversation from up close, or from above again if there is nowhere good to
   * stand. The words cover a part of the picture from the bottom, `covered`, and both views
   * leave it free. Nothing happens once the player has moved the camera.
   */
  frame(direction: Direction | undefined, covered: number): void {
    if (!this.#other) return;
    this.#covered = covered;
    if (this.#isTaken) return;
    if (direction?.change === 'cut' && this.#close > 0.5) this.#way = 1;
    else if (direction ? direction.change !== 'none' : this.#shot !== undefined) {
      this.#leave(this.#shot ? TALK_SPANS.over : TALK_SPANS.down);
    }
    this.#shot = direction?.shot;
  }

  /** Whether the player has moved the camera away from the conversation it was in. */
  get isTaken(): boolean {
    return this.#isTaken;
  }

  /** Gives the camera to the player: back to the view from above, which they can turn and move. */
  #letGo(): void {
    if (this.#other) this.#isTaken = true;
    if (!this.#shot) return;
    this.#leave(TALK_SPANS.back);
    this.#shot = undefined;
  }

  /** Begins to move from the view of the last frame to another. */
  #leave(span: number): void {
    this.#from = this.#view;
    this.#span = span;
    this.#way = 0;
  }

  /** The row of the picture that the view is centred on, from 0 at the bottom to 1. */
  get centre(): number {
    return 0.5 + this.#lift;
  }

  /** Turns around what it looks at, in radians. */
  turn(angle: number): void {
    if (this.#sight === 'map') return;
    this.#untouched = 0;
    this.look(undefined);
    this.#letGo();
    this.#yawGoal += angle;
  }

  /** Moves the view over the map or over far land by a part of the screen's height, right and down. */
  drag(right: number, down: number): void {
    if (this.#sight === 'hero') return;
    this.#aim = undefined;
    this.#homing = false;
    const map = this.#sight === 'map';
    const [x, z] = [this.#offset.x, this.#offset.z];
    const metres = map ? this.half * 2 : this.distance * HALF_LENS * 2;
    const yaw = map ? 0 : this.yaw;
    this.#offset.x -= (right * Math.cos(yaw) + down * Math.sin(yaw)) * metres;
    this.#offset.z -= (-right * Math.sin(yaw) + down * Math.cos(yaw)) * metres;
    if (map) return;
    if (!this.explored(this.#follow.x + this.#offset.x, this.#follow.z + this.#offset.z)) {
      this.#offset.set(x, 0, z);
    } else if (Math.hypot(this.#offset.x, this.#offset.z) < HOME * 0.7) this.comeHome();
  }

  /** Goes back to the hero from wherever it is. */
  comeHome(): void {
    if (this.#sight === 'hero') {
      if (this.#goal > onLine(CEILING)) this.goTo(this.#left);
      return;
    }
    if (this.#sight === 'map') {
      this.goTo(this.#left);
      this.#homing = true;
      return;
    }
    this.#jump ??= () => {
      this.#offset.set(0, 0, 0);
      this.#sight = 'hero';
      this.goTo(this.#left);
    };
  }

  /** Puts the camera over a spot at once, for the first frame. */
  jumpTo(target: Vector3): void {
    this.#follow.copy(target);
    this.#offset.set(0, 0, 0);
    if (this.#sight === 'away') this.#sight = 'hero';
  }

  /** The hero is somewhere else all at once: clouds hide the change, and the map stays where it is. */
  cutTo(target: Vector3, view?: FilmView): void {
    this.look(undefined);
    this.#letGo();
    const to = target.clone();
    this.#known = false;
    if (this.#sight === 'map') {
      this.#offset.add(this.#follow).sub(to);
      this.#follow.copy(to);
      return;
    }
    this.#jump = () => {
      this.jumpTo(to);
      this.film(view);
    };
  }

  /**
   * One picture of a film follows another at once. While clouds still close before the first, they
   * open on the later one instead.
   */
  followWith(target: Vector3, view: FilmView): void {
    if (this.#jump) this.cutTo(target, view);
    else this.film(view);
  }

  /** Stands where a film wants it at once. Without a view it is itself again. */
  film(view: FilmView | undefined): void {
    this.#film = view;
    this.#filmed = 0;
    const lens = view?.lens ?? LENS;
    if (this.camera.fov === lens) return;
    this.camera.fov = lens;
    this.camera.updateProjectionMatrix();
  }

  /** Eases toward the player. `groundAt` keeps the camera out of hills. */
  update(seconds: number, target: Vector3, groundAt: (x: number, z: number) => number): void {
    const ease = (rate: number): number => 1 - Math.exp(-seconds * rate);
    this.#untouched += seconds;
    this.#climb(seconds);
    this.#move(seconds, ease(7));
    this.#turned = this.#looks
      ? Math.min(1, this.#turned + seconds / TURNS_TO)
      : Math.max(0, this.#turned - seconds / TURNS_BACK);
    this.#part(seconds);
    this.yaw += (this.#yawGoal - this.yaw) * ease(9);
    const lift = this.#covered === undefined ? TALK_LIFT : this.#covered / 2;
    this.#lift += ((this.#other ? lift : 0) - this.#lift) * ease(5);
    this.#way = Math.min(1, this.#way + seconds / this.#span);
    const step = seconds / (this.#shot ? TALK_SPANS.down : TALK_SPANS.back);
    this.#close = Math.min(1, Math.max(0, this.#close + (this.#shot ? step : -step)));
    if (!this.#jump) {
      // Halfway between two people talking, or at the hero.
      const [dx, dz] = this.#other ? [this.#other.x - target.x, this.#other.z - target.z] : [0, 0];
      const part = Math.min(0.5, HALF_APART / (Math.hypot(dx, dz) || 1));
      this.#follow.x += (target.x + dx * part - this.#follow.x) * ease(9);
      this.#follow.z += (target.z + dz * part - this.#follow.z) * ease(9);
      this.#follow.y += (target.y - this.#follow.y) * ease(5);
    }
    if (this.#homing) this.#offset.multiplyScalar(1 - ease(6));
    this.#stayInside();
    this.focus.copy(this.#follow).add(this.#offset);
    if (this.#sight !== 'hero') this.focus.y = Math.max(0, groundAt(this.focus.x, this.focus.z));
    if (this.#sight === 'hero') this.#approach(groundAt);
    if (this.#film && this.#sight === 'hero') this.#shoot(this.#film, seconds, groundAt);
    else this.#place(groundAt);
  }

  /** Moves the view from the hero some way toward what it looks at. */
  #approach(groundAt: (x: number, z: number) => number): void {
    const { focus, shown } = this;
    if (!this.#seen || shown === 0) return;
    const [dx, dz] = [this.#seen.x - focus.x, this.#seen.z - focus.z];
    const away = Math.hypot(dx, dz) || 1;
    const { nearer, metres } = GLANCE;
    const far =
      this.#seen.look === 'grand'
        ? Math.min(GRAND.metres, away / 2)
        : Math.min(metres, away * nearer);
    focus.x += (dx / away) * far * shown;
    focus.z += (dz / away) * far * shown;
    focus.y += (Math.max(0, groundAt(focus.x, focus.z)) - focus.y) * shown;
  }

  /** The way the camera looks from now, which the keys go by. It is not `yaw` while it looks at something. */
  get heading(): number {
    if (!this.#seen || !this.#looks || this.#sight !== 'hero') return this.yaw;
    const toward = Math.atan2(this.#follow.x - this.#seen.x, this.#follow.z - this.#seen.z);
    const turn = Math.atan2(Math.sin(toward - this.yaw), Math.cos(toward - this.yaw));
    const { share, most } = GLANCE;
    const wanted =
      this.#seen.look === 'grand' ? turn : Math.max(-most, Math.min(most, turn * share));
    return this.yaw + wanted * this.shown;
  }

  /** Counts how long the player keeps scrolling out at the ceiling, and lets them through after a while. */
  #climb(seconds: number): void {
    if (this.#sight === 'map') {
      this.#push = 0;
      this.#keeps = 0;
      return;
    }
    const ceiling = onLine(CEILING);
    // On the way up already.
    if (this.#goal > ceiling) return;
    const pushing = this.#keeps > 0 && this.#line > ceiling - AT_CEILING;
    this.#keeps = Math.max(0, this.#keeps - seconds);
    this.#push = pushing
      ? Math.min(1, this.#push + seconds / PUSHES)
      : Math.max(0, this.#push - seconds / DRAWS_BACK);
    if (this.#push < 1) return;
    this.#left = CEILING;
    this.#goal = onLine(MAP_CLEAR);
    this.#rising = true;
    this.#rested = 0;
  }

  /** Moves along the line of heights, and changes what is seen on the way. */
  #move(seconds: number, ease: number): void {
    const before = this.half;
    const drawn = this.#goal > onLine(CEILING) ? 0 : CREEP * this.#push;
    const step = (this.#goal + drawn - this.#line) * ease;
    this.#line += Math.min(FASTEST * seconds, Math.max(-FASTEST * seconds, step));
    // Thick cloud is not a place to stay.
    const { height } = this;
    this.#rested += seconds;
    if (this.#rested > REST && this.#cloudAt(heightAt(this.#goal)) > THICK) {
      // It keeps to what is under the pointer.
      this.#goal = onLine(this.#rising ? MAP_CLEAR : CEILING);
      this.#rested = 0;
    }

    const map = this.#sight === 'map';
    if (map && this.#aim) {
      // What is under the pointer stays there, down to where the map ends.
      const closer = before - Math.max(height, CHANGE) * HALF_LENS;
      this.#offset.x += this.#aim.x * this.camera.aspect * closer;
      this.#offset.z -= this.#aim.y * closer;
      if (height <= CHANGE) {
        this.#offset.x += this.#aim.x * this.camera.aspect * CHANGE * HALF_LENS;
        this.#offset.z -= this.#aim.y * CHANGE * HALF_LENS;
      }
    }
    if (height > CHANGE === map) return;
    const homing = this.#homing;
    const far = Math.hypot(this.#offset.x, this.#offset.z) > HOME;
    const { x, z } = this.#follow;
    if (map && !homing && far && !this.explored(x + this.#offset.x, z + this.#offset.z)) {
      // The view was moved onto bare parchment on the way down. Nobody can land there.
      this.#aim = undefined;
      this.#rising = true;
      this.#goal = onLine(MAP_CLEAR);
      this.#line = onLine(CHANGE * 1.01);
      return;
    }
    this.#aim = undefined;
    this.#homing = false;
    this.#hide();
    if (map && this.#known && (homing || !far)) this.#patience = PATIENCE_HOME;
    if (!map) this.#sight = 'map';
    else if (!homing && far) this.#sight = 'away';
    else {
      this.#offset.set(0, 0, 0);
      this.#sight = 'hero';
    }
  }

  /** Whether what is under the pointer on the map is explored land, or near the hero. */
  #canLand(): boolean {
    const { x, y } = this.#aim ?? { x: 0, y: 0 };
    const right = this.#offset.x + x * this.half * this.camera.aspect;
    const down = this.#offset.z - y * this.half;
    return (
      Math.hypot(right, down) < HOME || this.explored(this.#follow.x + right, this.#follow.z + down)
    );
  }

  /** Closes the clouds for a jump, and parts them once what is below is ready. */
  #part(seconds: number): void {
    if (this.#jump) {
      this.#veil = Math.min(1, this.#veil + seconds / CLOSING);
      if (this.#veil < 1) return;
      this.#jump();
      this.#jump = undefined;
      this.#hide();
      return;
    }
    if (this.#cloudAt(this.height) >= 1) {
      this.#veil = 1;
      return;
    }
    this.#waited += seconds;
    this.#frames += 1;
    const ready = this.#sight === 'map' || (this.ready && this.#frames > SETTLING);
    if (ready || this.#waited > this.#patience) {
      this.#veil = Math.max(0, this.#veil - seconds / PARTING);
    }
    if (this.#sight === 'hero' && this.#veil === 0) this.#known = true;
  }

  /** Closes the clouds at once, until what is below is ready. */
  #hide(): void {
    this.#veil = 1;
    this.#patience = PATIENCE;
    this.#waited = 0;
    this.#frames = 0;
  }

  /** How thick the clouds are at a height, from 0 to 1. */
  #cloudAt(height: number): number {
    const h = Math.log(height);
    return height < CHANGE
      ? smooth(Math.log(CEILING), Math.log(CLOUD_FULL), h)
      : 1 - smooth(Math.log(MAP_FROM), Math.log(MAP_CLEAR), h);
  }

  /** Puts the camera where a film wants it. */
  #shoot(
    { from, aim, drift }: FilmView,
    seconds: number,
    groundAt: (x: number, z: number) => number,
  ): void {
    const { camera, focus } = this;
    this.#filmed += seconds;
    const [dx, dz] = [aim.x - from.x, aim.z - from.z];
    const step = (this.#filmed * drift) / (Math.hypot(dx, dz) || 1);
    const [x, z] = [from.x - dz * step, from.z + dx * step];
    camera.position.set(x, Math.max(from.y, groundAt(x, z) + 0.3), z);
    camera.lookAt(aim);
    focus.copy(aim);
    if (camera.near !== NEAR_FILM) {
      camera.near = NEAR_FILM;
      camera.updateProjectionMatrix();
    }
  }

  /** Puts the camera where it belongs above the 3D world. */
  #place(groundAt: (x: number, z: number) => number): void {
    const { camera, focus } = this;
    const far = this.#usualDistance;
    const near = this.#nearer;
    const usual =
      this.#tilt(far / (1 - COMES.nearer * near)) + ((COMES.steeper * 180) / Math.PI) * near;
    const { flatter } = GLANCE;
    const wanted =
      this.#seen?.look === 'grand' ? GRAND.tilt : Math.max(GRAND.tilt, usual - flatter);
    const tilt = ((usual + (this.#seen ? (wanted - usual) * this.shown : 0)) * Math.PI) / 180;
    // Up close, look at the chest instead of the feet.
    const aim = { x: focus.x, y: focus.y + 1.15 * Math.min(1, 40 / far), z: focus.z };
    const above: Shot = { aim, yaw: this.heading, tilt, distance: far };
    if (this.#sight !== 'hero') this.#way = 1;
    const goal = (this.#sight === 'hero' && this.#shot) || above;
    this.#view = this.#way < 1 && this.#from ? between(this.#from, goal, this.#way) : goal;
    if (this.#isClose) focus.set(this.#view.aim.x, focus.y, this.#view.aim.z);
    this.#stand(this.#view, groundAt);
    const nearest = Math.max(0.4, this.#view.distance * 0.04);
    const lifted = camera.view?.enabled ? camera.view.offsetY : 0;
    const lifting = Math.abs(lifted - this.#lift) > 0.0005;
    // Shifting the picture, and not turning the camera, keeps the ground as tilted as it was.
    // Three.js takes the shape of the picture from the first two numbers.
    if (lifting) camera.setViewOffset(camera.aspect, 1, 0, this.#lift, camera.aspect, 1);
    if (Math.abs(camera.near - nearest) > nearest * 0.02) {
      camera.near = nearest;
      camera.updateProjectionMatrix();
    }
  }

  /** Puts the camera where a view is seen from, above every bit of ground between here and there. */
  #stand({ aim, yaw, tilt, distance }: Shot, groundAt: (x: number, z: number) => number): void {
    const { position } = this.camera;
    const flat = Math.cos(tilt) * distance;
    position.set(
      aim.x + Math.sin(yaw) * flat,
      aim.y + Math.sin(tilt) * distance,
      aim.z + Math.cos(yaw) * flat,
    );
    const above = ABOVE.usual + (ABOVE.talk - ABOVE.usual) * smooth(0, 1, this.#close);
    let raise = 0;
    for (let i = 2; i <= 8; i++) {
      const t = i / 8;
      const x = aim.x + (position.x - aim.x) * t;
      const z = aim.z + (position.z - aim.z) * t;
      const line = aim.y + (position.y - aim.y) * t;
      raise = Math.max(raise, (groundAt(x, z) + above - line) / t);
    }
    position.y += raise;
    this.camera.lookAt(aim.x, aim.y, aim.z);
  }

  /** Keeps the view of the map on its sheet, and the view of far land on the land. */
  #stayInside(): void {
    if (this.#sight === 'hero') return;
    const map = this.#sight === 'map';
    const { x, z, width, height } = map ? this.open : SHEET;
    const high = map ? this.half : 0;
    const wide = high * this.camera.aspect;
    const within = (at: number, from: number, size: number, half: number): number =>
      half * 2 >= size ? from + size / 2 : Math.min(from + size - half, Math.max(from + half, at));
    this.#offset.x = within(this.#follow.x + this.#offset.x, x, width, wide) - this.#follow.x;
    this.#offset.z = within(this.#follow.z + this.#offset.z, z, height, high) - this.#follow.z;
  }

  /** The tilt for a distance, blended between the listed ones. */
  #tilt(distance: number): number {
    for (let i = 1; i < TILTS.length; i++) {
      const [to, toTilt] = TILTS[i] as readonly [number, number];
      if (distance > to) continue;
      const [from, fromTilt] = TILTS[i - 1] as readonly [number, number];
      const t = Math.log(distance / from) / Math.log(to / from);
      return fromTilt + (toTilt - fromTilt) * Math.max(0, t);
    }
    return TILTS[TILTS.length - 1]?.[1] ?? 45;
  }
}
