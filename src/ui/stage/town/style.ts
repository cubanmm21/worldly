/**
 * What a style of building is: everything `buildTown` asks of a culture. Each
 * culture has a file in styles/, listed in the table in styles/index.ts.
 *
 * Depends on: the types of mason.ts, site.ts, and emblems.ts.
 */
import type { BannerPicture } from './emblems';
import type { Coat } from './mason';
import type { Site } from './site';

/** What grows in fields. */
export type Crop =
  | 'wheat'
  | 'cabbage'
  | 'rice'
  | 'tea'
  | 'vines'
  | 'barley'
  | 'melon'
  | 'beans'
  | 'stubble'
  | 'fallow';

/** How a culture walls its cities. */
export interface WallStyle {
  readonly stone: Coat;
  /** Copings, posts, and corners. */
  readonly trim: Coat;
  /** What stands along the outer edge. */
  readonly crest: 'square' | 'swallow' | 'stepped' | 'stakes' | 'tiled';
  /** How far the wall leans in from bottom to top, in metres. */
  readonly batter: number;
  /** A row of something decorative below the crest. */
  readonly band?: Coat;
  /** Builds the top of a tower, from y up; the tower is `size` wide. */
  readonly towerTop: (site: Site, y: number, size: number) => void;
}

/** How one culture builds. */
export interface Style {
  /** Builds anything but walls and towers: the site says what it is for. */
  readonly build: (site: Site) => void;
  readonly wall: WallStyle;
  readonly banner: { readonly picture: BannerPicture; readonly tint: string };
  /** Pairs of colours for awnings and stalls. */
  readonly cloths: readonly (readonly [string, string])[];
  readonly crops: readonly Crop[];
  /** Beams and posts of fixtures, and the stone of wells and footings. */
  readonly wood: Coat;
  readonly stone: Coat;
  /** The covering of small roofs, such as over the well. */
  readonly roof: Coat;
  /** How lamps in the street look. */
  readonly lamp: 'post' | 'stone' | 'hanging';
}
