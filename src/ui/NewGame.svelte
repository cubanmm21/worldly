<!--
  The new game form: a character name and an optional world seed. A blank
  seed gets a random one. Rules about valid names live in core (createGame);
  the form only sets matching input limits so mistakes show early.

  Depends on: game.svelte.ts (the session) and core/state.ts (the limits).
-->
<script lang="ts">
  import { MAX_NAME_LENGTH, MAX_SEED_LENGTH } from '../core/state';
  import type { GameSession } from './game.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  let name = $state('');
  let seed = $state('');
  let starting = $state(false);

  /** The name field, focused when the form opens: entering a name is the first step. */
  let nameInput = $state<HTMLInputElement | undefined>(undefined);
  $effect(() => {
    nameInput?.focus();
  });

  /** Starts the game; the session switches to the story when it succeeds. */
  async function begin(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    starting = true;
    await session.startNewGame(name, seed);
    starting = false;
  }
</script>

<h1>A new traveller</h1>

{#if session.problem}
  <p class="problem" role="alert">{session.problem}</p>
{/if}

<form onsubmit={begin}>
  <label>
    <span>Name</span>
    <input
      bind:value={name}
      required
      maxlength={MAX_NAME_LENGTH}
      autocomplete="off"
      spellcheck="false"
      bind:this={nameInput}
    />
  </label>
  <label>
    <span>World seed <em>(optional)</em></span>
    <input
      bind:value={seed}
      maxlength={MAX_SEED_LENGTH}
      autocomplete="off"
      spellcheck="false"
      placeholder="Leave blank for a random world"
      aria-describedby="seed-help"
    />
  </label>
  <p id="seed-help" class="help">The same seed always makes the same world.</p>
  <p class="buttons">
    <button class="link-button begin" type="submit" disabled={starting}>Set out</button>
    <button class="link-button" type="button" onclick={() => void session.returnToTitle()}>
      Back
    </button>
  </p>
</form>

<style>
  h1 {
    margin-top: 0;
    font-size: 2rem;
    font-weight: normal;
  }

  label {
    display: block;
    margin-bottom: 1rem;
  }

  label span {
    display: block;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    padding: 0.4rem 0.5rem;
    font: inherit;
    color: #2b2118;
    background: rgb(255 255 255 / 0.25);
    border: 1px solid #2b2118;
    border-radius: 0.2rem;
  }

  input::placeholder {
    color: #2b2118;
    opacity: 0.6;
  }

  .help {
    margin-top: -0.5rem;
    font-style: italic;
  }

  .buttons {
    display: flex;
    gap: 1.5rem;
  }

  .begin {
    font-size: 1.25rem;
  }
</style>
