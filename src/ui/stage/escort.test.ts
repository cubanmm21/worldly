/**
 * Tests that those who walk along keep up with the hero on every way of the
 * march, stay out of the way, wait, and are handed back at the end; and that
 * people in a tableau walk to a new place; that the company follows behind the
 * hero; and that an animal told to stay does. All in simulated time.
 *
 * Depends on: vitest, core (escorts, land, residents, tableaux,
 * staging.testing), the game data.
 */
import { describe, expect, it } from 'vitest';
import { gameData } from '../../content/gameData';
import { escortNow } from '../../core/escorts';
import { animalPlaces } from '../../core/animals';
import { FOLLOWS, marchOf, stretchOf, type March } from '../../core/column';
import { landOf } from '../../core/land';
import { atMoment } from '../../core/staging.testing';
import { castPlaces } from '../../core/tableaux';
import type { GameState } from '../../core/state';
import { Pack } from './animal/pack';
import { Cast } from './cast/cast';
import { Escorting } from './escort';
import type { Handed } from './followers';
import { createLook } from './look';
import { Marching } from './marching';
import { PRESETS } from './quality';
import { RUN, WALK } from './walker';

const quality = PRESETS.high;
const flat = (): number => 0;
const unseen = (): number => Infinity;
/** A step of time as long as people may be animated over. */
const STEP = 0.1;

/** A leg of the march with everybody on it, and a hero who walks along the middle of the way. */
class Leg {
  readonly start: GameState;
  readonly way: March;
  readonly escort: Escorting;
  readonly back: string[] = [];
  along = 0;
  /** The nearest anybody came to the hero, and the most seconds anybody was too near. */
  nearest = Infinity;
  jumps = 0;
  readonly #last = new Map<string, { x: number; z: number }>();

  constructor(id: string) {
    const { when, way } = gameData.escorts[id]!;
    const stage = when.flatMap((c) => ('quest' in c ? (c.stage ?? []) : []))[0]!;
    this.start = atMoment({ chapter: 'march', stage, heard: ['march-calt'] });
    this.way = stretchOf(this.start, gameData, way)!;
    const land = landOf(this.start);
    this.escort = new Escorting(land, createLook(), flat, () => false, quality);
  }

  get hero() {
    return this.way.spot(this.along);
  }

  attend(isHere: (id: string) => boolean = () => true): void {
    const { x, z } = this.hero;
    this.escort.attend(
      escortNow({ ...this.start, position: { x, z } }, gameData),
      gameData.residents,
      isHere,
      () => undefined,
      (id: string, { figure }: Handed) => {
        figure.group.removeFromParent();
        figure.dispose();
        this.back.push(id);
        return true;
      },
    );
    this.escort.work(Infinity);
  }

  /** Lets time pass while the hero goes at a speed. */
  run(seconds: number, speed: number, talking?: object): void {
    for (let t = 0; t < seconds; t += STEP) {
      this.along += speed * STEP;
      if (Math.round(t * 10) % 10 === 0) this.attend();
      const { x, z } = this.hero;
      this.escort.update({ seconds: STEP, x, z, speed, talking, seenFrom: unseen });
      for (const p of this.escort.people) {
        this.nearest = Math.min(this.nearest, Math.hypot(p.x - x, p.z - z));
        const last = this.#last.get(p.id);
        if (last && Math.hypot(p.x - last.x, p.z - last.z) > 1.5) this.jumps += 1;
        this.#last.set(p.id, { x: p.x, z: p.z });
      }
    }
  }

  /** How far everybody is from the hero. */
  get far(): number[] {
    const { x, z } = this.hero;
    return this.escort.people.map((p) => Math.hypot(p.x - x, p.z - z));
  }
}

describe('Escorting', () => {
  it('keeps the squad with a hero who walks or runs, on every leg to the Hollow', () => {
    for (const id of Object.keys(gameData.escorts)) {
      const leg = new Leg(id);
      const speed = id.length % 2 ? WALK : RUN;
      leg.attend();
      const count = gameData.escorts[id]!.people.length;
      expect(leg.escort.people, id).toHaveLength(count);
      while (leg.along + speed * 2 < leg.way.length - 16) {
        leg.run(2, speed);
        expect(Math.max(...leg.far), `${id} at ${Math.round(leg.along)}`).toBeLessThan(26);
      }
      expect(leg.jumps, id).toBeLessThanOrEqual(1);
      leg.along = leg.way.length;
      leg.attend();
      expect(leg.back, id).toHaveLength(count);
      expect(leg.escort.people).toHaveLength(0);
      leg.escort.dispose();
    }
  }, 60_000);

  it('waits for a hero who stops, turns to them, and never walks back for a few steps', () => {
    const leg = new Leg('to-the-wood');
    leg.run(12, WALK);
    leg.run(6, 0);
    const still = leg.escort.people.map((p) => [p.x, p.z]);
    leg.run(4, 0);
    expect(leg.escort.people.map((p) => [p.x, p.z])).toEqual(still);
    // Those just ahead look at whoever keeps them waiting.
    const [joss] = leg.escort.people.filter((p) => p.id === 'joss-tilney');
    const { x, z } = leg.hero;
    const facing = joss!.figure.group.rotation.y;
    const toward = Math.atan2(x - joss!.x, z - joss!.z);
    expect(Math.cos(facing - toward)).toBeGreaterThan(0.95);
    leg.along -= 8;
    leg.run(3, 0);
    const mara = leg.escort.people.findIndex((p) => p.id === 'mara-venn');
    expect([leg.escort.people[mara]!.x, leg.escort.people[mara]!.z]).toEqual(still[mara]);
    leg.escort.dispose();
  });

  it('steps aside for a hero who walks into them, and holds still in a dialogue', () => {
    const leg = new Leg('up-the-hill');
    leg.run(8, WALK);
    leg.run(5, 0);
    const calt = leg.escort.people.find((p) => p.id === 'calt')!;
    const seen = { seconds: STEP, talking: undefined, seenFrom: unseen };
    for (let i = 0; i < 20; i++)
      leg.escort.update({ ...seen, x: calt.x + 0.2, z: calt.z, speed: 0 });
    const [x, z] = [calt.x, calt.z];
    leg.escort.update({ ...seen, x, z, speed: 0 });
    for (let i = 0; i < 20; i++) leg.escort.update({ ...seen, x, z, speed: 0 });
    expect(Math.hypot(calt.x - x, calt.z - z)).toBeGreaterThan(1);
    leg.run(3, 0, calt);
    const stood = [calt.x, calt.z];
    leg.run(5, 0, calt);
    expect([calt.x, calt.z]).toEqual(stood);
    leg.escort.dispose();
  });

  it('lets go of whoever leaves the world', () => {
    const leg = new Leg('to-the-hollow');
    leg.attend();
    leg.attend((id) => id !== 'pell-harker');
    expect(leg.escort.has('pell-harker')).toBe(false);
    expect(leg.back).toEqual(['pell-harker']);
    leg.escort.dispose();
    expect(leg.escort.group.children).toHaveLength(0);
  });
});

describe('Cast', () => {
  it('has the eight stand, turn, and be gone into the dark within thirty seconds', () => {
    const hill = atMoment({ chapter: 'hill' });
    const land = landOf(hill);
    const cast = new Cast(land, createLook(), flat, gameData, 'aldermark', quality);
    const run = (shows: string | undefined, seconds: number): void => {
      const game = shows === undefined ? hill : { ...hill, film: [{ words: 'Look.', shows }] };
      const places = castPlaces(game, gameData);
      const filmed = places[0];
      const { x, z } = hill.position;
      for (let t = 0; t < seconds; t += STEP) {
        const moment = { seconds: STEP, x, z, filmed, places, cloaks: [] };
        cast.update({ ...moment, seenFrom: unseen, deadline: Infinity });
      }
    };
    run('eight-stand', 1);
    expect(cast.all).toHaveLength(8);
    expect(cast.people).toHaveLength(0);
    const before = cast.all.map((p) => [p.x, p.z]);
    const facing = cast.all.map((p) => p.facing);
    run('eight-turn', 5);
    expect(cast.all.map((p) => [p.x, p.z])).toEqual(before);
    const turned = cast.all.filter((p, i) => Math.cos(p.facing - facing[i]!) < 0);
    expect(turned.map((p) => p.id)).toEqual(['eight-5']);
    run('eight-leave', 14);
    // Core counts x and z on its own map: far enough is enough.
    const gone = cast.all.map((p, i) => Math.hypot(p.x - before[i]![0]!, p.z - before[i]![1]!));
    expect(Math.min(...gone)).toBeGreaterThan(9);
    run(undefined, 0.2);
    expect(cast.all).toHaveLength(0);
    // The dead of the story are known by their look, so that the battle can take its own away.
    const oak = castPlaces(atMoment({ flags: ['a3-pell-dead'] }), gameData);
    const { x, z } = oak[0]!;
    const moment = { seconds: STEP, x, z, places: oak, cloaks: [], seenFrom: unseen };
    // Even when a battle leaves no time for it.
    for (let i = 0; i < 400; i++) cast.update({ ...moment, deadline: 0 });
    expect(cast.shows('pell-harker')).toBe(true);
    expect(cast.shows('calt')).toBe(false);
    cast.dispose();
    expect(cast.group.children).toHaveLength(0);
  });
});

describe('the company on the road', () => {
  it('follows the hero, stops when they stop, and does not turn back for them', () => {
    const column = gameData.columns['the-company']!;
    const game = atMoment({ chapter: 'march', stage: 'first-camp', heard: ['march-calt'] });
    const land = landOf(game);
    const { way, starts } = marchOf(game, column, gameData);
    const road = { way, starts: starts + 80, ends: way.length };
    const look = createLook();
    const { looks } = gameData;
    const options = { land, look, heightAt: flat, looks, tents: [], quality };
    // Without its cart, which draws its cloth on a canvas.
    const onFoot = { ...column, ranks: column.ranks.filter((r) => !r.cart) };
    const company = new Marching(onFoot, road, { ...options, cultureId: 'aldermark' });
    let hero = road.starts + FOLLOWS;
    const go = (seconds: number, pace: number): void => {
      for (let t = 0; t < seconds; t += STEP) {
        hero += pace * STEP;
        const { x, z } = way.spot(hero);
        const moment = { seconds: STEP, x, z, seenFrom: unseen, doing: 'march' } as const;
        company.update({ ...moment, deadline: Infinity });
      }
    };
    go(25, WALK);
    expect(company.people.length).toBeGreaterThan(4);
    const gap = hero - company.along;
    expect(gap).toBeGreaterThan(FOLLOWS - 1);
    expect(gap).toBeLessThan(FOLLOWS + 20);
    go(20, 0);
    expect(hero - company.along).toBeGreaterThan(FOLLOWS - 2);
    const stood = company.along;
    go(6, -WALK);
    expect(company.along).toBeCloseTo(stood, 1);
    company.dispose();
  });
});

describe('an animal of a tableau', () => {
  it('stays where the story has it lie, however long one waits', () => {
    const ash = { ...atMoment({ chapter: 'ash' }), places: { ashfield: 'burnt' as const } };
    const animals = animalPlaces(ash, gameData).filter((a) => a.animal.id === 'nezuko');
    const { x, z } = animals[0]!;
    const pack = new Pack(landOf(ash), createLook(), flat);
    const moment = { seconds: STEP, x: x + 20, z, hour: 10, animals, people: [], talking: false };
    const seen = new Set<string>();
    for (let t = 0; t < 90; t += STEP) {
      pack.update({ ...moment, deadline: Infinity });
      for (const dog of pack.near)
        seen.add(`${dog.doing} ${Math.hypot(dog.x - x, dog.z - z) < 0.5}`);
    }
    expect([...seen]).toEqual(['lie true']);
  });
});
