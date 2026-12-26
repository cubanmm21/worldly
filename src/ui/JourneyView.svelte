<!--
  The story page during a journey: how far there is to go, and whether to
  press on, camp, or turn back.

  Depends on: core (state, world, culture, time, actions), content/assets.ts,
  Notices.
-->
<script lang="ts">
  import { assetUrl } from '../content/assets';
  import type { Action } from '../core/actions';
  import type { Terrain } from '../core/culture';
  import type { GameState } from '../core/state';
  import { clockAt } from '../core/time';
  import { regionOf, settlementById } from '../core/world';
  import Notices from './Notices.svelte';

  let { game, act }: { game: GameState; act: (action: Action) => Promise<void> } = $props();

  /** What the road is like in each kind of land. */
  const ROADS: Readonly<Record<Terrain, string>> = {
    plains: 'The road runs straight between fields, under a great deal of sky.',
    forest: 'The road goes in under the trees, and the light goes green and small.',
    hills: 'The road climbs, tips over, and climbs again. Every crest shows you another.',
    mountains:
      'The road is a ledge with ambitions. Loose stones go over the edge and take a long time to land.',
    marsh: 'The road is a raised bank with black water on both sides and a great many flies.',
    steppe: 'The road is a set of ruts in the grass, and the grass goes on for ever.',
  };

  const to = $derived(settlementById(game.world, game.journey?.to ?? game.placeId));
  const terrain = $derived(regionOf(game.world, to).terrain);
  const done = $derived(game.journey?.hoursDone ?? 0);
  const total = $derived(game.journey?.hoursTotal ?? 1);
  const isNight = $derived(clockAt(game.hour).isNight);
</script>

{#if game.journey}
  {@const { sea } = game.journey}
  <img class="scene" src={assetUrl(sea ? 'places.sea' : `places.${terrain}`)} alt="" />
  <h1>{sea ? 'At sea, bound for' : 'On the road to'} {to.name}</h1>
  <p>
    {#if sea}
      The ship leans into the swell. There is nothing to do but hold on to something, and wait.
    {:else}
      {ROADS[terrain]}
      {#if isNight}It is too dark to see the ruts before you find them with your feet.{/if}
    {/if}
  </p>
  <Notices notices={game.notices} />
  <label>
    {total - done}
    {total - done === 1 ? 'hour' : 'hours'} to go
    <progress max={total} value={done}></progress>
  </label>
  <ul class="actions">
    <li>
      <button class="link-button" onclick={() => void act({ type: 'travel-on' })}>
        {isNight && !sea ? 'Press on through the dark' : 'Keep going'}
      </button>
    </li>
    {#if !sea}
      <li>
        <button class="link-button" onclick={() => void act({ type: 'sleep' })}>
          Make camp and sleep
        </button>
        <small>8 hours</small>
      </li>
      <li>
        <button class="link-button" onclick={() => void act({ type: 'turn-back' })}>
          Turn back to {settlementById(game.world, game.placeId).name}
        </button>
      </li>
    {/if}
  </ul>
{/if}

<style>
  .scene {
    display: block;
    width: 100%;
    margin: -0.5rem 0 0.75rem;
  }

  label {
    display: block;
    font-style: italic;
  }

  progress {
    display: block;
    width: 100%;
    height: 0.5rem;
    margin: 0.35rem 0 1.25rem;
    appearance: none;
    background: rgb(43 33 24 / 0.15);
    border: none;
  }

  progress::-webkit-progress-bar {
    background: rgb(43 33 24 / 0.15);
  }

  progress::-webkit-progress-value {
    background: var(--rust);
  }

  progress::-moz-progress-bar {
    background: var(--rust);
  }

  .actions {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .actions li {
    margin-bottom: 0.5rem;
  }

  small {
    font-style: italic;
  }
</style>
