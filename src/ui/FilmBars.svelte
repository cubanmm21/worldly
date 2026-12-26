<!--
  The black bars of a film, with words in the lower one and large ones over the
  picture. They close and open softly, and keep their words until they have
  opened. Clicks go through to the world.

  Depends on: Slanted.svelte.
-->
<script lang="ts">
  import Slanted from './Slanted.svelte';

  let {
    on,
    title,
    words,
  }: {
    /** Whether the bars are closed over the picture. */
    on: boolean;
    title: string;
    words: string;
  } = $props();

  /** The last large words, which fade out with the bars. */
  let last = $state('');
  $effect(() => {
    if (on) last = title;
  });
</script>

<div class="film" class:on>
  <div class="bar"></div>
  <p class="name" class:none={title === ''}>{last}</p>
  <div class="bar"><p aria-live="polite"><Slanted text={on ? words : ''} /></p></div>
</div>

<style>
  /* Over the buttons too. */
  .film {
    z-index: 1;
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    pointer-events: none;
  }

  .bar {
    display: grid;
    flex: none;
    place-items: center;
    height: 0;
    overflow: hidden;
    background: #0d0a08;
    transition: height 0.9s ease-in-out;
  }

  .on .bar {
    height: 12vh;
  }

  .bar p {
    max-width: 52rem;
    margin: 0 1.5rem;
    font-size: clamp(1rem, 2.6vh, 1.25rem);
    line-height: 1.3;
    color: #f4e6bf;
    text-align: center;
    text-wrap: balance;
  }

  .name {
    margin: auto 0 1rem clamp(1rem, 4vw, 4rem);
    font-size: clamp(1.8rem, 5vw, 3.2rem);
    font-variant-caps: small-caps;
    letter-spacing: 0.12em;
    color: #fbf1d3;
    text-shadow:
      0 2px 4px rgb(16 10 6 / 0.85),
      0 0 22px rgb(16 10 6 / 0.7);
    opacity: 0;
    transition: opacity 0.6s;
  }

  .on .name:not(.none) {
    opacity: 1;
    transition: opacity 1.2s 1s;
  }
</style>
