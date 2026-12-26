<!--
  Step 1: where the hero was born. The land itself fills the picture, with
  some of its people; a map shows where it lies.

  Depends on: draft.svelte.ts, WorldMap, core/land.ts (type).
-->
<script lang="ts">
  import type { Land } from '../../core/land';
  import type { Draft } from './draft.svelte';
  import WorldMap from './WorldMap.svelte';

  let { draft, land }: { draft: Draft; land: Land | undefined } = $props();

  const cultures = $derived(Object.values(draft.content.cultures));
</script>

<section class="words">
  <p class="lead">You were born in</p>
  <h1>{draft.culture.name}</h1>
  <div class="options" role="group" aria-label="Homeland">
    {#each cultures as culture (culture.id)}
      <button
        class="option"
        aria-pressed={culture.id === draft.cultureId}
        onclick={() => {
          draft.setCulture(culture.id);
        }}
      >
        {culture.name}
      </button>
    {/each}
  </div>
  <p>{draft.culture.description}</p>
  <h2>Its people</h2>
  <p>
    {#each draft.races as race, i (race.id)}{i > 0 ? ', ' : ''}{#if race.cultureId}<em>
          {race.name}
        </em>, who live nowhere else{:else}{race.name}{/if}{/each}. Together they are the
    {draft.culture.people}.
  </p>
  <div class="map">
    {#if land}<WorldMap {land} cultureId={draft.cultureId} label={draft.culture.name} />{/if}
  </div>
</section>

<style>
  .map {
    width: min(21rem, 100%);
    margin-top: 0.6rem;
  }
</style>
