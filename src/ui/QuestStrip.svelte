<!--
  The task at hand, at the edge of the screen: the quest that is followed and
  what to do next. It lights up when that changes. A click opens the journal.

  Depends on: core/quests.ts, game.svelte.ts (the session).
-->
<script lang="ts">
  import { questView } from '../core/quests';
  import type { GameSession } from './game.svelte';

  let {
    session,
    open,
  }: {
    session: GameSession;
    /** Opens the journal. */
    open: () => void;
  } = $props();

  const { game } = $derived(session);
  const quest = $derived(
    game && game.followed !== null ? questView(game, session.content, game.followed) : undefined,
  );
</script>

{#if quest?.task && !session.opening}
  <button class="strip" onclick={open} aria-label="{quest.title}: {quest.task}. Open the journal">
    <span class="title">{quest.title}</span>
    {#key quest.task}<span class="task">{quest.task}</span>{/key}
    {#each quest.optional.filter((t) => !t.done) as { task } (task)}
      <span class="besides">{task}</span>
    {/each}
  </button>
  <!-- Said aloud only when it changes. -->
  <p class="unseen" aria-live="polite">{quest.task}</p>
{/if}

<style>
  .strip {
    position: absolute;
    top: 4.2rem;
    right: 1.25rem;
    display: grid;
    max-width: min(17rem, 45vw);
    padding: 0.25rem 0.75rem 0.35rem;
    text-align: right;
    color: #f4e6bf;
    text-shadow:
      0 1px 3px rgb(16 10 6 / 0.95),
      0 0 8px rgb(16 10 6 / 0.6);
    background: rgb(43 33 24 / 0.5);
    border: none;
    border-right: 3px solid var(--ochre);
    cursor: pointer;
  }

  .title {
    font-size: 0.9rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.06em;
    opacity: 0.85;
  }

  .task {
    font-size: 1.05rem;
    line-height: 1.3;
    text-wrap: balance;
    animation: light 2.6s ease-out;
  }

  .besides {
    font-size: 0.9rem;
    font-style: italic;
    opacity: 0.85;
  }

  .strip:hover .task {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }

  @keyframes light {
    from {
      color: #ffd873;
      transform: translateX(0.6rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .task {
      animation: none;
    }
  }
</style>
