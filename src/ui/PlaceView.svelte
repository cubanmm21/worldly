<!--
  The story page in a settlement: what it looks like, what can be done there,
  and the ways out.

  Depends on: core (state, world, travel, actions, content), content/assets.ts,
  Notices.
-->
<script lang="ts">
  import { assetUrl } from '../content/assets';
  import type { Action } from '../core/actions';
  import type { GameContent } from '../core/content';
  import type { GameState } from '../core/state';
  import { seaFare } from '../core/travel';
  import { countryOf, exitsFrom, regionOf, settlementById } from '../core/world';
  import Notices from './Notices.svelte';

  let {
    game,
    content,
    act,
  }: {
    game: GameState;
    content: GameContent;
    act: (action: Action) => Promise<void>;
  } = $props();

  const place = $derived(settlementById(game.world, game.placeId));
  const region = $derived(regionOf(game.world, place));
  const country = $derived(countryOf(game.world, place));
  const exits = $derived(exitsFrom(game.world, place.id));
  /** Harbour towns show the harbour; other places show their size. */
  const picture = $derived(`places.${place.port ? 'port' : place.kind}`);
</script>

<img class="scene" src={assetUrl(picture)} alt="" />
<h1>{place.name}</h1>
<p class="where quiet">
  {country.capitalId === place.id
    ? 'Capital'
    : place.kind === 'city'
      ? 'City'
      : place.kind === 'town'
        ? 'Town'
        : 'Village'}
  in {region.name}, {country.name}
</p>
<p>
  {content.places[`${place.kind}-${region.terrain}`]?.text}
  {#if place.port}Masts sway over the rooftops by the harbour.{/if}
</p>
<Notices notices={game.notices} />

<h2>Here</h2>
<ul class="rows">
  <li>
    <button class="link-button" onclick={() => void act({ type: 'explore' })}>Look around</button>
    <small>2 hours</small>
  </li>
  <li>
    <button class="link-button" onclick={() => void act({ type: 'sleep' })}>
      Find somewhere to sleep
    </button>
    <small>8 hours</small>
  </li>
</ul>

<h2>Roads out</h2>
<ul class="rows">
  {#each exits as { to, road } (to.id)}
    {@const fare = seaFare(road) * game.party.length}
    <li>
      <span>
        <button
          class="link-button"
          disabled={road.kind === 'sea' && game.silver < fare}
          onclick={() => void act({ type: 'set-out', to: to.id })}
        >
          {road.kind === 'sea' ? 'Take ship to ' : ''}{to.name}
        </button>
        <small>
          {to.kind}{game.visited.includes(to.id) ? ', been there' : ''}
        </small>
      </span>
      <small>
        {road.kind === 'sea' ? `${fare} silver, ` : ''}{road.hours} hours by {road.kind}
      </small>
    </li>
  {/each}
</ul>

<style>
  .scene {
    display: block;
    width: 100%;
    margin: -0.5rem 0 0.75rem;
  }

  h1 {
    margin-bottom: 0;
  }

  .where {
    margin-top: 0;
  }

  small {
    font-style: italic;
  }
</style>
