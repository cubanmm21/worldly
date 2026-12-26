/**
 * Tests for bubbles and whoever speaks in them (speech.ts, and placeBubble and placeGoal in
 * labels.ts): where a bubble goes, how long it stays, answers, and heads that
 * turn; and that settings for remarks survive nonsense.
 *
 * Depends on: vitest, three.js, speech.ts, labels.ts, remarks.svelte.ts.
 */
import { Group, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { choicesFrom } from '../remarks.svelte';
import type { Figure } from './figure/figure';
import { placeBubble, placeGoal } from './labels';
import { headAngle, readingTime, Speech, type Speaker } from './speech';

const PICTURE = { width: 1200, height: 800 };
const SIZE = { w: 200, h: 40 };

describe('placing a bubble', () => {
  it('puts it above the spot it points at', () => {
    const at = placeBubble({ x: 600, y: 400 }, SIZE, PICTURE, []);
    expect(at).toMatchObject({ x: 600, y: 380, tail: 0 });
  });

  it('keeps it inside the picture, with its tail toward the speaker', () => {
    const left = placeBubble({ x: 20, y: 400 }, SIZE, PICTURE, []);
    expect(left.x - left.w).toBeGreaterThan(0);
    expect(left.tail).toBeLessThan(0);
    expect(Math.abs(left.tail)).toBeLessThan(left.w);
    const corner = placeBubble({ x: 1300, y: -50 }, SIZE, PICTURE, []);
    expect(corner.x + corner.w).toBeLessThan(PICTURE.width);
    expect(corner.y - corner.h).toBeGreaterThan(0);
    // Even a window narrower than the bubble shows where it begins.
    const tiny = placeBubble({ x: 50, y: 400 }, SIZE, { width: 150, height: 800 }, []);
    expect(tiny.x - tiny.w).toBeGreaterThan(0);
  });

  it('makes room for every mark it would cover', () => {
    const marks = [370, 330].map((y) => ({ x: 610, y, w: 15, h: 15 }));
    const { y, h } = placeBubble({ x: 600, y: 400 }, SIZE, PICTURE, marks);
    for (const mark of marks) expect(y + h).toBeLessThanOrEqual(mark.y - mark.h);
    const beside = [{ x: 900, y: 380, w: 15, h: 15 }];
    expect(placeBubble({ x: 600, y: 400 }, SIZE, PICTURE, beside).y).toBe(380);
  });
});

/** Someone to speak: only what Speech uses of a figure. */
function speaker(x = 0, z = 0): Speaker & { head: Quaternion; group: Group } {
  const group = new Group();
  const head = new Group();
  // Safe: Speech touches nothing else of a figure.
  const figure = {
    group,
    sockets: { head },
    pose: 'walk',
    play: () => undefined,
  } as unknown as Figure;
  return { figure, x, z, head: head.quaternion, group };
}

describe('speech', () => {
  it('leaves longer words up for longer', () => {
    expect(readingTime('Quite.')).toBeLessThan(readingTime('One two three four five six seven.'));
    expect(readingTime('a '.repeat(10).trim())).toBeLessThan(7);
  });

  it('shows a line, then its answer, then nothing', () => {
    const speech = new Speech();
    speech.say({ who: speaker(), text: 'New hat?' }, { who: speaker(2), text: 'Old hat.' });
    speech.update(1);
    const first = speech.label;
    expect(first?.text).toBe('New hat?');
    expect(first?.shown(27)).toBe(1);
    // Nobody can be made out from here.
    expect(first?.shown(200)).toBe(0);
    speech.update(3.4);
    expect(speech.label?.text).toBe('Old hat.');
    // A breath in between.
    expect(speech.label?.shown(27)).toBe(0);
    speech.update(1);
    expect(speech.label?.shown(27)).toBe(1);
    speech.update(9);
    expect(speech.label).toBeUndefined();
  });

  it('ends when hushed, and when the speaker goes indoors', () => {
    const speech = new Speech();
    const who = speaker();
    speech.say({ who, text: 'Well.' }, { who, text: 'Well, well.' });
    speech.hush();
    expect(speech.label).toBeUndefined();
    speech.say({ who, text: 'Well.' }, { who, text: 'Well, well.' });
    who.group.visible = false;
    speech.update(0.1);
    speech.update(9);
    expect(speech.label).toBeUndefined();
  });

  it('turns the head to what is spoken of, and back again', () => {
    const speech = new Speech();
    const who = speaker();
    const turned = (): number => new Vector3(0, 0, 1).applyQuaternion(who.head).x;
    speech.say({ who, text: 'A well.', about: { x: 5, z: 5 } });
    for (let i = 0; i < 60; i++) speech.update(1 / 30);
    expect(turned()).toBeCloseTo(Math.sin(Math.PI / 4), 2);
    for (let i = 0; i < 200; i++) speech.update(1 / 30);
    expect(turned()).toBeCloseTo(0, 1);
  });

  it('has two people look at each other, whatever their height, and lets go again', () => {
    const speech = new Speech();
    const [tall, small] = [speaker(0, 0), speaker(0, 1.9)];
    small.group.rotation.y = Math.PI;
    const look = (who: typeof tall): Vector3 => new Vector3(0, 0, 1).applyQuaternion(who.head);
    speech.attend([
      { who: tall, about: { x: 0, y: 0.95, z: 1.9 }, nod: 0 },
      { who: small, about: { x: 0, y: 1.9, z: 0 }, nod: 0 },
    ]);
    for (let i = 0; i < 90; i++) speech.update(1 / 30);
    expect(look(tall).y).toBeLessThan(-0.2);
    expect(look(small).y).toBeGreaterThan(0.1);
    speech.attend([]);
    for (let i = 0; i < 200; i++) speech.update(1 / 30);
    expect(look(tall).y).toBeCloseTo(0, 1);
    expect(look(small).y).toBeCloseTo(0, 1);
  });

  it('never turns a head too far', () => {
    const at = { x: 0, z: 0 };
    expect(headAngle(at, 0, { x: 5, z: 0 })).toBeLessThan(1);
    expect(headAngle(at, 0, { x: 5, z: 0 })).toBeGreaterThan(0);
    expect(headAngle(at, 0, { x: 0.1, z: -5 })).toBe(0);
    expect(headAngle(at, Math.PI * 1.9, { x: 0, z: 5 })).toBeCloseTo(Math.PI * 0.1);
  });
});

describe('settings', () => {
  it('keep what was chosen, and replace what makes no sense', () => {
    const chosen = { often: 'off', size: 'large', cinematic: false };
    expect(choicesFrom(chosen)).toEqual(chosen);
    // From before the camera turned to anything.
    expect(choicesFrom({ often: 'off', size: 'large' })).toEqual({ ...chosen, cinematic: true });
    for (const bad of [null, 'off', { often: 'always', size: 'large' }]) {
      expect(choicesFrom(bad)).toEqual({ often: 'normal', size: 'medium', cinematic: true });
    }
  });
});

describe('the mark of a goal', () => {
  it('is over the goal, or at the edge on its side', () => {
    expect(placeGoal({ x: 0.2, y: -0.4, z: 0.5 })).toEqual({ x: 0.2, y: -0.4 });
    const right = placeGoal({ x: 5, y: 1, z: 0.5 });
    expect(right.x).toBeCloseTo(0.95);
    expect(right.y).toBeCloseTo(0.19);
    // Behind the camera everything is seen the wrong way around.
    expect(placeGoal({ x: 0.1, y: 0.1, z: 1.2 }).x).toBeLessThan(0);
    expect(placeGoal({ x: 0, y: 0, z: 1.2 }).y).toBeLessThan(0);
  });
});
