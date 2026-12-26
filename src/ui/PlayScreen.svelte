<!--
  The game itself: the 3D world fills the screen, and everything else lies
  over it. Dialogue sits along the bottom, news fades in at the side, and the
  character sheet and the menu open as panels.

  To add a panel: add it to `PANELS` and to the {#if} chain below.

  Depends on: WorldView (the 3D world), Dialogue, Fallen, News, PlacePanel,
  JourneyPanel, Journal, Film, Paper, Ending, Counters, PartyStrip, QuestStrip, CharacterSheet, Settings, and game.svelte.ts (the session).
-->
<script lang="ts">
  import CharacterSheet from './CharacterSheet.svelte';
  import Counters from './Counters.svelte';
  import Dialogue from './Dialogue.svelte';
  import type { Action } from '../core/actions';
  import Ending from './Ending.svelte';
  import Fallen from './Fallen.svelte';
  import Film from './Film.svelte';
  import type { GameSession } from './game.svelte';
  import Journal from './Journal.svelte';
  import JourneyPanel from './JourneyPanel.svelte';
  import News from './News.svelte';
  import Paper from './Paper.svelte';
  import PartyStrip from './PartyStrip.svelte';
  import PlacePanel from './PlacePanel.svelte';
  import QuestStrip from './QuestStrip.svelte';
  import Settings from './Settings.svelte';
  import WorldView from './WorldView.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  /** Panels that open over the world, with the key for each. */
  const PANELS = [
    { id: 'journal', name: 'Journal', key: 'KeyJ', shown: 'J' },
    { id: 'character', name: 'Character', key: 'KeyC', shown: 'C' },
  ] as const;

  let panel = $state<(typeof PANELS)[number]['id'] | 'menu' | 'settings' | undefined>();
  /** The settlement clicked on the map, if any. */
  let placeId = $state<string | undefined>();

  /** Whose character sheet is shown. The hero's if nobody is named. */
  let memberId = $state<string | undefined>();
  let view = $state<{ talkTo: (id: string) => void } | undefined>();
  /** Whether the hero can walk about: no dialogue, fight, film, or paper. */
  const isOut = $derived(['town', 'wild', 'journey'].includes(session.mode ?? ''));

  // A film, a fight, or the end of the Prologue wants the whole picture.
  $effect(() => {
    if (['film', 'called', 'ending'].includes(session.mode ?? '')) panel = undefined;
  });

  function showPlace(id: string): void {
    placeId = id;
  }

  function onkeydown(event: KeyboardEvent): void {
    if (['over', 'film', 'reading', 'ending'].includes(session.mode ?? '')) return;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape') {
      if (placeId !== undefined) placeId = undefined;
      else panel = panel === undefined || panel === 'settings' ? 'menu' : undefined;
      return;
    }
    const wanted = PANELS.find((p) => p.key === event.code)?.id;
    if (wanted) panel = panel === wanted ? undefined : wanted;
  }
</script>

<svelte:window {onkeydown} onpagehide={() => session.saveNow()} />

{#if session.game}
  <WorldView bind:this={view} {session} onPlace={showPlace} quiet={panel !== undefined}>
    <nav class="bar" aria-label="Panels">
      {#each PANELS as { id, name, shown } (id)}
        <button aria-pressed={panel === id} onclick={() => (panel = panel === id ? undefined : id)}>
          {name} <kbd>{shown}</kbd>
        </button>
      {/each}
      <button aria-pressed={panel === 'menu'} onclick={() => (panel = 'menu')}>
        Menu <kbd>Esc</kbd>
      </button>
    </nav>

    {#if !session.game.fight}
      <News {session} />
    {/if}

    {#if session.problem}
      <p class="problem" role="alert">{session.problem}</p>
    {/if}

    {#if placeId !== undefined && isOut}
      <PlacePanel {session} {placeId} close={() => (placeId = undefined)} />
    {/if}

    {#if isOut}
      <Counters {session} />
      <PartyStrip
        {session}
        open={(id: string) => {
          memberId = id;
          panel = 'character';
        }}
        talk={(id: string) => view?.talkTo(id)}
      />
      {#if panel === undefined || panel === 'menu'}
        <QuestStrip {session} open={() => (panel = 'journal')} />
      {/if}
    {/if}

    {#if panel === 'journal'}
      <section class="panel side" aria-label="Journal">
        <Journal {session} />
      </section>
    {:else if panel === 'character'}
      <section class="panel side" aria-label="Character">
        <CharacterSheet
          game={session.game}
          content={session.content}
          canChange={isOut}
          bind:memberId
          act={(action: Action) => session.act(action)}
        />
      </section>
    {:else if panel === 'menu'}
      <div class="veil">
        <section class="panel menu" aria-label="Menu">
          <h1>Worldly</h1>
          <button class="link-button" onclick={() => (panel = undefined)}>Resume</button>
          {#each PANELS as { id, name } (id)}
            <button class="link-button" onclick={() => (panel = id)}>{name}</button>
          {/each}
          {#if isOut && !session.game.journey}
            <button
              class="link-button"
              onclick={() => {
                session.act({ type: 'sleep' });
                panel = undefined;
              }}
            >
              Sleep for eight hours
            </button>
          {/if}
          <button class="link-button" onclick={() => void session.returnToTitle()}>
            Save and leave to the title screen
          </button>
          <button class="link-button" onclick={() => (panel = 'settings')}>Settings</button>
          <dl>
            <dt>Walk</dt>
            <dd>W A S D, or click the ground</dd>
            <dt>Run</dt>
            <dd>Shift</dd>
            <dt>Talk, use</dt>
            <dd>E, or click</dd>
            <dt>Look farther, closer</dt>
            <dd>Scroll. M jumps to the map</dd>
            <dt>Turn the view</dt>
            <dd>Drag with the right button</dd>
          </dl>
        </section>
      </div>
    {:else if panel === 'settings'}
      <!-- No veil: changes should be seen as they will be. -->
      <section class="panel side" aria-label="Settings">
        <Settings close={() => (panel = 'menu')} world={session.game?.seed} />
      </section>
    {/if}

    <JourneyPanel {session} />
    <Dialogue {session} />
    <Film {session} />
    <Paper {session} />
    <Ending {session} />
    {#if session.mode === 'over'}
      <Fallen {session} />
    {/if}
  </WorldView>
{/if}

<style>
  .bar {
    position: absolute;
    top: 1rem;
    right: 1.25rem;
    display: flex;
    gap: 0.5rem;
  }

  .bar button {
    padding: 0.2rem 0.7rem;
    font-size: 0.9rem;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.55);
    border: 1px solid rgb(244 230 191 / 0.35);
    border-radius: 0.3rem;
    cursor: pointer;
  }

  .bar button:hover,
  .bar button[aria-pressed='true'] {
    background: var(--rust);
  }

  .bar kbd {
    margin-left: 0.25rem;
    font: inherit;
    font-size: 0.75rem;
    opacity: 0.7;
  }

  .veil {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgb(30 23 18 / 0.45);
  }

  .side {
    position: absolute;
    top: 4rem;
    right: 1.25rem;
    bottom: 1.25rem;
    width: min(27rem, calc(100vw - 2.5rem));
    overflow-y: auto;
  }

  .menu {
    display: grid;
    gap: 0.6rem;
    justify-items: start;
    width: min(26rem, calc(100vw - 2rem));
  }

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.15rem 1rem;
    width: 100%;
    margin: 0.75rem 0 0;
    padding-top: 0.75rem;
    font-size: 0.9rem;
    border-top: 1px solid var(--edge);
  }

  dt {
    font-style: italic;
  }

  dd {
    margin: 0;
  }

  .problem {
    position: absolute;
    left: 50%;
    top: 4rem;
    max-width: 34rem;
    transform: translateX(-50%);
  }
</style>
