/**
 * Makes gear for the Assets room: worn by somebody, or a piece by itself, and
 * the raw parts of models from Blender.
 *
 * Depends on: three.js, content (gameData.ts, assets.ts), core/appearance.ts, the
 * stage's figure kit (sculpt.ts, pieces/, models.ts), people.ts, shown.ts.
 */
import { Box3, Group, Matrix4, Mesh, Vector3, type BufferGeometry } from 'three';
import { assetModel } from '../../../content/assets';
import { gameData } from '../../../content/gameData';
import {
  emptyOutfit,
  OUTFIT_LAYERS,
  startingOutfit,
  type Outfit,
  type OutfitLayer,
  type OutfitSlot,
  type Worn,
} from '../../../core/appearance';
import { measure } from '../../stage/figure/body';
import { figureMaterial } from '../../stage/figure/figure';
import { partsOf } from '../../stage/figure/models';
import { PIECES } from '../../stage/figure/pieces';
import { Sculpt, type Sculpted } from '../../stage/figure/sculpt';
import { createRig, gripSpace } from '../../stage/figure/skeleton';
import type { Work } from '../../stage/work';
import type { Asset, KindId } from './catalogue';
import type { Picks } from './options';
import { holds, showPerson, somebody } from './people';
import { boxOf, type Make, type Shown, type Workplace } from './shown';

/** The share of points that figures far away have, as in figure.ts. */
const COARSE = 0.5;
/** Things held are shown with their middle at this height, in metres, or standing on the ground if they are longer. */
const MIDDLE = 1.1;

/** Where each kind of gear is worn. */
const SLOTS: Readonly<Partial<Record<KindId, OutfitSlot>>> = {
  weapon: 'mainHand',
  shield: 'offHand',
  carried: 'mainHand',
  head: 'head',
  body: 'body',
  padding: 'padding',
  armour: 'armour',
  straps: 'straps',
  over: 'over',
  legs: 'legs',
  feet: 'feet',
  hands: 'hands',
  back: 'back',
  belt: 'belt1',
  neck: 'neck',
  ring: 'ring1',
};

/** The part of a body to look at: from which height to which, and how far to each side, in metres. */
const VIEWS: Readonly<Partial<Record<KindId, readonly [number, number, number]>>> = {
  head: [1.2, 1.86, 0.24],
  body: [0, 1.5, 0.45],
  padding: [0.45, 1.45, 0.42],
  armour: [0.4, 1.5, 0.42],
  straps: [0.75, 1.42, 0.35],
  over: [0.1, 1.5, 0.45],
  legs: [0, 1.02, 0.3],
  feet: [0, 0.5, 0.25],
  hands: [0.55, 1.1, 0.42],
  back: [0.1, 1.6, 0.45],
  belt: [0.6, 1.1, 0.3],
  neck: [1.05, 1.45, 0.2],
  ring: [0.6, 0.95, 0.4],
};

const isLayer = (slot: OutfitSlot): slot is OutfitLayer =>
  (OUTFIT_LAYERS as readonly string[]).includes(slot);

/** Dresses somebody in a piece, over what a class wears, without whatever would cover it. */
function dressedIn(slot: OutfitSlot, key: string, usual: Outfit): Outfit {
  const colours = usual[slot]?.piece === key ? usual[slot].colours : [];
  if (slot === 'mainHand' || slot === 'offHand') return holds(usual, key, colours);
  const above = isLayer(slot) ? OUTFIT_LAYERS.slice(OUTFIT_LAYERS.indexOf(slot) + 1) : [];
  const bared = Object.fromEntries(above.map((layer): [OutfitSlot, Worn | null] => [layer, null]));
  return { ...usual, ...bared, [slot]: { piece: key, colours } };
}

/** Turns something its back to the front, where the light is. */
function turnedRound(shown: Shown): Shown {
  const group = new Group();
  group.rotation.y = Math.PI;
  group.add(shown.group);
  return { ...shown, group };
}

/** A piece of gear, worn or by itself. */
export function gearMaker({ kind, key }: Asset, picks: Picks): Make {
  const slot = SLOTS[kind];
  if (!slot) throw new Error(`"${kind}" is not worn anywhere.`);
  if (picks.shown === 'alone') return (place) => alone(place, slot, key, picks);
  const wearer = picks.wearer ?? 'none';
  const culture = gameData.classes[wearer]?.cultureId ?? 'aldermark';
  const person = somebody('wearer', picks, culture);
  const usual = wearer === 'none' ? emptyOutfit() : startingOutfit(wearer, culture, person.cloth);
  // Clothes are not hidden behind a staff, a shield, or a cloak.
  const isHeld = kind === 'weapon' || kind === 'shield' || kind === 'carried';
  const free = isHeld ? usual : { ...usual, mainHand: null, offHand: null, back: null };
  const [low, high, wide] = VIEWS[kind] ?? [];
  const size = person.height / 100;
  const isStill = (picks.movement ?? 'stand') === 'stand';
  const box =
    isStill && low !== undefined && high !== undefined && wide !== undefined
      ? { box: boxOf(low * size, high * size, wide * size) }
      : {};
  return function* (place) {
    const shown = yield* showPerson(place, person, dressedIn(slot, key, free), picks, {
      ...box,
      turn: 25,
      pitch: 6,
    });
    return kind === 'back' ? turnedRound(shown) : shown;
  };
}

/** Puts finished sculpting on a mesh that stands still. */
function meshOf(place: Workplace, { geometry, texture, relief }: Sculpted): Mesh<BufferGeometry> {
  place.own(geometry);
  place.own(texture);
  if (relief) place.own(relief);
  const mesh = new Mesh(geometry, place.own(figureMaterial(texture, place.look, relief)));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** One piece by itself, as if whoever wears it were not there. */
function* alone(place: Workplace, slot: OutfitSlot, key: string, picks: Picks): Work<Shown> {
  const piece = PIECES[slot][key];
  if (!piece) throw new Error(`There is no piece "${key}".`);
  const person = somebody('wearer', {});
  const body = measure(person);
  const sculpt = new Sculpt(createRig(body.shoulder), picks.detail === 'far' ? COARSE : 1);
  const side = slot === 'offHand' ? 'L' : 'R';
  const making = piece.make(
    {
      sculpt,
      body,
      person,
      outfit: { ...emptyOutfit(), [slot]: { piece: key, colours: [] } },
      bulk: 0,
      covered: false,
      side,
      hook: slot === 'belt1' ? 1 : 0,
    },
    piece.colours,
  );
  if (making) yield* making;
  const mesh = meshOf(place, yield* sculpt.finishSlowly());
  if (slot === 'mainHand' || slot === 'offHand') {
    // Out of the hand and upright, with its broad side to the front.
    mesh.geometry.applyMatrix4(gripSpace(side, body.shoulder).invert());
    if (piece.hold !== 'shield') mesh.geometry.rotateY(Math.PI / 2);
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox ?? { min: { y: 0 }, max: { y: 0 } };
    mesh.position.y = Math.max(MIDDLE - (min.y + max.y) / 2, -min.y);
  }
  mesh.geometry.computeBoundingSphere();
  const shown: Shown = { group: mesh, turn: 20, pitch: 6, scaled: true };
  return slot === 'back' ? turnedRound(shown) : shown;
}

/** What unpainted parts are shown in: metals, and everything else. */
const PAINTS = {
  metal: ['#c4ccd4', '#d0a044', '#aab2ba', '#b87a4a'],
  other: ['#6e4526', '#a8472f', '#85592f', '#e2d4b2', '#4d6b82'],
} as const;
/** Metres between two parts. */
const GAP = 0.06;

/** Every part of a model from Blender, side by side as they were made. */
export function modelMaker({ key }: Asset, picks: Picks): Make {
  return function* (place) {
    const model = assetModel(key);
    yield;
    const isFar = picks.detail === 'far';
    const sculpt = new Sculpt(createRig(0.2), isFar ? COARSE : 1);
    const used = { metal: 0, other: 0 };
    const colours = model.materials.map(({ metal }) => {
      const kind = metal > 0.5 ? 'metal' : 'other';
      return PAINTS[kind][used[kind]++ % PAINTS[kind].length] ?? '#888888';
    });
    const put = partsOf(sculpt, key, colours);
    const sizes = model.parts.map((part) => {
      const { points } = isFar ? part.far : part.near;
      const bounds = new Box3();
      for (let i = 0; i < points.length; i += 3) {
        bounds.expandByPoint(new Vector3(points[i], points[i + 1], points[i + 2]));
      }
      // Blades are made edge-on. Those are turned to show their broad side.
      const { x, z } = bounds.getSize(new Vector3());
      const turn = new Matrix4().makeRotationY(z > x ? Math.PI / 2 : 0);
      const { min, max } = bounds.applyMatrix4(turn);
      const [wide, tall] = [max.x - min.x + GAP, max.y - min.y + GAP];
      return { name: part.name, turn, low: min, wide, tall };
    });
    // Rows about as wide as all of them together are tall.
    const area = sizes.reduce((sum, { wide, tall }) => sum + wide * tall, 0);
    const across = Math.max(...sizes.map(({ wide }) => wide), Math.sqrt(area) * 1.5);
    let [x, y, row] = [0, 0.1, 0];
    for (const { name, turn, low, wide, tall } of sizes) {
      if (x > 0 && x + wide > across) [x, y, row] = [0, y + row, 0];
      const at = new Matrix4().makeTranslation(x - low.x, y - low.y, 0).multiply(turn);
      sculpt.within(at, () => {
        put(name, 'hips');
      });
      x += wide;
      row = Math.max(row, tall);
      yield;
    }
    const mesh = meshOf(place, yield* sculpt.finishSlowly());
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox ?? { min: new Vector3(), max: new Vector3() };
    mesh.position.x = -(min.x + max.x) / 2;
    return {
      group: mesh,
      turn: 0,
      pitch: 4,
      scaled: true,
      facts: [
        `${model.parts.length} parts: ${model.parts.map(({ name }) => name).join(', ')}`,
        `Made of ${model.materials.map(({ name }) => name).join(', ')}`,
      ],
    };
  };
}
