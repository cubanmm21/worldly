/**
 * Tests for the camera of a conversation (conversation.ts) and for mouths
 * (voice.ts): wherever two people stand, the view shows both faces above the
 * words, with nothing in the way; it changes sides never, and views seldom.
 *
 * Depends on: vitest, conversation.ts, voice.ts.
 */
import { describe, expect, it } from 'vitest';
import {
  between,
  cameraOf,
  choose,
  Director,
  isOpen,
  meets,
  onPicture,
  turnTo,
  type Direction,
  type Setting,
  type Shot,
  type Subject,
  type Talker,
  type Thing,
} from './conversation';
import { Voice } from './voice';

const FRAME = 1 / 30;
const person = (x: number, z: number, size = 1): Talker => ({
  x,
  z,
  ground: 0,
  face: 1.52 * size,
  head: 0.2 * size,
});
const HERO = person(0, 0);
const THEM = person(0, -1.9);

const setting = (changes: Partial<Setting> = {}): Setting => ({
  hero: HERO,
  them: THEM,
  things: [],
  groundAt: () => 0,
  covered: 0.4,
  aspect: 16 / 9,
  ...changes,
});
const wall = (x: number, z: number, width: number, depth: number): Thing => ({
  x,
  z,
  low: -1,
  high: 6,
  kind: 'hard',
  box: { faceX: 0, faceZ: 1, width, depth },
});

/** Expects both heads whole in the free part of the picture, and nothing between them and the camera. */
function expectGood(shot: Shot | undefined, at: Setting, subject: Subject = 'them'): void {
  if (!shot) throw new Error('There is no view.');
  const camera = cameraOf(shot);
  for (const who of [at.hero, at.them]) {
    for (const [up, y] of [
      [who.face + who.head, 1],
      [who.face - who.head, -1],
    ] as const) {
      const seen = onPicture(shot, { x: who.x, y: up, z: who.z });
      expect(seen.y * y).toBeLessThan(1 - at.covered);
      expect(Math.abs(seen.x)).toBeLessThan(at.aspect);
    }
  }
  const shown = subject === 'hero' ? at.hero : at.them;
  const face = { x: shown.x, y: shown.face, z: shown.z };
  for (const thing of at.things.filter((t) => t.kind === 'hard')) {
    expect(meets(thing, camera, face)).toBe(false);
    expect(meets(thing, camera, camera, 0.45)).toBe(false);
  }
  // Near enough to see a mouth, or as near as the room that the words leave allows.
  const half = onPicture(shot, { ...face, y: shown.face + shown.head }).y - onPicture(shot, face).y;
  expect(half).toBeGreaterThan(Math.min(1 / 12, (1 - at.covered) / 7, at.aspect / 14));
}

/** How far around the line between the two the camera is: behind the hero 0, behind the other half a turn. */
const roundOf = (shot: Shot, { hero, them }: Setting): number =>
  turnTo(Math.atan2(hero.x - them.x, hero.z - them.z), shot.yaw);

describe('choosing a view', () => {
  it('looks over a shoulder in open ground, at whoever is meant', () => {
    const at = setting();
    const [them, hero] = [choose(at, 'them'), choose(at, 'hero')];
    expectGood(them?.shot, at);
    expectGood(hero?.shot, at, 'hero');
    expect(Math.abs(roundOf(them?.shot as Shot, at))).toBeLessThan(0.7);
    expect(Math.abs(roundOf(hero?.shot as Shot, at))).toBeGreaterThan(2.2);
    // About as high as they are, not from above.
    expect(cameraOf(them?.shot as Shot).y).toBeLessThan(2.4);
  });

  it('leaves the words free in every window, for people of every size, and for dogs', () => {
    const dog: Talker = { x: 0, z: -1.7, ground: 0, face: 0.45, head: 0.13 };
    for (const aspect of [1.78, 1.1, 0.8]) {
      for (const covered of [0.3, 0.45, 0.65]) {
        for (const them of [THEM, person(0.3, -1.6, 0.62), person(0, -2.2, 1.2)]) {
          const at = setting({ aspect, covered, them });
          expectGood(choose(at, 'them')?.shot, at);
          expectGood(choose(at, 'hero')?.shot, at, 'hero');
        }
      }
    }
    const at = setting({ them: dog });
    const shot = choose(at, 'them')?.shot as Shot;
    const [low, high] = [
      onPicture(shot, { ...dog, y: 0.3 }),
      onPicture(shot, { ...HERO, y: HERO.face + 0.2 }),
    ];
    expect(low.y).toBeGreaterThan(-0.6);
    expect(high.y).toBeLessThan(0.6);
  });

  it('finds room in a narrow street, whichever way they stand in it', () => {
    const street = [wall(-7, 0, 10, 40), wall(7, 0, 10, 40)];
    for (const them of [THEM, person(1.6, -1), person(1.75, 0)]) {
      const at = setting({ things: street, them });
      expectGood(choose(at, 'them')?.shot, at);
    }
  });

  it('looks along a wall and not out of it, also with their back to it', () => {
    for (const things of [[wall(0, -4, 20, 3)], [wall(0, 3.2, 20, 4)], [wall(-6.2, 0, 10, 30)]]) {
      const at = setting({ things });
      expectGood(choose(at, 'them')?.shot, at);
    }
  });

  it('goes around a trunk, a rock, and whoever stands between', () => {
    const usual = choose(setting(), 'them') as { shot: Shot; side: number };
    const { x, z } = cameraOf(usual.shot);
    const [tx, tz] = [x * 0.6, z * 0.6];
    const trunk: Thing = { x: tx, z: tz, low: 0, high: 6, kind: 'hard', radius: 0.4 };
    const at = setting({ things: [trunk] });
    expectGood(choose(at, 'them')?.shot, at);
    const someone: Thing = { ...trunk, kind: 'person', high: 1.75 };
    const other = choose(setting({ things: [someone] }), 'them')?.shot as Shot;
    expect(meets(someone, cameraOf(other), { x: 0, y: THEM.face, z: THEM.z })).toBe(false);
  });

  it('gives up when there is no room at all', () => {
    const things = [
      wall(0, -7, 30, 10),
      wall(0, 5.6, 30, 10),
      wall(-6, 0, 10, 9),
      wall(6, 0, 10, 9),
    ];
    expect(choose(setting({ things }), 'them')).toBeUndefined();
    const inPit = setting({ groundAt: (x, z) => (Math.hypot(x, z + 1) > 1.8 ? 5 : 0) });
    expect(choose(inPit, 'them')).toBeUndefined();
  });

  it('does not look into a low sun, and by a lamp sees the lit side of the face', () => {
    // The sun stands low behind the other's left shoulder, where the usual view looks.
    for (const east of [0.5, -0.5]) {
      const light = { x: east, y: 0.15, z: -0.85, glare: 1 };
      const at = setting({ light });
      const shot = choose(at, 'them')?.shot as Shot;
      const camera = cameraOf(shot);
      const into = (0 - camera.x) * light.x + (THEM.z - camera.z) * light.z;
      expect(into / Math.hypot(camera.x, THEM.z - camera.z)).toBeLessThan(0.86);
      expectGood(shot, at);
    }
    for (const east of [1, -1]) {
      const lamp = { x: east * 0.9, y: 0.4, z: 0.1, glare: 0.3 };
      const { x } = cameraOf(choose(setting({ light: lamp }), 'them')?.shot as Shot);
      expect(x * east).toBeGreaterThan(0);
    }
  });
});

/** Runs a conversation, and notes every change of view. */
function play(
  seconds: number,
  at: (time: number) => Setting,
  wanted: (time: number) => Subject,
  isStill = false,
): { time: number; direction: Direction }[] {
  const director = new Director();
  const changes: { time: number; direction: Direction }[] = [];
  let yaw = 0;
  for (let time = 0; time < seconds; time += FRAME) {
    const direction = director.update(FRAME, at(time), wanted(time), yaw, isStill);
    if (!direction) continue;
    ({ yaw } = direction.shot);
    if (direction.change !== 'none') changes.push({ time, direction });
  }
  return changes;
}

describe('the director', () => {
  it('changes between the two, never often, and never across the line', () => {
    // Somebody who clicks through as fast as they can.
    const at = setting();
    const changes = play(
      40,
      () => at,
      (time) => (Math.floor(time) % 2 === 0 ? 'them' : 'hero'),
    );
    expect(changes.length).toBeGreaterThan(3);
    changes.forEach(({ time, direction }, i) => {
      const before = changes[i - 1];
      if (!before) return;
      expect(time - before.time).toBeGreaterThan(3.9);
      const [a, b] = [roundOf(before.direction.shot, at), roundOf(direction.shot, at)];
      expect(Math.sign(a)).toBe(Math.sign(b));
    });
  });

  it('keeps one view when the camera is to stay still', () => {
    const at = setting();
    const wanted = (time: number): Subject => (time % 10 > 5 ? 'hero' : 'them');
    expect(play(30, () => at, wanted, true)).toHaveLength(1);
  });

  it('drifts slowly, and stays a good view', () => {
    const at = setting();
    const director = new Director();
    const first = director.update(FRAME, at, 'them', 0)?.shot as Shot;
    let last = first;
    for (let i = 0; i < 60 / FRAME; i++) last = director.update(FRAME, at, 'them', 0)?.shot ?? last;
    expect(last.yaw).not.toBe(first.yaw);
    expect(Math.abs(turnTo(first.yaw, last.yaw))).toBeLessThan(0.1);
    expectGood(last, at);
  });

  it('looks from elsewhere when somebody comes to stand between, or the words need more room', () => {
    const [clear, small] = [setting(), setting({ covered: 0.62 })];
    const { x, z } = cameraOf(choose(clear, 'them')?.shot as Shot);
    const spots = [1, -1].map((side): Thing => {
      const [sx, sz] = [Math.abs(x) * side * 0.55, z * 0.55];
      return { x: sx, z: sz, low: 0, high: 1.75, kind: 'person', radius: 0.35 };
    });
    const blocked = setting({ things: spots });
    const changes = play(
      12,
      (t) => (t < 6 ? clear : blocked),
      () => 'them',
    );
    expect(changes).toHaveLength(2);
    expectGood(changes[1]?.direction.shot, blocked);
    const grown = play(
      12,
      (t) => (t < 6 ? clear : small),
      () => 'them',
    );
    expect(grown).toHaveLength(2);
    expectGood(grown[1]?.direction.shot, small);
  });

  it('cuts instead of going through a wall', () => {
    const at = setting();
    const [a, b] = [choose(at, 'them', 1)?.shot as Shot, choose(at, 'hero', 1)?.shot as Shot];
    expect(isOpen(at, a, b)).toBe(true);
    const middle = cameraOf(between(a, b, 0.5));
    const stall: Thing = { ...middle, low: 0, high: 3, kind: 'hard', radius: 0.5 };
    expect(isOpen({ ...at, things: [stall] }, a, b)).toBe(false);
  });
});

describe('a voice', () => {
  /** The mouths of a text, 100 a second. */
  const mouths = (text: string): (number | undefined)[] => {
    const voice = new Voice(text);
    return Array.from({ length: Math.floor(voice.lasts * 100) }, (_, i) => voice.at(i / 100));
  };

  it('speaks only what stands between quotation marks', () => {
    expect(mouths('The dog looks at you.').every((m) => m === undefined)).toBe(true);
    const said = mouths('She turns. "Out of the way!" Nobody moves.');
    expect(said[0]).toBeUndefined();
    expect(said).toContain(1);
    expect(said).toContain(0.5);
    expect(said.at(-1)).toBeUndefined();
  });

  it('goes on in a second paragraph whose quotation was never closed', () => {
    const [one, two] = [new Voice('"We go home.'), new Voice('"We go home.\n\n"All of us."')];
    expect(two.at(one.lasts + 0.05)).toBe(1);
  });

  it('rests at commas and stops, and takes about as long as reading', () => {
    const longest = (text: string): number =>
      mouths(text).reduce<[number, number]>(
        ([most, now], m) => (m === 0 ? [Math.max(most, now + 1), now + 1] : [most, 0]),
        [0, 0],
      )[0];
    expect(longest('"Bread and beer and butter"')).toBeLessThan(longest('"Bread, and beer"'));
    expect(longest('"Bread, and beer"')).toBeLessThan(longest('"Bread. And beer"'));
    const text = `"${'You are going to be an adventurer. '.repeat(6)}"`;
    const words = text.split(' ').length;
    expect((words / new Voice(text).lasts) * 60).toBeGreaterThan(150);
    expect((words / new Voice(text).lasts) * 60).toBeLessThan(330);
  });
});
