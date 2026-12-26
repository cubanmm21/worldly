<!--
  The world editor: two rooms under one bar. "Assets" shows every asset of the
  game and keeps marks on them; "World" is for placing things by hand. The
  room is part of the address, so that a reload stays in it.

  Depends on: see/See.svelte, place/Place.svelte.
-->
<script lang="ts">
  import Place from './place/Place.svelte';
  import See from './see/See.svelte';

  const ROOMS = { assets: 'Assets', world: 'World' } as const;
  type Room = keyof typeof ROOMS;

  const roomInAddress = (): Room => (location.hash.startsWith('#world') ? 'world' : 'assets');
  let room = $state<Room>(roomInAddress());
</script>

<svelte:window onhashchange={() => (room = roomInAddress())} />

<div class="editor">
  <header>
    <h1>Worldly editor</h1>
    <nav>
      {#each Object.entries(ROOMS) as [id, name] (id)}
        <a href="#{id}" aria-current={room === id ? 'page' : undefined}>{name}</a>
      {/each}
    </nav>
  </header>
  <main>
    {#if room === 'world'}<Place />{:else}<See />{/if}
  </main>
</div>

<style>
  :global(body) {
    margin: 0;
    overflow: hidden;
  }

  .editor {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    height: 100vh;
    color: #ece6da;
    background: #1f1d1a;
    font:
      14px/1.4 system-ui,
      sans-serif;
  }

  header {
    display: flex;
    gap: 1.5rem;
    align-items: center;
    padding: 0.4rem 0.9rem;
    border-bottom: 1px solid #3b3731;
  }

  h1 {
    margin: 0;
    font-size: 0.95rem;
    font-weight: 600;
  }

  nav {
    display: flex;
    gap: 0.25rem;
  }

  a {
    padding: 0.25rem 0.8rem;
    color: inherit;
    text-decoration: none;
    border-radius: 0.3rem;
  }

  a[aria-current] {
    background: #4a4238;
  }

  main {
    position: relative;
    min-height: 0;
  }
</style>
