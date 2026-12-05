<!--
  Root UI component: the dark desk and the open book, with the current
  screen on the page. It creates the game session and switches screens; it
  also holds the page-wide styles.

  Depends on: game.svelte.ts (the session), TitleScreen, NewGame, SceneView,
  content/scenes.ts (the scene library), and platform (the save store).
-->
<script lang="ts">
  import { scenes, startingScene } from '../content/scenes';
  import { getSaveStore } from '../platform';
  import { GameSession } from './game.svelte';
  import NewGame from './NewGame.svelte';
  import SceneView from './SceneView.svelte';
  import TitleScreen from './TitleScreen.svelte';

  const session = new GameSession({ store: getSaveStore(), scenes, startScene: startingScene });
  void session.refresh();
</script>

<main class="desk">
  <article class="page">
    {#if session.screen === 'title'}
      <TitleScreen {session} />
    {:else if session.screen === 'new-game'}
      <NewGame {session} />
    {:else}
      <SceneView {session} />
    {/if}
  </article>
</main>

<style>
  :global(html) {
    background: #1e1712;
    color: #2b2118;
    font-family: Georgia, 'Iowan Old Style', 'Palatino Linotype', serif;
    line-height: 1.6;
  }

  :global(body) {
    margin: 0;
  }

  :global(button) {
    font: inherit;
  }

  .desk {
    box-sizing: border-box;
    min-height: 100dvh;
    padding: clamp(0.75rem, 4vw, 3rem);
    display: flex;
    justify-content: center;
    align-items: flex-start;
  }

  /* The parchment page, framed by a leather surround. */
  .page {
    box-sizing: border-box;
    width: 100%;
    max-width: 44rem;
    padding: clamp(1.25rem, 5vw, 3rem) clamp(1.25rem, 6vw, 3.5rem);
    background: #e8d5a8;
    border: 0.5rem solid #3a2a1e;
    outline: 1px solid #cdb98c;
    outline-offset: -0.75rem;
    border-radius: 0.25rem;
    box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.5);
  }

  /* Shared look for the plain, book-like buttons on every screen. */
  .page :global(.link-button) {
    padding: 0.1rem 0;
    border: none;
    background: none;
    color: #2b2118;
    text-align: left;
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: #cdb98c;
    text-underline-offset: 0.2em;
  }

  .page :global(.link-button:hover),
  .page :global(.link-button:focus-visible) {
    color: #9a4a2a;
    text-decoration-color: currentColor;
  }

  .page :global(:focus-visible) {
    outline: 2px solid #9a4a2a;
    outline-offset: 2px;
  }

  .page :global(.problem) {
    padding: 0.5rem 0.75rem;
    border-left: 3px solid #9a4a2a;
    background: rgb(154 74 42 / 0.1);
  }
</style>
