/**
 * The vista: a living view of a world nobody is playing yet, for character
 * creation. It finds a fine spot at the edge of a town in each homeland and
 * stands people there, facing the camera, with their land behind them.
 *
 * It holds no rules and no choices; screens tell it what to show.
 *
 * Depends on: three.js, core/land.ts, and the parts of the stage it shares
 * with the game (ground, settlements, nature, crowd, sky, figures).
 */
import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Appearance, Outfit } from '../../core/appearance';
import type { Land } from '../../core/land';
import type { Race } from '../../core/race';
import type { Field } from '../../core/townPlan';
import { countryOf } from '../../core/world';
import { Crowd } from './crowd';
import { Figure } from './figure/figure';
import type { Pose } from './figure/poses';
import { Ground } from './ground';
import { groundColour } from './groundColour';
import { createLook } from './look';
import { Nature } from './nature/nature';
import { buildMotes } from './particles';
import { Finish } from './post';
import type { Quality } from './quality';
import { buildBridges } from './roads';
import { Settlements } from './settlements';
import { Sky } from './sky';
import { cultureAt } from './stage';

/** A narrow lens, as in the game. */
const LENS = 28;
/** Milliseconds of each frame for building the world. */
const BUILDING = 4;
/** Frames drawn before measuring, while things settle, and frames measured. */
const WARM_UP = 90;
const MEASURED = 24;
/** The hour of the light, low and warm: the sun is in the east or in the west. */
const HOURS = { east: 7.9, west: 16.7 } as const;
/** How much sunlight on their faces matters when choosing a spot. */
const SUNNY = 9;
/** Where the camera can stand: its distance, the height it is at, and the height it looks at. */
const SHOTS = {
  land: { distance: 11, up: 2.3, at: 1.45, tilt: 0.12 },
  people: { distance: 8.6, up: 1.7, at: 1.05, tilt: 0.3 },
  hero: { distance: 6.4, up: 1.45, at: 0.98, tilt: 0.35 },
  face: { distance: 2.5, up: 1.55, at: 1.42, tilt: 0.45 },
} as const;
/** How the camera can frame the people. */
export type Shot = keyof typeof SHOTS;

/** How long the picture is dark when the land changes, in milliseconds. */
export const BLINK = 380;
/** How slowly the camera sways, and how far, in radians. */
const SWAY = { every: 23, by: 0.035 } as const;
/** Directions tried around a town, and how far beyond its edge, in metres. */
const DIRECTIONS = 28;
const OUTSIDE = [9, 16] as const;
/** The ground kept free of trees: metres toward the camera and the town, and how wide it is. */
const CLEAR = { near: 18, far: 15, width: 4, widening: 0.26 } as const;

/** Someone standing in the picture. */
export interface Standing {
  /** Stays the same while they are the same person, so that they can change clothes in place. */
  readonly key: string;
  readonly appearance: Appearance;
  readonly outfit: Outfit;
  /** Metres to the right of the middle, and nearer to the camera. */
  readonly right: number;
  readonly near: number;
  readonly pose?: Pose;
  /** Turns them, in radians. 0 faces the camera. */
  readonly turn?: number;
}

/** What to show. */
export interface View {
  readonly cultureId: string;
  readonly shot: Shot;
  readonly people: readonly Standing[];
}

/** Where people stand in a homeland: a spot, and the way they look, away from the town. */
interface Lookout {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

interface Shown {
  readonly key: string;
  look: string;
  figure: Figure;
  right: number;
  near: number;
  turn: number;
}

/** The living picture behind character creation. */
export class Vista {
  readonly #host: HTMLElement;
  readonly #quality: Quality;
  readonly #land: Land;
  readonly #look = createLook();
  readonly #renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(LENS, 1, 0.3, 9000);
  readonly #sky: Sky;
  readonly #ground: Ground;
  readonly #settlements: Settlements;
  readonly #nature: Nature;
  readonly #crowd: Crowd;
  readonly #finish: Finish;
  readonly #lookouts = new Map<string, Lookout>();
  readonly #cleanUp = new AbortController();
  readonly #middle = new Vector3();
  #people: Shown[] = [];
  #view: View | undefined;
  #here: Lookout = { x: 0, z: 0, yaw: 0 };
  #hereId = '';
  /** Eased camera numbers. */
  #distance = 15;
  #up = 3;
  #at = 1.5;
  /** How far the player has turned the people around. */
  #spin = 0;
  /** Where in the window the people stand, from -0.5 to 0.5 of its size, eased. */
  #frame = { x: 0, y: 0 };
  #frameGoal = { x: 0, y: 0 };
  #size = { width: 1, height: 1 };
  #last = 0;
  #measuring:
    { left: number; readonly times: number[]; readonly done: (frame: number) => void } | undefined;

  constructor(
    host: HTMLElement,
    land: Land,
    races: Readonly<Record<string, Race>>,
    onError: (error: unknown) => void,
    quality: Quality,
  ) {
    this.#quality = quality;
    this.#host = host;
    this.#land = land;
    const renderer = this.#renderer;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    host.append(renderer.domElement);

    const look = this.#look;
    look.uShroud.value = 0;
    look.uHazeDensity.value = 0.0011;
    this.#sky = new Sky(look);
    this.#ground = new Ground(land, look);
    const surface = (x: number, z: number): number => this.#ground.surfaceAt(x, z);
    this.#settlements = new Settlements(land, look, surface);
    this.#nature = new Nature(
      land,
      look,
      (x, z) => cultureAt(land, x, z),
      (x, z, into) => groundColour(land.groundAt(x, z), x, z, into),
      surface,
      quality,
    );
    this.#nature.clearing = (x, z) => this.#inView(x, z);
    this.#crowd = new Crowd(land, look, surface, races, quality);
    this.#finish = new Finish(renderer, this.#scene, this.#camera);
    this.#finish.configure(quality);
    this.#sky.configure(quality);
    this.#settlements.configure(quality);
    this.#scene.add(
      this.#sky.group,
      this.#ground.group,
      buildBridges(land, look),
      buildMotes(look),
      this.#settlements.group,
      this.#nature.group,
      this.#crowd.group,
    );
    addEventListener(
      'resize',
      () => {
        this.#resize();
      },
      { signal: this.#cleanUp.signal },
    );
    this.#resize();
    renderer.setAnimationLoop((now) => {
      try {
        const began = performance.now();
        this.#draw(now);
        this.#time(began);
      } catch (error) {
        renderer.setAnimationLoop(null);
        onError(error);
      }
    });
  }

  /** Changes what is shown. A new homeland should be hidden for a moment by the screen. */
  show(view: View): void {
    const first = this.#view === undefined;
    const before = this.#view?.shot;
    this.#view = view;
    if (view.cultureId !== this.#hereId) this.#travel(view.cultureId, first);
    if (view.shot !== before) this.#spin = 0;
    this.#cast(view.people);
  }

  /**
   * Measures how long this computer takes to draw a frame, once the picture
   * has settled, and gives the time in milliseconds.
   */
  measure(done: (frame: number) => void): void {
    this.#measuring = { left: WARM_UP + MEASURED, times: [], done };
  }

  /** Turns the people around, in radians. */
  turn(angle: number): void {
    this.#spin += angle;
  }

  /** Moves the people within the window: a share of its width to the right, and of its height up. */
  place(right: number, up: number): void {
    this.#frameGoal = { x: right, y: up };
    if (this.#last === 0) this.#frame = { ...this.#frameGoal };
  }

  dispose(): void {
    this.#cleanUp.abort();
    this.#renderer.setAnimationLoop(null);
    for (const { figure } of this.#people) figure.dispose();
    this.#ground.dispose();
    this.#settlements.dispose();
    this.#nature.dispose();
    this.#crowd.dispose();
    this.#finish.dispose();
    this.#renderer.dispose();
    this.#renderer.forceContextLoss();
    this.#renderer.domElement.remove();
  }

  /** Goes to another homeland. */
  #travel(cultureId: string, first: boolean): void {
    let spot = this.#lookouts.get(cultureId);
    if (!spot) {
      spot = this.#findLookout(cultureId);
      this.#lookouts.set(cultureId, spot);
    }
    this.#here = spot;
    this.#hereId = cultureId;
    if (!first) this.#distance *= 1.35;
    const y = this.#ground.surfaceAt(spot.x, spot.z);
    this.#camera.position.set(spot.x, y + 3, spot.z);
    this.#ground.settle(this.#camera.position);
    this.#settlements.settle(spot.x, spot.z);
    this.#nature.prepare(spot.x, spot.z, 27);
  }

  /** Whether something growing at a spot would hide the people, or the town behind them. */
  #inView(x: number, z: number): boolean {
    for (const { x: hereX, z: hereZ, yaw } of this.#lookouts.values()) {
      const [dx, dz] = [x - hereX, z - hereZ];
      const [outX, outZ] = [Math.sin(yaw), Math.cos(yaw)];
      const out = dx * outX + dz * outZ;
      if (out > CLEAR.near || out < -CLEAR.far) continue;
      const side = Math.abs(dx * outZ - dz * outX);
      if (side < CLEAR.width + (CLEAR.near - out) * CLEAR.widening) return true;
    }
    return false;
  }

  /** The best spot at the edge of a town of a culture, with the town behind it. */
  #findLookout(cultureId: string): Lookout {
    const land = this.#land;
    const rank = { town: 0, village: 1, city: 2 } as const;
    const towns = land.towns
      // The first village has an army camped around it, which is not what a homeland looks like.
      .filter((t) => t.settlement.id !== land.world.startId)
      .filter((t) => countryOf(land.world, t.settlement).cultureId === cultureId)
      .sort((a, b) => rank[a.settlement.kind] - rank[b.settlement.kind])
      .slice(0, 5);
    const town = towns[0] ?? land.towns[0];
    if (!town) throw new Error('The world has no settlements.');
    let best: Lookout = { x: town.x, z: town.z + town.radius, yaw: 0 };
    let bestScore = -Infinity;
    for (const { x: townX, z: townZ, radius, settlement } of towns) {
      const { fields } = land.planOf(settlement.id);
      for (let i = 0; i < DIRECTIONS; i++) {
        const yaw = (i / DIRECTIONS) * Math.PI * 2;
        const [outX, outZ] = [Math.sin(yaw), Math.cos(yaw)];
        for (const out of OUTSIDE) {
          const x = townX + outX * (radius + out);
          const z = townZ + outZ * (radius + out);
          let score = this.#rate(x, z, outX, outZ, land.heightAt(townX, townZ));
          // Crops would stand taller than the people, right in front of the camera.
          for (const away of [-6, -2, 2, 6, 10, 14]) {
            const [cropX, cropZ] = [x + outX * away, z + outZ * away];
            if (fields.some((f) => inField(f, cropX, cropZ, 4))) score -= 12;
          }
          if (score > bestScore) [best, bestScore] = [{ x, z, yaw }, score];
        }
      }
    }
    return best;
  }

  /** How good a spot is: room to stand, open ground up to the camera, and a view over the town. */
  #rate(x: number, z: number, outX: number, outZ: number, townHeight: number): number {
    const land = this.#land;
    const here = land.heightAt(x, z);
    let score = Math.min(4, Math.max(-6, here - townHeight));
    // The sun stands to the east or west, and always a little to the south.
    score += SUNNY * (Math.abs(outX) * 0.85 + outZ * 0.45);
    for (const right of [-2.2, 0, 2.2]) {
      const [sideX, sideZ] = [x + outZ * right, z - outX * right];
      if (!land.canStand(sideX, sideZ)) return -Infinity;
      score -= Math.abs(land.heightAt(sideX, sideZ) - here) * 6;
    }
    for (const away of [4, 8, 12, 16]) {
      const [farX, farZ] = [x + outX * away, z + outZ * away];
      if (!land.canStand(farX, farZ)) score -= 5;
      score -= Math.max(0, land.heightAt(farX, farZ) - here - 0.6) * 4;
    }
    return score;
  }

  /** Puts the wanted people in the picture, keeping those who are there already. */
  #cast(wanted: readonly Standing[]): void {
    for (const shown of this.#people) {
      if (!wanted.some((w) => w.key === shown.key)) shown.figure.dispose();
      if (!wanted.some((w) => w.key === shown.key)) shown.figure.group.removeFromParent();
    }
    this.#people = wanted.map((w) => {
      const look = JSON.stringify(w.appearance);
      const old = this.#people.find((p) => p.key === w.key);
      let figure = old?.figure;
      if (old && old.look !== look) {
        // Another body: swap it in the same place.
        old.figure.group.removeFromParent();
        old.figure.dispose();
        figure = undefined;
      }
      if (!figure) {
        figure = new Figure(w.appearance, w.outfit, this.#look);
        this.#scene.add(figure.group);
      }
      figure.setOutfit(w.outfit);
      figure.play(w.pose ?? 'stand', { loop: true });
      return {
        key: w.key,
        look,
        figure,
        // New people are there at once; the others step to their new places.
        right: old?.right ?? w.right,
        near: old?.near ?? w.near,
        turn: w.turn ?? 0,
      };
    });
  }

  #draw(now: number): void {
    const seconds = Math.max(0, Math.min(0.1, (now - this.#last) / 1000 || 0));
    this.#last = now;
    const view = this.#view;
    if (!view) return;
    const look = this.#look;
    look.uTime.value += seconds;
    const ease = 1 - Math.exp(-seconds * 3.2);
    const { x, z, yaw } = this.#here;
    const [outX, outZ] = [Math.sin(yaw), Math.cos(yaw)];
    const hour = outX > 0 ? HOURS.west : HOURS.east;

    for (const shown of this.#people) {
      const goal = view.people.find((p) => p.key === shown.key);
      if (goal) {
        shown.right += (goal.right - shown.right) * ease;
        shown.near += (goal.near - shown.near) * ease;
      }
      const { group } = shown.figure;
      const px = x + outZ * shown.right + outX * shown.near;
      const pz = z - outX * shown.right + outZ * shown.near;
      group.position.set(px, this.#ground.surfaceAt(px, pz), pz);
      group.rotation.y = yaw + shown.turn + this.#spin;
      shown.figure.update(seconds);
    }

    const shot = SHOTS[view.shot];
    // Close shots look at this person's face, however tall they are.
    const size = view.shot === 'face' ? (view.people[0]?.appearance.height ?? 100) / 100 : 1;
    // A tall, narrow window needs more distance to fit people side by side.
    const narrow = view.shot === 'people' || view.shot === 'land' ? 1.25 : 1;
    const wide = this.#size.width / this.#size.height;
    const back = shot.distance * Math.max(1, narrow / Math.max(0.45, wide));
    this.#distance += (back - this.#distance) * ease;
    this.#up += (shot.up * size - this.#up) * ease;
    this.#at += (shot.at * size - this.#at) * ease;
    this.#frame.x += (this.#frameGoal.x - this.#frame.x) * ease;
    this.#frame.y += (this.#frameGoal.y - this.#frame.y) * ease;

    const sway = Math.sin((look.uTime.value / SWAY.every) * Math.PI * 2) * SWAY.by;
    const y = this.#ground.surfaceAt(x, z);
    const [eyeX, eyeZ] = [
      x + Math.sin(yaw + sway) * this.#distance,
      z + Math.cos(yaw + sway) * this.#distance,
    ];
    const camera = this.#camera;
    camera.position.set(
      eyeX,
      Math.max(y + this.#up, this.#ground.surfaceAt(eyeX, eyeZ) + 0.5),
      eyeZ,
    );
    camera.lookAt(x, y + this.#at, z);
    const { width, height } = this.#size;
    camera.setViewOffset(
      width,
      height,
      -this.#frame.x * width,
      this.#frame.y * height,
      width,
      height,
    );

    this.#middle.set(x, y, z);
    look.uPlayer.value.copy(this.#middle);
    const start = performance.now();
    this.#ground.update(camera.position, start + BUILDING / 2);
    this.#settlements.update(seconds, x, z, start + BUILDING);
    this.#nature.update(x, z, 27, start + BUILDING);
    // Townsfolk go about their day behind, seen from the town's side of the spot.
    this.#crowd.update({
      seconds,
      x: x - outX * 25,
      z: z - outZ * 25,
      hour,
      residents: [],
      isElsewhere: () => false,
      seenFrom: (px, _, pz) => Math.hypot(px - x, pz - z) + 15,
      deadline: start + BUILDING,
    });
    this.#sky.update(hour, this.#middle, 30);
    this.#finish.tilt = shot.tilt;
    this.#finish.render(look.uNight.value);
  }

  /** Notes how long a frame took that began at a moment, if anyone asked. */
  #time(began: number): void {
    const measuring = this.#measuring;
    if (!measuring || !this.#view) return;
    measuring.left -= 1;
    if (measuring.left >= MEASURED) return;
    // Reading a pixel waits for the graphics card to be done.
    const gl = this.#renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    measuring.times.push(performance.now() - began);
    if (measuring.left > 0) return;
    this.#measuring = undefined;
    measuring.times.sort((a, b) => a - b);
    measuring.done(measuring.times[Math.floor(MEASURED * 0.75)] ?? 0);
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#host;
    if (width === 0 || height === 0) return;
    this.#size = { width, height };
    const ratio = Math.min(window.devicePixelRatio, this.#quality.sharpness);
    this.#renderer.setPixelRatio(Math.max(1, ratio));
    this.#renderer.setSize(width, height);
    this.#finish.resize(width * ratio, height * ratio);
    this.#look.uHeight.value = height * ratio;
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
  }
}

/** Whether a spot is in a field, or within `margin` metres of it. */
function inField(field: Field, x: number, z: number, margin: number): boolean {
  const [dx, dz] = [x - field.x, z - field.z];
  const deep = Math.abs(dx * field.faceX + dz * field.faceZ);
  const wide = Math.abs(dx * field.faceZ - dz * field.faceX);
  return deep < field.depth / 2 + margin && wide < field.width / 2 + margin;
}
