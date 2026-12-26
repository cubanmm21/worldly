<!--
  The Assets room of the editor: every asset of the game, one at a time, large,
  with what can be chosen for it, and a mark with a note. The asset is part of
  the address, so that a reload or a link shows the same one.

  Depends on: catalogue.ts, options.ts, makers.ts, viewer.ts, marking.svelte.ts,
  List.svelte, Details.svelte, Flat.svelte.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { ASSETS, CATALOGUE, type Asset } from './catalogue';
  import Details from './Details.svelte';
  import { further, isListed, type Filters } from './filters';
  import Flat from './Flat.svelte';
  import List from './List.svelte';
  import { makerOf } from './makers';
  import { marking } from './marking.svelte';
  import { choicesFor, type Picks } from './options';
  import { theViewer, type Findings, type Viewer } from './viewer';
  import type { Verdict } from '../marks';

  /** Seconds that one press of the step keys moves on. */
  const STEP = 1 / 30;

  /** The asset the address names, such as "#assets/weapon/longsword". */
  const inAddress = (): Asset | undefined => ASSETS.get(location.hash.replace(/^#assets\//, ''));
  // Safe: the catalogue is never empty.
  const first = CATALOGUE[0] as Asset;

  let asset = $state.raw(inAddress() ?? first);
  let filters = $state<Filters>({ search: '', kind: 'all', mark: 'all' });
  let picks = $state.raw<Picks>({});
  let hour = $state(15);
  let isPlaying = $state(true);
  let pace = $state(1);
  let hasPerson = $state(true);
  let goesOn = $state(true);
  let findings = $state.raw<Findings>();
  let problem = $state('');

  let host: HTMLElement;
  let list: { focusSearch: () => void };
  let details: { focusNote: () => void };
  let viewer = $state.raw<Viewer>();
  let lastKind = '';

  const listed = $derived(CATALOGUE.filter((a) => isListed(a, filters, marking.of(a.id)?.verdict)));
  const maker = $derived(makerOf(asset, choicesFor(asset, picks)));

  function choose(next: Asset | undefined): void {
    if (!next) return;
    asset = next;
    history.replaceState(null, '', `#assets/${next.id}`);
  }

  const go = (by: 1 | -1): void => {
    choose(further(CATALOGUE, new Set(listed), asset, by));
  };

  function judge(verdict: Verdict): void {
    marking.judge(asset.id, verdict);
    if (verdict === 'rework') details.focusNote();
    else if (goesOn) go(1);
  }

  /** Looks at one side, in degrees around it and down on it. */
  const look = (turn?: number, pitch?: number): void => viewer?.frame(turn, pitch);

  function step(seconds: number): void {
    isPlaying = false;
    viewer?.step(seconds);
  }

  /** What each key does while no field is being typed in. */
  const KEYS: Readonly<Record<string, () => void>> = {
    ArrowDown: () => {
      go(1);
    },
    ArrowUp: () => {
      go(-1);
    },
    j: () => {
      go(1);
    },
    k: () => {
      go(-1);
    },
    g: () => {
      judge('good');
    },
    r: () => {
      judge('rework');
    },
    c: () => {
      marking.clear(asset.id);
    },
    n: () => {
      details.focusNote();
    },
    '/': () => {
      list.focusSearch();
    },
    ' ': () => (isPlaying = !isPlaying),
    '.': () => {
      step(STEP);
    },
    f: () => {
      look();
    },
    h: () => (hasPerson = !hasPerson),
    1: () => {
      look(0, 4);
    },
    2: () => {
      look(90, 4);
    },
    3: () => {
      look(180, 4);
    },
    4: () => {
      look(0, 80);
    },
  };

  function press(event: KeyboardEvent): void {
    const { target, key } = event;
    if (event.ctrlKey || event.metaKey || event.altKey || !(target instanceof HTMLElement)) return;
    const isTyping =
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLInputElement && ['search', 'text'].includes(target.type));
    if (isTyping) {
      if (key === 'Escape') target.blur();
      // Enter is done with the note, and Shift+Enter a new line in it.
      if (key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        target.blur();
        if (target instanceof HTMLTextAreaElement && goesOn) go(1);
      }
      return;
    }
    // Sliders and lists use the arrows themselves, and buttons the space bar.
    const isField = target instanceof HTMLSelectElement || target instanceof HTMLInputElement;
    if (isField && key.startsWith('Arrow')) return;
    const hasSpace =
      isField || target instanceof HTMLButtonElement || target instanceof HTMLAudioElement;
    if (key === ' ' && hasSpace) return;
    const act = Object.hasOwn(KEYS, key) ? KEYS[key] : undefined;
    if (!act) return;
    event.preventDefault();
    act();
  }

  /** Asks before the page is closed while something is not saved. */
  function leave(event: BeforeUnloadEvent): void {
    marking.flush();
    if (marking.state !== 'saved') event.preventDefault();
  }

  onMount(() => {
    try {
      viewer = theViewer();
      viewer.attach(host);
    } catch (error) {
      problem = `This computer shows no 3D picture. ${String(error)}`;
    }
    return () => {
      viewer?.detach();
      marking.flush();
    };
  });

  $effect(() => {
    const make = maker;
    const { kind } = asset;
    if (!viewer) return;
    untrack(() => {
      findings = undefined;
      problem = '';
      if (!make) {
        viewer?.clear();
        lastKind = '';
        return;
      }
      viewer?.show(make, kind !== lastKind, {
        made: (found) => (findings = found),
        failed: (reason) => (problem = `This could not be shown. ${reason}`),
      });
      lastKind = kind;
    });
  });

  $effect(() => {
    if (!viewer) return;
    viewer.hour = hour;
    viewer.isPlaying = isPlaying;
    viewer.pace = pace;
    viewer.hasPerson = hasPerson;
  });
</script>

<svelte:window
  onkeydown={press}
  onhashchange={() => {
    choose(inAddress() ?? asset);
  }}
  onbeforeunload={leave}
/>

<div class="room">
  <List bind:this={list} bind:filters {listed} chosen={asset.id} onchoose={choose} />
  <section>
    <div class="view" class:hidden={!maker} bind:this={host}></div>
    {#if !maker}<Flat {asset} />{/if}
    {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
  </section>
  <Details
    bind:this={details}
    bind:picks
    bind:hour
    bind:isPlaying
    bind:pace
    bind:hasPerson
    bind:goesOn
    {asset}
    {findings}
    isModel={maker !== null}
    onjudge={judge}
    onchoose={choose}
    onlook={look}
    onstep={() => {
      step(STEP);
    }}
  />
</div>

<style>
  .room {
    color-scheme: dark;
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: clamp(220px, 20vw, 320px) minmax(0, 1fr) clamp(240px, 20vw, 320px);
  }

  section {
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  .view {
    position: absolute;
    inset: 0;
    overflow: hidden;
    cursor: grab;
  }

  .view:active {
    cursor: grabbing;
  }

  .hidden {
    visibility: hidden;
  }

  .problem {
    position: absolute;
    top: 1rem;
    left: 1rem;
    right: 1rem;
    margin: 0;
    padding: 0.6rem 0.9rem;
    background: #6b2f20;
    border-radius: 0.3rem;
  }

  /* Fields and buttons look alike in the whole room. */
  .room :global(:is(input[type='search'], textarea, select, .button)) {
    box-sizing: border-box;
    width: 100%;
    padding: 0.28rem 0.45rem;
    color: inherit;
    font: inherit;
    font-size: 13px;
    background: #2a2723;
    border: 1px solid #4a443b;
    border-radius: 0.25rem;
  }

  .room :global(.button) {
    cursor: pointer;
  }

  .room :global(.button:hover) {
    background: #3a352e;
  }

  .room :global(:focus-visible) {
    outline: 2px solid #d9b25c;
    outline-offset: 1px;
  }
</style>
