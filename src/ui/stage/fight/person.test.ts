/**
 * Tests the movements of people in fights: that every deed says when it lands and
 * ends, keeps feet and weapons above the ground and out of the own body, keeps two
 * hands on what is held in two, and comes back to being ready.
 *
 * Depends on: vitest, person.ts, actor.ts, figure/ (figures and how they are measured),
 * core/appearance.ts.
 */
import { SkinnedMesh, Vector3 } from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { randomAppearance, startingOutfit, type Outfit } from '../../../core/appearance';
import { Dice } from '../../../core/dice';
import { seedRng } from '../../../core/rng';
import { blowsOf } from '../figure/blows';
import { clippingOf, holdingOf } from '../figure/clipping.testing';
import { Figure } from '../figure/figure';
import { createLook } from '../look';
import { DEEDS, type Deed } from './actor';
import { Person } from './person';

const FRAME = 1 / 30;
const piece = (id: string): Outfit['mainHand'] => ({ piece: id, colours: [] });
/** What is held in the main and the other hand, with the way of fighting it stands for. */
const GEAR = {
  sword: ['longsword', 'heaterShield'],
  great: ['longsword', null],
  katana: ['katana', null],
  spear: ['spear', 'heaterShield'],
  pike: ['spear', null],
  staff: ['staff', null],
  chop: ['axe', 'roundShield'],
  curved: ['sabre', null],
  fence: ['rapier', 'buckler'],
  knife: ['dagger', 'dagger'],
  fists: [null, null],
} as const;
type Kind = keyof typeof GEAR;
const KINDS = Object.keys(GEAR) as Kind[];
/** Deeds that go on until told otherwise. */
const KEPT = new Set<Deed>(['rise', 'ready', 'walk', 'run', 'guard', 'prone', 'downed', 'dead']);
const ON_THE_GROUND: readonly Deed[] = ['prone', 'downed', 'dead', 'fall'];

/** How deep a weapon may be in the own legs, arms, or head, in metres, before anyone sees it. */
const CUT = 0.036;
/** How deep forearms, hands, and weapons may be in the trunk, in metres. */
const DEEPEST = 0.055;
/** How far the second palm may be off a handle, in metres. */
const APART = 0.04;
/** How deep a shoe or a weapon may be in the ground, in metres: soles are drawn a little below it. */
const SUNK = 0.03;

const look = createLook();
const made = new Map<string, Figure>();
/** Building a figure is slow, so each is built once, and stands up again for the next test. */
function someone(kind: Kind, form: 'broad' | 'curved' = 'broad'): Person {
  const key = `${kind} ${form}`;
  let figure = made.get(key);
  if (!figure) {
    const [main, off] = GEAR[kind];
    const person = randomAppearance(new Dice(seedRng('moves')), 'aldermark');
    const outfit = {
      ...startingOutfit('fighter', 'aldermark'),
      mainHand: main ? piece(main) : null,
      offHand: off ? piece(off) : null,
    };
    figure = new Figure({ ...person, form }, outfit, look);
    made.set(key, figure);
  }
  const actor = new Person(figure);
  figure.play('ready', { restart: true, blend: 0.01 });
  wind(actor, 0.6);
  return actor;
}
function wind(actor: Person, seconds: number, each?: (at: number) => void): void {
  // The last step is as long as what is left, so that a movement is seen exactly when it lands.
  for (let t = 0; t < seconds - 1e-6;) {
    const step = Math.min(FRAME, seconds - t);
    t += step;
    actor.update(step);
    each?.(t);
  }
}
/** The lowest point of everything that is made of the given bones. */
function lowestOf(actor: Person, bones: RegExp): number {
  actor.group.updateMatrixWorld(true);
  const mesh = actor.group.children.find((c): c is SkinnedMesh => c instanceof SkinnedMesh);
  if (!mesh) throw new Error('No mesh.');
  mesh.skeleton.update();
  const { skinIndex } = mesh.geometry.attributes;
  const at = new Vector3();
  let low = Infinity;
  for (const i of new Set(mesh.geometry.index?.array as Iterable<number>)) {
    if (!bones.test(mesh.skeleton.bones[skinIndex?.getX(i) ?? 0]?.name ?? '')) continue;
    low = Math.min(low, mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld).y);
  }
  return low;
}

afterAll(() => {
  for (const figure of made.values()) figure.dispose();
});

describe('Person', () => {
  it.each(KINDS)('says when each deed lands and ends, with a %s', (kind) => {
    const actor = someone(kind);
    for (const deed of DEEDS) {
      for (const variant of [0, 1, 2]) {
        actor.do('ready');
        const { lasts, lands } = actor.do(deed, { variant });
        expect(lands, deed).toBeGreaterThanOrEqual(0);
        if (KEPT.has(deed) || deed === 'charge' || deed === 'yield') {
          expect(lands, deed).toBeLessThanOrEqual(lasts);
        } else expect(lands, deed).toBeLessThan(lasts);
        expect(lasts, deed).toBeLessThan(3.5);
      }
    }
  });

  it.each(KINDS)('strikes cleanly with a %s', (kind) => {
    const actor = someone(kind);
    const both = GEAR[kind][1] === null && ['great', 'katana', 'pike', 'staff'].includes(kind);
    const wrong: string[] = [];
    const deeds: [Deed, number][] = [
      ...Array.from({ length: blowsOf(kind) }, (_, i): [Deed, number] => ['strike', i]),
      ['strike-off', 0],
      ['strike-off', 1],
      ['parry', 0],
      ['parry', 1],
      ['parry', 2],
    ];
    for (const [deed, variant] of deeds) {
      actor.do('ready');
      wind(actor, 0.4);
      const { lasts } = actor.do(deed, { variant });
      let step = 0;
      wind(actor, lasts, (at) => {
        if (step++ % 2) return;
        const note = (what: string, much: number): void => {
          wrong.push(`${deed} ${variant} at ${at.toFixed(2)}: ${what} ${(much * 1000).toFixed(0)}`);
        };
        const { cut, into, apart } = holdingOf(actor.figure);
        if (cut > CUT) note(`weapon in ${into}`, cut);
        if (both && apart > APART) note('palm off the handle', apart);
        const { hands } = clippingOf(actor.figure);
        if (hands > DEEPEST) note('hands in the body', hands);
        const foot = lowestOf(actor, /^foot/);
        if (foot < -SUNK) note('foot in the ground', -foot);
        const held = lowestOf(actor, /^grip/);
        if (held < -SUNK) note('weapon in the ground', -held);
      });
    }
    expect(wrong).toEqual([]);
  });

  it('keeps feet where they stand, and steps only by lifting them', () => {
    const actor = someone('sword');
    const { skeleton } = actor.figure;
    for (const [deed, variant] of [
      ['strike', 0],
      ['strike', 1],
      ['strike', 2],
      ['shoot', 0],
      ['block', 0],
      ['hurt', 0],
      ['stagger', 0],
      ['dodge', 1],
    ] as const) {
      actor.do('ready');
      wind(actor, 0.5);
      const { lasts } = actor.do(deed, { variant, force: 1 });
      const last = new Map<string, Vector3>();
      wind(actor, lasts, (at) => {
        actor.group.updateMatrixWorld(true);
        for (const name of ['footL', 'footR']) {
          const bone = skeleton.getBoneByName(name);
          if (!bone) throw new Error(name);
          const toes = bone.localToWorld(new Vector3(0, -0.09, 0.115));
          const before = last.get(name);
          last.set(name, toes);
          if (!before || Math.max(before.y, toes.y) > 0.012) continue;
          const slid = Math.hypot(toes.x - before.x, toes.z - before.z);
          expect(slid, `${deed} ${variant} ${name} at ${at.toFixed(2)}`).toBeLessThan(0.03);
        }
      });
    }
  });

  it('strikes ahead: the point is far in front when the blow lands', () => {
    for (const kind of KINDS) {
      const actor = someone(kind);
      for (let variant = 0; variant < blowsOf(kind); variant++) {
        actor.do('ready');
        wind(actor, 0.3);
        const { lands } = actor.do('strike', { variant });
        wind(actor, lands);
        actor.group.updateMatrixWorld(true);
        const { skeleton, held } = actor.figure;
        const kicks = kind === 'fists' && variant === 2;
        const bone = skeleton.getBoneByName(kicks ? 'footR' : 'gripR');
        const { x, z } = bone?.localToWorld(new Vector3(0, kicks ? 0 : held.R.up, 0)) ?? {};
        const note = `${kind} ${variant}: ${x?.toFixed(2)} ${z?.toFixed(2)}`;
        expect(z, note).toBeGreaterThan(0.45 + held.R.up * 0.6);
        expect(Math.abs(x ?? 9), note).toBeLessThan(0.3 + held.R.up * 0.45);
      }
    }
  });

  it.each(['sword', 'pike', 'knife', 'fists'] as const)(
    'lies on the ground, not in it, with a %s, and gets up again',
    (kind) => {
      for (const form of ['broad', 'curved'] as const) {
        const actor = someone(kind, form);
        const grips = (): number[] =>
          (['gripR', 'gripL'] as const).flatMap(
            (name) => actor.figure.skeleton.getBoneByName(name)?.position.toArray() ?? [],
          );
        const inHand = grips();
        for (const deed of ON_THE_GROUND) {
          for (const from of [0, Math.PI]) {
            const note = `${kind} ${form} ${deed} from ${from.toFixed(1)}`;
            const { lasts } = actor.do(deed, { from });
            wind(actor, lasts + 0.8);
            const body = lowestOf(actor, /^(hips|spine|chest|head|thigh.|shin.|foot.|hand.)$/);
            // The dead fall as they fall: the brim of a hat may dig in a little.
            expect(body, note).toBeGreaterThan(
              deed === 'dead' || deed === 'downed' ? -0.065 : -0.045,
            );
            expect(body, note).toBeLessThan(0.03);
            expect(lowestOf(actor, /^grip/), note).toBeGreaterThan(-0.06);
            const head = actor.figure.sockets.head.getWorldPosition(new Vector3());
            expect(head.y, note).toBeLessThan(0.65);
            const up = actor.do('ready');
            wind(actor, up.lasts + 0.4);
            actor.group.updateMatrixWorld(true);
            expect(actor.figure.pose, note).toBe('ready');
            // What was dropped is back in the hand.
            grips().forEach((v, i) => {
              expect(v, note).toBeCloseTo(inHand[i] ?? NaN, 5);
            });
            expect(
              actor.figure.sockets.head.getWorldPosition(new Vector3()).y,
              note,
            ).toBeGreaterThan(1.1);
          }
        }
      }
    },
  );

  it('comes back to being ready after everything that plays once', () => {
    const actor = someone('sword');
    for (const deed of DEEDS) {
      if (KEPT.has(deed) || ['yield', 'charge', ...ON_THE_GROUND].includes(deed)) continue;
      const { lasts } = actor.do(deed);
      wind(actor, lasts + 0.1);
      expect(actor.figure.pose, deed).toBe('ready');
    }
  });

  it('runs on in a charge while it has speed, and gets ready when it stops', () => {
    const actor = someone('pike');
    actor.speed = 4;
    actor.do('charge');
    wind(actor, 1.5);
    expect(actor.figure.pose).toBe('charge');
    actor.speed = 0;
    wind(actor, 0.2);
    expect(actor.figure.pose).toBe('ready');
  });

  it('gets up before it strikes', () => {
    const actor = someone('sword');
    wind(actor, actor.do('fall').lasts);
    const { lands } = actor.do('strike');
    expect(actor.figure.pose).toBe('rise');
    wind(actor, lands);
    expect(actor.figure.pose).toBe('strike');
    wind(actor, 1.5);
  });

  it('leaves a figure that is not its own alone', () => {
    const actor = someone('sword');
    actor.dispose();
    expect(actor.figure.triangles).toBeGreaterThan(0);
  });
});
