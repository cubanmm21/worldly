/**
 * Everything of the Rooks' Hollow that stands, hangs, or lies, by kind.
 * fixtures.ts adds it to its table. To add a thing: a maker in one of these
 * files, and its kind in `FIXTURE_KINDS` (core/townPlan.ts).
 *
 * Depends on: the files in this folder.
 */
import { CAMP } from './camp';
import { CAVE } from './cave';
import { TAKEN } from './goods';
import { PLATFORM } from './platform';
import { REST } from './rest';

/** The makers of the Rooks' things. */
export const ROOKS = { ...CAMP, ...TAKEN, ...PLATFORM, ...CAVE, ...REST };
