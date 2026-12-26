<!--
  The title screen: the game's name, a New game button, and the saved
  characters with Continue and Delete. Deleting asks for confirmation first,
  because it cannot be undone. Damaged saves are listed with the reason and
  can only be deleted.

  Depends on: Settings, game.svelte.ts (the session) and content/assets.ts (the
  divider ornament).
-->
<script lang="ts">
  import { assetUrl } from '../content/assets';
  import type { GameSession } from './game.svelte';
  import Settings from './Settings.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  /** The save ID waiting for delete confirmation, if any. */
  let confirming = $state<string | undefined>(undefined);

  let changing = $state(false);
</script>

<div class="book single">
  <article class="page">
    <header>
      <h1>Worldly</h1>
      <p class="tagline">A tale of roads, ruin, and choices.</p>
      <img class="divider" src={assetUrl('ui.divider')} alt="" />
    </header>

    {#if session.problem}
      <p class="problem" role="alert">{session.problem}</p>
    {/if}

    {#if changing}
      <Settings close={() => (changing = false)} />
    {:else}
      <p>
        <button class="link-button new-game" onclick={() => session.showNewGame()}>New game</button>
      </p>

      <section aria-labelledby="characters-heading">
        <h2 id="characters-heading">Characters</h2>
        {#if session.loading}
          <p>Opening the book…</p>
        {:else if session.characters.length === 0}
          <p class="quiet">No one has set out yet.</p>
        {:else}
          <ul>
            {#each session.characters as character (character.saveId)}
              <li>
                {#if character.ok}
                  <span class="name">{character.name}</span>
                  <span class="quiet">
                    {character.fallen ? 'fell' : ''} near {character.place}, day {character.day}
                  </span>
                {:else}
                  <span class="name">{character.saveId}</span>
                  <span class="quiet">Cannot be played. {character.problem}</span>
                {/if}
                <span class="actions">
                  {#if confirming === character.saveId}
                    <span>Delete forever? This cannot be undone.</span>
                    <button
                      class="link-button"
                      onclick={() => {
                        confirming = undefined;
                        void session.deleteCharacter(character.saveId);
                      }}
                    >
                      Yes, delete
                    </button>
                    <button class="link-button" onclick={() => (confirming = undefined)}>
                      Keep
                    </button>
                  {:else}
                    {#if character.ok}
                      <button
                        class="link-button"
                        onclick={() => void session.continueGame(character.saveId)}
                      >
                        {character.fallen ? 'Look back' : 'Continue'}
                      </button>
                    {/if}
                    <button class="link-button" onclick={() => (confirming = character.saveId)}>
                      Delete
                    </button>
                  {/if}
                </span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
      <p><button class="link-button" onclick={() => (changing = true)}>Settings</button></p>
    {/if}
  </article>
</div>

<style>
  header {
    text-align: center;
  }

  h1 {
    margin: 0;
    font-size: 3.5rem;
    letter-spacing: 0.08em;
  }

  .tagline {
    margin: 0;
    font-style: italic;
  }

  .new-game {
    font-size: 1.25rem;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 1rem;
    padding: 0.5rem 0;
    border-bottom: 1px dotted var(--edge);
  }

  .name {
    font-weight: bold;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
    margin-left: auto;
  }
</style>
