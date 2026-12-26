<!--
  The game itself, on an open book. The right page is the story: a scene, a
  journey, or a settlement. The left page is the companion page, with a tab
  for the map and each other thing the player keeps track of. On a narrow
  window there is one page, and the story is a tab like the others.

  To add a companion page: add it to `TABS` and to the {#if} chain below.

  Depends on: game.svelte.ts (the session), the page components, and core
  (time.ts, reducer.ts through the session).
-->
<script lang="ts">
  import { tick } from 'svelte';
  import type { Action } from '../core/actions';
  import { clockAt, partOfDay } from '../core/time';
  import CharacterSheet from './CharacterSheet.svelte';
  import type { GameSession } from './game.svelte';
  import JourneyView from './JourneyView.svelte';
  import MapView from './MapView.svelte';
  import PlaceView from './PlaceView.svelte';
  import SceneView from './SceneView.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  /** The companion pages, by tab. */
  const TABS = [
    { id: 'map', name: 'Map' },
    { id: 'character', name: 'Character' },
  ] as const;

  let tab = $state<(typeof TABS)[number]['id']>('map');
  /** On a narrow window: true while the story shows instead of the companion page. */
  let reading = $state(true);

  /** The story page, focused after each action so readers start from the top. */
  let story = $state<HTMLElement | undefined>(undefined);

  const game = $derived(session.game);
  const clock = $derived(game ? clockAt(game.hour) : undefined);

  /** Performs an action, then returns the reader to the top of the story. */
  async function act(action: Action): Promise<void> {
    session.act(action);
    reading = true;
    await tick();
    story?.focus({ preventScroll: true });
    if (story && story.getBoundingClientRect().top < 0) story.scrollIntoView();
  }
</script>

{#if game && clock}
  <div class="book spread" class:reading>
    <section class="page companion" aria-label="Companion pages">
      <div class="pinned">
        <div class="tabs" role="tablist">
          {#each TABS as { id, name } (id)}
            <button
              role="tab"
              aria-selected={tab === id}
              class="tab"
              class:open={tab === id}
              onclick={() => (tab = id)}
            >
              {name}
            </button>
          {/each}
          <button class="tab story-tab" onclick={() => (reading = true)}>Back to the story</button>
        </div>
        {#if tab === 'map'}
          <MapView {game} content={session.content} {act} />
        {:else if tab === 'character'}
          <CharacterSheet {game} content={session.content} />
        {/if}
      </div>
    </section>

    <section class="page story" aria-label="Story">
      <p class="when">
        <span>
          Day {clock.day}, {partOfDay(clock.hour)}.
          <span class="season">{clock.season}, year {clock.year}</span>
        </span>
        <span>{game.silver} silver</span>
        <button class="link-button companion-link" onclick={() => (reading = false)}>
          Map and notes
        </button>
      </p>

      {#if session.problem}
        <p class="problem" role="alert">{session.problem}</p>
      {/if}

      <div class="text" tabindex="-1" bind:this={story}>
        {#if session.mode === 'scene' && session.passage}
          <SceneView passage={session.passage} notices={game.notices} {act} />
        {:else if session.mode === 'journey'}
          <JourneyView {game} {act} />
        {:else}
          <PlaceView {game} content={session.content} {act} />
        {/if}
      </div>

      <footer>
        <button class="link-button" onclick={() => void session.returnToTitle()}>
          Close the book
        </button>
        <span class="quiet">Your story is saved as you go.</span>
      </footer>
    </section>
  </div>
{/if}

<style>
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin-bottom: 1rem;
    border-bottom: 1px solid var(--edge);
  }

  .tab {
    padding: 0.2rem 0;
    margin-bottom: -1px;
    background: none;
    border: none;
    border-bottom: 3px solid transparent;
    cursor: pointer;
    font-variant-caps: small-caps;
    letter-spacing: 0.06em;
  }

  .tab:hover {
    color: var(--rust);
  }

  .tab.open {
    border-bottom-color: var(--rust);
  }

  .story {
    display: flex;
    flex-direction: column;
  }

  .when {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 1rem;
    margin: 0 0 1rem;
    padding-bottom: 0.25rem;
    font-size: 0.95rem;
    font-style: italic;
    border-bottom: 1px solid var(--edge);
  }

  .season::first-letter {
    text-transform: uppercase;
  }

  .season {
    display: inline-block;
  }

  .text {
    flex: 1;
    max-width: 65ch;
    font-size: 1.1rem;
  }

  .text:focus {
    outline: none;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 1rem;
    margin-top: 2rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--edge);
    font-size: 0.9rem;
  }

  /* One page at a time on a narrow window. */
  @media (max-width: 63.99rem) {
    .reading .companion,
    .book:not(.reading) .story {
      display: none;
    }
  }

  @media (min-width: 64rem) {
    .story-tab,
    .companion-link {
      display: none;
    }

    /* The map stays in view while a long story scrolls. */
    .pinned {
      position: sticky;
      top: 1rem;
      max-height: calc(100dvh - 2rem);
      overflow-y: auto;
      /* Room for the map's outer rule and focus rings, which overflow would cut. */
      margin: -0.5rem;
      padding: 0.5rem;
    }
  }
</style>
