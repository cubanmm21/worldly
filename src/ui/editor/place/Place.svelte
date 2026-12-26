<!--
  The World room of the editor: the template world, in which the owner places
  things by hand. On the left what can be put down, on the right what is
  picked, above them undo and save, and below what the mouse does.

  Depends on: workbench.svelte.ts (everything it does), Picked.svelte.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import Picked from './Picked.svelte';
  import { nameOf } from './items';
  import { Workbench } from './workbench.svelte';

  let host = $state<HTMLElement | undefined>();
  let bench = $state.raw<Workbench | undefined>();
  let problem = $state<string | undefined>();
  let search = $state('');
  /** The headings of the list that are open. */
  let open = $state<Record<string, boolean>>({ Growing: true, Things: true });

  $effect(() => {
    const picture = host;
    if (!picture) return;
    let made: Workbench | undefined;
    let isGone = false;
    // Building the village takes a few seconds, so the words that say so must be drawn first.
    const wait = setTimeout(() => {
      if (isGone) return;
      try {
        made = untrack(
          () => new Workbench(picture, (error) => (problem = `Drawing stopped. ${String(error)}`)),
        );
        bench = made;
        // For looking around from the browser's console while developing.
        Object.assign(window, { worldlyPlace: made });
      } catch (error) {
        problem = `The world could not be built. ${String(error)}`;
      }
    }, 60);
    return () => {
      isGone = true;
      clearTimeout(wait);
      made?.dispose();
      bench = undefined;
    };
  });

  /** Milliseconds that good news stays. What went wrong stays until the next act. */
  const NEWS = 7000;
  $effect(() => {
    const said = bench?.message;
    if (!said || said.isBad) return;
    const wait = setTimeout(() => {
      if (bench?.message === said) bench.message = undefined;
    }, NEWS);
    return () => {
      clearTimeout(wait);
    };
  });

  const shelves = $derived(
    (bench?.shelves ?? []).map((shelf) => ({
      ...shelf,
      offers: shelf.offers.filter((o) =>
        o.name.toLowerCase().includes(search.toLowerCase().trim()),
      ),
    })),
  );

  /** Whether someone is writing, so that the keys belong to that. */
  const isWriting = ({ target }: Event): boolean =>
    target instanceof HTMLInputElement && target.type !== 'range';

  function keyDown(event: KeyboardEvent): void {
    const isSave = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's';
    if (!bench || (isWriting(event) && !isSave)) return;
    if (bench.key(event)) event.preventDefault();
  }

  function press(event: PointerEvent): void {
    // A box being written in keeps its number, and gives the keys back.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    host?.setPointerCapture(event.pointerId);
    bench?.press(event);
  }

  function beforeLeaving(event: BeforeUnloadEvent): void {
    if (bench?.isDirty) event.preventDefault();
  }
</script>

<svelte:window
  onkeydown={keyDown}
  onkeyup={(e: KeyboardEvent) => bench?.keyUp(e)}
  onblur={() => bench?.forgetKeys()}
  onbeforeunload={beforeLeaving}
/>

<div class="room">
  <div class="bar">
    <button disabled={!bench?.history.past.length} title="Ctrl+Z" onclick={() => bench?.undo()}>
      ↶ Undo
    </button>
    <button disabled={!bench?.history.future.length} title="Ctrl+Y" onclick={() => bench?.redo()}>
      ↷ Redo
    </button>
    <button
      class="save"
      disabled={!bench?.isDirty || bench.saving}
      title="Ctrl+S"
      onclick={() => void bench?.save()}
    >
      {bench?.saving ? 'Saving…' : 'Save'}
    </button>
    {#if bench}
      <span class="state" class:dirty={bench.isDirty}>
        {bench.isDirty ? 'Not saved yet' : 'Everything is saved'}
      </span>
      {#if bench.isDirty}
        <button class="quiet" onclick={() => bench?.revert()}>Go back to what is saved</button>
      {/if}
      <span class="gap"></span>
      <label>
        Time of day
        <input type="range" min="0" max="23.9" step="0.1" bind:value={bench.hour} />
        <output>{Math.floor(bench.hour)}:00</output>
      </label>
      <button title="H" onclick={() => bench?.goHome()}>To the village</button>
    {/if}
  </div>

  <aside class="list" aria-label="What can be put down">
    <input type="search" placeholder="Find something to put down" bind:value={search} />
    <div class="shelves">
      {#each shelves as shelf (shelf.name)}
        {#if shelf.offers.length > 0}
          <details
            open={search !== '' || (open[shelf.name] ?? false)}
            ontoggle={(e) => {
              if (search === '') open[shelf.name] = e.currentTarget.open;
            }}
          >
            <summary>{shelf.name}</summary>
            <div class="offers">
              {#each shelf.offers as offer (offer.id)}
                <button
                  aria-pressed={bench?.placing?.offer === offer.id}
                  onclick={() => bench?.offer(offer)}
                >
                  {offer.name}
                </button>
              {/each}
            </div>
          </details>
        {/if}
      {/each}
    </div>
  </aside>

  <div
    class="picture"
    role="application"
    aria-label="The template world"
    style:cursor={bench?.cursor}
    bind:this={host}
    onpointerdown={press}
    onpointermove={(e) => bench?.move(e)}
    onpointerup={(e) => bench?.release(e)}
    onpointercancel={() => bench?.cancel()}
    onpointerleave={() => bench?.leave()}
    onwheel={(e) => {
      e.preventDefault();
      bench?.zoom(e);
    }}
    oncontextmenu={(e) => e.preventDefault()}
  >
    {#if problem}
      <p class="cover">{problem}</p>
    {:else if !bench}
      <p class="cover">Building the village…</p>
    {/if}
    {#if bench?.message}
      <p class="message" class:bad={bench.message.isBad} role="status">{bench.message.text}</p>
    {/if}
  </div>

  <aside class="about" aria-label="What is picked">
    {#if bench}
      <Picked {bench} />
      {#if bench.lost > 0}
        <p class="note">
          {bench.lost} of the saved changes no longer find their thing in the village. They do no harm.
        </p>
      {/if}
      {#if bench.flagged.length > 0}
        <section>
          <h2>Worth another look</h2>
          <ul>
            {#each bench.flagged as { item, troubles } (JSON.stringify(item.ref))}
              <li>
                <button class="link" onclick={() => bench?.show(item)}>{nameOf(item)}</button>
                {troubles.join(' ')}
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {/if}
  </aside>

  <p class="help">
    {#if bench?.placing}
      <b>Click</b> to put it down, as often as you like. <b>Q E</b> turn · <b>L</b> another look ·
      <b>Shift</b> grid{#if bench.placing.item.kind === 'clearing'}
        · <b>[ ]</b> size{/if} · <b>Esc</b> done
    {:else if bench?.picked}
      <b>Drag it</b> to move, or its round handle to turn (<b>Shift</b> snaps) · <b>Q E</b> turn ·
      <b>C</b> copy · <b>L</b> another look · <b>Delete</b> remove · <b>F</b> go to it · <b>Esc</b> let
      go
    {:else}
      <b>Click</b> something to pick it · <b>Drag</b> the ground to move · <b>Right drag</b> to look
      around · <b>Wheel</b> to zoom · <b>W A S D</b> to walk (<b>Shift</b> faster) · <b>H</b> back to
      the village
    {/if}
  </p>
</div>

<style>
  .room {
    display: grid;
    grid-template: auto minmax(0, 1fr) auto / 13.5rem minmax(0, 1fr) 15.5rem;
    height: 100%;
    color-scheme: dark;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    grid-column: 1 / -1;
    gap: 0.5rem;
    align-items: center;
    padding: 0.4rem 0.9rem;
    border-bottom: 1px solid #3b3731;
  }

  .gap {
    flex: 1;
  }

  .bar label {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .bar input {
    width: 8rem;
    accent-color: #ffc24a;
  }

  .bar output {
    min-width: 2.8rem;
    font-variant-numeric: tabular-nums;
  }

  .state {
    margin-left: 0.4rem;
    color: #a9c98c;
  }

  .state.dirty {
    color: #ffc24a;
  }

  aside {
    min-height: 0;
    overflow-y: auto;
    padding: 0.7rem;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    border-right: 1px solid #3b3731;
  }

  .shelves {
    min-height: 0;
    overflow-y: auto;
  }

  .about {
    border-left: 1px solid #3b3731;
  }

  summary {
    padding: 0.35rem 0;
    font-weight: 600;
    cursor: pointer;
  }

  .offers {
    display: grid;
    gap: 1px;
    padding-bottom: 0.5rem;
  }

  .offers button {
    text-align: left;
    background: none;
    border-color: transparent;
  }

  .offers button:hover {
    background: #35302a;
  }

  .picture {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    touch-action: none;
    user-select: none;
  }

  .picture :global(canvas) {
    position: absolute;
    display: block;
  }

  /* The picture is added after these, and must not cover them. */
  .cover,
  .message {
    z-index: 1;
  }

  .cover {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    margin: 0;
    padding: 2rem;
    font-size: 1.1rem;
  }

  .message {
    position: absolute;
    bottom: 0.9rem;
    left: 50%;
    width: max-content;
    max-width: min(34rem, 90%);
    margin: 0;
    padding: 0.5rem 0.9rem;
    background: #24391fee;
    border-radius: 0.4rem;
    transform: translateX(-50%);
    pointer-events: none;
  }

  .message.bad {
    background: #6a2a1dee;
  }

  .help {
    grid-column: 1 / -1;
    margin: 0;
    padding: 0.4rem 0.9rem;
    color: #c3baa9;
    border-top: 1px solid #3b3731;
  }

  .help b {
    color: #ece6da;
  }

  h2 {
    margin: 1.2rem 0 0.4rem;
    font-size: 0.95rem;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    margin-bottom: 0.5rem;
    color: #e8b8a4;
  }

  .note {
    color: #c3baa9;
  }

  .room :global(button),
  .room :global(input:not([type='range'])) {
    padding: 0.3rem 0.65rem;
    color: inherit;
    font: inherit;
    background: #35302a;
    border: 1px solid #554d43;
    border-radius: 0.3rem;
  }

  .room :global(button) {
    cursor: pointer;
  }

  .room :global(button:hover:not(:disabled)) {
    background: #453f37;
  }

  .room :global(button:disabled) {
    cursor: default;
    opacity: 0.45;
  }

  .room :global(:focus-visible) {
    outline: 2px solid #ffc24a;
    outline-offset: 1px;
  }

  .room button[aria-pressed='true'],
  .room button.save:not(:disabled) {
    color: #241c0c;
    font-weight: 600;
    background: #ffc24a;
  }

  .room button.quiet,
  .room button.link {
    padding: 0.2rem 0.3rem;
    text-decoration: underline;
    background: none;
    border: none;
  }

  .room button.link {
    padding: 0;
    color: #ece6da;
  }
</style>
