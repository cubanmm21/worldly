<!--
  The end of the Prologue: its name over a darkened world, and the choice to
  walk on or to close the book.

  Depends on: core (party, time), game.svelte.ts (the session).
-->
<script lang="ts">
  import { partyMembers } from '../core/party';
  import { clockAt } from '../core/time';
  import type { GameSession } from './game.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  const game = $derived(session.mode === 'ending' ? session.game : undefined);
  const days = $derived(clockAt(game?.hour ?? 0).day);
  const names = $derived(game ? partyMembers(game).map((m) => m.givenName) : []);
</script>

{#if game}
  <div class="end" role="alertdialog" aria-labelledby="ending-name">
    <p>Here ends</p>
    <h1 id="ending-name">The Prologue</h1>
    <p>{names.join(', ')}. {days === 1 ? 'One day' : `${days} days`}.</p>
    <div class="ways">
      <button onclick={() => session.act({ type: 'walk-on' })}>Walk on</button>
      <button onclick={() => void session.returnToTitle()}>Close the book</button>
    </div>
  </div>
{/if}

<style>
  .end {
    z-index: 1;
    position: absolute;
    inset: 0;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 0.5rem;
    color: #f4e6bf;
    text-align: center;
    background: rgb(13 10 8 / 0.82);
    animation: lift 7s ease-in;
  }

  .end > * {
    animation: appear 3.5s 0.8s ease-out backwards;
  }

  h1 {
    margin: 0;
    font-size: clamp(2.4rem, 8vw, 5rem);
    font-weight: normal;
    font-variant-caps: small-caps;
    letter-spacing: 0.1em;
    color: #fbf1d3;
  }

  p {
    margin: 0;
    font-size: 1.15rem;
    font-style: italic;
  }

  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    justify-content: center;
    margin-top: 2rem;
  }

  button {
    padding: 0.4rem 1.2rem;
    font-size: 1.05rem;
    color: #f4e6bf;
    background: none;
    border: 1px solid rgb(244 230 191 / 0.5);
    border-radius: 0.3rem;
    cursor: pointer;
  }

  button:hover,
  button:focus-visible {
    background: var(--rust);
  }

  /* Black at once, so that the way back from the last picture is not seen; then the world shows through. */
  @keyframes lift {
    from {
      background: rgb(13 10 8);
    }
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .end,
    .end > * {
      animation: none;
    }
  }
</style>
