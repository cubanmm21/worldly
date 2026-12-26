/**
 * The table of building styles, by culture ID. To add a style, write a file
 * that exports a `Style` and list it here.
 *
 * Depends on: the style files beside it.
 */
import type { Style } from '../style';
import { aldermark } from './aldermark';
import { kaihara } from './kaihara';
import { oruun } from './oruun';
import { qasiri } from './qasiri';
import { skerrin } from './skerrin';
import { valdoro } from './valdoro';

const STYLES: Readonly<Record<string, Style>> = {
  aldermark,
  skerrin,
  kaihara,
  valdoro,
  qasiri,
  oruun,
};

/** How a culture builds. Cultures without a style of their own build like Aldermark. */
export function styleOf(cultureId: string): Style {
  return STYLES[cultureId] ?? aldermark;
}
