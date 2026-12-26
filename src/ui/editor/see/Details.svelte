<!--
  The right side of the Assets room: what is shown, what is thought of it, what
  can be chosen for it, and how to look at it.

  Depends on: catalogue.ts, options.ts, marking.svelte.ts, viewer.ts (types).
-->
<script lang="ts">
  import type { Verdict } from '../marks';
  import { ASSETS, buildingId, KINDS, type Asset } from './catalogue';
  import { marking } from './marking.svelte';
  import { optionsOf, pickOf, type Option, type Picks } from './options';
  import type { Findings } from './viewer';

  let {
    asset,
    findings,
    isModel,
    picks = $bindable(),
    hour = $bindable(),
    isPlaying = $bindable(),
    pace = $bindable(),
    hasPerson = $bindable(),
    goesOn = $bindable(),
    onjudge,
    onchoose,
    onlook,
    onstep,
  }: {
    asset: Asset;
    findings: Findings | undefined;
    /** Whether it is in the 3D picture, and not flat or a sound. */
    isModel: boolean;
    picks: Picks;
    hour: number;
    isPlaying: boolean;
    pace: number;
    hasPerson: boolean;
    /** Whether marking goes on to the next asset. */
    goesOn: boolean;
    onjudge: (verdict: Verdict) => void;
    onchoose: (asset: Asset | undefined) => void;
    onlook: (turn?: number, pitch?: number) => void;
    onstep: () => void;
  } = $props();

  const SIDES = [
    ['Front', 0, 4],
    ['Side', 90, 4],
    ['Behind', 180, 4],
    ['Above', 0, 80],
  ] as const;
  const STATES = { saved: '', waiting: 'Saving', failed: '' } as const;

  let note: HTMLTextAreaElement;
  const mark = $derived(marking.of(asset.id));
  const options = $derived(optionsOf(asset, picks));
  const clock = $derived(
    `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`,
  );
  const metres = (n: number): string => (n < 1 ? `${Math.round(n * 100)} cm` : `${n.toFixed(1)} m`);

  /** The size of what is shown, as a sentence. */
  function sizeOf({ size }: Findings): string {
    if (!size) return '';
    const [wide, high, deep] = size;
    return `${metres(wide)} wide, ${metres(high)} high, ${metres(deep)} deep.`;
  }

  /** Puts the cursor in the note. */
  export function focusNote(): void {
    note.focus();
  }

  function pick(option: Option, value: string): void {
    // A building in another style is another asset, with a mark of its own.
    if (option.id === 'style' && asset.kind === 'building') {
      onchoose(ASSETS.get(buildingId(value, asset.key)));
    } else picks = { ...picks, [option.id]: value };
  }
</script>

<aside>
  <div>
    <h2>{asset.name}</h2>
    <p class="id">{KINDS[asset.kind].name}: {asset.id}</p>
    {#if asset.about}<p>{asset.about}</p>{/if}
  </div>

  <div class="mark">
    <div class="pair">
      <button
        type="button"
        class="button good"
        aria-pressed={mark?.verdict === 'good'}
        onclick={() => {
          onjudge('good');
        }}
      >
        Good <kbd>G</kbd>
      </button>
      <button
        type="button"
        class="button rework"
        aria-pressed={mark?.verdict === 'rework'}
        onclick={() => {
          onjudge('rework');
        }}
      >
        Needs rework <kbd>R</kbd>
      </button>
    </div>
    <textarea
      bind:this={note}
      rows="3"
      maxlength="1000"
      placeholder="What should change? ( N )"
      aria-label="Note"
      value={mark?.note ?? ''}
      oninput={({ currentTarget }) => {
        marking.write(asset.id, currentTarget.value);
      }}
      onblur={() => {
        marking.flush();
      }}></textarea>
    <p class="row">
      <label><input type="checkbox" bind:checked={goesOn} /> Go on to the next</label>
      {#if mark}
        <button
          type="button"
          class="link"
          onclick={() => {
            marking.clear(asset.id);
          }}
        >
          Clear the mark
        </button>
      {/if}
      <span>{STATES[marking.state]}</span>
    </p>
    {#if marking.state === 'failed'}
      <p class="problem" role="alert">
        {marking.problem}
        <button
          type="button"
          class="link"
          onclick={() => {
            marking.flush();
          }}
        >
          Try again
        </button>
      </p>
    {/if}
  </div>

  {#if options.length > 0}
    <div class="options">
      {#each options as option (option.id)}
        <label for="option-{option.id}">{option.label}</label>
        <select
          id="option-{option.id}"
          value={pickOf(option, picks)}
          onchange={({ currentTarget }) => {
            pick(option, currentTarget.value);
          }}
        >
          {#each option.choices as { value, label } (value)}
            <option {value}>{label}</option>
          {/each}
        </select>
      {/each}
      <span></span>
      <button type="button" class="link" onclick={() => (picks = {})}>All as usual</button>
    </div>
  {/if}

  {#if isModel}
    <div class="view">
      <label class="hour">
        <span>Hour <b>{clock}</b></span>
        <input type="range" min="0" max="24" step="0.25" bind:value={hour} />
      </label>
      <div class="four">
        {#each SIDES as [name, turn, pitch], i (name)}
          <button
            type="button"
            class="button"
            title="Key {i + 1}"
            onclick={() => {
              onlook(turn, pitch);
            }}
          >
            {name}
          </button>
        {/each}
      </div>
      <div class="play">
        <button type="button" class="button" onclick={() => (isPlaying = !isPlaying)}>
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button type="button" class="button" onclick={onstep}>Step</button>
        <select bind:value={pace} aria-label="Speed">
          <option value={1}>Full speed</option>
          <option value={0.5}>Half speed</option>
          <option value={0.2}>A fifth</option>
        </select>
      </div>
      {#if findings?.scaled}
        <label>
          <input type="checkbox" bind:checked={hasPerson} /> A person of 1.75 m for scale
        </label>
      {/if}
    </div>

    <div class="facts">
      {#if findings}
        {#each findings.facts as fact (fact)}<p>{fact}.</p>{/each}
        <p>
          {sizeOf(findings)}
          {findings.triangles.toLocaleString('en')} triangles, built in {Math.round(findings.took)} ms.
        </p>
      {:else}<p>Building it.</p>{/if}
    </div>
  {/if}

  <dl>
    <dt>↑ ↓</dt>
    <dd>Previous, next</dd>
    <dt>G R C</dt>
    <dd>Good, needs rework, clear</dd>
    <dt>N Enter</dt>
    <dd>Write a note, finish it</dd>
    <dt>Space .</dt>
    <dd>Pause, one step on</dd>
    <dt>1 to 4, F</dt>
    <dd>Look from a side, all of it</dd>
    <dt>H /</dt>
    <dd>Person for scale, search</dd>
    <dt>Mouse</dt>
    <dd>Drag to turn, wheel to zoom, right drag to move</dd>
  </dl>
</aside>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    min-height: 0;
    padding: 0.7rem;
    overflow-y: auto;
    font-size: 13px;
    border-left: 1px solid #3b3731;
  }

  h2 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 600;
  }

  p {
    margin: 0.15rem 0 0;
    overflow-wrap: anywhere;
  }

  .id,
  .facts,
  dl {
    color: #b5ab9b;
    font-size: 12px;
  }

  .mark,
  .view {
    display: grid;
    gap: 0.4rem;
  }

  .pair,
  .four,
  .play {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    gap: 0.35rem;
  }

  .four {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .play {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.6fr);
  }

  .view .four .button {
    padding-inline: 0.1rem;
  }

  .mark .good[aria-pressed='true'] {
    color: #16200d;
    background: #7fae5a;
  }

  .mark .rework[aria-pressed='true'] {
    color: #2a1705;
    background: #e0913f;
  }

  kbd {
    margin-left: 0.2rem;
    font: inherit;
    opacity: 0.65;
  }

  textarea {
    resize: vertical;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.8rem;
    align-items: center;
  }

  .link {
    padding: 0;
    color: #d9b25c;
    font: inherit;
    text-align: left;
    text-decoration: underline;
    background: none;
    border: 0;
    cursor: pointer;
  }

  .problem {
    padding: 0.4rem 0.5rem;
    background: #6b2f20;
    border-radius: 0.25rem;
  }

  .options {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.35rem 0.6rem;
    align-items: center;
  }

  .mark,
  .view {
    grid-template-columns: minmax(0, 1fr);
  }

  .hour {
    display: grid;
  }

  input[type='range'] {
    width: 100%;
    margin: 0.2rem 0;
  }

  input[type='checkbox'],
  input[type='range'] {
    accent-color: #d9b25c;
  }

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.1rem 0.7rem;
    margin: auto 0 0;
  }

  dt {
    white-space: nowrap;
  }

  dd {
    margin: 0;
  }
</style>
