<!--
  Step 4: the life the hero led until now.

  Depends on: draft.svelte.ts, core/character.ts (skill names).
-->
<script lang="ts">
  import { SKILL_INFO, SKILLS } from '../../core/character';
  import type { Draft } from './draft.svelte';

  let { draft }: { draft: Draft } = $props();

  const backgrounds = $derived(Object.values(draft.content.backgrounds));
  const chosen = $derived(draft.content.backgrounds[draft.backgroundId ?? '']);
</script>

<section class="words">
  <p class="lead">In Ashfield, you were</p>
  <h1>{chosen?.name ?? 'Someone else'}</h1>
  <div class="options" role="group" aria-label="Background">
    {#each backgrounds as background (background.id)}
      <button
        class="option"
        aria-pressed={background.id === draft.backgroundId}
        onclick={() => (draft.backgroundId = background.id)}
      >
        {background.name}
      </button>
    {/each}
  </div>
  {#if chosen}
    <p>{chosen.description}</p>
    <h2>It taught you</h2>
    <ul>
      {#each SKILLS.filter((s) => chosen.skills[s]) as skill (skill)}
        <li>
          <strong>{SKILL_INFO[skill].name} +{chosen.skills[skill]}</strong>
          <span class="dim">{SKILL_INFO[skill].about}</span>
        </li>
      {/each}
    </ul>
    <h2>It left you</h2>
    <p>{chosen.silver} silver, and a village where everybody knows you by it.</p>
  {:else}
    <p class="dim">
      The work you did for years. It taught you skills, left you some silver, and will come up in
      conversation.
    </p>
  {/if}
</section>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  strong {
    font-weight: normal;
  }
</style>
