<!--
  Stand-in for the controls of a fight (M3-03), until they are merged.
-->
<script lang="ts">
  import type { GameContent } from '../../core/content';
  import type { FightControls, FightView } from './view';

  let { view, controls }: { view: FightView; controls: FightControls; content: GameContent } =
    $props();
</script>

<div style="position:absolute;bottom:1rem;left:1rem;background:#e8d5a8;padding:0.5rem">
  {view.yours ? 'Your turn' : 'Theirs'}
  {view.preview?.problem ?? view.preview?.odds?.chance ?? ''}
  <button onclick={() => controls.act({ type: 'end' })}>End turn</button>
  {#if view.bout.fight.ending}
    {view.bout.fight.ending.kind}
    <button onclick={() => controls.leave()}>Leave</button>
  {/if}
</div>
