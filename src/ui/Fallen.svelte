<!--
  The end of a hero's story. Death is for good: this shows who they were, how
  far they came, and who they fell to, and leads back to the title screen. The
  save stays as a memory; it is the player's to delete.

  Depends on: core (party, time, world), game.svelte.ts (the session).
-->
<script lang="ts">
  import { playerOf } from '../core/party';
  import { clockAt } from '../core/time';
  import { settlementById } from '../core/world';
  import type { GameSession } from './game.svelte';

  let { session }: { session: GameSession } = $props();

  const game = $derived(session.game);
  const hero = $derived(game && playerOf(game));
  const clock = $derived(clockAt(game?.fallen?.hour ?? game?.hour ?? 0));
  /** Who they fell to, with its article: "an old wolf". */
  const foe = $derived.by(() => {
    const name = (game?.fallen?.to ?? '').toLowerCase();
    return name === '' ? '' : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
  });
</script>

{#if game && hero}
  <div class="end">
    <section class="panel" role="alertdialog" aria-labelledby="fallen-name">
      <p class="quiet">Here ends the story of</p>
      <h1 id="fallen-name">{hero.name}</h1>
      <p>
        {session.content.classes[hero.classId]?.name} of
        {session.content.cultures[hero.cultureId]?.name}
      </p>
      <p>
        Fell {foe === '' ? '' : `to ${foe}`} near
        {settlementById(game.world, game.placeId).name},<br />
        on day {clock.dayOfSeason} of {clock.season}, year {clock.year}.
      </p>
      <p class="quiet">
        {clock.day === 1 ? 'One day' : `${clock.day} days`} on the road. Level {hero.level}.
      </p>
      <button class="link-button" onclick={() => void session.returnToTitle()}>
        Close the book
      </button>
    </section>
  </div>
{/if}

<style>
  .end {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgb(20 14 10 / 0.72);
    animation: darken 2.4s ease-out;
  }

  section {
    width: min(27rem, calc(100vw - 2rem));
    text-align: center;
    animation: rise 2.4s ease-out;
  }

  h1 {
    margin: 0;
  }

  @keyframes darken {
    from {
      background: rgb(20 14 10 / 0);
    }
  }

  @keyframes rise {
    0%,
    40% {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .end,
    section {
      animation: none;
    }
  }
</style>
