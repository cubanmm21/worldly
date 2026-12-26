<!--
  The emblem of a fighter: their letters on a round disc for the party, or on a
  pointed shield for its enemies, so that sides differ in shape and not only in
  colour. Purely a picture; whoever uses it writes the name beside it.

  Depends on: core/fight (types).
-->
<script lang="ts">
  import type { Side } from '../../core/fight';

  let { initials, side }: { initials: string; side: Side } = $props();
</script>

<svg viewBox="0 0 40 40" class={side} aria-hidden="true">
  {#if side === 'party'}
    <circle class="field" cx="20" cy="20" r="17.5" />
    <circle class="rule" cx="20" cy="20" r="14.5" />
    <text x="20" y="21">{initials}</text>
  {:else}
    <path
      class="field"
      d="M3.5 4.5 L20 2 L36.5 4.5 V20 C36.5 29 28 35.5 20 38.5 C12 35.5 3.5 29 3.5 20 Z"
    />
    <path
      class="rule"
      d="M6.5 7.2 L20 5.2 L33.5 7.2 V20 C33.5 27 26.5 32.5 20 35.2 C13.5 32.5 6.5 27 6.5 20 Z"
    />
    <text x="20" y="19">{initials}</text>
  {/if}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
  }

  .field {
    stroke: var(--ink);
    stroke-width: 1.6;
  }

  .party .field {
    fill: #4d5a2a;
  }

  .foes .field {
    fill: #8a3f22;
  }

  .rule {
    fill: none;
    stroke: rgb(244 230 191 / 0.55);
    stroke-width: 1;
  }

  text {
    fill: #f8edcd;
    font-size: 15px;
    text-anchor: middle;
    dominant-baseline: central;
  }
</style>
