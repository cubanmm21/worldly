<!--
  Something to read, on paper: set in the type of the Crown, with its rule and
  seal, or written by hand. A click beside it, Escape, or E puts it away.

  Depends on: core/keepsakes.ts (type), game.svelte.ts (the session),
  Slanted.svelte.
-->
<script lang="ts">
  import type { GameSession } from './game.svelte';
  import Slanted from './Slanted.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  const paper = $derived(
    session.mode === 'reading' ? session.content.papers[session.game?.reading ?? ''] : undefined,
  );
  const paragraphs = $derived(paper?.text?.split(/\n\s*\n/) ?? []);
  const [head, ...rows] = $derived(paper?.rows ?? []);
  let sheet = $state<HTMLElement | undefined>();

  $effect(() => {
    if (paper) sheet?.focus();
  });

  function close(): void {
    session.act({ type: 'read', paperId: null });
  }

  function onkeydown(event: KeyboardEvent): void {
    if (!paper || event.repeat || !['Escape', 'KeyE', 'Enter', 'Space'].includes(event.code))
      return;
    event.preventDefault();
    // The menu would open on Escape otherwise.
    event.stopImmediatePropagation();
    close();
  }
</script>

<svelte:window onkeydowncapture={onkeydown} />

{#if paper}
  <div class="veil">
    <button class="beside" tabindex="-1" aria-hidden="true" onclick={close}></button>
    <div
      class="sheet {paper.hand}"
      role="dialog"
      aria-label={paper.title}
      tabindex="-1"
      bind:this={sheet}
    >
      {#if paper.heading}<h1>{paper.heading}</h1>{/if}
      {#if head}
        <table>
          <thead>
            <tr>
              {#each head as cell, i (i)}<th scope="col">{cell}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each rows as row, r (r)}
              <tr>
                {#each row as cell, i (i)}<td><Slanted text={cell} /></td>{/each}
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
      {#each paragraphs as text, i (i)}<p><Slanted {text} /></p>{/each}
      {#if paper.signed}<p class="signed">{paper.signed}</p>{/if}
      <button class="link-button" onclick={close}>Put it away</button>
    </div>
  </div>
{/if}

<style>
  .veil {
    z-index: 2;
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgb(20 14 10 / 0.6);
    animation: come 0.35s ease-out;
  }

  .beside {
    position: absolute;
    inset: 0;
    background: none;
    border: none;
  }

  .sheet {
    position: relative;
    box-sizing: border-box;
    width: min(34rem, calc(100vw - 2rem));
    max-height: calc(100vh - 3rem);
    padding: 2.25rem 2.5rem 1.5rem;
    overflow-y: auto;
    color: var(--ink);
    background:
      radial-gradient(ellipse at 20% 10%, rgb(255 250 230 / 0.6), transparent 55%),
      linear-gradient(#efe2be, #e3d0a0);
    box-shadow:
      0 0 0 1px rgb(120 90 50 / 0.5),
      0 18px 50px rgb(0 0 0 / 0.6);
    outline: none;
    user-select: text;
  }

  .sheet p {
    margin: 0 0 0.8rem;
    line-height: 1.5;
  }

  h1 {
    margin: 0 0 1.1rem;
    font-size: 1.35rem;
  }

  /* The Crown's papers all look the same: that is the point of them. */
  .official {
    outline: 1px solid rgb(43 33 24 / 0.55);
    outline-offset: -0.9rem;
  }

  .official h1 {
    padding-bottom: 0.7rem;
    font-weight: normal;
    font-variant-caps: small-caps;
    letter-spacing: 0.12em;
    text-align: center;
    border-bottom: 3px double currentcolor;
  }

  .official p {
    text-align: justify;
    hyphens: auto;
  }

  .handwritten {
    rotate: -0.6deg;
    font-family: 'Segoe Print', 'Bradley Hand', 'Ink Free', 'Comic Sans MS', cursive;
    font-size: 0.98rem;
    color: #33291f;
  }

  .handwritten h1 {
    font-size: 1.15rem;
  }

  table {
    width: 100%;
    margin-bottom: 1rem;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 0.2rem 0.5rem 0.2rem 0;
    text-align: left;
    vertical-align: top;
    border-bottom: 1px solid rgb(43 33 24 / 0.25);
  }

  th {
    font-style: italic;
    font-weight: normal;
    border-bottom-color: currentcolor;
  }

  .sheet .signed {
    margin-top: 1.4rem;
    text-align: right;
    font-style: italic;
  }

  .sheet .link-button {
    display: block;
    margin: 0.5rem auto 0;
    font-family: Georgia, 'Iowan Old Style', 'Palatino Linotype', serif;
  }

  @keyframes come {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .veil {
      animation: none;
    }
  }
</style>
