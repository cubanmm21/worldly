<!--
  The opening of a campaign: a few lines told over the painted map, one after
  the other. Then, or as soon as any key or button is pressed, the view goes
  down to the hero. The words are in content/data/opening.json.

  Depends on: core (content, state, text), content/gameData.ts.
-->
<script lang="ts">
  import { openingLines } from '../content/gameData';
  import type { GameContent } from '../core/content';
  import type { GameState } from '../core/state';
  import { fillText } from '../core/text';

  let {
    game,
    content,
    descend,
  }: {
    game: GameState;
    content: GameContent;
    /** Goes down to the hero. */
    descend: () => void;
  } = $props();

  /** The first line waits this long, and each stays alone for a while and a moment for each letter, in milliseconds. */
  const FIRST = 900;
  const STAY = 1700;
  const STAY_PER_LETTER = 34;

  const lines = $derived(openingLines.map((l) => fillText(l.text, game, content)));
  let told = $state(0);

  $effect(() => {
    const before = lines[told - 1];
    const wait = before === undefined ? FIRST : STAY + before.length * STAY_PER_LETTER;
    const timer = setTimeout(() => {
      if (told < lines.length) told += 1;
      else descend();
    }, wait);
    return () => {
      clearTimeout(timer);
    };
  });

  /** Any key skips it, and does nothing else. */
  function skip(event: KeyboardEvent): void {
    if (event.key === 'Shift' || event.key === 'Control' || event.key === 'Alt') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) descend();
  }
</script>

<svelte:window onkeydowncapture={skip} />

<button class="opening" onclick={descend} aria-label="Skip the opening">
  <span class="lines" aria-live="polite">
    {#each lines.slice(0, told) as line, i (i)}
      <span class="line" class:past={i < told - 1}>{line}</span>
    {/each}
  </span>
  <span class="skip">Any key to go on</span>
</button>

<style>
  .opening {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-rows: 1fr minmax(30vh, auto);
    align-items: start;
    justify-items: center;
    padding: 1.5rem 1.5rem 3.5rem;
    font: inherit;
    text-align: center;
    border: none;
    cursor: pointer;
    background: linear-gradient(
      rgb(30 20 14 / 0.25),
      rgb(30 20 14 / 0.3) 56%,
      rgb(20 13 10 / 0.9) 68%
    );
  }

  .lines {
    grid-row: 2;
    display: grid;
    gap: 0.5rem;
    align-content: start;
    max-width: 40rem;
  }

  .line {
    font-size: clamp(1rem, 2vw, 1.25rem);
    line-height: 1.5;
    color: #f4e6bf;
    text-shadow: 0 2px 10px rgb(0 0 0 / 0.8);
    animation: tell 1.4s ease-out;
    transition: opacity 1.2s;
  }

  .past {
    opacity: 0.55;
  }

  .skip {
    position: absolute;
    bottom: 1.5rem;
    left: 0;
    right: 0;
    font-size: 0.9rem;
    color: rgb(244 230 191 / 0.6);
  }

  @keyframes tell {
    from {
      opacity: 0;
      transform: translateY(0.6rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .line {
      animation: none;
      transition: none;
    }
  }
</style>
