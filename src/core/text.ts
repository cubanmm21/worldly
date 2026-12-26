/**
 * Story text: filling in placeholders such as `{place}`. Those about a person
 * are about whoever leads the conversation. The list of
 * placeholders is in docs/design/narrative.md.
 *
 * Depends on: character.ts (lookup), party.ts, world.ts; state.ts and
 * content.ts (types).
 */
import { lookup } from './character';
import type { GameContent } from './content';
import { playerOf, speakerOf } from './party';
import type { GameState } from './state';
import { countryOf, realm, regionOf, settlementById } from './world';

/** What each placeholder is replaced with. */
const PLACEHOLDERS: Readonly<Record<string, (state: GameState, content: GameContent) => string>> = {
  name: (state) => speakerOf(state).givenName,
  hero: (state) => playerOf(state).givenName,
  place: (state) => here(state).name,
  region: (state) => regionOf(state.world, here(state)).name,
  country: (state) => countryOf(state.world, here(state)).name,
  people: (state, content) =>
    lookup(content.cultures, countryOf(state.world, here(state)).cultureId, 'culture').people,
  realm: (state) => realm(state.world).name,
  ruler: (state) => realm(state.world).ruler,
  errand: (state, content) => fillText(pastOf(state, content).errand, state, content),
  seal: (state, content) => fillText(pastOf(state, content).seal, state, content),
};

/** Matches `{word}`. */
const PLACEHOLDER_PATTERN = /\{([^{}]*)\}/g;

/** The placeholders in a text that do not exist, for checking scene files. */
export function unknownPlaceholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_PATTERN)]
    .map((match) => match[1] ?? '')
    .filter((name) => !Object.hasOwn(PLACEHOLDERS, name));
}

/** Fills in every placeholder in a text. Unknown ones are left as they are. */
export function fillText(text: string, state: GameState, content: GameContent): string {
  return text.replace(PLACEHOLDER_PATTERN, (whole, name: string) =>
    Object.hasOwn(PLACEHOLDERS, name) ? (PLACEHOLDERS[name]?.(state, content) ?? whole) : whole,
  );
}

/** The life the speaker led before. */
function pastOf(state: GameState, content: GameContent) {
  return lookup(content.backgrounds, speakerOf(state).backgroundId, 'background');
}

/** The current settlement, or the one last left. */
function here(state: GameState) {
  return settlementById(state.world, state.placeId);
}
