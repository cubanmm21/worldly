<!--
  The words beside the pointer: the chance, the damage, why, where it leads, and
  what to beware of. Follows the pointer without covering whoever is under it.

  Depends on: pointer.ts.
-->
<script lang="ts">
  import { placeBeside, type Pointed, type Size } from './pointer';

  let {
    at,
    pointed,
    screen,
  }: {
    at: { readonly x: number; readonly y: number };
    pointed: Pointed;
    screen: Size;
  } = $props();

  let width = $state(0);
  let height = $state(0);
  const place = $derived(placeBeside(at, { width, height }, screen));
  /** Movement alone needs only a small tag. */
  const slight = $derived(!pointed.chance && pointed.title === undefined);

  /** Signed, with a real minus. */
  const signed = (amount: number): string =>
    amount < 0 ? `−${String(-amount)}` : `+${String(amount)}`;
</script>

<div
  class="words"
  class:slight
  aria-hidden="true"
  bind:offsetWidth={width}
  bind:offsetHeight={height}
  style:transform="translate({Math.round(place.x)}px, {Math.round(place.y)}px)"
>
  {#if pointed.title !== undefined}<p class="title">{pointed.title}</p>{/if}
  {#if pointed.problem !== undefined}
    <p class="not">{pointed.problem}</p>
  {/if}
  {#if pointed.chance}
    <p class="chance"><b>{pointed.chance.percent}%</b> {pointed.chance.of}</p>
  {/if}
  {#if pointed.damage !== undefined}<p>{pointed.damage}</p>{/if}
  {#each pointed.leads as lead (lead)}<p class="lead">{lead}</p>{/each}
  {#if pointed.reasons.length > 0}
    <ul role="list">
      {#each pointed.reasons as { id, text, amount } (id)}
        <li class:against={amount < 0}><span>{signed(amount)}</span> {text}</li>
      {/each}
    </ul>
  {/if}
  {#if pointed.metres !== undefined}<p class="metres">{pointed.metres}</p>{/if}
  {#each pointed.warnings as warning (warning)}<p class="warning">{warning}</p>{/each}
</div>

<style>
  .words {
    position: absolute;
    top: 0;
    left: 0;
    box-sizing: border-box;
    width: max-content;
    max-width: 14rem;
    padding: 0.45rem 0.75rem 0.55rem;
    line-height: 1.3;
    color: var(--ink);
    background: #f1e3bd;
    border: 1px solid var(--leather);
    border-radius: 0.25rem;
    box-shadow: 0 3px 12px rgb(0 0 0 / 0.45);
    pointer-events: none;
  }

  .slight {
    padding: 0.15rem 0.6rem;
  }

  p {
    margin: 0;
  }

  .title {
    font-size: 0.9rem;
    font-style: italic;
  }

  .chance b {
    font-size: 1.9rem;
    font-weight: normal;
    line-height: 1.1;
    color: var(--rust);
  }

  .lead {
    font-style: italic;
  }

  ul {
    margin: 0.3rem 0 0;
    padding: 0.3rem 0 0;
    font-size: 0.82rem;
    list-style: none;
    border-top: 1px solid #a8926a;
  }

  li {
    display: grid;
    grid-template-columns: 2.1rem 1fr;
  }

  li span {
    font-variant-numeric: tabular-nums;
    color: #44521c;
  }

  .against span {
    color: #8a3517;
  }

  .metres {
    font-variant-numeric: tabular-nums;
  }

  .warning {
    margin-top: 0.3rem;
    padding: 0.1rem 0.5rem;
    color: #f8edcd;
    background: #8a3517;
  }

  .slight .warning {
    margin: 0.2rem -0.35rem 0.2rem;
  }
</style>
