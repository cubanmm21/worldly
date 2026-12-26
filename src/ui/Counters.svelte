<!--
  What the story counts in this chapter, as marks at the edge of the screen,
  such as the eight of the pace. A mark lights up as it is made.

  Depends on: core/keepsakes.ts, game.svelte.ts (the session).
-->
<script lang="ts">
  import { countersShown } from '../core/keepsakes';
  import type { GameSession } from './game.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  const counters = $derived(session.game ? countersShown(session.game, session.content) : []);
</script>

{#if counters.length > 0}
  <div class="counters">
    {#each counters as { id, name, count, most } (id)}
      <div class="counter" role="img" aria-label="{name}: {count} of {most}">
        <span class="name">{name}</span>
        <span class="marks">
          {#each { length: most }, i (i)}<i class:made={i < count}></i>{/each}
        </span>
      </div>
      <p class="unseen" aria-live="polite">{name}: {count} of {most}</p>
    {/each}
  </div>
{/if}

<style>
  .counters {
    position: absolute;
    left: 1.25rem;
    top: 50%;
    display: grid;
    gap: 1.25rem;
    pointer-events: none;
    transform: translateY(-50%);
  }

  .counter {
    display: grid;
    gap: 0.4rem;
    justify-items: start;
    padding: 0.5rem 0.7rem 0.6rem;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.55);
    border-radius: 0.3rem;
    text-shadow: 0 1px 3px rgb(16 10 6 / 0.95);
  }

  .name {
    font-size: 0.9rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.06em;
  }

  .marks {
    display: grid;
    gap: 0.4rem;
  }

  /* Cuts in a tally stick. */
  i {
    width: 1.5rem;
    height: 0.32rem;
    background: rgb(30 22 16 / 0.55);
    border: 1px solid rgb(244 230 191 / 0.45);
    transform: skewY(-9deg);
  }

  i.made {
    background: #d9763f;
    border-color: #f4e6bf;
    animation: cut 1.6s ease-out;
  }

  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }

  @keyframes cut {
    from {
      background: #fff1c4;
      transform: skewY(-9deg) scaleX(1.7);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    i.made {
      animation: none;
    }
  }
</style>
