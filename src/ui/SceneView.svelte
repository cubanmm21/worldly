<!--
  The story page: the scene title, the passage text, and its choices as a
  numbered list. Choosing goes through the session, which asks core what
  happens and autosaves. After a choice, focus moves to the new text so
  keyboard and screen reader users start reading from the top.

  Depends on: game.svelte.ts (the session) and content/assets.ts (the
  divider ornament).
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { assetUrl } from '../content/assets';
  import type { GameSession } from './game.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  /** The passage text, focused after each choice. */
  let text = $state<HTMLElement | undefined>(undefined);

  /** Paragraphs of the current passage (separated by blank lines in the scene file). */
  const paragraphs = $derived(session.passage?.text.split(/\n\s*\n/) ?? []);

  /** Makes a choice, then moves focus to the new passage. */
  async function choose(choiceId: string): Promise<void> {
    session.choose(choiceId);
    await tick();
    text?.focus();
  }
</script>

<header>
  <p class="where">
    <span>{session.game?.characterName}</span>
    <span>Turn {session.game?.turn}</span>
  </p>
  <h1>{session.scene?.title}</h1>
</header>

{#if session.problem}
  <p class="problem" role="alert">{session.problem}</p>
{/if}

<div class="text" tabindex="-1" bind:this={text}>
  {#each paragraphs as paragraph, i (i)}
    <p>{paragraph}</p>
  {/each}
</div>

<img class="divider" src={assetUrl('ui.divider')} alt="" />

{#if session.passage}
  <ol class="choices">
    {#each session.passage.choices as choice (choice.id)}
      <li>
        <button class="link-button" onclick={() => void choose(choice.id)}>{choice.text}</button>
      </li>
    {/each}
  </ol>
{/if}

<footer>
  <button class="link-button" onclick={() => void session.returnToTitle()}>
    Close the book (saved)
  </button>
</footer>

<style>
  .where {
    display: flex;
    justify-content: space-between;
    margin: 0;
    font-style: italic;
  }

  h1 {
    margin: 0.25rem 0 1rem;
    font-size: 1.75rem;
    font-weight: normal;
  }

  .text {
    max-width: 65ch;
    font-size: 1.125rem;
  }

  .text:focus {
    outline: none;
  }

  .divider {
    display: block;
    width: 10rem;
    margin: 1.5rem auto;
  }

  .choices {
    margin: 0;
    padding-left: 1.5rem;
    font-size: 1.125rem;
  }

  .choices li {
    margin-bottom: 0.4rem;
  }

  footer {
    margin-top: 2rem;
    padding-top: 0.5rem;
    border-top: 1px solid #cdb98c;
    font-size: 0.9rem;
  }
</style>
