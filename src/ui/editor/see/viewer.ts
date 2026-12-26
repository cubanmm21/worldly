/**
 * The viewer: shows one asset at a time in the showroom, to turn and zoom with
 * the mouse. It builds the next one a little each frame while the last is still
 * seen, and frees everything that is no longer shown.
 *
 * There is only ever one viewer, kept while another room is open: browsers
 * allow a page only a few 3D pictures, and starting one takes a moment.
 *
 * Depends on: three.js (OrbitControls), stage/showroom.ts, stage/figure, shown.ts,
 * people.ts (the figure for scale).
 */
import {
  Box3,
  InstancedMesh,
  Mesh,
  PointLight,
  SkinnedMesh,
  Spherical,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { townsfolkOutfit } from '../../../core/appearance';
import { Dice } from '../../../core/dice';
import { seedRng } from '../../../core/rng';
import { Figure } from '../../stage/figure/figure';
import { Showroom } from '../../stage/showroom';
import type { Work } from '../../stage/work';
import { somebody } from './people';
import type { Disposable, Make, Shown } from './shown';

/** Milliseconds of each frame that may go into building. */
const BUILDING = 14;
/** How many lamps can burn at once. Their number never changes, or all materials would be compiled again. */
const LAMPS = 6;
/** Room left around what is shown, as a share of its size. */
const MARGIN = 1.12;
/** Things smaller than this fill the picture alone; beside larger ones, the person is in it too. */
const LARGE = 1.3;
/** From this size on, in metres, the person stands in front. */
const HOUSE = 5;
/** Metres from the edge of a thing to the person beside it. Beside small things they are just out of the picture. */
const BESIDE = { small: 1.3, large: 0.7 } as const;
/** Plainer than the gallery's grass, so that green things stand out from it. */
const GROUND = '#8b8674';

/** What can be said about something once it is made. */
export interface Findings {
  readonly triangles: number;
  /** Width, height, and depth in metres; null if it is endless. */
  readonly size: readonly [number, number, number] | null;
  /** Milliseconds it took to build. */
  readonly took: number;
  readonly facts: readonly string[];
  /** Whether a person may stand beside it. */
  readonly scaled: boolean;
}

/** Who is told when something was made, or could not be. */
interface Listener {
  readonly made: (findings: Findings) => void;
  readonly failed: (problem: string) => void;
}

/** Something being made. */
interface Building {
  readonly work: Work<Shown>;
  readonly owned: Disposable[];
  readonly listener: Listener;
  /** Whether to look at it from its own best side. */
  readonly isFresh: boolean;
  took: number;
}

/** Counts the triangles that are drawn. */
function trianglesIn(group: Object3D): number {
  let sum = 0;
  group.traverse((thing) => {
    if (!(thing instanceof Mesh)) return;
    const { geometry } = thing as Mesh;
    const corners = geometry.index?.count ?? geometry.getAttribute('position').count;
    sum += (corners / 3) * (thing instanceof InstancedMesh ? thing.count : 1);
  });
  return Math.round(sum);
}

/** The space something takes up as it stands now. */
function spaceOf(group: Object3D): Box3 {
  group.updateMatrixWorld(true);
  let isPosed = false;
  group.traverse((thing) => {
    if (!(thing instanceof SkinnedMesh)) return;
    isPosed = true;
    // The bones have moved since the last picture, if there was one.
    thing.skeleton.update();
  });
  // Bodies have to be measured point by point, or their pose is not counted.
  return new Box3().setFromObject(group, isPosed);
}

/** Shows assets on a canvas. */
export class Viewer {
  /** The time of day, 0 to 24. */
  hour = 15;
  /** Whether things move, and how fast: 1 as in the game. */
  isPlaying = true;
  pace = 1;
  readonly #room = new Showroom();
  readonly #controls: OrbitControls;
  readonly #lamps: PointLight[];
  /** Someone of 1.75 m, to stand beside things. Made when first wanted. */
  #person: Figure | undefined;
  #wantsPerson = true;
  #building: Building | undefined;
  #shown: Shown | undefined;
  #owned: Disposable[] = [];
  #box = new Box3();
  /** The size of what is looked at, in metres. */
  #size = 2;
  #time = 0;
  #last = 0;
  readonly #sized = new ResizeObserver(() => {
    this.#resize();
  });

  constructor() {
    const { camera, renderer, scene, finish, ground } = this.#room;
    (ground.material as MeshStandardMaterial).color.set(GROUND);
    // Everything in focus: this is for looking closely.
    finish.tilt = 0;
    this.#controls = new OrbitControls(camera, renderer.domElement);
    this.#controls.enableDamping = true;
    this.#controls.dampingFactor = 0.15;
    this.#controls.zoomToCursor = true;
    this.#controls.maxPolarAngle = Math.PI * 0.54;
    this.#lamps = Array.from({ length: LAMPS }, () => new PointLight('#ff9d4a', 0, 13, 1.8));
    scene.add(...this.#lamps);
  }

  /** Puts the picture into a page element, and starts moving. */
  attach(host: HTMLElement): void {
    host.append(this.#room.renderer.domElement);
    this.#sized.observe(host);
    this.#last = performance.now();
    this.#room.renderer.setAnimationLoop((now) => {
      this.#frame(now);
    });
  }

  /** Takes the picture out of the page, and frees what was shown. */
  detach(): void {
    this.#sized.disconnect();
    this.#room.renderer.setAnimationLoop(null);
    this.clear();
    this.#room.renderer.domElement.remove();
  }

  /** Shows nothing. */
  clear(): void {
    this.#stopBuilding();
    this.#drop();
  }

  /** Starts on something else. `isFresh` looks at it from its own best side; otherwise the view stays turned as it is. */
  show(make: Make, isFresh: boolean, listener: Listener): void {
    this.#stopBuilding();
    const owned: Disposable[] = [];
    const work = make({
      look: this.#room.look,
      own: (thing) => {
        owned.push(thing);
        return thing;
      },
    });
    this.#building = { work, owned, listener, isFresh, took: 0 };
  }

  /** Whether a person may stand beside things. */
  set hasPerson(wanted: boolean) {
    this.#wantsPerson = wanted;
    this.#placePerson();
  }

  /** Moves everything on by some seconds, however it is playing. */
  step(seconds: number): void {
    this.#time += seconds;
    this.#room.look.uTime.value = this.#time;
    this.#shown?.update?.(seconds);
    if (this.#person?.group.visible) this.#person.update(seconds);
  }

  /** Looks at the whole of it again, from an angle in degrees if one is given. */
  frame(turn?: number, pitch?: number): void {
    const { camera } = this.#room;
    const box = this.#box.clone();
    const own = box.getSize(new Vector3());
    this.#size = Math.max(own.x, own.y, own.z);
    if (this.#person?.group.visible && this.#size > LARGE) {
      box.max.x += BESIDE.large + 0.4;
      box.max.y = Math.max(box.max.y, 1.8);
      box.min.y = Math.min(box.min.y, 0);
    }
    const target = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const way = new Spherical().setFromVector3(camera.position.clone().sub(this.#controls.target));
    if (turn !== undefined) way.theta = (turn * Math.PI) / 180;
    if (pitch !== undefined) way.phi = Math.PI / 2 - (pitch * Math.PI) / 180;
    // How wide, high, and deep it is as seen from there.
    const [sin, cos] = [Math.abs(Math.sin(way.theta)), Math.abs(Math.cos(way.theta))];
    const [up, flat] = [Math.abs(Math.cos(way.phi)), Math.abs(Math.sin(way.phi))];
    const wide = size.x * cos + size.z * sin;
    const deep = size.x * sin + size.z * cos;
    const high = size.y * flat + deep * up;
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const reach = Math.max(high / 2 / half, wide / 2 / half / camera.aspect) * MARGIN;
    way.radius = Math.max(0.05, reach + (deep * flat) / 2);
    way.makeSafe();
    this.#controls.minDistance = Math.min(0.3, way.radius * 0.2);
    this.#controls.maxDistance = Math.max(30, way.radius * 6);
    this.#controls.target.copy(target);
    camera.position.setFromSpherical(way).add(target);
    this.#controls.update();
  }

  /** What the graphics card holds, for finding leaks. */
  get memory(): { geometries: number; textures: number; programs: number } {
    const { memory, programs } = this.#room.renderer.info;
    return { ...memory, programs: programs?.length ?? 0 };
  }

  #resize(): void {
    const { parentElement } = this.#room.renderer.domElement;
    if (!parentElement?.clientWidth || !parentElement.clientHeight) return;
    this.#room.resize(parentElement.clientWidth, parentElement.clientHeight);
  }

  #frame(now: number): void {
    const seconds = Math.min(0.1, (now - this.#last) / 1000);
    this.#last = now;
    this.#build();
    if (this.isPlaying) this.step(seconds * this.pace);
    this.#controls.update();
    const { camera, look } = this.#room;
    const away = camera.position.distanceTo(this.#controls.target);
    // Close things need a near edge that is closer still, and far ones cannot have it.
    camera.near = Math.max(0.01, away * 0.04);
    camera.updateProjectionMatrix();
    // Leaves thin out between the camera and the hero, so the hero is right before the camera.
    camera.getWorldDirection(look.uPlayer.value).multiplyScalar(0.1).add(camera.position);
    look.uPlayer.value.y -= 1;
    const burning = Math.min(LAMPS, this.#shown?.lamps?.length ?? 0);
    this.#lamps.forEach((lamp, i) => {
      lamp.intensity = i < burning ? 22 * look.uNight.value : 0;
    });
    this.#room.render(this.hour, this.#controls.target, Math.max(3, this.#size * 1.8));
  }

  /** Goes on with what is being made, and shows it once it is done. */
  #build(): void {
    const building = this.#building;
    if (!building) return;
    const start = performance.now();
    try {
      let step = building.work.next();
      while (!step.done && performance.now() - start < BUILDING) step = building.work.next();
      building.took += performance.now() - start;
      if (!step.done) return;
      this.#building = undefined;
      this.#drop();
      this.#owned = building.owned;
      this.#put(step.value, building.isFresh);
      const size = this.#box.getSize(new Vector3());
      building.listener.made({
        triangles: trianglesIn(step.value.group),
        size: step.value.box ? null : [size.x, size.y, size.z],
        took: building.took,
        facts: step.value.facts ?? [],
        scaled: step.value.scaled === true,
      });
    } catch (error) {
      this.clear();
      building.listener.failed(error instanceof Error ? error.message : String(error));
      console.error(error);
    }
  }

  #put(shown: Shown, isFresh: boolean): void {
    this.#shown = shown;
    this.#room.ground.visible = !shown.isGround;
    this.#room.scene.add(shown.group);
    this.#box = shown.box?.clone() ?? spaceOf(shown.group);
    this.#lamps.forEach((lamp, i) => {
      const at = shown.lamps?.[i];
      if (at) lamp.position.copy(at);
    });
    this.#placePerson();
    if (isFresh) this.frame(shown.turn ?? 25, shown.pitch ?? 8);
    else this.frame();
  }

  /** Puts the person to the right of what is shown, where they hide nothing. */
  #placePerson(): void {
    const shown = this.#shown;
    const isWanted = this.#wantsPerson && shown?.scaled === true;
    if (isWanted && !this.#person) {
      const dice = new Dice(seedRng('editor scale'));
      const person = { ...somebody('scale', {}), height: 100 };
      const outfit = townsfolkOutfit(dice, 'aldermark', person.form);
      this.#person = new Figure(person, { ...outfit, head: null }, this.#room.look);
      this.#room.scene.add(this.#person.group);
    }
    if (!this.#person) return;
    this.#person.group.visible = isWanted;
    if (!isWanted || !shown) return;
    const { min, max } = this.#box;
    const size = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    const away = size > LARGE ? BESIDE.large : BESIDE.small;
    // Before the corner of a house, but behind smaller things, which they would hide.
    const z = size > HOUSE ? max.z : min.z;
    this.#person.group.position.set(max.x + away, 0, z);
    this.#person.update(0);
  }

  /** Gives up on what is being made, and frees what there is of it. */
  #stopBuilding(): void {
    const building = this.#building;
    if (!building) return;
    this.#building = undefined;
    for (const thing of building.owned) thing.dispose();
  }

  #drop(): void {
    this.#shown?.group.removeFromParent();
    this.#shown = undefined;
    for (const thing of this.#owned) thing.dispose();
    this.#owned = [];
  }
}

let only: Viewer | undefined;

/** The viewer, made when first asked for. Throws if this computer shows no 3D. */
export function theViewer(): Viewer {
  only ??= new Viewer();
  return only;
}
