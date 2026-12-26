<!--
  Shows what is no model: pictures of the manifest, the signs of a fight, and
  music, which plays from its own controls.

  Depends on: catalogue.ts, content/assets.ts, ui/music.svelte.ts, ui/fight (its signs).
-->
<script lang="ts">
  import { assetUrl } from '../../../content/assets';
  import Emblem from '../../fight/Emblem.svelte';
  import Mark from '../../fight/Mark.svelte';
  import type { MarkId } from '../../fight/markPaths';
  import { trackUrl, type Track } from '../../music.svelte';
  import type { Asset } from './catalogue';

  let { asset }: { asset: Asset } = $props();

  /** Sizes at which signs are shown, in pixels: as in the game, and larger. */
  const SIZES = [16, 32, 160];
  let width = $state(0);
  let height = $state(0);
</script>

<div class="flat" class:sound={asset.kind === 'music'}>
  {#if asset.kind === 'picture'}
    <img
      src={assetUrl(asset.key)}
      alt={asset.about}
      bind:naturalWidth={width}
      bind:naturalHeight={height}
    />
    <p>{width} by {height} pixels</p>
  {:else if asset.kind === 'icon'}
    <div class="signs">
      {#each SIZES as pixels (pixels)}
        <div style:width="{pixels}px" style:font-size="{pixels / 0.8}px">
          {#if asset.key.startsWith('emblem-')}
            <Emblem initials="Ab" side={asset.key === 'emblem-party' ? 'party' : 'foes'} />
          {:else}
            <!-- Safe: the catalogue takes these keys from the same table. -->
            <Mark id={asset.key as MarkId} />
          {/if}
        </div>
      {/each}
    </div>
  {:else}
    {@const url = trackUrl(asset.key as Track)}
    {#if url}
      {#key url}<audio src={url} controls></audio>{/key}
    {:else}
      <p>
        The file is not on this computer. Until there are final tracks, they lie in
        placeholders/music, which is not in the repository (docs/design/audio.md).
      </p>
    {/if}
  {/if}
</div>

<style>
  .flat {
    --ink: #33261c;
    position: absolute;
    inset: 0;
    display: grid;
    gap: 0.5rem;
    place-content: center;
    justify-items: center;
    padding: 2rem;
    color: var(--ink);
    background: #e6d9b8;
  }

  .sound {
    color: inherit;
    background: none;
  }

  img {
    max-width: 100%;
    max-height: calc(100vh - 10rem);
    min-width: min(20rem, 100%);
    object-fit: contain;
  }

  p {
    max-width: 30rem;
    margin: 0;
  }

  .signs {
    display: flex;
    gap: 3rem;
    align-items: center;
    line-height: 1;
  }

  audio {
    width: min(32rem, 60vw);
  }
</style>
