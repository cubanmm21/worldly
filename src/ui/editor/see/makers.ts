/**
 * Finds the maker of an asset: the one place that knows which file shows what.
 *
 * Depends on: people.ts, gear.ts, places.ts, options.ts, catalogue.ts.
 */
import type { Asset } from './catalogue';
import { gearMaker, modelMaker } from './gear';
import type { Picks } from './options';
import { dogMaker, faceMaker, foeMaker, movementMaker, peopleMaker } from './people';
import {
  bannerMaker,
  buildingMaker,
  cropMaker,
  groundMaker,
  plantMaker,
  signMaker,
  smallPlantMaker,
  surfaceMaker,
  thingMaker,
} from './places';
import type { Make } from './shown';

/** Gives what makes an asset, or null for what is no model: pictures, icons, and music. */
export function makerOf(asset: Asset, picks: Picks): Make | null {
  const { kind, key } = asset;
  switch (kind) {
    case 'person':
    case 'look':
    case 'class':
    case 'folk':
    case 'race':
      return peopleMaker(asset, picks);
    case 'hair':
    case 'beard':
    case 'ears':
    case 'eyes':
    case 'brows':
    case 'nose':
    case 'mouth':
    case 'face-mark':
      return faceMaker(asset, picks);
    case 'foe':
      return foeMaker(key, picks.deed ?? 'ready', picks);
    case 'dog':
      return dogMaker(key, picks.dogPose ?? 'stand', picks);
    case 'building':
      return buildingMaker(asset, picks);
    case 'thing':
      return thingMaker(asset, picks);
    case 'sign':
      return signMaker(asset);
    case 'banner':
      return bannerMaker(asset);
    case 'crop':
      return cropMaker(asset, picks);
    case 'surface':
      return surfaceMaker(asset, picks);
    case 'tree':
    case 'rock':
      return plantMaker(asset, picks);
    case 'small-plant':
      return smallPlantMaker(asset);
    case 'ground':
      return groundMaker(asset);
    case 'movement':
      return movementMaker(asset, picks);
    case 'dog-movement':
      return dogMaker(picks.dog ?? '', key, picks);
    case 'wolf-movement':
    case 'scrattling-movement':
      return foeMaker(picks.foe ?? '', key, picks);
    case 'model':
      return modelMaker(asset, picks);
    case 'picture':
    case 'icon':
    case 'music':
      return null;
    default:
      return gearMaker(asset, picks);
  }
}
