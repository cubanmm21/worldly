<!--
  A text of the story, with what stands between *stars* in slanted letters.

  Depends on: slanted.ts.
-->
<script lang="ts">
  import { piecesOf, type Piece } from './slanted';

  /** The text, or the pieces of it that are to be shown. */
  let { text }: { text: string | readonly Piece[] } = $props();

  const pieces = $derived(typeof text === 'string' ? piecesOf(text) : text);
</script>

{#each pieces as piece, i (i)}{#if piece.slanted}<em>
      {piece.text}
    </em>{:else}{piece.text}{/if}{/each}
