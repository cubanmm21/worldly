/**
 * Tests that what is shown of a fight is what happened: whole fights are played
 * with actors that only note what they are told, and at the end of every action
 * everyone must be where core has them, with the health core gives them.
 */
import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { Dice } from '../../../core/dice';
import {
  act,
  beginFight,
  currentFighter,
  decide,
  foeFighter,
  isPlayed,
  over,
  problemWith,
  resume,
  type Battlefield,
  type Fight,
} from '../../../core/fight';
import { company, openedBattle, openGround } from '../../../core/fight/battles.testing';
import { EARLY_CLASSES, heroFighter } from '../../../core/fight/robots.testing';
import { gameData } from '../../../content/gameData';
import { seedRng } from '../../../core/rng';
import type { Actor, Deed } from './actor';
import { showEvent } from './shown';
import { Staging, restOf, type Seat } from './staging';

/** Open ground with a wall and a drop. */
const FIELD: Battlefield = {
  heightAt: (x) => (x > 9 ? 0 : 3),
  waterAt: () => 0,
  standsAt: (x, z) =>
    Math.abs(x - 4) < 0.4 && Math.abs(z) < 2
      ? { kind: 'wall', name: 'a wall', top: Infinity, solid: true }
      : undefined,
  isRough: () => false,
  isLit: () => false,
  holds: (x, z) => Math.hypot(x, z) < 30,
};
const KEPT = new Set<Deed>(['ready', 'walk', 'run', 'guard', 'prone', 'downed', 'dead', 'charge']);

class Dummy implements Actor {
  readonly group = new Object3D();
  speed = 0;
  readonly done: Deed[] = [];
  do(deed: Deed): { lasts: number; lands: number } {
    this.done.push(deed);
    return KEPT.has(deed) ? { lasts: 0, lands: 0 } : { lasts: 0.9, lands: 0.4 };
  }
  update(): void {
    // Nothing to see.
  }
  dispose(): void {
    // Nothing to free.
  }
}

function dummySeat(id: string, x: number, z: number): Seat {
  return { id, actor: new Dummy(), x, z, up: 0, facing: 0, busy: 0, doing: undefined };
}

function playFight(seed: string): { rounds: number; seconds: number; deeds: Set<Deed> } {
  const dice = new Dice(seedRng(seed));
  const kinds = ['bandit', 'bandit-spearman', 'bandit-archer', 'wolf', 'goblin'];
  // On both sides someone who has learned every ability of a class.
  const learned = [EARLY_CLASSES[0], dice.pick(EARLY_CLASSES)].map((classId, i) => ({
    ...heroFighter(classId ?? 'fighter', { x: i * 5 - 5, z: 5 }, 1, 6),
    id: `h-${i}`,
    side: i % 2 ? ('foes' as const) : ('party' as const),
    hero: i === 0,
  }));
  const foes = [0, 1, 2, 3].map((i) =>
    foeFighter(
      gameData,
      dice.pick(kinds),
      `f-${i}`,
      { x: i * 5 - 7, z: i },
      i % 2 ? 'foes' : 'party',
    ),
  );
  const fighters = [...foes, ...learned];
  let step = beginFight(
    { rng: seedRng(seed), centre: { x: 0, z: 0 }, dark: false, fighters },
    FIELD,
    gameData,
  );
  let shown: Fight = structuredClone(step.fight);
  const seats = new Map<string, Seat>(
    step.fight.fighters.map(({ id, x, z }) => [id, dummySeat(id, x, z)]),
  );
  const staging = new Staging({
    shown: () => shown,
    content: gameData,
    seat: (id) => seats.get(id),
    heightAt: (x, z) => FIELD.heightAt(x, z),
    onShown: (event) => {
      showEvent(shown, event);
    },
    say: () => undefined,
    fly: () => undefined,
    puff: () => undefined,
    enter: ({ id, x, z }) => {
      seats.set(id, dummySeat(id, x, z));
    },
    speak: () => undefined,
    herd: () => undefined,
    watch: () => undefined,
  });
  let seconds = 0;
  for (let i = 0; i < 600; i++) {
    staging.play(step.events);
    for (let frames = 0; staging.isPlaying; frames++) {
      if (frames > 6000) throw new Error(`Stuck showing ${JSON.stringify(step.events)}`);
      staging.update(1 / 30, seats.values());
      seconds += 1 / 30;
    }
    const state = ({ fighters: all }: Fight): unknown =>
      all.map((f) => [f.id, f.state, f.health, f.x.toFixed(3), f.z.toFixed(3), restOf(f)]);
    expect(state(shown)).toEqual(state(step.fight));
    for (const f of step.fight.fighters) {
      const seat = seats.get(f.id);
      if (f.state === 'escaped') continue;
      expect(Math.hypot((seat?.x ?? 0) - f.x, (seat?.z ?? 0) - f.z)).toBeLessThan(0.02);
      expect(seat?.up).toBe(0);
    }
    if (step.fight.ending) {
      const deeds = [...seats.values()].flatMap((s) => (s.actor as Dummy).done);
      return { rounds: step.fight.round, seconds, deeds: new Set(deeds) };
    }
    shown = structuredClone(step.fight);
    const bout = { fight: step.fight, field: FIELD, content: gameData };
    const thinking = decide(bout);
    let next = thinking.next();
    while (!next.done) next = thinking.next();
    const action = next.value.find((a) => problemWith(bout, a) === undefined) ?? { type: 'end' };
    step = act(step.fight, FIELD, gameData, action);
  }
  throw new Error('The fight does not end.');
}

describe('what is shown of a fight', () => {
  it('is what happened, action by action', () => {
    const deeds = new Set<Deed>();
    const pace: number[] = [];
    for (let i = 0; i < 20; i++) {
      const played = playFight(`shown-${i}`);
      played.deeds.forEach((d) => deeds.add(d));
      pace.push(played.seconds / played.rounds);
    }
    for (const deed of ['strike', 'hurt', 'dodge', 'run', 'dead', 'cast', 'strike-off'] as const) {
      expect(deeds).toContain(deed);
    }
    // A round of four takes a while, but nobody should wait long for their turn.
    const average = pace.reduce((a, b) => a + b, 0) / pace.length;
    expect(average).toBeGreaterThan(3);
    expect(average).toBeLessThan(16);
  });
});

/** Plays a battle as the stage does: turns of those whom nobody plays are worked out ahead. */
function playBattle(seed: string): { others: number; seconds: number; rounds: number } {
  const field = openGround();
  let { fight, events } = openedBattle(seed, field, 'rooks-camp', 'dawn', company('fighter', 2));
  const shown: Fight = structuredClone(fight);
  const seats = new Map<string, Seat>(
    fight.fighters.map(({ id, x, z }) => [id, dummySeat(id, x, z)]),
  );
  const staging = new Staging({
    shown: () => shown,
    content: gameData,
    seat: (id) => seats.get(id),
    heightAt: () => 0,
    onShown: (event) => {
      showEvent(shown, event);
    },
    say: () => undefined,
    fly: () => undefined,
    puff: () => undefined,
    enter: ({ id, x, z }) => {
      seats.set(id, dummySeat(id, x, z));
    },
    speak: () => undefined,
    herd: () => undefined,
    watch: () => undefined,
  });
  staging.play(events);
  let [seconds, others] = [0, 0];
  for (let frames = 0; !fight.ending || staging.isPlaying; frames++) {
    if (frames > 60 * 60 * 30) throw new Error('The battle does not end.');
    const mine = !fight.ending && isPlayed(currentFighter(fight));
    if (!fight.ending && (mine ? !staging.isPlaying : staging.behind < 4)) {
      const bout = { fight, field: over(field, fight, gameData.props), content: gameData };
      const thinking = decide(bout);
      let next = thinking.next();
      while (!next.done) next = thinking.next();
      const action = next.value.find((a) => problemWith(bout, a) === undefined) ?? { type: 'end' };
      const { id } = currentFighter(fight);
      ({ fight, events } = act(fight, field, gameData, action));
      staging.play(events);
      // What is said in between is not the stage's to show.
      while (fight.battle?.scene) {
        ({ fight, events } = resume(fight, field, gameData));
        staging.play(events);
      }
      if (!mine && (fight.ending || currentFighter(fight).id !== id)) others += 1;
    }
    staging.update(1 / 60, seats.values());
    if (!mine) seconds += 1 / 60;
  }
  // Whatever overlapped, in the end everyone is where core has them.
  for (const f of fight.fighters) {
    const seen = shown.fighters.find((s) => s.id === f.id);
    expect([seen?.state, seen?.health], f.id).toEqual([f.state, f.health]);
    if (f.state === 'escaped') continue;
    const seat = seats.get(f.id);
    expect(Math.hypot((seat?.x ?? 0) - f.x, (seat?.z ?? 0) - f.z), f.id).toBeLessThan(0.02);
  }
  return { others, seconds, rounds: fight.round };
}

describe('a battle with friends and many enemies', () => {
  it('is shown as it happened, and nobody waits long for their turn', () => {
    const played = [1, 2, 3].map((i) => playBattle(`brisk-${i}`));
    const sum = (of: (p: (typeof played)[number]) => number): number =>
      played.reduce((all, p) => all + of(p), 0);
    const perTurn = sum((p) => p.seconds) / sum((p) => p.others);
    const perRound = sum((p) => p.seconds) / sum((p) => p.rounds);
    expect(
      perTurn,
      `${perTurn.toFixed(2)} s a turn, ${perRound.toFixed(1)} s a round`,
    ).toBeLessThan(2.4);
    expect(perRound).toBeLessThan(36);
  }, 60_000);
});
