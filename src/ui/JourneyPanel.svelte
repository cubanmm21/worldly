<!--
  A journey that has come to a halt: night fell, or something held the party
  up. Offers to go on, camp, or turn back.

  Depends on: game.svelte.ts (the session), core (time, world).
-->
<script lang="ts">
  import { clockAt } from '../core/time';
  import { settlementById } from '../core/world';
  import type { GameSession } from './game.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  const game = $derived(session.game);
  const journey = $derived(session.mode === 'journey' ? game?.journey : null);
</script>

{#if game && journey}
  {@const left = journey.hoursTotal - journey.hoursDone}
  <section class="panel" aria-label="Journey">
    <h1>{journey.sea ? 'At sea' : 'On the road'}</h1>
    <p>
      {settlementById(game.world, journey.to).name} is {left}
      {left === 1 ? 'hour' : 'hours'} away.
    </p>
    <button class="link-button" onclick={() => session.act({ type: 'travel-on' })}>
      {clockAt(game.hour).isNight && !journey.sea ? 'Go on in the dark' : 'Go on'}
    </button>
    {#if !journey.sea}
      <button class="link-button" onclick={() => session.act({ type: 'sleep' })}>
        Camp here (8 hours)
      </button>
      <button class="link-button" onclick={() => session.act({ type: 'turn-back' })}>
        Turn back
      </button>
    {/if}
  </section>
{/if}

<style>
  section {
    position: absolute;
    left: 50%;
    bottom: 2rem;
    display: grid;
    gap: 0.4rem;
    justify-items: start;
    width: min(24rem, calc(100vw - 2rem));
    transform: translateX(-50%);
  }

  h1,
  p {
    margin: 0;
  }

  h1 {
    font-size: 1.3rem;
  }
</style>
