<!--
  Step 2: the hero's race. Everyone the lineage offers stands side by side;
  the chosen one steps forward.

  Depends on: draft.svelte.ts, core/character.ts (names),
  core/remarks.ts.
-->
<script lang="ts">
  import { ATTRIBUTE_INFO, ATTRIBUTES, SKILL_INFO, SKILLS } from '../../core/character';
  import { greetingTo } from '../../core/remarks';
  import type { Draft } from './draft.svelte';

  let { draft }: { draft: Draft } = $props();

  /** The usual height a figure of 100 has, in centimetres. */
  const USUAL = 1.75;
  const race = $derived(draft.race);
  const gifts = $derived([
    ...ATTRIBUTES.filter((a) => race.attributes[a]).map(
      (a) => `${ATTRIBUTE_INFO[a].name} +${race.attributes[a]}`,
    ),
    ...SKILLS.filter((s) => race.skills[s]).map((s) => `${SKILL_INFO[s].name} +${race.skills[s]}`),
    ...(race.extraPoints > 0 ? [`${race.extraPoints} more attribute points to spend`] : []),
  ]);
  const said = $derived(greetingTo(draft.content, 'race', race.id));
</script>

<section class="words">
  <p class="lead">Among the {draft.culture.people}, you are</p>
  <h1>{race.name}</h1>
  <div class="options" role="group" aria-label="Race">
    {#each draft.races as option (option.id)}
      <button
        class="option"
        aria-pressed={option.id === race.id}
        onclick={() => {
          draft.setRace(option.id);
        }}
      >
        {option.name}
      </button>
    {/each}
  </div>
  <p>{race.description}</p>
  <p class="dim">
    {race.cultureId
      ? `They came from ${draft.culture.name}, and nowhere else.`
      : 'Found in every land.'}
    From {Math.round(race.looks.height[0] * USUAL)} to {Math.round(race.looks.height[1] * USUAL)} cm tall.
  </p>
  <h2>Born with</h2>
  <p>{gifts.join(' · ')}</p>
  {#if said}
    <h2>What you will hear</h2>
    <p class="dim"><em>“{said}”</em></p>
  {/if}
</section>
