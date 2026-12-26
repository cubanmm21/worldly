<!--
  Step 7: the hero's name, and the world they will walk in, whose seed is
  kept behind a button.

  Depends on: draft.svelte.ts, core (character.ts, culture.ts, state.ts).
-->
<script lang="ts">
  import { MAX_NAME_PART } from '../../core/character';
  import { fullName } from '../../core/culture';
  import { MAX_SEED_LENGTH } from '../../core/state';
  import type { Draft } from './draft.svelte';

  let { draft }: { draft: Draft } = $props();

  let seedOpen = $state(false);
  const shown = $derived(
    fullName(draft.culture, draft.givenName.trim(), draft.familyName.trim()).trim(),
  );
  const background = $derived(draft.content.backgrounds[draft.backgroundId ?? '']);
</script>

<section class="words">
  <p class="lead">And your name is</p>
  <h1>{shown || '…'}</h1>
  <div class="fields" class:family-first={draft.culture.familyFirst}>
    <label>
      First name
      <input maxlength={MAX_NAME_PART} autocomplete="off" bind:value={draft.givenName} />
    </label>
    <label class="family">
      Family Name
      <input maxlength={MAX_NAME_PART} autocomplete="off" bind:value={draft.familyName} />
    </label>
  </div>
  <div class="options">
    <button
      class="option"
      onclick={() => {
        draft.randomName();
      }}
    >
      Suggest a name
    </button>
  </div>
  {#if draft.culture.familyFirst}
    <p class="dim">In {draft.culture.name} the family is named first.</p>
  {/if}

  <h2>The tale so far</h2>
  <p>
    A {draft.race.name} of {draft.culture.name}, once a {background?.name.toLowerCase()}, now a
    {draft.wanderer.name}. {draft.traits.map((id) => draft.content.traits[id]?.name).join(' and ')},
    or so they say.
  </p>

  <h2>The world</h2>
  {#if seedOpen}
    <label class="seed">
      World seed
      <input maxlength={MAX_SEED_LENGTH} autocomplete="off" bind:value={draft.seed} />
    </label>
    <p class="dim">
      {draft.seed.trim() === draft.shownSeed
        ? 'This is the world you have been looking at. The same seed always makes the same world, so you can share it.'
        : draft.seed.trim() === ''
          ? 'Left empty, a new world is chosen for you.'
          : 'Another world: its coasts, countries, and towns will differ from the ones you have seen here.'}
    </p>
  {:else}
    <div class="options">
      <button class="option" onclick={() => (seedOpen = true)}>Choose the world seed</button>
    </div>
  {/if}
</section>

<style>
  .fields {
    display: flex;
    flex-wrap: wrap;
    gap: 0.8rem;
    margin-bottom: 0.8rem;
  }

  .family-first .family {
    order: -1;
  }

  label {
    flex: 1 1 11rem;
    color: var(--dim);
    font-size: 0.92rem;
  }

  input {
    display: block;
    box-sizing: border-box;
    width: 100%;
    padding: 0.45rem 0.7rem;
    font-size: 1.15rem;
    color: var(--cream);
    background: rgb(20 14 9 / 0.6);
    border: 1px solid var(--line);
    border-radius: 2px;
  }

  .seed {
    display: block;
    flex: none;
    margin-bottom: 0.5rem;
  }
</style>
