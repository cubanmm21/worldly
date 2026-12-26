/**
 * Everything that stands in the wild land and in no settlement, for the table
 * of fixtures.ts.
 *
 * Depends on: wayside.ts, wood.ts.
 */
import { WAYSIDE } from './wayside';
import { WOOD_THINGS } from './wood';

/** The things of the wild land, by kind. */
export const WILD = { ...WAYSIDE, ...WOOD_THINGS };
