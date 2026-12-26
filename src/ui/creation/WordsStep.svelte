<!--
  Step 6: two words that people would use for the hero. Someone from home
  says what they think of the last one chosen.

  Depends on: draft.svelte.ts.
-->
<script lang="ts">
  import { TRAIT_COUNT } from '../../core/character';
  import type { Draft } from './draft.svelte';

  let { draft }: { draft: Draft } = $props();

  const traits = $derived(Object.values(draft.content.traits));
  /** Words in pairs of opposites, then the ones that have none. */
  const pairs = $derived([
    ...traits
      .filter((t) => t.opposite !== undefined && t.id < t.opposite)
      .map((t) => [t, ...traits.filter((o) => o.id === t.opposite)]),
    traits.filter((t) => t.opposite === undefined),
  ]);
  const chosen = $derived(draft.traits.map((id) => draft.content.traits[id]));
  const reaction = $derived(
    Object.values(draft.content.greetings).find(
      (g) => g.trait !== undefined && g.trait === draft.traits.at(-1),
    )?.text,
  );
</script>

<section class="words">
  <p class="lead">Those who know you would say you are</p>
  <h1>
    {chosen.length === 0
      ? 'Two words'
      : chosen.map((t) => t?.name).join(' and ') + (chosen.length < TRAIT_COUNT ? ' and…' : '')}
  </h1>
  <p class="dim">
    People notice. Some will open a door for one of these words, and some will close it. A few
    things can only be said or done by someone who is what you are.
  </p>
  <div class="pairs">
    {#each pairs as pair (pair[0]?.id)}
      <div role="group" aria-label={pair.map((t) => t.name).join(' or ')}>
        {#each pair as trait (trait.id)}
          <button
            class="option"
            aria-pressed={draft.traits.includes(trait.id)}
            title={trait.description}
            onclick={() => {
              draft.toggleTrait(trait.id);
            }}
          >
            {trait.name}
          </button>
        {/each}
      </div>
    {/each}
  </div>
  {#each chosen as trait (trait?.id)}
    <p><strong>{trait?.name}.</strong> {trait?.description}</p>
  {/each}
</section>

{#if reaction}
  {#key reaction}
    <blockquote>{reaction}</blockquote>
  {/key}
{/if}

<style>
  .pairs {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0.35rem;
    margin: 0.3rem 0 1rem;
  }

  .pairs > div {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.35rem;
    max-width: 24rem;
  }

  strong {
    font-weight: normal;
    color: var(--ember);
  }

  /* Said by the neighbour, who stands to the right of the hero. */
  blockquote {
    position: absolute;
    left: 78%;
    top: 14%;
    width: min(17rem, 20vw);
    margin: 0;
    padding: 0.7rem 1rem;
    transform: translateX(-50%);
    color: #2b2118;
    background: #f4e6bf;
    border-radius: 0.3rem;
    box-shadow: 0 0.5rem 1.5rem rgb(0 0 0 / 0.45);
    line-height: 1.4;
    animation: speak 0.35s ease both;
  }

  @keyframes speak {
    from {
      opacity: 0;
      margin-top: 0.6rem;
    }
  }

  @media (max-width: 899px) {
    blockquote {
      position: static;
      width: auto;
      margin: 0 1.25rem 1rem;
      transform: none;
    }
  }
</style>
