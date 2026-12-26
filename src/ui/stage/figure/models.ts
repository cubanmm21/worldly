/**
 * Puts models made in Blender on a figure: paints them in an item's own
 * colours, and hangs them on bones, held in a hand or wrapped around a body.
 *
 * Depends on: content/assets.ts, content/model.ts, paint.ts, piece.ts,
 * sculpt.ts, wrap.ts.
 */
import { assetModel } from '../../../content/assets';
import { STEEPEST, type Model, type ModelPart } from '../../../content/model';
import { ramp, tone, touched, type Dab, type Painter } from './paint';
import { pick } from './piece';
import { patch, type Hang, type Patch, type Sculpt } from './sculpt';
import type { Wrap } from './wrap';

/** Models are painted a little darker than their tones say, because relief adds light of its own. */
const DEEP = 0.78;

/** Paints a part of a model in an item's own colours, one for each material. */
export function modelPaint(
  { materials }: Model,
  part: ModelPart,
  colours: readonly string[],
): Painter {
  const { width, tones, leans, zones } = part;
  const ramps = materials.map((_, i) => ramp(pick(colours, i)));
  const zone = ({ x, y }: Dab): number => zones?.[y * width + x] ?? part.material;
  const bright = ({ x, y }: Dab): number => (tones[y * width + x] ?? 0) / 255;
  const metal = (i: number): number => materials[i]?.metal ?? 0;
  return touched(
    // Hides are a little uneven; polished metal is not.
    (at) => {
      const i = zone(at);
      return tone(ramps[i] ?? ramp('#888888'), bright(at) * DEEP, at, metal(i) > 0 ? 0 : 0.35);
    },
    (at) => {
      const [i, k] = [zone(at), (at.y * width + at.x) * 2];
      return {
        lean: [((leans[k] ?? 0) / 127) * STEEPEST, ((leans[k + 1] ?? 0) / 127) * STEEPEST],
        metal: metal(i),
        // Hollows keep their dirt, and shine less than what hands and cloths reach.
        rough: Math.min(1, (materials[i]?.rough ?? 1) + (1 - bright(at)) * 0.18),
      };
    },
  );
}

/** How a material answers the light: 0 to 1, as in content/model.ts. */
export interface Surface {
  readonly metal: number;
  readonly rough: number;
}

/**
 * Gives the parts of a model by name, each with one picture however often it is used.
 * `made` changes what a material is, by its number: leather scales instead of brass.
 */
export function partsOf(
  s: Sculpt,
  id: string,
  colours: readonly string[],
  made: Readonly<Record<number, Surface>> = {},
): (name: string, hang: Hang, wrap?: Wrap) => void {
  const found = assetModel(id);
  const model: Model = {
    ...found,
    materials: found.materials.map((material, i) => ({ ...material, ...made[i] })),
  };
  const worn = new Map<string, Patch>();
  return (name, hang, wrap) => {
    const part = model.parts.find((one) => one.name === name);
    if (!part) throw new Error(`"${id}" has no part "${name}".`);
    let picture = worn.get(name);
    if (!picture) {
      const metal = model.materials[part.material]?.metal ?? 0;
      picture = patch(part.width, part.height, modelPaint(model, part, colours), { metal });
      worn.set(name, picture);
    }
    s.model(s.far ? part.far : part.near, { hang, patch: picture }, wrap);
  };
}

/** The names of all parts of a model. */
export const partNames = (id: string): string[] => assetModel(id).parts.map(({ name }) => name);
