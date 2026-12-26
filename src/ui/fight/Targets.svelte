<!--
  A list of everything one could point at (choices.ts), so that a fight can be
  played without a mouse. Moving through it turns the view to whoever is meant.

  Depends on: choices.ts (types).
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Choice } from './choices';

  let {
    title,
    choices,
    choose,
    lookAt,
    close,
  }: {
    title: string;
    choices: readonly Choice[];
    choose: (choice: Choice) => void;
    lookAt: (fighterId: string) => void;
    close: () => void;
  } = $props();

  let box = $state<HTMLElement | undefined>();

  // The first that can be done, whenever the list is about something else.
  $effect(() => {
    void title;
    void tick().then(() => {
      (
        box?.querySelector<HTMLElement>('li button:not([aria-disabled="true"])') ??
        box?.querySelector<HTMLElement>('button')
      )?.focus();
    });
  });

  /** The arrow keys go through the list; the page must not scroll or walk with them. */
  function onkeydown(event: KeyboardEvent): void {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step === undefined || !box) return;
    event.preventDefault();
    event.stopPropagation();
    const buttons = [...box.querySelectorAll<HTMLElement>('li button')];
    const at = buttons.findIndex((b) => b === document.activeElement);
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  }
</script>

<!-- Only helps the buttons inside. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section bind:this={box} aria-label={title} {onkeydown}>
  <header>
    <p class="title">{title}</p>
    <button class="close" onclick={close}>Close <kbd>Esc</kbd></button>
  </header>
  <ul role="list">
    {#each choices as choice (choice.id)}
      <li>
        <button
          aria-disabled={choice.action === undefined}
          onclick={() => choose(choice)}
          onfocus={() => {
            if (choice.fighterId !== undefined) lookAt(choice.fighterId);
          }}
        >
          <span>{choice.title}</span> <small>{choice.detail}</small>
        </button>
      </li>
    {:else}
      <li class="none">There is nobody and nowhere to choose.</li>
    {/each}
  </ul>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    width: min(23rem, 100%);
    max-height: min(19rem, 45vh);
    padding: 0.5rem 0.6rem;
    color: var(--ink);
    background: var(--parchment);
    border: 1px solid var(--leather);
    border-radius: 0.25rem;
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.45);
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 0 0.4rem 0.25rem;
    border-bottom: 1px solid #a8926a;
  }

  .title {
    margin: 0;
    font-size: 1rem;
    color: var(--rust);
  }

  ul {
    margin: 0.25rem 0 0;
    padding: 0;
    overflow-y: auto;
    scrollbar-color: var(--leather) transparent;
    scrollbar-width: thin;
    list-style: none;
  }

  li button {
    display: flex;
    gap: 0.75rem;
    justify-content: space-between;
    width: 100%;
    padding: 0.2rem 0.4rem;
    line-height: 1.3;
    text-align: left;
    background: none;
    border: none;
    border-radius: 0.2rem;
    cursor: pointer;
  }

  li button span {
    white-space: nowrap;
  }

  li button small {
    text-align: right;
  }

  li button[aria-disabled='true'] {
    font-style: italic;
    color: #5c4c39;
    cursor: not-allowed;
  }

  li button:not([aria-disabled='true']):is(:hover, :focus-visible) {
    color: #f8edcd;
    background: var(--rust);
  }

  li button:focus-visible {
    outline-offset: -2px;
  }

  .none {
    padding: 0.2rem 0.4rem;
    font-style: italic;
  }

  .close {
    padding: 0;
    font-size: 0.85rem;
    background: none;
    border: none;
    cursor: pointer;
  }

  kbd {
    font: inherit;
    font-size: 0.75rem;
  }
</style>
