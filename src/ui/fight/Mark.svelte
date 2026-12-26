<!--
  The small signs of a fight: what an action costs (a disc for the action, a
  lozenge for the quick one, a drop for stamina), and one for each condition.
  Purely pictures; whoever uses one writes or labels what it means.

  To add a sign: a path in markPaths.ts.

  Depends on: markPaths.ts.
-->
<script lang="ts">
  import { MARK_PATHS, type MarkId } from './markPaths';

  let { id, spent = false }: { id: MarkId; spent?: boolean } = $props();
</script>

<svg viewBox="0 0 16 16" class={id} class:spent aria-hidden="true"><path d={MARK_PATHS[id]} /></svg>

<style>
  svg {
    display: inline-block;
    flex: none;
    width: 0.8em;
    height: 0.8em;
    vertical-align: -0.05em;
  }

  path {
    fill: currentColor;
    stroke: currentColor;
    stroke-width: 1;
    stroke-linejoin: round;
  }

  /* Spent: only the outline is left, struck through by whoever shows it. */
  .spent path {
    fill: none;
    stroke-width: 1.4;
  }
</style>
