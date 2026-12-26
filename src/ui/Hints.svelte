<!--
  Hints: teaches a new player to walk, look around, run, and open the map, one
  at a time. Each is shown until it has been done once, and then never again on
  this computer. The words are in content/data/hints.json; talking is taught by
  the prompt that shows beside whoever can be talked to.

  Depends on: content/gameData.ts, core/schema.ts (checking what was
  remembered), platform/preferences.ts, stage/stage.ts (types).
-->
<script lang="ts">
  import { hintLines } from '../content/gameData';
  import { z } from '../core/schema';
  import { loadPreference, savePreference } from '../platform/preferences';
  import type { Lesson } from './stage/stage';

  let {
    done,
    quiet,
  }: {
    /** What the player did last. */
    done: Lesson | undefined;
    /** Whether something else has their attention. */
    quiet: boolean;
  } = $props();

  /** How long a hint stays after it has been done, in milliseconds, so that it can be read. */
  const LINGER = 1500;

  const remembered = z.array(z.string().max(40)).max(40).safeParse(loadPreference('learnt'));
  let learnt = $state<readonly string[]>(remembered.success ? remembered.data : []);
  const hint = $derived(hintLines.find((h) => !learnt.includes(h.id)));

  $effect(() => {
    const lesson = done;
    if (lesson === undefined || learnt.includes(lesson)) return;
    const timer = setTimeout(
      () => {
        learnt = [...learnt, lesson];
        savePreference('learnt', learnt);
      },
      hint?.id === lesson ? LINGER : 0,
    );
    return () => {
      clearTimeout(timer);
    };
  });
</script>

{#if hint && !quiet}
  {#key hint.id}
    <p class="hint" class:done={done === hint.id} role="status">{hint.text}</p>
  {/key}
{/if}

<style>
  .hint {
    position: absolute;
    left: 50%;
    bottom: 1.75rem;
    width: max-content;
    max-width: calc(100vw - 2rem);
    margin: 0;
    padding: 0.4rem 1.1rem;
    text-align: center;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.72);
    border-radius: 0.3rem;
    transform: translateX(-50%);
    transition: opacity 1s;
    pointer-events: none;
    animation: appear 0.6s ease-out 0.4s backwards;
  }

  .done {
    opacity: 0.4;
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }
</style>
