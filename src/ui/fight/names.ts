/**
 * What the fighters of a fight are called on screen. Two of a kind get numbers
 * ("Bandit 1", "Bandit 2"), which stay the same until the fight is over, so
 * names in the turn order, in the log, and above heads always mean the same one.
 *
 * Depends on: core/fight (types).
 */
import type { Fight } from '../../core/fight';

/** What one fighter is called. */
export interface Name {
  /** On their own card, e.g. "Bandit 2", or "Ada" for a character. */
  readonly title: string;
  /** Within a sentence, e.g. "bandit 2", or "the wolf" if there is only one. */
  readonly inline: string;
  /** One to three signs for their emblem, e.g. "B2". */
  readonly initials: string;
}

/** The names of everyone in a fight, by their ids. */
export type Names = ReadonlyMap<string, Name>;

/**
 * Names everyone in a fight. Characters go by their first name, if nobody shares
 * it. `kinds` are the kinds of enemies there are, from foes.json.
 */
export function namesOf(
  fight: Pick<Fight, 'fighters'>,
  kinds: Readonly<Record<string, { readonly name: string }>> = {},
): Names {
  const plain = fight.fighters.map((f) => {
    const first = f.name.split(' ')[0] ?? f.name;
    // Someone of the story has a name of their own, not that of their kind. Friends go by
    // the first, as characters do.
    const kind = kinds[f.foeId ?? '']?.name;
    const foe = f.foeId !== null && !f.proper && (kind === undefined || kind === f.name);
    const isFriend = f.foeId === null || (f.proper && f.ally);
    return { id: f.id, foe, name: isFriend ? first : f.name };
  });
  const names = new Map<string, Name>();
  for (const { id, foe, name } of plain) {
    const alike = plain.filter((p) => p.name === name);
    const number = alike.length > 1 ? String(alike.findIndex((p) => p.id === id) + 1) : '';
    const title = number ? `${name} ${number}` : name;
    const initials = foe ? name.split(/[\s-]+/).map((word) => word.charAt(0)) : [name.charAt(0)];
    names.set(id, {
      title,
      inline: !foe ? title : number ? title.toLowerCase() : `the ${name.toLowerCase()}`,
      initials: initials.slice(0, 2).join('').toUpperCase() + number,
    });
  }
  return names;
}

/** What someone is called within a sentence. */
export function inlineName(names: Names, id: string | null): string {
  return (id === null ? undefined : names.get(id)?.inline) ?? 'someone';
}

/** Makes a sentence begin with a capital letter. */
export function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Whose something is: "Ada's", "the wolves'". */
export function possessive(name: string): string {
  return name.endsWith('s') ? `${name}’` : `${name}’s`;
}
