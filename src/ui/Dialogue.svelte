<!--
  Dialogue: the scene being played, in a panel along the bottom while the 3D
  world stays in view above it. Text appears a little at a time; a click or a
  key shows the rest at once. Number keys choose.

  Choices show what opened them (such as "Lore 3"), the odds of a skill test,
  and the hours they take.

  Depends on: game.svelte.ts (the session), slanted.ts, Slanted.svelte.
-->
<script lang="ts">
  import { PLAYER_ID } from '../core/character';
  import type { GameSession } from './game.svelte';
  import { cutAt, lettersIn, piecesOf } from './slanted';
  import Slanted from './Slanted.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  /** Letters shown per second. */
  const PACE = 75;

  const passage = $derived(session.passage);
  const paragraphs = $derived((passage?.text.split(/\n\s*\n/) ?? []).map(piecesOf));
  const length = $derived(paragraphs.reduce((sum, p) => sum + lettersIn(p), 0));
  /** Which passage is to be told. None while a film still hides the scene that waits behind it. */
  const passageKey = $derived(
    passage && `${session.game?.scene?.sceneId ?? ''}/${session.game?.scene?.passageId ?? ''}`,
  );
  let shown = $state(0);
  const done = $derived(shown >= length);
  /** The text so far, and the rest, which keeps its room so nothing jumps. */
  const parts = $derived.by(() => {
    let start = 0;
    return paragraphs.map((p) => {
      const visible = shown - start;
      start += lettersIn(p);
      return cutAt(p, visible);
    });
  });

  // Tell each passage from its beginning.
  $effect(() => {
    if (!passageKey) return;
    shown = matchMedia('(prefers-reduced-motion: reduce)').matches ? Infinity : 0;
    let last = performance.now();
    let frame = requestAnimationFrame(function tell(now) {
      shown += ((now - last) / 1000) * PACE;
      last = now;
      // Nothing is left to do once everything is said.
      if (shown < length) frame = requestAnimationFrame(tell);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  });

  /** The panel's height, and the window's. The camera keeps faces above the panel. */
  let panel = $state<HTMLElement | undefined>();
  let high = $state(0);
  let windowHigh = $state(0);
  $effect(() => {
    // Read so that this runs again when either changes. The panel's place says the rest.
    if (!panel || high === 0 || windowHigh === 0) return;
    session.covered = Math.max(0, 1 - panel.offsetTop / windowHigh);
    return () => {
      session.covered = 0;
    };
  });

  function choose(id: string): void {
    session.act({ type: 'choose', choiceId: id });
  }

  function onkeydown(event: KeyboardEvent): void {
    if (!passage || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!done && (event.code === 'Space' || event.code === 'Enter' || event.code === 'KeyE')) {
      event.preventDefault();
      shown = Infinity;
      return;
    }
    const choice = done ? passage.choices[Number(event.key) - 1] : undefined;
    if (choice) choose(choice.id);
  }
</script>

<svelte:window {onkeydown} bind:innerHeight={windowHigh} />

{#if passage}
  <section
    class="dialogue panel"
    aria-label={passage.title}
    bind:this={panel}
    bind:offsetHeight={high}
  >
    <h1>
      {passage.title}
      {#if passage.speaker.id !== PLAYER_ID}<small>with {passage.speaker.name}</small>{/if}
    </h1>
    <!-- Reading on by clicking is a shortcut; keys do the same. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="text" onclick={() => (shown = Infinity)}>
      {#each parts as { said, rest }, i (i)}
        <p><Slanted text={said} /><span class="rest"><Slanted text={rest} /></span></p>
      {/each}
    </div>
    {#if session.game && session.game.notices.length > 0 && done}
      <p class="notices">{session.game.notices.join(' ')}</p>
    {/if}
    <ol role="list" class:waiting={!done}>
      {#each passage.choices as choice, i (choice.id)}
        <li>
          <button disabled={!done} onclick={() => choose(choice.id)}>
            <span class="number">{i + 1}</span>
            <span>
              {#each choice.labels as label (label)}<span class="label">{label}</span>{/each}
              <Slanted text={choice.text} />
              {#if choice.test}
                <small>{choice.test.skill}, {choice.test.chance}% for {choice.test.who}</small>
              {/if}
              {#if choice.hours > 0}
                <small>{choice.hours} {choice.hours === 1 ? 'hour' : 'hours'}</small>
              {/if}
            </span>
          </button>
        </li>
      {/each}
    </ol>
  </section>
{/if}

<style>
  .dialogue {
    position: absolute;
    left: 50%;
    bottom: clamp(0.5rem, 3vh, 2rem);
    width: min(56rem, calc(100vw - 1rem));
    max-height: 62vh;
    overflow-y: auto;
    transform: translateX(-50%);
    animation: rise 0.35s ease-out;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translate(-50%, 1.5rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dialogue {
      animation: none;
    }
  }

  h1 {
    margin: 0 0 0.5rem;
    font-size: 1.15rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.05em;
    color: var(--rust);
  }

  .text p {
    margin: 0 0 0.7em;
  }

  .rest {
    visibility: hidden;
  }

  .notices {
    margin: 0 0 0.7em;
    font-style: italic;
    color: #6d3a22;
  }

  ol {
    display: grid;
    gap: 0.15rem;
    margin: 0.75rem 0 0;
    padding: 0.6rem 0 0;
    list-style: none;
    border-top: 1px solid var(--edge);
    transition: opacity 0.25s;
  }

  ol.waiting {
    opacity: 0;
  }

  li button {
    display: flex;
    gap: 0.7rem;
    align-items: first baseline;
    width: 100%;
    padding: 0.3rem 0.5rem;
    text-align: left;
    background: none;
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
  }

  li button:hover,
  li button:focus-visible {
    color: #f8edcd;
    background: var(--rust);
  }

  .number {
    min-width: 1ch;
    color: var(--rust);
  }

  li button:hover .number,
  li button:focus-visible .number {
    color: inherit;
  }

  small {
    margin-left: 0.35rem;
    font-style: italic;
    white-space: nowrap;
  }

  .label {
    margin-right: 0.4rem;
    padding: 0.05rem 0.45rem;
    font-size: 0.85rem;
    color: var(--parchment);
    background: var(--leather);
    border-radius: 0.2rem;
  }
</style>
