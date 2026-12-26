<!--
  How a fight ended: what it is called, what it means, whatever is handed in
  (injuries, experience, later), and one button that leaves the field.

  Depends on: core/fight (types).
-->
<script lang="ts" module>
  import type { Fight } from '../../core/fight';

  /** Every way a fight can end, as the player sees it. */
  type Outcome = NonNullable<Fight['ending']>['kind'] | 'robbed' | 'beaten';

  /** What each is called, and what it means. The rules behind it are in core/fight/wounds.ts. */
  const OUTCOMES: Readonly<Record<Outcome, { title: string; means: string }>> = {
    won: {
      title: 'The field is yours',
      means: 'Nobody is left to stand against you.',
    },
    lost: {
      title: 'Nobody is left standing',
      means: 'Whoever lies here does not get up again.',
    },
    robbed: {
      title: 'Left lying in the road',
      means: 'They wanted what you carry, not your lives. Whoever still breathes will wake, hurt.',
    },
    beaten: {
      title: 'You are helped up',
      means: 'Nobody meant to kill anybody. You are winded, and sit down for a while.',
    },
    fled: {
      title: 'You got away',
      means: 'The fight is behind you, and so are they.',
    },
    yielded: {
      title: 'You laid down your arms',
      means: 'The fighting is over. What comes of it is in their hands now.',
    },
    parted: {
      title: 'Both sides draw back',
      means: 'Nobody has the heart to go on. Each goes their own way.',
    },
  };
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    ending,
    hurt,
    friendly = false,
    aftermath,
    leave,
  }: {
    ending: NonNullable<Fight['ending']>;
    /** Whether someone of the party lies downed and lives. */
    hurt: boolean;
    /** Whether it was a fight in which nobody means to kill. */
    friendly?: boolean;
    /** What the fight leaves behind: injuries, experience, spoils. */
    aftermath?: Snippet | undefined;
    leave: () => void;
  } = $props();

  const outcome = $derived(
    OUTCOMES[
      ending.robbed ? 'robbed' : friendly && ending.kind === 'lost' ? 'beaten' : ending.kind
    ],
  );

  /** The panel itself takes the focus, not the button, so that a key still held does not leave. */
  function focus(element: HTMLElement): void {
    element.focus();
  }
</script>

<div class="panel ended" role="dialog" aria-labelledby="fight-ended" tabindex="-1" use:focus>
  <h1 id="fight-ended">{outcome.title}</h1>
  <p>
    {outcome.means}
    {#if hurt && !friendly && ending.kind !== 'lost'}Whoever went down and still breathes will live,
      with an injury.{/if}
  </p>
  {@render aftermath?.()}
  <button onclick={leave}>Leave the field <kbd>Enter</kbd></button>
</div>

<style>
  .ended {
    width: min(27rem, calc(100vw - 2rem));
    max-height: calc(100dvh - 2rem);
    padding: 1.6rem 2rem;
    overflow-y: auto;
    text-align: center;
    pointer-events: auto;
    animation: settle 0.6s ease-out;
  }

  .ended:focus-visible {
    outline: none;
  }

  .ended.panel h1 {
    margin: 0 0 0.6rem;
    font-size: 1.6rem;
    font-weight: normal;
    line-height: 1.2;
    color: var(--rust);
  }

  p {
    margin: 0 0 1rem;
    text-wrap: balance;
  }

  button {
    padding: 0.4rem 1.4rem;
    color: #f4e6bf;
    background: var(--leather);
    border: 1px solid var(--ink);
    border-radius: 0.2rem;
    cursor: pointer;
  }

  button:hover,
  button:focus-visible {
    background: var(--rust);
  }

  kbd {
    margin-left: 0.3rem;
    font: inherit;
    font-size: 0.75rem;
    opacity: 0.8;
  }

  @keyframes settle {
    from {
      opacity: 0;
      transform: translateY(0.75rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ended {
      animation: none;
    }
  }
</style>
