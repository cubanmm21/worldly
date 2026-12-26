<!--
  The small signs of a fight: what an action costs (a disc for the action, a
  lozenge for the quick one, a drop for stamina), and one for each condition.
  Purely pictures; whoever uses one writes or labels what it means.

  To add a sign: a path on a field of 16 by 16 in `PATHS`.

  Depends on: core/fight (types).
-->
<script lang="ts" module>
  import type { ConditionId } from '../../core/fight';

  /** Every sign there is. */
  export type MarkId = 'action' | 'quick' | 'stamina' | ConditionId;

  const PATHS: Readonly<Record<MarkId, string>> = {
    action: 'M8 2 A6 6 0 1 1 7.99 2 Z',
    quick: 'M8 1 L15 8 L8 15 L1 8 Z',
    stamina: 'M9.5 1 L3.5 9 H7.5 L6.5 15 L12.5 7 H8.5 Z',
    // A drop.
    bleeding: 'M8 1 C11 6 13 8 13 10.5 A5 5 0 0 1 3 10.5 C3 8 5 6 8 1 Z',
    // A star.
    stunned: 'M8 1 L9.8 6 L15 6.2 L10.9 9.4 L12.4 14.6 L8 11.6 L3.6 14.6 L5.1 9.4 L1 6.2 L6.2 6 Z',
    // Someone lying down: a head and a body on the ground.
    prone: 'M3 6 A2 2 0 1 1 2.99 6 Z M6 7 H15 V10 H6 Z M1 12 H15 V13.5 H1 Z',
    // A shield.
    guarding: 'M2 2 H14 V8 C14 11.5 11 14 8 15 C5 14 2 11.5 2 8 Z',
    // Upright spears behind a line.
    holding:
      'M3 1 L4.5 4 V10 H7.2 V4 L8 1 L8.8 4 V10 H11.5 V4 L13 1 L14.5 4 V10 H15 V13 H1 V10 H1.5 V4 Z',
    // An eye.
    marked:
      'M1 8 C4 3 12 3 15 8 C12 13 4 13 1 8 Z M8 5.6 A2.4 2.4 0 1 0 8.01 5.6 Z M8 7 A1 1 0 1 1 7.99 7 Z',
    // The same, struck through.
    blinded: 'M1 8 C4 4 12 4 15 8 C12 12 4 12 1 8 Z M2 13 L13 2 L14.4 3.4 L3.4 14.4 Z',
    // An arrow in the ground.
    pinned: 'M7 1 H9 V8 H12.5 L8 13 L3.5 8 H7 Z M1 13.5 H15 V15 H1 Z',
    // A feather.
    nimble: 'M14 1 C7 1 3 5 3 11 L1 15 L3 14 L5 12 C11 12 14 8 14 1 Z',
    // Two arrowheads, away.
    fleeing: 'M1 2 L8 8 L1 14 V10 L3.5 8 L1 6 Z M8 2 L15 8 L8 14 V10 L10.5 8 L8 6 Z',
  };
</script>

<script lang="ts">
  let { id, spent = false }: { id: MarkId; spent?: boolean } = $props();
</script>

<svg viewBox="0 0 16 16" class={id} class:spent aria-hidden="true"><path d={PATHS[id]} /></svg>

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
