/**
 * The hero being made: every choice so far, and the random ones that fill in
 * the rest. What is allowed is decided by core (character.ts), not here.
 *
 * Depends on: Svelte 5 runes; core (appearance, character, culture, race,
 * dice, content); seed.ts.
 */
import { randomAppearance, type Appearance } from '../../core/appearance';
import {
  ATTRIBUTES,
  BASE_ATTRIBUTE,
  creationPoints,
  firstClass,
  MAX_CREATION_ATTRIBUTE,
  problemWithChoices,
  randomPoints,
  randomTraits,
  recommendedClass,
  starterClasses,
  strengthsOf,
  TRAIT_COUNT,
  type Attribute,
  type CharacterChoices,
} from '../../core/character';
import type { GameContent } from '../../core/content';
import type { Culture } from '../../core/culture';
import { Dice } from '../../core/dice';
import { racesOf, type Race } from '../../core/race';
import { TEMPLATE_SEED } from '../../core/handwork';
import { seedRng } from '../../core/rng';
import { randomSeed } from '../seed';

const NO_POINTS: Readonly<Record<Attribute, number>> = {
  might: 0,
  grace: 0,
  grit: 0,
  wits: 0,
  will: 0,
  charm: 0,
};

/** A hero in the making. */
export class Draft {
  readonly content: GameContent;
  /** Dice for suggestions only. The game itself uses the world seed. */
  readonly #dice = new Dice(seedRng(randomSeed()));
  /** One look for each homeland and race, so that going back shows the same person. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a memory, not something shown
  readonly #looks = new Map<string, Appearance>();

  /** The world that is shown, and then played. Chosen for the player, once for each campaign. */
  readonly seed = TEMPLATE_SEED;
  cultureId = $state('');
  raceId = $state('human');
  appearance = $state.raw<Appearance>() as Appearance;
  backgroundId = $state<string>();
  points = $state<Record<Attribute, number>>({ ...NO_POINTS });
  traits = $state<string[]>([]);
  givenName = $state('');
  familyName = $state('');

  constructor(content: GameContent) {
    this.content = content;
    this.setCulture(this.#dice.pick(Object.values(content.cultures)).id);
  }

  readonly culture = $derived.by(() => this.content.cultures[this.cultureId] as Culture);
  readonly race = $derived.by(() => this.content.races[this.raceId] as Race);
  readonly races = $derived.by(() => racesOf(this.content.races, this.cultureId));
  readonly wanderer = $derived.by(() => firstClass(this.content));
  /** Points not spent yet. */
  readonly pointsLeft = $derived.by(
    () => creationPoints(this.race) - ATTRIBUTES.reduce((sum, a) => sum + this.points[a], 0),
  );
  /** The first calling that suits the hero, once one stands out. */
  readonly recommended = $derived.by(() =>
    recommendedClass(this.content, strengthsOf(this.race, this.points)),
  );
  /** Every choice, as core wants it. */
  readonly choices = $derived.by((): Omit<CharacterChoices, 'id'> => ({
    givenName: this.givenName,
    familyName: this.familyName,
    cultureId: this.cultureId,
    raceId: this.raceId,
    classId: this.wanderer.id,
    backgroundId: this.backgroundId ?? '',
    appearance: this.appearance,
    traits: [...this.traits],
    points: { ...this.points },
  }));
  /** What stops the hero from setting out, if anything. */
  readonly problem = $derived.by(() =>
    this.backgroundId === undefined
      ? 'Choose a background.'
      : problemWithChoices(this.content, { ...this.choices, id: 'preview' }),
  );

  /** What someone of the chosen homeland and a race looks like until it is changed. */
  looksOf(race: Race): Appearance {
    const key = `${this.cultureId}:${race.id}`;
    let looks = this.#looks.get(key);
    if (!looks) {
      looks = randomAppearance(this.#dice, this.cultureId, race.looks);
      this.#looks.set(key, looks);
    }
    return looks;
  }

  /** Moves the hero's birthplace. */
  setCulture(id: string): void {
    if (id === this.cultureId) return;
    this.cultureId = id;
    const races = racesOf(this.content.races, id);
    const same = races.find((r) => r.id === this.raceId) ?? races[0];
    if (same) this.setRace(same.id);
    this.givenName = '';
    this.familyName = '';
  }

  setRace(id: string): void {
    this.raceId = id;
    const race = this.content.races[id];
    if (!race) return;
    this.appearance = this.looksOf(race);
    if (this.pointsLeft < 0) this.points = { ...NO_POINTS };
  }

  /** Changes some of the hero's looks. */
  look(change: Partial<Appearance>): void {
    this.appearance = { ...this.appearance, ...change };
    this.#looks.set(`${this.cultureId}:${this.raceId}`, this.appearance);
  }

  /** Other looks, of the same homeland and race. */
  randomLooks(): void {
    this.look(randomAppearance(this.#dice, this.cultureId, this.race.looks));
  }

  /** Whether an attribute can take a point (1) or give one back (-1). */
  canSpend(attribute: Attribute, by: 1 | -1): boolean {
    const points = this.points[attribute] + by;
    return (
      points >= 0 && BASE_ATTRIBUTE + points <= MAX_CREATION_ATTRIBUTE && this.pointsLeft >= by
    );
  }

  spend(attribute: Attribute, by: 1 | -1): void {
    if (this.canSpend(attribute, by)) this.points[attribute] += by;
  }

  /** Takes a word up or puts it down. Its opposite goes, and a third pushes out the first. */
  toggleTrait(id: string): void {
    if (this.traits.includes(id)) {
      this.traits = this.traits.filter((t) => t !== id);
      return;
    }
    const kept = this.traits.filter((t) => this.content.traits[t]?.opposite !== id);
    this.traits = [...kept.slice(kept.length >= TRAIT_COUNT ? 1 : 0), id];
  }

  /** A name from the homeland. */
  randomName(): void {
    this.givenName = this.#dice.pick(this.culture.givenNames);
    this.familyName = this.#dice.pick(this.culture.familyNames);
  }

  /** Fills in at random whatever has not been chosen yet. */
  leaveToFate(): void {
    this.backgroundId ??= this.#dice.pick(Object.values(this.content.backgrounds)).id;
    if (this.pointsLeft > 0) {
      const calling = this.#dice.pick(starterClasses(this.content));
      this.points = randomPoints(this.#dice, calling.mainAttribute, creationPoints(this.race));
    }
    if (this.traits.length < TRAIT_COUNT) this.traits = randomTraits(this.#dice, this.content);
    if (this.givenName === '' || this.familyName === '') this.randomName();
  }
}
