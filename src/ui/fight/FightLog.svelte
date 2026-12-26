<!--
  What has happened, in short sentences: the last one is always shown; the rest
  unfolds. Screen readers hear every new line, folded or not.

  Depends on: nothing. The sentences come from tell.ts.
-->
<script lang="ts">
  /** One sentence. */
  interface Line {
    readonly id: number;
    readonly text: string;
    /** Not worth being the one line shown, such as the number of a round. */
    readonly minor?: boolean;
  }

  let { lines }: { lines: readonly Line[] } = $props();

  /** How many of the last lines a screen reader is told of. */
  const HEARD = 6;

  let open = $state(false);
  let list = $state<HTMLElement | undefined>();
  const last = $derived(lines.filter((line) => !line.minor).at(-1));

  // The newest line stays in view.
  $effect(() => {
    void lines.length;
    if (list) list.scrollTop = list.scrollHeight;
  });
</script>

<div class="unseen" role="log" aria-label="What happens">
  {#each lines.slice(-HEARD) as { id, text } (id)}<p>{text}</p>{/each}
</div>

{#if last}
  <div class="log" class:open>
    {#if open}
      <!-- It scrolls, so the keyboard must reach it. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <ol role="list" tabindex="0" aria-label="What has happened" bind:this={list}>
        {#each lines as { id, text } (id)}<li>{text}</li>{/each}
      </ol>
    {/if}
    <button aria-expanded={open} aria-label="What has happened" onclick={() => (open = !open)}>
      <span class="fold">{open ? '▾' : '▸'}</span>
      {open ? 'Fold away' : last.text}
    </button>
  </div>
{/if}

<style>
  .log {
    min-width: 0;
    max-width: 26rem;
    font-size: 0.9rem;
    line-height: 1.35;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.78);
    border-left: 3px solid var(--ochre);
    border-radius: 0 0.25rem 0.25rem 0;
  }

  .open {
    width: 26rem;
    background: rgb(43 33 24 / 0.9);
  }

  button {
    display: block;
    width: 100%;
    padding: 0.25rem 0.8rem 0.25rem 0.5rem;
    text-align: left;
    background: none;
    border: none;
    cursor: pointer;
  }

  button:hover {
    color: #fff6dc;
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .fold {
    display: inline-block;
    width: 1em;
    color: #e2b56c;
  }

  ol {
    max-height: min(16rem, 38vh);
    margin: 0;
    padding: 0.5rem 0.8rem 0.25rem 1.4rem;
    overflow-y: auto;
    scrollbar-color: var(--ochre) transparent;
    scrollbar-width: thin;
    list-style: none;
    border-bottom: 1px solid rgb(244 230 191 / 0.25);
  }

  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
