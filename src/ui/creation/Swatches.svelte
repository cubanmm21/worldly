<!--
  A row of colours of which one is chosen. The colours are drawn as SVG, since
  the security policy allows no style attributes.

  Depends on: nothing.
-->
<script lang="ts">
  let {
    label,
    colours,
    value,
    choose,
  }: {
    label: string;
    colours: readonly string[];
    value: string;
    choose: (colour: string) => void;
  } = $props();
</script>

<div class="row">
  <span>{label}</span>
  <div role="group" aria-label={label}>
    {#each colours as colour, i (colour)}
      <button
        aria-label="{label} {i + 1}"
        aria-pressed={colour === value}
        onclick={() => {
          choose(colour);
        }}
      >
        <svg viewBox="0 0 10 10"><rect width="10" height="10" fill={colour} /></svg>
      </button>
    {/each}
  </div>
</div>

<style>
  .row {
    display: grid;
    grid-template-columns: 6.2rem 1fr;
    align-items: center;
    padding: 0.22rem 0;
  }

  .row > div {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  button {
    width: 1.75rem;
    height: 1.75rem;
    padding: 2px;
    background: none;
    border: 1px solid var(--line);
    border-radius: 2px;
    cursor: pointer;
  }

  button[aria-pressed='true'] {
    border-color: var(--cream);
    box-shadow: 0 0 0 1px var(--cream);
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
