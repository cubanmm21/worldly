<!--
  Root UI component: the dark desk and the open book. It creates the game
  session, switches screens, and holds the page-wide styles, including the
  palette. Every colour on every screen comes from the variables here, so the
  whole book can change its mood at once (the order stages in STYLE.md).

  Depends on: game.svelte.ts (the session), TitleScreen, NewGame, PlayScreen,
  content/gameData.ts, and platform (the save store).
-->
<script lang="ts">
  import type { GameContent } from '../core/content';
  import { gameData } from '../content/gameData';
  import { getSaveStore } from '../platform';
  import { GameSession } from './game.svelte';
  import { music } from './music.svelte';
  import NewGame from './creation/NewGame.svelte';
  import PlayScreen from './PlayScreen.svelte';
  import TitleScreen from './TitleScreen.svelte';

  const {
    content = gameData,
  }: {
    /** All game data. Only given to try other data while developing. */
    content?: GameContent;
  } = $props();

  // It stays the same for as long as the page is open.
  // svelte-ignore state_referenced_locally
  const session = new GameSession({ store: getSaveStore(), content });
  void session.refresh();

  /** Whether a fight is on. It has its own music, until it is decided. */
  const fighting = $derived(!!session.game?.fight && !session.game.fight.fight.ending);
  $effect(() => {
    music.play(session.screen !== 'playing' ? 'menu' : fighting ? 'combat' : 'world');
  });
</script>

<main class="desk">
  {#if session.screen === 'title'}
    <TitleScreen {session} />
  {:else if session.screen === 'new-game'}
    <NewGame {session} />
  {:else}
    <PlayScreen {session} />
  {/if}
</main>

<style>
  :global(:root) {
    --parchment: #e8d5a8;
    --ochre: #c08a3e;
    --moss: #6b7a3a;
    --rust: #9a4a2a;
    --sky: #8fa6b2;
    --ink: #2b2118;
    --desk: #1e1712;
    --leather: #3a2a1e;
    --edge: #cdb98c;
  }

  :global(html) {
    background: var(--desk);
    scrollbar-color: var(--leather) var(--desk);
    color: var(--ink);
    font-family: Georgia, 'Iowan Old Style', 'Palatino Linotype', serif;
    line-height: 1.6;
  }

  :global(body) {
    margin: 0;
  }

  :global(button),
  :global(input) {
    font: inherit;
    color: inherit;
  }

  .desk {
    box-sizing: border-box;
    min-height: 100dvh;
    padding: clamp(0.5rem, 2.5vw, 2rem);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    /* A pool of lamplight on the desk. */
    background: radial-gradient(ellipse at 50% 20%, #33261b, var(--desk) 70%);
  }

  /* The open book: leather covers around one or two pages. */
  .desk :global(.book) {
    box-sizing: border-box;
    width: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: 0.6rem;
    background: var(--leather);
    border-radius: 0.4rem;
    box-shadow:
      0 1.5rem 4rem rgb(0 0 0 / 0.6),
      inset 0 0 0 1px rgb(0 0 0 / 0.4);
  }

  .desk :global(.book.single) {
    max-width: 46rem;
  }

  .desk :global(.book.spread) {
    max-width: 82rem;
  }

  /* A parchment page: uneven tone, a ruled border, and darker worn edges. */
  .desk :global(.page) {
    position: relative;
    box-sizing: border-box;
    min-width: 0;
    padding: clamp(1.25rem, 3.5vw, 2.75rem) clamp(1.1rem, 3.5vw, 3rem);
    background:
      radial-gradient(ellipse at 20% 10%, rgb(255 255 255 / 0.18), transparent 45%),
      radial-gradient(ellipse at 85% 90%, rgb(58 42 30 / 0.14), transparent 50%), var(--parchment);
    box-shadow: inset 0 0 3.5rem rgb(58 42 30 / 0.22);
  }

  /* A smaller sheet of parchment, laid over the 3D world. */
  .desk :global(.panel) {
    box-sizing: border-box;
    padding: 1.1rem 1.4rem;
    background:
      radial-gradient(ellipse at 15% 0%, rgb(255 255 255 / 0.2), transparent 50%), var(--parchment);
    border: 1px solid var(--leather);
    border-radius: 0.3rem;
    box-shadow:
      0 0.75rem 2.5rem rgb(0 0 0 / 0.5),
      inset 0 0 2.5rem rgb(58 42 30 / 0.2),
      inset 0 0 0 4px var(--parchment),
      inset 0 0 0 5px var(--edge);
  }

  @media (min-width: 64rem) {
    .desk :global(.book.spread) {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      min-height: calc(100dvh - 4rem);
    }

    /* The shadow where the pages meet the spine. */
    .desk :global(.book.spread > .page:first-child) {
      box-shadow:
        inset 0 0 3.5rem rgb(58 42 30 / 0.22),
        inset -2.5rem 0 2rem -1.5rem rgb(43 33 24 / 0.45);
    }

    .desk :global(.book.spread > .page:last-child) {
      box-shadow:
        inset 0 0 3.5rem rgb(58 42 30 / 0.22),
        inset 2.5rem 0 2rem -1.5rem rgb(43 33 24 / 0.45);
    }
  }

  .desk :global(h1),
  .desk :global(h2),
  .desk :global(h3) {
    font-weight: normal;
    line-height: 1.2;
    text-wrap: balance;
  }

  .desk :global(h1) {
    margin: 0 0 0.75rem;
    font-size: 1.85rem;
  }

  .desk :global(h2) {
    margin: 1.75rem 0 0.5rem;
    font-size: 1.05rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.06em;
    border-bottom: 1px solid var(--edge);
  }

  /* Shared look for the plain, book-like buttons on every screen. */
  .desk :global(.link-button) {
    padding: 0.1rem 0;
    border: none;
    background: none;
    text-align: left;
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: rgb(43 33 24 / 0.35);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.22em;
  }

  .desk :global(.link-button:hover:not(:disabled)),
  .desk :global(.link-button:focus-visible) {
    color: var(--rust);
    text-decoration-color: currentColor;
  }

  .desk :global(.link-button:disabled) {
    cursor: not-allowed;
    opacity: 0.6;
    text-decoration: none;
  }

  .desk :global(:focus-visible) {
    outline: 2px solid var(--rust);
    outline-offset: 2px;
  }

  .desk :global(.quiet) {
    font-style: italic;
  }

  .desk :global(.problem) {
    padding: 0.5rem 0.75rem;
    border-left: 3px solid var(--rust);
    background: rgb(154 74 42 / 0.1);
    white-space: pre-wrap;
  }

  .desk :global(.divider) {
    display: block;
    width: 10rem;
    margin: 1.25rem auto;
  }

  .desk :global(.rows) {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .desk :global(.rows > li) {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 0 1rem;
    padding: 0.3rem 0;
    border-bottom: 1px dotted var(--edge);
  }
</style>
