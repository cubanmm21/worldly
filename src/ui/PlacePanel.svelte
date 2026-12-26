<!--
  A settlement clicked on the map: what is known of it, and the offer to
  travel there if a road or a ship leads there from here.

  Depends on: game.svelte.ts (the session), core (world, travel, time).
-->
<script lang="ts">
  import { clockAt } from '../core/time';
  import { seaFare } from '../core/travel';
  import { countryOf, exitsFrom, regionOf, settlementById } from '../core/world';
  import type { GameSession } from './game.svelte';

  let { session, placeId, close }: { session: GameSession; placeId: string; close: () => void } =
    $props();

  const game = $derived(session.game);
  const place = $derived(game && settlementById(game.world, placeId));
  const way = $derived(
    game?.inTown ? exitsFrom(game.world, game.placeId).find((e) => e.to.id === placeId) : undefined,
  );
  const fare = $derived(way && game ? seaFare(way.road) * game.party.length : 0);
  const seen = $derived(game?.lastSeen[placeId]);

  function travel(): void {
    session.act({ type: 'set-out', to: placeId });
    close();
  }
</script>

{#if game && place}
  <section class="panel place" aria-label={place.name}>
    <h1>{place.name}</h1>
    <p>
      A {place.kind} in {regionOf(game.world, place).name}, {countryOf(game.world, place).name}.
      {#if game.inTown && game.placeId === placeId}
        You are here.
      {:else if seen === undefined}
        You have never been there.
      {:else}
        You last saw it on day {clockAt(seen).day}.
      {/if}
    </p>
    {#if way}
      <button
        class="link-button"
        disabled={way.road.kind === 'sea' && game.silver < fare}
        onclick={travel}
      >
        {way.road.kind === 'sea'
          ? `Take a ship: ${way.road.hours} hours, ${fare} silver`
          : `Travel there by ${way.road.kind}: ${way.road.hours} hours`}
      </button>
    {/if}
    <button class="link-button" onclick={close}>Close</button>
  </section>
{/if}

<style>
  .place {
    position: absolute;
    left: 1.25rem;
    bottom: 1.25rem;
    display: grid;
    gap: 0.4rem;
    justify-items: start;
    width: min(22rem, calc(100vw - 2.5rem));
  }

  h1 {
    margin: 0;
    font-size: 1.3rem;
  }

  p {
    margin: 0;
  }
</style>
