<!--
  The list of the Assets room: every asset that fits the search and the
  filters, under the name of its kind, with a dot for its mark.

  Depends on: catalogue.ts, marking.svelte.ts.
-->
<script lang="ts">
  import { CATALOGUE, KIND_IDS, KINDS, type Asset } from './catalogue';
  import { marking } from './marking.svelte';
  import type { Filters } from './filters';

  let {
    filters = $bindable(),
    listed,
    chosen,
    onchoose,
  }: {
    filters: Filters;
    /** The assets that fit, in order. */
    listed: readonly Asset[];
    /** The ID of the asset that is shown. */
    chosen: string;
    onchoose: (asset: Asset) => void;
  } = $props();

  let search: HTMLInputElement;
  let rows: HTMLElement;

  const groups = [...new Set(KIND_IDS.map((id) => KINDS[id].group))].map((name) => ({
    name,
    kinds: KIND_IDS.filter((id) => KINDS[id].group === name).map((id) => ({
      id,
      name: KINDS[id].name,
      count: CATALOGUE.filter(({ kind }) => kind === id).length,
    })),
  }));

  /** The listed assets by kind. */
  const sections = $derived(
    KIND_IDS.map((kind) => ({ kind, assets: listed.filter((a) => a.kind === kind) })).filter(
      ({ assets }) => assets.length > 0,
    ),
  );
  const marks = $derived(marking.all);
  const known = new Set(CATALOGUE.map(({ id }) => id));
  const seen = $derived(marks.filter(({ asset }) => known.has(asset)));
  const rework = $derived(seen.filter(({ verdict }) => verdict === 'rework').length);
  /** Marks of what is no longer in the game. They stay until somebody clears them. */
  const lost = $derived(marks.filter(({ asset }) => !known.has(asset)));

  /** Puts the cursor in the search field. */
  export function focusSearch(): void {
    search.focus();
    search.select();
  }

  // Keeps the chosen row in view when it was reached by keys.
  $effect(() => {
    rows.querySelector(`[data-id="${CSS.escape(chosen)}"]`)?.scrollIntoView({ block: 'nearest' });
  });
</script>

<aside>
  <div class="filters">
    <input
      bind:this={search}
      bind:value={filters.search}
      type="search"
      placeholder="Search ( / )"
      aria-label="Search"
    />
    <div class="pair">
      <select bind:value={filters.kind} aria-label="Kind">
        <option value="all">Every kind ({CATALOGUE.length})</option>
        {#each groups as group (group.name)}
          <optgroup label={group.name}>
            <option value="group:{group.name}">All of {group.name.toLowerCase()}</option>
            {#each group.kinds as kind (kind.id)}
              <option value={kind.id}>{kind.name} ({kind.count})</option>
            {/each}
          </optgroup>
        {/each}
      </select>
      <select bind:value={filters.mark} aria-label="Mark">
        <option value="all">Any mark</option>
        <option value="none">Not marked</option>
        <option value="good">Good</option>
        <option value="rework">Needs rework</option>
      </select>
    </div>
    <p>
      {listed.length} listed. {seen.length} of {CATALOGUE.length} looked at, {rework} to rework.
    </p>
  </div>
  <div class="rows" bind:this={rows}>
    {#each sections as { kind, assets } (kind)}
      <h2>{KINDS[kind].group}: {KINDS[kind].name.toLowerCase()} <span>{assets.length}</span></h2>
      {#each assets as asset (asset.id)}
        {@const mark = marking.of(asset.id)}
        <button
          type="button"
          tabindex="-1"
          data-id={asset.id}
          aria-current={asset.id === chosen ? 'true' : undefined}
          title={mark?.note || undefined}
          onclick={() => {
            onchoose(asset);
          }}
        >
          <i class={mark?.verdict ?? 'none'}></i>
          <span>{asset.name}</span>
          {#if mark?.note}<em>note</em>{/if}
        </button>
      {/each}
    {:else}
      <p class="empty">Nothing fits.</p>
    {/each}
    {#if lost.length > 0}
      <h2>Marked, but gone from the game</h2>
      {#each lost as { asset } (asset)}
        <p class="lost">
          {asset}
          <button
            type="button"
            onclick={() => {
              marking.clear(asset);
            }}
          >
            Clear
          </button>
        </p>
      {/each}
    {/if}
  </div>
</aside>

<style>
  aside {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
    border-right: 1px solid #3b3731;
  }

  .filters {
    display: grid;
    gap: 0.4rem;
    padding: 0.6rem;
    border-bottom: 1px solid #3b3731;
  }

  .pair {
    display: grid;
    grid-template-columns: 3fr 2fr;
    gap: 0.4rem;
  }

  @media (width < 1300px) {
    .pair {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  p {
    margin: 0;
    color: #b5ab9b;
    font-size: 12px;
  }

  .rows {
    padding-bottom: 1rem;
    overflow-y: auto;
  }

  h2 {
    position: sticky;
    top: 0;
    margin: 0;
    padding: 0.45rem 0.7rem 0.2rem;
    color: #b5ab9b;
    font-size: 12px;
    font-weight: 600;
    background: #1f1d1a;
  }

  h2 span {
    font-weight: 400;
  }

  .rows > button {
    /* Never under the heading that stays on top. */
    scroll-margin: 2rem 0;
    display: flex;
    gap: 0.5rem;
    align-items: center;
    width: 100%;
    padding: 0.16rem 0.7rem;
    color: inherit;
    font: inherit;
    font-size: 13px;
    text-align: left;
    background: none;
    border: 0;
    border-radius: 0;
    cursor: pointer;
  }

  .rows > button:hover {
    background: #2a2723;
  }

  .rows > button[aria-current] {
    background: #4a4238;
  }

  .rows > button span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  em {
    margin-left: auto;
    color: #b5ab9b;
    font-size: 11px;
    font-style: normal;
  }

  /* The dot of the mark: empty, filled, or a square, so that not only the colour differs. */
  i {
    flex: none;
    box-sizing: border-box;
    width: 0.6rem;
    height: 0.6rem;
    border: 1px solid #6d655a;
    border-radius: 50%;
  }

  .good {
    background: #7fae5a;
    border-color: #7fae5a;
  }

  .rework {
    background: #e0913f;
    border-color: #e0913f;
    border-radius: 0;
  }

  .empty,
  .lost {
    padding: 0.4rem 0.7rem;
  }
</style>
