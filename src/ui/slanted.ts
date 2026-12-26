/**
 * Stress in the words of the story. A writer puts *stars* around what is to be
 * said with weight, and the screens show it in slanted letters. The words are
 * cut into pieces here, and each piece is shown as plain text, so nothing in
 * them can ever become part of the page.
 *
 * Depends on: nothing.
 */

/** A piece of a text, all of it slanted or none. */
export interface Piece {
  readonly text: string;
  readonly slanted: boolean;
}

/** Words between two stars, which touch the first and the last of them. A star that stands alone is a star. */
const STRESSED = /\*(?! )([^*\n]+?)(?<! )\*/g;

/** Cuts a text into plain and slanted pieces, without the stars. */
export function piecesOf(text: string): Piece[] {
  const pieces: Piece[] = [];
  let at = 0;
  for (const match of text.matchAll(STRESSED)) {
    if (match.index > at) pieces.push({ text: text.slice(at, match.index), slanted: false });
    pieces.push({ text: match[1] ?? '', slanted: true });
    at = match.index + match[0].length;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), slanted: false });
  return pieces;
}

/** How many letters of the pieces are shown. */
export function lettersIn(pieces: readonly Piece[]): number {
  return pieces.reduce((sum, { text }) => sum + text.length, 0);
}

/** The first so many letters of the pieces, and the rest. */
export function cutAt(pieces: readonly Piece[], letters: number): { said: Piece[]; rest: Piece[] } {
  const [said, rest]: [Piece[], Piece[]] = [[], []];
  let left = Math.max(0, letters);
  for (const { text, slanted } of pieces) {
    const [now, later] = [text.slice(0, left), text.slice(left)];
    if (now) said.push({ text: now, slanted });
    if (later) rest.push({ text: later, slanted });
    left = Math.max(0, left - text.length);
  }
  return { said, rest };
}

/** A text without its stars, for where all letters are alike. */
export function plainWords(text: string): string {
  return text.replace(STRESSED, '$1');
}
