<!--
  What the last action changed, in words: money, health, new ranks.

  Depends on: nothing.
-->
<script lang="ts">
  /** Sentences from the game state (`notices`). */
  let { notices }: { notices: readonly string[] } = $props();
</script>

{#if notices.length > 0}
  <ul aria-live="polite">
    {#each notices as text, i (i)}
      <li>{text}</li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    margin: 1rem 0;
    padding: 0.4rem 0 0.4rem 0.9rem;
    list-style: none;
    border-left: 3px solid var(--ochre);
    font-style: italic;
    font-size: 1rem;
  }
</style>
