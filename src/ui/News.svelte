<!--
  News: short lines about what just happened ("You reach Norvik."), which
  fade in at the side and leave by themselves. Dialogue shows its own.

  Depends on: game.svelte.ts (the session).
-->
<script lang="ts">
  import type { GameSession } from './game.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  /** How long a line stays, in milliseconds, and how much longer for each letter of it. */
  const STAY = 4500;
  const STAY_PER_LETTER = 45;
  /** The most lines at once. */
  const MOST = 5;

  let lines = $state<{ id: number; text: string }[]>([]);
  let nextId = 0;
  let last: unknown;

  $effect(() => {
    const { game } = session;
    if (
      !game ||
      game.scene ||
      session.opening ||
      game.notices === last ||
      game.notices.length === 0
    )
      return;
    last = game.notices;
    const fresh = game.notices.map((text) => ({ id: nextId++, text }));
    lines = [...lines, ...fresh].slice(-MOST);
    for (const { id, text } of fresh) {
      setTimeout(
        () => (lines = lines.filter((l) => l.id !== id)),
        STAY + text.length * STAY_PER_LETTER,
      );
    }
  });
</script>

<!-- Whoever is talking should not be hidden behind it. -->
<div
  class="news"
  class:aside={session.mode === 'scene' || session.mode === 'film'}
  aria-live="polite"
>
  {#each lines as { id, text } (id)}
    <p>{text}</p>
  {/each}
</div>

<style>
  .news {
    position: absolute;
    left: 1.25rem;
    top: 5rem;
    display: grid;
    gap: 0.35rem;
    justify-items: start;
    pointer-events: none;
  }

  .news {
    transition: opacity 0.3s;
  }

  .aside {
    opacity: 0;
  }

  p {
    max-width: 24rem;
    margin: 0;
    padding: 0.3rem 0.8rem;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.72);
    border-left: 3px solid var(--ochre);
    border-radius: 0 0.25rem 0.25rem 0;
    animation: arrive 0.4s ease-out;
  }

  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateX(-1rem);
    }
  }
</style>
