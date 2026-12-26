<!--
  Words of the story between the black bars of a film, one picture after the
  other. Each stays long enough to be read, or until the player goes on. The
  stage turns the camera meanwhile.

  Depends on: game.svelte.ts (the session), FilmBars.svelte.
-->
<script lang="ts">
  import FilmBars from './FilmBars.svelte';
  import type { GameSession } from './game.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  /** How long a picture stays, in milliseconds: at least this, and more for each letter. */
  const STAYS = 2600;
  const PER_LETTER = 62;

  const picture = $derived(session.mode === 'film' ? session.game?.film[0] : undefined);

  function goOn(): void {
    if (session.mode === 'film') session.act({ type: 'watched' });
  }

  $effect(() => {
    if (!picture) return;
    const length = picture.words.length + (picture.title?.length ?? 0) * 2;
    const reading = STAYS + length * PER_LETTER;
    const timer = setTimeout(goOn, Math.max(reading, (picture.stays ?? 0) * 1000));
    return () => {
      clearTimeout(timer);
    };
  });

  function onkeydown(event: KeyboardEvent): void {
    if (!picture || event.repeat) return;
    if (!['Space', 'Enter', 'KeyE'].includes(event.code)) return;
    event.preventDefault();
    goOn();
  }
</script>

<svelte:window {onkeydown} />

<FilmBars on={picture !== undefined} title={picture?.title ?? ''} words={picture?.words ?? ''} />
{#if picture}
  <button onclick={goOn}>Go on</button>
{/if}

<style>
  button {
    z-index: 2;
    position: absolute;
    top: 0.75rem;
    right: 1.25rem;
    padding: 0.2rem 0.7rem;
    font-size: 0.9rem;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.55);
    border: 1px solid rgb(244 230 191 / 0.35);
    border-radius: 0.3rem;
    cursor: pointer;
  }

  button:hover {
    background: var(--rust);
  }
</style>
