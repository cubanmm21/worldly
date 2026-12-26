/**
 * The blaze: the fire of a village as it is seen. It reads from core how far the
 * fire has come (core/blaze.ts) and shows it: the smoke from far away, the
 * flames and the light when the hero is near, and what is left on the morning
 * after. The village itself is not touched: its shader leaves out what has
 * burnt, by the numbers written here (fire.ts).
 *
 * What the player sees follows core with a delay, so that a fire that moves on
 * by hours is seen to grow. Right after loading it is as it should be at once.
 * See docs/design/fire.md.
 *
 * Depends on: three.js, core/blaze.ts, core/places.ts, core/layout.ts (maps),
 * settlements.ts, town/, fire.ts, light.ts, flames.ts, ruins.ts, work.ts.
 */
import {
  Group,
  Mesh,
  MeshDepthMaterial,
  Vector2,
  type BufferGeometry,
  type InstancedBufferGeometry,
  type Points,
} from 'three';
import {
  blazeOf,
  burntShare,
  catchesAt,
  FIRE_REACH,
  HEAT_REACH,
  lineIn,
  metresToFire,
  type Blaze,
  type FireLine,
} from '../../../core/blaze';
import type { GameContent } from '../../../core/content';
import { onMap, type Frame } from '../../../core/layout';
import { groundsOf, settlementOf } from '../../../core/places';
import type { GameState } from '../../../core/state';
import type { Building, FixtureKind, TownPlan } from '../../../core/townPlan';
import { landOf } from '../../../core/land';
import { dress, type Look } from '../look';
import type { Quality } from '../quality';
import { hash } from '../random';
import type { Settlements } from '../settlements';
import { PARTS } from '../town/mason';
import { townMaterials, BURN_SHADOW } from '../town/surface';
import { raiseShapes, type RaisedShapes, type TownModel } from '../town/town';
import type { Work } from '../work';
import { FIRE, TAGS } from './fire';
import {
  buildFireSmoke,
  buildFlakes,
  buildFlames,
  buildSparks,
  disposeOf,
  LEAN,
  type Flame,
  type SmokeSource,
} from './flames';
import { FireLight, heatOf, scorchGround, type Source } from './light';
import { buildRuins } from './ruins';

/** Flames of a small house, and the most that any building has. */
const FLAMES = 22;
const MOST_FLAMES = 80;
/** How wide the flames of a house are, in metres. */
const FLAME_SIZE = [1.2, 3.1] as const;
/** Sparks over the whole village, and flakes in the air around the hero. */
const SPARKS = 900;
const FLAKES = 420;
/** Puffs of smoke over one house, and in one great column. */
const HOUSE_PUFFS = 8;
/** Smoke that stays low among the houses, lit through and through by what burns there. */
const BANK = { puffs: 4, wide: 5.2, high: 13, thick: 0.3 } as const;
const COLUMN_PUFFS = { thin: 46, wide: 150 } as const;
/** Around the middle of the village, numbers of buildings are those of this one, in metres. */
const REACH = 262;
/** Seconds in which the picture catches up with half of what the clock is ahead. */
const LAGS = 5;
/** Seconds the flames take to die once the fire is out, and the ash to settle. */
const DIES = 5;
const SETTLES = 8;
/** What still glows in burnt wood on the morning after, 1 being the fire itself. */
const AFTERGLOW = 0.05;
/** How much farther than others a building comes down that is razed. */
const RAZED = 0.6;
/** What stands about and burns, with the size of its flames. */
const TINDER: Partial<Record<FixtureKind, number>> = {
  haystack: 2.2,
  stall: 1.7,
  cart: 1.4,
  fence: 0.8,
  hedge: 1.3,
  stooks: 1,
  woodpile: 1.5,
  coop: 1.1,
  sty: 1.3,
};
/** Triangles looked at between two pauses. */
const AT_ONCE = 24000;

/** The village that burns, once the game has it. */
interface Village {
  readonly id: string;
  readonly plan: TownPlan;
  readonly frame: Frame;
  /** When each building catches, by its number less one. */
  readonly catches: readonly (number | undefined)[];
  readonly lasts: number;
  readonly sources: readonly Source[];
  readonly lines: readonly {
    readonly line: FireLine;
    readonly from: number;
    readonly until: number;
  }[];
}

/** Shows the fire of a village, near and far. */
export class BlazeView {
  readonly group = new Group();
  readonly #look: Look;
  readonly #content: GameContent;
  readonly #settlements: Settlements;
  readonly #heightAt: (x: number, z: number) => number;
  readonly #usualWind: Vector2;
  #blaze: Blaze | undefined;
  #village: Village | undefined;
  #light: FireLight | undefined;
  /** The clock as it is shown. Below 0: nothing has been shown yet. */
  #clock = -1;
  #share = 1;
  /** The model that was set alight, and what belongs to it. */
  #kindled: TownModel | undefined;
  #work: Work | undefined;
  #scorching: Work | undefined;
  #ruins: RaisedShapes | undefined;
  #flames: Mesh<InstancedBufferGeometry> | undefined;
  #smoke: Mesh<InstancedBufferGeometry> | undefined;
  #sparks: Points | undefined;
  #flakes: Points | undefined;
  #columns: Mesh<InstancedBufferGeometry> | undefined;
  #columnsOf: Blaze['smokes'] | undefined;

  constructor(
    look: Look,
    content: GameContent,
    settlements: Settlements,
    heightAt: (x: number, z: number) => number,
  ) {
    this.#look = look;
    this.#content = content;
    this.#settlements = settlements;
    this.#heightAt = heightAt;
    this.#usualWind = look.uWind.value.clone();
    reset();
  }

  /** Whether something of it is still being built. */
  get busy(): boolean {
    return this.#work !== undefined || this.#scorching !== undefined;
  }

  /** How strongly it burns now, from 0 to 1, and how far the morning after has come. */
  get strength(): number {
    return FIRE.uFireBox.value.w;
  }
  get ash(): number {
    return FIRE.uAsh.value;
  }

  /** The middle of the fire, if there is one. */
  get middle(): { readonly x: number; readonly z: number } | undefined {
    return this.#blaze && this.#village?.plan;
  }

  /** How hot it is at a spot, from 0 to 1: a warning before fire closes the way. */
  heatAt(x: number, z: number): number {
    const [blaze, village] = [this.#blaze, this.#village];
    if (!blaze || !village || blaze.isOut) return 0;
    return village.lines.reduce((most, { line, from, until }) => {
      if (blaze.clock < from || blaze.clock > until) return most;
      const far = metresToFire(line, { x, z });
      return Math.max(most, 1 - (far - FIRE_REACH) / (HEAT_REACH - FIRE_REACH));
    }, 0);
  }

  /** What to look at from a spot, if all of the fire is seen from there. */
  seenFrom(x: number, z: number): { readonly x: number; readonly z: number } | undefined {
    const [blaze, village] = [this.#blaze, this.#village];
    const overlook = blaze?.fire.overlook;
    if (!village || !overlook || blaze.isOut) return undefined;
    const at = onMap(village.frame, overlook.at);
    return Math.hypot(at.x - x, at.z - z) < overlook.within ? village.plan : undefined;
  }

  /** Takes the share of flames, smoke, and sparks that are drawn. */
  configure({ fire }: Quality): void {
    this.#share = fire;
    this.#thin();
  }

  /** Reads from a new state of the game what burns. Says whether a fire has just gone out. */
  notice(game: GameState): boolean {
    const before = this.#blaze;
    this.#blaze = undefined;
    for (const id of Object.keys(this.#content.fires)) {
      this.#blaze ??= blazeOf(game, this.#content, id);
    }
    const now = this.#blaze;
    if (!now) {
      if (before) this.#forget();
      return false;
    }
    if (this.#village?.id !== now.fire.id) {
      this.#forget();
      this.#blaze = now;
      this.#village = this.#settle(game, now);
    }
    if (this.#columnsOf !== now.smokes) this.#raiseColumns(now);
    return before !== undefined && !before.isOut && now.isOut;
  }

  /** Moves the fire on, and builds what is missing until `deadline`. */
  update(seconds: number, deadline: number): void {
    const [blaze, village] = [this.#blaze, this.#village];
    if (!blaze || !village) return;
    const isFirst = this.#clock < 0;
    const ahead = blaze.clock - this.#clock;
    this.#clock = isFirst ? blaze.clock : this.#clock + ahead * (1 - 0.5 ** (seconds / LAGS));
    if (blaze.isOut && !isFirst)
      this.#clock = Math.max(this.#clock, Math.min(1, this.#clock + seconds / DIES));
    const toward = (now: number, goal: number, span: number): number =>
      isFirst ? goal : now + Math.max(-seconds / span, Math.min(seconds / span, goal - now));
    const alive = toward(FIRE.uFireAlive.value, blaze.isOut ? 0 : 1, DIES);
    FIRE.uFireClock.value = this.#clock;
    FIRE.uFireAlive.value = alive;
    FIRE.uAsh.value = toward(FIRE.uAsh.value, blaze.isOut ? 1 : 0, SETTLES);
    FIRE.uFireBox.value.w = alive;
    const { wind } = blaze.fire;
    const [to, o] = [onMap(village.frame, wind), village.frame];
    LEAN.value.set(to.x - o.x, to.z - o.z);
    this.#look.uWind.value.copy(LEAN.value).multiplyScalar(0.95);

    this.#light?.update(this.#clock, isFirst);
    this.#tell(village, blaze);
    this.#kindle(village);
    this.#scorching ??= isFirst ? scorchGround(village.plan, village.sources) : undefined;
    while ((this.#work ?? this.#scorching) && performance.now() < deadline) {
      if (this.#work) {
        if (this.#work.next().done) this.#work = undefined;
      } else if (this.#scorching?.next().done) this.#scorching = undefined;
    }
  }

  dispose(): void {
    this.#forget();
  }

  /** Works out once what burns where, and when. */
  #settle(game: GameState, { fire }: Blaze): Village | undefined {
    const settlementId = settlementOf(game, this.#content, fire.id);
    const frame = groundsOf(game, this.#content, { settlement: fire.id });
    if (settlementId === undefined || !frame) return undefined;
    const plan = landOf(game).planOf(settlementId);
    const catches = plan.buildings.map(catchesAt(fire, plan.buildings));
    const lines = fire.barriers.map(({ line, from, until }) => ({
      line: lineIn(frame, line),
      from,
      until,
    }));
    const sources = [
      ...plan.buildings.flatMap((b, i): Source[] => {
        const from = catches[i];
        if (from === undefined) return [];
        const size = Math.sqrt(b.width * b.depth) / 6.6;
        return [{ x: b.x, z: b.z, size, from, lasts: fire.lasts }];
      }),
      ...lines.map(({ line, from, until }): Source => ({
        x: (line.from.x + line.to.x) / 2,
        z: (line.from.z + line.to.z) / 2,
        size: 1,
        from,
        // So that it is still in full flame when it goes out.
        lasts: (until - from) * 1.6,
      })),
    ];
    this.#light = new FireLight(plan, sources);
    FIRE.uBlazeAt.value.set(plan.x, plan.z, REACH, 1);
    this.#flakes = buildFlakes(FLAKES, this.#look);
    this.group.add(this.#flakes);
    return { id: fire.id, plan, frame, catches, lasts: fire.lasts, sources, lines };
  }

  /** Writes down how far each building has burnt. */
  #tell({ plan, catches, lines }: Village, blaze: Blaze): void {
    const { value: texture } = FIRE.uBurnt;
    const data = texture.image.data as Float32Array;
    const alive = FIRE.uFireAlive.value;
    const shown = { ...blaze, clock: this.#clock };
    const put = (number: number, burnt: number, heat = 0, floor = 0, dark = 1): void => {
      data.set([burnt, heat, floor, dark], number * 4);
    };
    put(0, 0);
    plan.buildings.forEach((b, i) => {
      const burnt = burntShare(shown, catches[i]);
      const heat = heatOf(burnt) * alive + (burnt > 0.9 ? AFTERGLOW : 0);
      const falls = b.id !== undefined && blaze.fire.razed.includes(b.id);
      const since = blaze.isOut ? 1 : this.#clock - (catches[i] ?? 1) - blaze.fire.lasts;
      const down = falls ? Math.max(0, Math.min(RAZED, since * 6)) : 0;
      put((i % 255) + 1, burnt + down, heat, this.#floors.get(b) ?? this.#floorOf(b));
    });
    const isLate = this.#clock > 0.66;
    put(TAGS.felled, isLate ? 1 : 0);
    put(TAGS.after, blaze.isOut ? 1 : 0);
    // The army was gone before the first smoke stood over the trees.
    put(TAGS.camp, 1);
    lines.forEach(({ from, until }, k) => {
      const burns = this.#clock >= from && this.#clock <= until && !blaze.isOut;
      put(TAGS.barrier + k, burns ? 1 : 0, alive);
    });
    texture.needsUpdate = true;
  }

  readonly #floors = new Map<Building, number>();
  #floorOf(b: Building): number {
    const floor = this.#heightAt(b.x, b.z) + 0.2;
    this.#floors.set(b, floor);
    return floor;
  }

  /** Sets the model of the village alight as soon as it stands. */
  #kindle(village: Village): void {
    const model = this.#settlements.modelAt(village.plan.x, village.plan.z);
    if (model === this.#kindled) return;
    this.#putOut();
    this.#kindled = model;
    if (model) this.#work = this.#burn(model, village);
  }

  *#burn(model: TownModel, village: Village): Work {
    this.#settlements.quench(village.plan.x, village.plan.z);
    const { solid, thin } = townMaterials(this.#look);
    const shadow = shadowMaterial(this.#look);
    const meshes: Mesh<BufferGeometry>[] = [];
    model.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const mesh = o as Mesh<BufferGeometry>;
      if (mesh.material === solid || mesh.material === thin) meshes.push(mesh);
    });
    for (const mesh of meshes) {
      // One looks into houses without a roof, so walls need a back.
      mesh.material = thin;
      mesh.customDepthMaterial = shadow;
    }
    yield;
    const flames = yield* this.#place(meshes, village);
    const ruins = yield* buildRuins(
      village.plan,
      (b) => village.catches[village.plan.buildings.indexOf(b)] !== undefined,
      village.lines.map((l) => l.line),
      this.#heightAt,
    );
    this.#ruins = yield* raiseShapes(ruins, this.#look);
    const { group } = this.#ruins;
    group.position.copy(model.group.position);
    group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.material = thin;
      o.customDepthMaterial = shadow;
    });
    yield;
    this.#flames = buildFlames(flames, this.#look);
    this.#smoke = buildFireSmoke(houseSmoke(village, this.#heightAt), this.#look);
    this.#sparks = buildSparks(flames, SPARKS, this.#look);
    this.#thin();
    this.group.add(group, this.#smoke, this.#flames, this.#sparks);
  }

  /** Finds where flames stand: on the roofs and the timber as they were built. */
  *#place(meshes: readonly Mesh<BufferGeometry>[], village: Village): Work<Flame[]> {
    const { plan, catches, lasts, lines } = village;
    const slots = plan.buildings.map((b, i) => {
      if (catches[i] === undefined) return [];
      const count = Math.min(MOST_FLAMES, Math.round((FLAMES * b.width * b.depth) / 48));
      return Array.from({ length: count }, () => ({ area: 0, x: 0, y: 0, z: 0 }));
    });
    let seen = 0;
    for (const mesh of meshes) {
      const { position, aSkin } = mesh.geometry.attributes;
      const index = mesh.geometry.index?.array;
      if (!index || !position || !aSkin) continue;
      const [at, skin] = [position.array, aSkin.array];
      const origin = mesh.matrixWorld.elements;
      for (let t = 0; t < index.length; t += 3) {
        if (++seen % AT_ONCE === 0) yield;
        const [a, b, c] = [index[t] ?? 0, index[t + 1] ?? 0, index[t + 2] ?? 0];
        const part = skin[a * 4 + 2];
        if (part !== PARTS.roof && part !== PARTS.frame) continue;
        const own = slots[(skin[a * 4 + 3] ?? 0) - 1];
        if (!own || own.length === 0) continue;
        const point = (k: number): readonly [number, number, number] => [
          at[k * 3] ?? 0,
          at[k * 3 + 1] ?? 0,
          at[k * 3 + 2] ?? 0,
        ];
        const [p, q, r] = [point(a), point(b), point(c)];
        // Its area as seen from above or the front, whichever is more, is near enough.
        const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        const [vx, vy, vz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        const area =
          Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) *
          (part === PARTS.roof ? 1 : 0.55);
        if (!(area > 0)) continue;
        // Each slot keeps one of the faces it was offered, large ones sooner.
        const slot = own[Math.floor(hash(t, seen, 1) * own.length)];
        if (!slot) continue;
        slot.area += area;
        if (hash(t, seen, 2) * slot.area > area) continue;
        let [s, w] = [hash(t, seen, 3), hash(t, seen, 4)];
        if (s + w > 1) [s, w] = [1 - s, 1 - w];
        slot.x = p[0] + ux * s + vx * w + (origin[12] ?? 0);
        slot.y = p[1] + uy * s + vy * w + (origin[13] ?? 0);
        slot.z = p[2] + uz * s + vz * w + (origin[14] ?? 0);
      }
    }
    yield;
    const between = (i: number, salt: number): number =>
      FLAME_SIZE[0] + (FLAME_SIZE[1] - FLAME_SIZE[0]) * hash(i, salt);
    const flames = slots.flatMap((own, i) =>
      own.flatMap(({ area, x, y, z }, k): Flame[] => {
        const from = catches[i];
        const b = plan.buildings[i];
        if (area === 0 || from === undefined || !b) return [];
        const large = Math.min(1.7, Math.sqrt(b.width * b.depth) / 7);
        return [{ x, y, z, low: this.#floorOf(b), size: between(k, i) * large, from, lasts }];
      }),
    );
    for (const [i, f] of plan.fixtures.entries()) {
      const size = TINDER[f.kind];
      if (size === undefined) continue;
      const lit = nearest(village.sources, f);
      if (!lit || lit.away > 26) continue;
      const y = this.#heightAt(f.x, f.z);
      const from = Math.min(0.66, lit.from + 0.06 + lit.away * 0.004);
      const count = f.kind === 'haystack' ? 4 : 2;
      for (let k = 0; k < count; k++) {
        flames.push({
          x: f.x + (hash(i, k, 6) - 0.5) * size,
          y: y + 0.6 * size * hash(i, k, 7),
          z: f.z + (hash(i, k, 8) - 0.5) * size,
          low: y,
          size: size * (0.6 + hash(i, k, 9) * 0.5),
          from,
          lasts: 0.4,
        });
      }
    }
    flames.push(...this.#fieldFires(village));
    for (const [k, { line, from, until }] of lines.entries()) {
      const [dx, dz] = [line.to.x - line.from.x, line.to.z - line.from.z];
      const count = Math.round(Math.hypot(dx, dz) * 1.9);
      for (let i = 0; i <= count; i++) {
        const [x, z] = [
          line.from.x + (dx * i) / count + (hash(i, k, 1) - 0.5) * 0.7,
          line.from.z + (dz * i) / count + (hash(i, k, 2) - 0.5) * 0.9,
        ];
        const y = this.#heightAt(x, z);
        flames.push({
          ...{ x, y, z, low: y, from },
          size: 1.1 + hash(i, k, 3) * 1.1,
          lasts: from - until,
        });
      }
    }
    return flames
      .map((flame, i) => ({ flame, lot: flame.lasts < 0 ? 0 : hash(i, 23) }))
      .sort((a, b) => a.lot - b.lot)
      .map(({ flame }) => flame);
  }

  /** Low fires that run through the corn near the houses. */
  #fieldFires({ plan, sources }: Village): Flame[] {
    return plan.fields.flatMap((f, n) => {
      if (!f.crop || f.crop === 'stubble') return [];
      const lit = nearest(sources, f);
      if (!lit || lit.away > 95) return [];
      const count = Math.min(26, Math.round((f.width * f.depth) / 34));
      return Array.from({ length: count }, (_, i): Flame => {
        const [u, v] = [(hash(i, n, 1) - 0.5) * f.width, (hash(i, n, 2) - 0.5) * f.depth];
        const [x, z] = [f.x + f.faceZ * u + f.faceX * v, f.z - f.faceX * u + f.faceZ * v];
        const y = this.#heightAt(x, z);
        const from = 0.4 + Math.min(0.3, lit.away * 0.002) + hash(i, n, 4) * 0.22;
        return { ...{ x, y, z, low: y, from }, size: 0.8 + hash(i, n, 3) * 1.1, lasts: 0.3 };
      });
    });
  }

  /** The smoke that is seen from everywhere. */
  #raiseColumns(blaze: Blaze): void {
    this.#columnsOf = blaze.smokes;
    if (this.#columns) disposeOf(this.#columns);
    this.#columns = undefined;
    const frame = this.#village?.frame;
    if (!frame || blaze.smokes.length === 0) return;
    const sources = blaze.smokes.map(({ at, size }): SmokeSource => {
      const { x, z } = onMap(frame, at);
      return {
        x,
        z,
        y: this.#heightAt(x, z) + 4,
        wide: 1.6 + size * size * 0.95,
        high: 120 + size * 34,
        from: 0,
        lasts: -1,
        puffs: size > 2 ? COLUMN_PUFFS.wide : COLUMN_PUFFS.thin,
        thick: size > 2 ? 0.66 : 0.7,
      };
    });
    this.#columns = buildFireSmoke(sources, this.#look);
    this.#columns.renderOrder = 1;
    this.group.add(this.#columns);
    this.#thin();
  }

  /** Draws only the share of everything that the settings ask for. */
  #thin(): void {
    for (const drawing of [this.#flames, this.#smoke, this.#columns]) {
      if (!drawing) continue;
      const all = drawing.geometry.getAttribute('aAt').count;
      drawing.geometry.instanceCount = Math.round(all * this.#share);
    }
    for (const points of [this.#sparks, this.#flakes]) {
      if (!points) continue;
      const all = points.geometry.getAttribute('position').count;
      points.geometry.setDrawRange(0, Math.round(all * this.#share));
    }
  }

  /** Takes away what belongs to a model that is gone. */
  #putOut(): void {
    this.#work = undefined;
    this.#kindled = undefined;
    this.#ruins?.dispose();
    for (const d of [this.#flames, this.#smoke, this.#sparks]) if (d) disposeOf(d);
    this.#ruins = this.#flames = this.#smoke = this.#sparks = undefined;
  }

  /** Forgets the fire altogether. */
  #forget(): void {
    this.#putOut();
    for (const d of [this.#columns, this.#flakes]) if (d) disposeOf(d);
    this.#columns = this.#flakes = this.#columnsOf = undefined;
    this.#blaze = this.#village = this.#light = this.#scorching = undefined;
    this.#floors.clear();
    this.#clock = -1;
    this.#look.uWind.value.copy(this.#usualWind);
    reset();
  }
}

/** Nothing burns, and nothing has. */
function reset(): void {
  for (const box of [FIRE.uFireBox, FIRE.uFireMiddle, FIRE.uScorchBox, FIRE.uBlazeAt])
    box.value.set(0, 0, 0, 0);
  for (const value of [FIRE.uFireClock, FIRE.uFireAlive, FIRE.uAsh]) value.value = 0;
}

/** The nearest thing that burns, and how far it is. */
function nearest(
  sources: readonly Source[],
  { x, z }: { readonly x: number; readonly z: number },
): { readonly away: number; readonly from: number } | undefined {
  let best: { away: number; from: number } | undefined;
  for (const s of sources) {
    const away = Math.hypot(s.x - x, s.z - z);
    if (away < (best?.away ?? Infinity)) best = { away, from: s.from };
  }
  return best;
}

/** Smoke over every house that burns. */
function houseSmoke(
  { plan, catches, lasts }: Village,
  heightAt: (x: number, z: number) => number,
): SmokeSource[] {
  return plan.buildings.flatMap((b, i): SmokeSource[] => {
    const from = catches[i];
    if (from === undefined) return [];
    const large = Math.sqrt(b.width * b.depth) / 6.6;
    return [
      {
        x: b.x,
        z: b.z,
        y: heightAt(b.x, b.z) + 5,
        wide: 2.6 * large,
        high: 34 + 16 * large,
        from,
        lasts,
        puffs: Math.round(HOUSE_PUFFS * Math.min(2, large)),
        thick: 0.4,
      },
      { ...{ x: b.x, z: b.z, from, lasts }, y: heightAt(b.x, b.z) + 1.5, ...BANK },
    ];
  });
}

const SHADOWS = new WeakMap<Look, MeshDepthMaterial>();

/** Shadows of a town whose roofs have holes. */
function shadowMaterial(look: Look): MeshDepthMaterial {
  let made = SHADOWS.get(look);
  if (made) return made;
  made = dress(new MeshDepthMaterial(), look, BURN_SHADOW);
  SHADOWS.set(look, made);
  return made;
}
