<!--
  What is picked in the World room, or about to be put down: its name, what
  is wrong with its place, its numbers, and what can be done with it.

  Depends on: workbench.svelte.ts, items.ts, draft.ts.
-->
<script lang="ts">
  import { canCopy, type Change } from './draft';
  import { degreesOf, nameOf, wayOf, words, type Item } from './items';
  import { canTurn, hasLooks, type Workbench } from './workbench.svelte';

  let { bench }: { bench: Workbench } = $props();

  const item = $derived(bench.placing?.item ?? bench.picked);
  const isPlacing = $derived(bench.placing !== undefined);
  /** Whether it is new, so that its size can be chosen. What the layout holds keeps its size. */
  const isOwn = $derived(item !== undefined && 'own' in item.ref);

  /** One number that can be changed. */
  interface Dial {
    readonly name: string;
    readonly value: number;
    readonly step: number;
    readonly least: number;
    readonly most: number;
    readonly change: (value: number) => Change;
  }

  /** The numbers of an item. While it hangs on the pointer, it has no place yet. */
  function dialsOf(one: Item): Dial[] {
    const [east, north] = one.at;
    const [width, depth] = one.size;
    const dial = (
      name: string,
      value: number,
      [step, least, most]: readonly [number, number, number],
      change: Dial['change'],
    ): Dial => ({ name, value: Math.round(value * 100) / 100, step, least, most, change });
    const PLACE = [0.5, -800, 800] as const;
    const dials: Dial[] = [];
    if (!isPlacing) {
      dials.push(
        dial('East', east, PLACE, (n) => ({ at: [n, north] })),
        dial('North', north, PLACE, (n) => ({ at: [east, n] })),
      );
      if (canTurn(one)) {
        dials.push(
          dial('Faces, in °', degreesOf(one.faces), [5, 0, 360], (n) => ({ faces: wayOf(n) })),
        );
      }
    }
    if (one.kind === 'plant') {
      dials.push(dial('Size', one.scale ?? 1, [0.05, 0.3, 3], (scale) => ({ scale })));
    }
    if (one.kind === 'clearing') {
      dials.push(dial('Radius', width / 2, [0.5, 0.5, 200], (n) => ({ size: [n * 2, n * 2] })));
    }
    if (isOwn && (one.kind === 'building' || one.kind === 'field')) {
      const SIZE = [0.5, 3, 80] as const;
      dials.push(
        dial('Width', width, SIZE, (n) => ({ size: [n, depth] })),
        dial('Depth', depth, SIZE, (n) => ({ size: [width, n] })),
      );
    }
    if (isOwn && one.kind === 'building') {
      dials.push(dial('Floors', one.floors ?? 1, [1, 1, 3], (n) => ({ floors: Math.round(n) })));
    }
    return dials;
  }

  function turnDial(dial: Dial, input: HTMLInputElement): void {
    const { valueAsNumber } = input;
    if (Number.isFinite(valueAsNumber)) {
      const by = dial.change(Math.min(dial.most, Math.max(dial.least, valueAsNumber)));
      if (isPlacing) bench.resize(by);
      else bench.change(by, `dial ${dial.name}`);
    }
    // What was typed may not have been allowed.
    input.value = String(dial.value);
  }
</script>

{#if item}
  <h2>{isPlacing ? `New: ${nameOf(item).toLowerCase()}` : nameOf(item)}</h2>
  <p class="from">
    {#if isPlacing}
      Click where it should go.
    {:else if 'grown' in item.ref}
      It grew here by chance. Moving or removing it works all the same.
    {:else if item.kind === 'camp'}
      Everything in the camp moves with it. Click a tent to pick only that.
    {:else if item.camp !== undefined}
      Part of the {words(item.camp).toLowerCase()}, and measured from its middle.
    {:else if isOwn}
      Put here by hand.
    {/if}
  </p>
  {#each bench.troubles as trouble (trouble)}
    <p class="trouble">{trouble}</p>
  {/each}

  <div class="dials">
    {#each dialsOf(item) as dial (dial.name)}
      <label>
        {dial.name}
        <input
          type="number"
          step={dial.step}
          min={dial.least}
          max={dial.most}
          value={dial.value}
          onchange={(e) => turnDial(dial, e.currentTarget)}
          onkeydown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
          }}
        />
      </label>
    {/each}
  </div>

  <div class="deeds">
    {#if canTurn(item)}
      <button title="Q" onclick={() => bench.turn(-15)}>⟲ Turn left</button>
      <button title="E" onclick={() => bench.turn(15)}>⟳ Turn right</button>
    {/if}
    {#if hasLooks(item)}
      <button title="L" onclick={() => bench.look()}>Another look</button>
    {/if}
    {#if !isPlacing}
      {#if canCopy(item)}
        <button title="C" onclick={() => bench.copy()}>Copy</button>
      {/if}
      <button class="remove" title="Delete" onclick={() => bench.remove()}>
        {item.kind === 'clearing' ? 'Let it grow again' : 'Remove'}
      </button>
    {/if}
  </div>
{:else}
  <h2>Nothing is picked</h2>
  <p class="from">
    Click a house, a thing, or a tree to pick it. Or choose something on the left to put it down.
  </p>
  <p class="from">
    {bench.count === 0
      ? 'Nothing was changed by hand yet.'
      : `Changed by hand so far: ${bench.count}.`}
    What you save here is in every campaign.
  </p>
{/if}

<style>
  h2 {
    margin: 0 0 0.3rem;
    font-size: 1.05rem;
  }

  .from {
    margin: 0 0 0.7rem;
    color: #c3baa9;
  }

  .trouble {
    margin: 0 0 0.4rem;
    padding: 0.35rem 0.6rem;
    background: #5a2c20;
    border-radius: 0.3rem;
  }

  .dials {
    display: grid;
    gap: 0.35rem;
    margin: 0.8rem 0;
  }

  .dials label {
    display: grid;
    grid-template-columns: 1fr 6.5rem;
    align-items: center;
  }

  .dials input {
    width: 100%;
    box-sizing: border-box;
    font-variant-numeric: tabular-nums;
  }

  .deeds {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.4rem;
  }

  .deeds .remove {
    border-color: #8a4a38;
  }
</style>
