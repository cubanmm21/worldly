/**
 * Models made outside the game, such as the longsword from Blender
 * (tools/blender/). A model is a few parts. Each part has a simple shape, and
 * for every pixel how bright it is and how its surface leans. Colours are
 * left out on purpose: the game lays an item's own colours over it, so that
 * one model makes many items.
 *
 * Numbers are packed as base64, smallest byte first. `readModel` checks and
 * unpacks them.
 *
 * Depends on: core/schema.ts (Zod).
 */
import { z } from '../core/schema';

/** The steepest relief a model can hold, in height for each unit across. */
export const STEEPEST = 2;

const packed = (what: string): z.ZodString =>
  z
    .string()
    .max(4_000_000)
    .regex(/^[A-Za-z0-9+/]*={0,2}$/)
    .describe(`${what} As base64.`);

const shapeSchema = z
  .strictObject({
    points: packed('Where each corner is, in metres, as three 32-bit floats.'),
    normals: packed('Which way each corner faces, as three signed bytes, 127 being 1.'),
    places: packed('Where each corner is in the picture, as two 16-bit numbers, 65535 being 1.'),
    faces: packed('The three corners of every triangle, as 16-bit numbers.'),
  })
  .describe('A shape made of triangles.');

/** Schema for a model file in assets/models/. */
export const modelSchema = z
  .strictObject({
    materials: z
      .array(
        z.strictObject({
          name: z.string().min(1).max(40),
          metal: z.number().min(0).max(1).describe('0 for leather and wood, 1 for metal.'),
          rough: z.number().min(0).max(1).describe('0 for a mirror, 1 for no shine at all.'),
        }),
      )
      .min(1)
      .max(8)
      .describe('What it is made of. An item gives one colour for each, in this order.'),
    parts: z
      .array(
        z.strictObject({
          name: z.string().min(1).max(40),
          material: z.int().min(0).max(7).describe('Which of the materials.'),
          width: z.int().min(1).max(1024).describe('Size of its picture, in pixels.'),
          height: z.int().min(1).max(1024),
          tones: packed('How bright each pixel is, as a byte, from the bottom row up.'),
          leans: packed(
            'How each pixel leans, across and up, as two signed bytes. 127 is a height of 2 for each unit.',
          ),
          zones: packed(
            'Which material each pixel is, as a byte, if not all are the same.',
          ).optional(),
          near: shapeSchema.describe('The shape seen from nearby.'),
          far: shapeSchema.describe('The shape seen from afar, wearing the same picture.'),
        }),
      )
      .min(1)
      .max(32),
  })
  .describe('A model made outside the game.');

/** A shape made of triangles. */
export interface ModelShape {
  readonly points: Float32Array;
  readonly normals: Int8Array;
  readonly places: Uint16Array;
  readonly faces: Uint16Array;
}

/** A part of a model. */
export interface ModelPart {
  readonly name: string;
  /** Which material, and which colour of an item that uses it. */
  readonly material: number;
  readonly width: number;
  readonly height: number;
  readonly tones: Uint8Array;
  readonly leans: Int8Array;
  /** Which material each pixel is; null if the whole part is of one. */
  readonly zones: Uint8Array | null;
  readonly near: ModelShape;
  readonly far: ModelShape;
}

/** A model, ready for use. */
export interface Model {
  readonly materials: z.infer<typeof modelSchema>['materials'];
  readonly parts: readonly ModelPart[];
}

/** Turns base64 into bytes. */
function bytes(text: string): ArrayBuffer {
  const raw = atob(text);
  const buffer = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
  return buffer;
}

function readShape(shape: z.infer<typeof shapeSchema>): ModelShape {
  const made = {
    points: new Float32Array(bytes(shape.points)),
    normals: new Int8Array(bytes(shape.normals)),
    places: new Uint16Array(bytes(shape.places)),
    faces: new Uint16Array(bytes(shape.faces)),
  };
  const corners = made.points.length / 3;
  const fits =
    made.normals.length === corners * 3 &&
    made.places.length === corners * 2 &&
    made.faces.length % 3 === 0 &&
    made.faces.every((i) => i < corners);
  if (!fits) throw new Error('A model has a shape whose lists do not fit together.');
  return made;
}

/** Checks and unpacks a model file. Throws if anything is wrong with it. */
export function readModel(data: unknown): Model {
  const { materials, parts } = modelSchema.parse(data);
  return {
    materials,
    parts: parts.map((part) => {
      const tones = new Uint8Array(bytes(part.tones));
      const leans = new Int8Array(bytes(part.leans));
      const zones = part.zones === undefined ? null : new Uint8Array(bytes(part.zones));
      const pixels = part.width * part.height;
      const sized = zones === null || zones.length === pixels;
      if (tones.length !== pixels || leans.length !== pixels * 2 || !sized) {
        throw new Error(`The picture of "${part.name}" does not have the size it says.`);
      }
      if (!materials[part.material] || zones?.some((zone) => !materials[zone])) {
        throw new Error(`"${part.name}" is made of nothing.`);
      }
      return { ...part, tones, leans, zones, near: readShape(part.near), far: readShape(part.far) };
    }),
  };
}
