<!--
  The bar of actions: one button for each thing the fighter can do, with a
  picture, its name, its key, and its cost, a "More" list for the rare ones, and End turn. What is not
  possible now is grey, and says why. Yielding and fleeing ask once more.

  It draws and reports; FightControls.svelte decides and holds the keys.

  Depends on: actions.ts, Mark.svelte, view.ts (types), content/assets.ts.
-->
<script lang="ts">
  import { assetUrl } from '../../content/assets';
  import { costInWords, type ActionItem, type Hint, type Bar, iconOf } from './actions';
  import Mark from './Mark.svelte';
  import type { Aim } from './view';

  let {
    bar,
    aim,
    waiting,
    done,
    open = $bindable(),
    asking = $bindable(),
    choose,
    confirm,
    list,
    end,
    explain,
  }: {
    bar: Bar;
    aim: Aim;
    /** Something is still moving: nothing can be chosen yet. */
    waiting: boolean;
    /** Nothing is left to do but end the turn. */
    done: boolean;
    /** Whether the rare actions are shown. */
    open: boolean;
    /** What waits for a yes. */
    asking: ActionItem | undefined;
    choose: (item: ActionItem) => void;
    confirm: (item: ActionItem) => void;
    /** Opens the list of targets. */
    list: () => void;
    end: () => void;
    explain: (over: HTMLElement, hint: Hint | undefined) => void;
  } = $props();

  /** Whether someone nearby could be saved by something that found no room on the bar. */
  const canHelp = $derived(bar.more.some((i) => i.id === 'steady' && i.problem === undefined));

  /** Whether a click in the world would now do this. */
  function isChosen({ does, problem }: ActionItem): boolean {
    if (!does.aim || problem !== undefined || does.aim.kind !== aim.kind) return false;
    return (
      does.aim.kind !== 'ability' ||
      (aim.kind === 'ability' && aim.abilityId === does.aim.abilityId)
    );
  }

  const hintOf = (item: ActionItem): Hint => ({
    title: item.name,
    about: item.about,
    cost: costInWords(item.cost),
    problem: item.problem,
  });

  /** All that the button and its hint show, for a screen reader. */
  const spoken = (item: ActionItem, key?: number): string =>
    [
      `${item.name}${key === undefined ? '' : `, key ${String(key)}`}.`,
      item.problem === undefined ? '' : `Not now: ${item.problem}`,
      item.about,
      costInWords(item.cost),
    ].join(' ');

  /** Puts the focus on a new element, so that the keyboard is where the question is. */
  function focus(element: HTMLElement): void {
    element.focus();
  }
</script>

{#snippet picture(id: string)}
  <img class="icon" src={assetUrl(id)} alt="" width="28" height="28" draggable="false" />
{/snippet}

{#snippet button(item: ActionItem, key?: number)}
  <button
    class="item"
    class:chosen={isChosen(item)}
    aria-disabled={item.problem !== undefined || waiting}
    aria-pressed={item.does.aim ? isChosen(item) : undefined}
    aria-label={spoken(item, key)}
    onclick={() => choose(item)}
    onpointerenter={(e) => explain(e.currentTarget, hintOf(item))}
    onpointerleave={(e) => explain(e.currentTarget, undefined)}
    onfocus={(e) => explain(e.currentTarget, hintOf(item))}
    onblur={(e) => explain(e.currentTarget, undefined)}
  >
    <span class="key">{key}</span>
    {@render picture(item.icon)}
    <span class="name">{item.name}</span>
    <span class="cost">
      {#if item.cost.action}<Mark id="action" />{/if}
      {#if item.cost.quick}<Mark id="quick" />{/if}
      {#if item.cost.stamina}<span class="stamina">
          <Mark id="stamina" />{item.cost.stamina}
        </span>{/if}
    </span>
  </button>
{/snippet}

<div class="actions" role="group" aria-label="Actions" class:waiting>
  {#if asking?.ask}
    <div class="ask" role="alertdialog" aria-label={asking.ask.question}>
      <p>{asking.ask.question}</p>
      <button
        class="plain"
        onclick={() => {
          if (asking) confirm(asking);
        }}
      >
        {asking.ask.yes}
      </button>
      <button class="plain" use:focus onclick={() => (asking = undefined)}>{asking.ask.no}</button>
    </div>
  {:else}
    {#each bar.main as item, i (item.id)}{@render button(item, i + 1)}{/each}
    <div class="rare">
      {#if open}
        <div class="drawer" role="group" aria-label="More actions">
          {#each bar.more as item (item.id)}{@render button(item)}{/each}
        </div>
      {/if}
      <button class="item" aria-expanded={open} onclick={() => (open = !open)}>
        <span class="key">0</span>
        {@render picture(iconOf('more'))}
        <span class="name">More</span>
        <span class="cost">
          {#if canHelp}help{/if}
        </span>
      </button>
    </div>
    <button class="item" onclick={list} aria-label="Choose a target from a list, key T">
      <span class="key">T</span>
      {@render picture(iconOf('targets'))}
      <span class="name">Targets</span>
    </button>
    <button class="end" class:done aria-disabled={waiting} onclick={end}>
      End turn <kbd>Space</kbd>
    </button>
  {/if}
</div>

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    align-items: stretch;
    transition: opacity 0.2s;
  }

  .waiting {
    opacity: 0.55;
  }

  .item {
    position: relative;
    display: grid;
    gap: 0.05rem;
    justify-items: center;
    align-content: space-between;
    box-sizing: border-box;
    min-width: 4.3rem;
    min-height: 3.1rem;
    padding: 0.25rem 0.5rem 0.25rem;
    line-height: 1.15;
    color: var(--ink);
    background: #f1e3bd;
    border: 1px solid rgb(58 42 30 / 0.55);
    border-radius: 0.2rem;
    cursor: pointer;
  }

  /* A little to the left, so that the cost has room beside it. */
  .icon {
    width: 1.75rem;
    height: 1.75rem;
    margin-right: 0.6rem;
    border-radius: 0.2rem;
  }

  .name {
    font-size: 0.9rem;
    white-space: nowrap;
  }

  .key {
    position: absolute;
    top: 0.12rem;
    left: 0.3rem;
    font-size: 0.7rem;
    color: #7c3517;
  }

  .cost {
    position: absolute;
    top: 0.16rem;
    right: 0.28rem;
    display: grid;
    gap: 0.12rem;
    justify-items: end;
    font-size: 0.72rem;
    line-height: 1;
    color: #7c3517;
  }

  .stamina {
    display: flex;
    gap: 0.1rem;
    align-items: center;
    color: #3c515d;
  }

  .item:hover:not([aria-disabled='true']),
  .item:focus-visible:not([aria-disabled='true']),
  .item[aria-expanded='true'] {
    background: #fdf6e0;
    border-color: var(--rust);
  }

  .item[aria-disabled='true'] {
    color: #6b5c48;
    background: rgb(205 185 140 / 0.45);
    border-style: dashed;
    cursor: not-allowed;
  }

  .item[aria-disabled='true'] .icon {
    opacity: 0.45;
    filter: saturate(0.4);
  }

  .item[aria-disabled='true'] :is(.key, .cost, .stamina) {
    color: #7d6d57;
  }

  /* Chosen: inked in, with a rule underneath. */
  .item.chosen {
    color: #f8edcd;
    background: var(--rust);
    border-color: var(--ink);
    box-shadow: inset 0 -3px 0 #f1cf8f;
  }

  /* Ink lines need something light beneath them. */
  .item.chosen .icon {
    background: #f8edcd;
  }

  .item.chosen :is(.key, .cost, .stamina) {
    color: #f8edcd;
  }

  .rare {
    position: relative;
  }

  .drawer {
    position: absolute;
    right: 0;
    bottom: calc(100% + 0.4rem);
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.25rem;
    width: max-content;
    padding: 0.4rem;
    background: var(--parchment);
    border: 1px solid var(--leather);
    border-radius: 0.25rem;
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.45);
  }

  .end {
    margin-left: auto;
    padding: 0.35rem 1rem;
    color: #f4e6bf;
    background: var(--leather);
    border: 1px solid var(--ink);
    border-radius: 0.2rem;
    cursor: pointer;
  }

  .end:hover,
  .end:focus-visible,
  .end.done {
    background: var(--rust);
  }

  kbd {
    margin-left: 0.3rem;
    font: inherit;
    font-size: 0.75rem;
    opacity: 0.8;
  }

  .ask {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.75rem;
    align-items: center;
    width: 100%;
    min-height: 3.1rem;
  }

  .ask p {
    margin: 0;
    font-size: 1.05rem;
  }

  .plain {
    padding: 0.3rem 1.1rem;
    background: #f1e3bd;
    border: 1px solid var(--leather);
    border-radius: 0.2rem;
    cursor: pointer;
  }

  .plain:hover,
  .plain:focus-visible {
    color: #f8edcd;
    background: var(--rust);
  }

  @media (max-width: 48rem) {
    .item {
      flex: 1 1 4rem;
      min-width: 0;
      padding-inline: 0.3rem;
    }

    .item .name {
      line-height: 1;
      white-space: normal;
    }

    .rare {
      display: flex;
      flex: 1 1 4rem;
    }

    .end {
      flex: 2 1 8rem;
      margin: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .actions {
      transition: none;
    }
  }
</style>
