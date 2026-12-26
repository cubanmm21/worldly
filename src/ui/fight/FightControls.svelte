<!--
  The controls of a fight, over the 3D world: who acts after whom along the top,
  the one whose turn it is and what they can do along the bottom, words beside
  the pointer, what has happened, and how it ended. The middle stays free.

  Fills whatever it is put in, which must be as large as the world's picture and
  lie over it (`position: relative` or `absolute`). It lets the mouse through
  everywhere but on its own cards and buttons.

  Keys: 1 to 9 choose an action, 0 opens the rare ones, T lists the targets,
  Space ends the turn (or hurries, while others act), Escape goes back one step.
  Keys that it uses do not reach the rest of the game.

  Depends on: view.ts (what it sees and may do), the parts and pure functions of
  this folder, core/fight, core/content.ts (types).
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import type { GameContent } from '../../core/content';
  import { aimedAt, currentFighter, isPlayed } from '../../core/fight';
  import Acting from './Acting.svelte';
  import { itemsOf, type ActionItem, type Hint } from './actions';
  import Actions from './Actions.svelte';
  import { choicesFor, type Choice } from './choices';
  import Emblem from './Emblem.svelte';
  import FightEnd from './FightEnd.svelte';
  import FightLog from './FightLog.svelte';
  import { namesOf, possessive } from './names';
  import { pointedAt } from './pointer';
  import PointerWords from './PointerWords.svelte';
  import Targets from './Targets.svelte';
  import { tell } from './tell';
  import Tip from './Tip.svelte';
  import TurnOrder from './TurnOrder.svelte';
  import type { FightControls, FightView } from './view';

  let {
    view,
    controls,
    content,
    quiet = false,
    aftermath,
  }: {
    view: FightView;
    controls: FightControls;
    content: GameContent;
    /** Whether something else, such as an open menu, has the keyboard. */
    quiet?: boolean;
    /** What the fight leaves behind, shown on the panel at its end. */
    aftermath?: Snippet;
  } = $props();

  /** Space does nothing for this long after a turn begins or the fight ends, in milliseconds. */
  const GRACE = 400;
  /** How wide a hint is, in pixels, to keep it within the bar. */
  const TIP_WIDTH = 272;
  /** The gap between a hint and what it is about, in pixels. */
  const TIP_GAP = 6;

  let width = $state(0);
  let height = $state(0);
  let root = $state<HTMLElement | undefined>();
  let foot = $state<HTMLElement | undefined>();
  let more = $state(false);
  let listing = $state(false);
  let asking = $state<ActionItem | undefined>();
  let tip = $state<
    { readonly hint: Hint; readonly left: number; readonly bottom: number } | undefined
  >();
  let hurrying = $state(false);
  /** Why the last thing asked for was not possible; said aloud. */
  let refused = $state('');
  let since = 0;

  // The view is made anew at every move of the pointer. What seldom changes is
  // taken out of it here, so that everything worked out from it stays.
  const bout = $derived(view.bout);
  const told = $derived(view.told);
  const yours = $derived(view.yours);
  const { fight } = $derived(bout);
  const ended = $derived(fight.ending !== null);
  const names = $derived(namesOf(fight, content.foes));
  const who = $derived(currentFighter(fight));
  const whoId = $derived(who.id);
  const title = $derived(names.get(who.id)?.title ?? who.name);
  /** The bar stays while the party's own blows are still being played. */
  const ours = $derived(isPlayed(who) && !fight.ending);
  const bar = $derived(ours ? itemsOf(bout) : undefined);
  const lines = $derived(
    told.flatMap(({ id, event }) => {
      const text = tell(event, names, content);
      return text === undefined ? [] : [{ id, text, minor: event.type === 'round' }];
    }),
  );
  const chosen = $derived(
    [...(bar?.main ?? []), ...(bar?.more ?? [])].find(
      ({ does: { aim } }) =>
        aim?.kind === view.aim.kind &&
        (aim.kind !== 'ability' ||
          (view.aim.kind === 'ability' && aim.abilityId === view.aim.abilityId)),
    ),
  );
  /** Whether a click means a spot rather than a person. */
  const aimsAtSpot = $derived.by(() => {
    if (view.aim.kind === 'jump') return true;
    const ability = view.aim.kind === 'ability' ? content.abilities[view.aim.abilityId] : undefined;
    return ability !== undefined && ['spot', 'way'].includes(aimedAt(ability));
  });
  const pointed = $derived(
    view.yours && view.preview && !asking && !listing
      ? pointedAt(view.preview, view.bout, names)
      : undefined,
  );
  const choices = $derived(listing && view.yours ? choicesFor(bout, view.aim, names) : []);

  // Whatever was open belongs to the turn that is over.
  $effect(() => {
    void whoId;
    void ended;
    untrack(() => {
      more = false;
      listing = false;
      asking = undefined;
      tip = undefined;
    });
  });

  // A key held to hurry must not end the turn that begins under it.
  $effect(() => {
    const over = yours || ended;
    since = performance.now();
    if (over)
      untrack(() => {
        hurry(false);
      });
  });

  function lookAt(fighterId: string): void {
    controls.lookAt(fighterId);
  }

  function hurry(on: boolean): void {
    if (on === hurrying) return;
    hurrying = on;
    controls.hurry(on);
  }

  function explain(over: HTMLElement, hint: Hint | undefined): void {
    if (!hint || !foot) {
      tip = undefined;
      return;
    }
    const box = foot.getBoundingClientRect();
    const button = over.getBoundingClientRect();
    // Above the whole bar, or above the drawer of rare actions, so that it hides no button.
    const above = over.closest('.drawer') ?? over.closest('.sheet') ?? over;
    const middle = button.left + button.width / 2 - box.left - TIP_WIDTH / 2;
    tip = {
      hint,
      left: Math.max(0, Math.min(box.width - TIP_WIDTH, middle)),
      bottom: box.bottom - above.getBoundingClientRect().top + TIP_GAP,
    };
  }

  function choose(item: ActionItem): void {
    if (!view.yours) return;
    refused = '';
    if (item.problem !== undefined) {
      refused = `${item.name}: ${item.problem}`;
      return;
    }
    more = false;
    if (item.ask) asking = item;
    else if (item.does.aim) {
      const again = item === chosen && view.aim.kind !== 'go';
      controls.aim(again ? { kind: 'go' } : item.does.aim);
    } else controls.act(item.does.action);
  }

  function confirm(item: ActionItem): void {
    asking = undefined;
    if (view.yours && item.does.action) controls.act(item.does.action);
  }

  function take(choice: Choice): void {
    if (!view.yours || !choice.action) return;
    controls.act(choice.action);
    // Walking up to someone is half of it; the list stays for the rest.
    if (choice.action.type !== 'move') listing = false;
  }

  function list(): void {
    if (!view.yours) return;
    more = false;
    tip = undefined;
    listing = !listing;
  }

  function end(): void {
    if (view.yours) controls.act({ type: 'end' });
  }

  /** Goes back one step. Returns whether there was one. */
  function goBack(): boolean {
    if (asking) asking = undefined;
    else if (listing) listing = false;
    else if (more) more = false;
    else if (view.yours && view.aim.kind !== 'go') controls.aim({ kind: 'go' });
    else return false;
    return true;
  }

  /** Whether the keyboard is on one of our own buttons, which answers Space itself. */
  function onButton(): boolean {
    const at = document.activeElement;
    return at instanceof HTMLButtonElement && !!root?.contains(at);
  }

  /** Does what a key means here. Returns whether it meant anything. */
  function pressed({ key, code, repeat }: KeyboardEvent): boolean {
    const early = performance.now() - since < GRACE;
    if (fight.ending) {
      if (key !== 'Enter' || onButton()) return false;
      if (!repeat && !early) controls.leave();
      return true;
    }
    if (code === 'Escape') return !repeat && goBack();
    if (code === 'Space') {
      if (!view.yours) {
        // Held through the end of a turn it goes on to mean "hurry" only if pressed anew.
        if (!repeat) hurry(true);
        return true;
      }
      if (onButton()) return false;
      if (!repeat && !early && !asking) end();
      return true;
    }
    if (repeat || !view.yours || !bar || asking) return false;
    if (code === 'KeyT') {
      list();
      return true;
    }
    if (key === '0') {
      more = !more;
      listing = false;
      if (more) {
        requestAnimationFrame(() => root?.querySelector<HTMLElement>('.drawer button')?.focus());
      }
      return true;
    }
    const item = /^[1-9]$/.test(key) ? bar.main[Number(key) - 1] : undefined;
    if (item) choose(item);
    return item !== undefined;
  }

  // Listens before everything else in the page, so that Escape leaves an aim
  // without opening the menu, and a number is not also an answer in a dialogue.
  function onkeydowncapture(event: KeyboardEvent): void {
    if (quiet || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!pressed(event)) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function onkeyup({ code }: KeyboardEvent): void {
    if (code === 'Space') hurry(false);
  }

  /** A click with the mouse leaves the keyboard with the world, so that Space ends the turn. */
  function onmousedown(event: MouseEvent): void {
    if (event.target instanceof Element && event.target.closest('button')) event.preventDefault();
  }
</script>

<svelte:window {onkeydowncapture} {onkeyup} onblur={() => hurry(false)} />

<!-- Only keeps clicks from taking the focus. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="fight"
  bind:this={root}
  bind:clientWidth={width}
  bind:clientHeight={height}
  {onmousedown}
>
  <p class="unseen" role="status">
    {#if !fight.ending}Round {fight.round}. {possessive(title)} turn.{/if}
    {refused}
  </p>

  {#if fight.ending}
    <div class="middle">
      <FightEnd
        ending={fight.ending}
        hurt={fight.fighters.some((f) => isPlayed(f) && f.state === 'downed')}
        friendly={fight.fighters.every((f) => !isPlayed(f) || f.kept)}
        {aftermath}
        leave={() => controls.leave()}
      />
    </div>
  {:else}
    <div class="top">
      <TurnOrder {fight} {names} pointed={view.preview?.targetId} {lookAt} />
      {#if view.goal !== undefined}
        <p class="goal" role="status">{view.goal}</p>
      {/if}
    </div>
  {/if}

  {#if pointed && view.preview}
    <PointerWords at={view.preview.at} {pointed} screen={{ width, height }} />
  {/if}

  <div class="bottom" bind:this={foot}>
    {#if listing && view.yours}
      <div class="list">
        <Targets
          title={chosen?.name === undefined || view.aim.kind === 'go'
            ? 'Attack, or walk'
            : chosen.name}
          {choices}
          choose={take}
          {lookAt}
          close={() => (listing = false)}
        />
      </div>
    {:else}
      <div class="said">
        <FightLog {lines} />
        {#if view.yours && chosen && view.aim.kind !== 'go'}
          <button class="aiming" onclick={() => controls.aim({ kind: 'go' })}>
            {chosen.name}: choose {aimsAtSpot ? 'where' : 'whom'}. <kbd>Esc</kbd> to stop
          </button>
        {/if}
      </div>
    {/if}

    {#if ours && bar}
      <section class="sheet" aria-label="{possessive(title)} turn">
        {#if tip && !asking}
          <div class="tip" style:left="{tip.left}px" style:bottom="{tip.bottom}px">
            <Tip hint={tip.hint} />
          </div>
        {/if}
        <Acting
          {who}
          name={names.get(who.id)}
          taking={view.yours && view.preview?.action ? view.preview.cost : undefined}
          tiring={view.yours && view.aim.kind !== 'go' ? (chosen?.cost.stamina ?? 0) : 0}
          {explain}
        />
        <Actions
          {bar}
          aim={view.aim}
          waiting={!view.yours}
          done={!who.action && !who.quick}
          bind:open={more}
          bind:asking
          {choose}
          {confirm}
          {list}
          {end}
          {explain}
        />
      </section>
    {:else if !fight.ending}
      <div class="theirs">
        <span class="emblem">
          <Emblem
            initials={names.get(who.id)?.initials ?? '?'}
            side={who.side}
            isFriend={who.ally}
          />
        </span>
        <span>{possessive(title)} turn</span>
        <button
          aria-pressed={hurrying}
          onpointerdown={() => hurry(true)}
          onpointerup={() => hurry(false)}
          onpointerleave={() => hurry(false)}
          onpointercancel={() => hurry(false)}
        >
          Hurry <kbd>hold Space</kbd>
        </button>
      </div>
    {/if}
  </div>
</div>

<style>
  .fight {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* Between the clock on the left and the menu on the right. */
  .top {
    position: absolute;
    top: 0.75rem;
    left: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: max-content;
    max-width: calc(100% - 41rem);
    transform: translateX(-50%);
  }

  .goal {
    margin: 0;
    padding: 0.15rem 0.8rem 0.2rem;
    text-align: center;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.72);
    border-radius: 0.25rem;
  }

  .middle {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
  }

  .bottom {
    position: absolute;
    bottom: 0.75rem;
    left: 50%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.4rem;
    width: min(68rem, calc(100% - 1rem));
    transform: translateX(-50%);
  }

  .said {
    display: flex;
    gap: 0.5rem;
    justify-content: space-between;
    align-items: flex-end;
  }

  .said > :global(*),
  .list,
  .sheet,
  .theirs {
    pointer-events: auto;
  }

  .sheet {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.55rem;
    padding: 0.6rem 0.8rem 0.7rem;
    color: var(--ink);
    background:
      radial-gradient(ellipse at 15% 0%, rgb(255 255 255 / 0.2), transparent 50%), var(--parchment);
    border: 1px solid var(--leather);
    border-radius: 0.3rem;
    box-shadow:
      0 0.4rem 1.4rem rgb(0 0 0 / 0.45),
      inset 0 0 2rem rgb(58 42 30 / 0.16);
    animation: rise 0.25s ease-out;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(1rem);
    }
  }

  .tip {
    position: absolute;
    z-index: 1;
    pointer-events: none;
  }

  .aiming {
    flex: none;
    padding: 0.25rem 0.8rem;
    font-size: 0.9rem;
    color: #f4e6bf;
    background: rgb(138 53 23 / 0.92);
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
  }

  kbd {
    font: inherit;
    font-size: 0.8em;
    opacity: 0.85;
  }

  .theirs {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    justify-self: center;
    padding: 0.3rem 0.5rem 0.3rem 0.7rem;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.78);
    border-radius: 0.3rem;
  }

  .theirs .emblem {
    width: 1.6rem;
  }

  .theirs button {
    margin-left: 0.6rem;
    padding: 0.15rem 0.7rem;
    font-size: 0.9rem;
    background: rgb(244 230 191 / 0.12);
    border: 1px solid rgb(244 230 191 / 0.35);
    border-radius: 0.25rem;
    cursor: pointer;
    touch-action: none;
  }

  .theirs button:hover,
  .theirs button[aria-pressed='true'] {
    background: var(--rust);
  }

  /* Below the clock and the menu when there is no room between them. */
  @media (max-width: 80rem) {
    .top {
      top: 3.75rem;
      max-width: calc(100% - 1rem);
    }
  }

  @media (max-width: 48rem) {
    .top {
      top: 4.25rem;
    }

    .bottom {
      bottom: 0.5rem;
    }

    .sheet {
      padding: 0.5rem 0.55rem 0.55rem;
    }

    .said {
      flex-direction: column;
      align-items: stretch;
    }

    .aiming {
      align-self: flex-start;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet {
      animation: none;
    }
  }
</style>
