<!--
  Character creation, on two pages: where you come from on the left, who you
  are on the right. "Leave it to fate" fills everything in at random. The rules
  live in core (character.ts); this form asks core what is allowed.

  Depends on: game.svelte.ts (the session), ChoiceList, seed.ts, and core
  (character.ts, culture.ts, dice.ts, state.ts).
-->
<script lang="ts">
  import {
    ATTRIBUTE_INFO,
    ATTRIBUTES,
    BASE_ATTRIBUTE,
    CREATION_POINTS,
    createCharacter,
    MAX_CREATION_ATTRIBUTE,
    maxHealth,
    problemWithChoices,
    randomPoints,
    randomTraits,
    SKILL_INFO,
    SKILLS,
    startingClasses,
    TRAIT_COUNT,
    type Attribute,
  } from '../core/character';
  import { personName } from '../core/culture';
  import { Dice } from '../core/dice';
  import { seedRng } from '../core/rng';
  import { MAX_NAME_LENGTH, MAX_SEED_LENGTH } from '../core/state';
  import ChoiceList from './ChoiceList.svelte';
  import type { GameSession } from './game.svelte';
  import { randomSeed } from './seed';

  /** The game session. */
  let { session }: { session: GameSession } = $props();
  const content = $derived(session.content);

  let name = $state('');
  let seed = $state('');
  let cultureId = $state('');
  let classId = $state('');
  let backgroundId = $state('');
  let traits = $state<string[]>([]);
  let points = $state<Record<Attribute, number>>({
    might: 0,
    grace: 0,
    grit: 0,
    wits: 0,
    will: 0,
    charm: 0,
  });
  let starting = $state(false);

  /** Dice for suggestions only. The game itself uses the world seed. */
  const dice = new Dice(seedRng(randomSeed()));
  leaveToFate();

  const cultures = $derived(Object.values(content.cultures));
  const culture = $derived(content.cultures[cultureId]);
  const classes = $derived(
    startingClasses(content, cultureId).map((c) => ({
      ...c,
      note: c.cultureId === undefined ? undefined : `of ${culture?.name}`,
    })),
  );
  const choices = $derived({
    id: 'preview',
    name: name.trim() || 'Nameless',
    cultureId,
    classId,
    backgroundId,
    traits,
    points,
  });
  const pointsLeft = $derived(CREATION_POINTS - ATTRIBUTES.reduce((sum, a) => sum + points[a], 0));
  /** What stops the character from setting out, if anything. */
  const problem = $derived(problemWithChoices(content, choices));
  /** The finished character, once every choice is made. */
  const preview = $derived(problem === undefined ? createCharacter(content, choices) : undefined);

  // A regional class cannot follow the player to another homeland.
  $effect(() => {
    if (!classes.some((c) => c.id === classId)) classId = classes[0]?.id ?? '';
  });

  /** Fills in every choice at random. */
  function leaveToFate(): void {
    cultureId = dice.pick(Object.values(session.content.cultures)).id;
    // Regional classes are the interesting ones, so fate favours them.
    const chosen = dice.weighted(startingClasses(session.content, cultureId), (c) =>
      c.cultureId === undefined ? 1 : 4,
    );
    classId = chosen.id;
    backgroundId = dice.pick(Object.values(session.content.backgrounds)).id;
    traits = randomTraits(dice, session.content);
    points = randomPoints(dice, chosen.mainAttribute);
    suggestName();
  }

  /** Suggests a name from the chosen homeland. */
  function suggestName(): void {
    const from = session.content.cultures[cultureId];
    if (from) name = personName(dice, from);
  }

  /** Takes a trait up or puts it down. A third trait pushes out the first. */
  function toggleTrait(id: string): void {
    traits = traits.includes(id)
      ? traits.filter((t) => t !== id)
      : [...traits.slice(traits.length >= TRAIT_COUNT ? 1 : 0), id];
  }

  /** Starts the game; the session switches to the story when it succeeds. */
  async function begin(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    starting = true;
    // $state.snapshot: core must get plain objects, not Svelte's proxies.
    const { cultureId, classId, backgroundId, traits, points } = $state.snapshot(choices);
    const character = { name, cultureId, classId, backgroundId, traits, points };
    await session.startNewGame(character, seed);
    starting = false;
  }
</script>

<form class="book spread" onsubmit={begin}>
  <section class="page">
    <h1>A new traveller</h1>
    <p class="intro">
      Choose who wakes at the crossroads, or
      <button class="link-button" type="button" onclick={leaveToFate}>leave it to fate</button>.
    </p>

    <label class="field">
      <span>Name</span>
      <input
        bind:value={name}
        required
        maxlength={MAX_NAME_LENGTH}
        autocomplete="off"
        spellcheck="false"
      />
    </label>
    <button class="link-button suggest" type="button" onclick={suggestName}>
      Suggest a name from {culture?.name}
    </button>

    <ChoiceList legend="Homeland" options={cultures} bind:value={cultureId} />
    <ChoiceList legend="Class" options={classes} bind:value={classId} />
    <ChoiceList
      legend="Before the road"
      options={Object.values(content.backgrounds)}
      bind:value={backgroundId}
    />
  </section>

  <section class="page">
    <fieldset>
      <legend>Two words for you</legend>
      <div class="traits">
        {#each Object.values(content.traits) as trait (trait.id)}
          {@const chosen = traits.includes(trait.id)}
          <button
            type="button"
            class="trait"
            class:chosen
            aria-pressed={chosen}
            title={trait.description}
            onclick={() => toggleTrait(trait.id)}
          >
            {trait.name}
          </button>
        {/each}
      </div>
      <p class="quiet">
        {traits.map((id) => content.traits[id]?.description).join(' ')}
      </p>
    </fieldset>

    <fieldset>
      <legend>Attributes <span class="left">{pointsLeft} to spend</span></legend>
      <ul class="rows">
        {#each ATTRIBUTES as attribute (attribute)}
          {@const info = ATTRIBUTE_INFO[attribute]}
          <li>
            <span class="attribute">
              <strong>{info.name}</strong>
              <small>{info.about}</small>
            </span>
            <span class="stepper">
              <button
                type="button"
                aria-label="Lower {info.name}"
                disabled={points[attribute] === 0}
                onclick={() => (points[attribute] -= 1)}
              >
                −
              </button>
              <output>{BASE_ATTRIBUTE + points[attribute]}</output>
              <button
                type="button"
                aria-label="Raise {info.name}"
                disabled={pointsLeft === 0 ||
                  BASE_ATTRIBUTE + points[attribute] >= MAX_CREATION_ATTRIBUTE}
                onclick={() => (points[attribute] += 1)}
              >
                +
              </button>
            </span>
          </li>
        {/each}
      </ul>
    </fieldset>

    <h2>You will set out with</h2>
    {#if preview}
      <p class="summary">
        {maxHealth(preview)} health,
        {content.backgrounds[backgroundId]?.silver} silver,
        {SKILLS.filter((s) => preview.skills[s].rank > 0)
          .map((s) => `${SKILL_INFO[s].name} ${preview.skills[s].rank}`)
          .join(', ')}, and +1 {ATTRIBUTE_INFO[content.classes[classId]?.mainAttribute ?? 'might']
          .name} from your class.
      </p>
    {:else}
      <p class="summary" role="status">{problem}</p>
    {/if}

    <label class="field">
      <span>World seed <em>(optional)</em></span>
      <input
        bind:value={seed}
        maxlength={MAX_SEED_LENGTH}
        autocomplete="off"
        spellcheck="false"
        placeholder="Leave blank for a random world"
        aria-describedby="seed-help"
      />
    </label>
    <p id="seed-help" class="help">The same seed always makes the same world.</p>

    {#if session.problem}
      <p class="problem" role="alert">{session.problem}</p>
    {/if}
    <p class="buttons">
      <button class="link-button begin" type="submit" disabled={starting || problem !== undefined}>
        Set out
      </button>
      <button class="link-button" type="button" onclick={() => void session.returnToTitle()}>
        Back
      </button>
    </p>
  </section>
</form>

<style>
  .intro {
    margin-top: 0;
  }

  .field {
    display: block;
  }

  .field span {
    display: block;
  }

  .field input {
    box-sizing: border-box;
    width: 100%;
    padding: 0.35rem 0.5rem;
    font-size: 1.15rem;
    background: rgb(255 255 255 / 0.25);
    border: none;
    border-bottom: 1px solid var(--ink);
  }

  .field input::placeholder {
    color: var(--ink);
    opacity: 0.65;
    font-style: italic;
  }

  .suggest {
    margin: 0.35rem 0 1.25rem;
    font-size: 0.95rem;
  }

  fieldset {
    min-width: 0;
    margin: 0 0 1.25rem;
    padding: 0;
    border: none;
  }

  legend {
    display: flex;
    justify-content: space-between;
    width: 100%;
    padding: 0;
    margin-bottom: 0.4rem;
    font-size: 1.05rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.06em;
    border-bottom: 1px solid var(--edge);
  }

  .left {
    font-variant-caps: normal;
    letter-spacing: 0;
    font-style: italic;
  }

  .traits {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .trait {
    padding: 0.1rem 0.6rem;
    background: none;
    border: 1px solid var(--edge);
    border-radius: 1rem 0.8rem 1.1rem 0.7rem;
    cursor: pointer;
  }

  .trait:hover {
    border-color: var(--rust);
    color: var(--rust);
  }

  .trait.chosen {
    background: var(--leather);
    border-color: var(--leather);
    color: var(--parchment);
  }

  fieldset p {
    min-height: 1.6em;
    margin: 0.4rem 0 0;
  }

  .attribute {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.6rem;
    flex: 1 1 12rem;
  }

  .attribute strong {
    min-width: 3.5rem;
  }

  .stepper {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .stepper button {
    width: 1.75rem;
    height: 1.75rem;
    line-height: 1;
    background: none;
    border: 1px solid var(--ink);
    border-radius: 50%;
    cursor: pointer;
  }

  .stepper button:hover:not(:disabled) {
    color: var(--parchment);
    background: var(--rust);
  }

  .stepper button:disabled {
    opacity: 0.3;
    cursor: default;
  }

  .stepper output {
    min-width: 1.25rem;
    text-align: center;
    font-size: 1.2rem;
  }

  .summary {
    min-height: 3.2em;
    margin: 0 0 1rem;
  }

  .help {
    margin: 0.25rem 0 0;
    font-style: italic;
    font-size: 0.95rem;
  }

  .buttons {
    display: flex;
    align-items: baseline;
    gap: 1.5rem;
    margin-bottom: 0;
  }

  .begin {
    font-size: 1.5rem;
  }
</style>
