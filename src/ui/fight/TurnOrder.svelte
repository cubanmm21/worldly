<!--
  Who acts after whom, along the top: a small card for each fighter who still
  takes part, the one acting now larger, and the round. Pointing at a card or
  choosing it turns the view to them.

  Depends on: Emblem.svelte, Mark.svelte, names.ts, tell.ts (counting),
  core/fight.
-->
<script lang="ts">
  import { CONDITION_INFO, currentFighter, type Fight, type Fighter } from '../../core/fight';
  import Emblem from './Emblem.svelte';
  import Mark from './Mark.svelte';
  import type { Names } from './names';
  import { count } from './tell';

  let {
    fight,
    names,
    pointed,
    lookAt,
  }: {
    fight: Fight;
    names: Names;
    /** Whoever is under the pointer in the world. */
    pointed: string | undefined;
    lookAt: (fighterId: string) => void;
  } = $props();

  let row = $state<HTMLElement | undefined>();
  const current = $derived(currentFighter(fight));
  const shown = $derived(
    fight.order
      .map((id) => fight.fighters.find((f) => f.id === id))
      .filter((f) => f?.state === 'standing' || f?.state === 'downed')
      .filter((f) => f !== undefined),
  );

  // Keep whoever acts in view when there are more cards than room.
  $effect(() => {
    const card = row?.querySelector<HTMLElement>(`[data-id="${current.id}"]`);
    if (!row || !card) return;
    row.scrollLeft = card.offsetLeft + card.offsetWidth / 2 - row.clientWidth / 2;
  });

  /** Everything the card shows, for a screen reader. */
  function described(f: Fighter): string {
    const parts = [
      names.get(f.id)?.title ?? f.name,
      f.ally ? 'a friend, who acts alone' : f.side === 'party' ? 'on your side' : 'enemy',
      ...(f.id === current.id ? ['acting now'] : []),
      f.state === 'downed'
        ? f.steadied
          ? 'down, but steady'
          : `down, ${count(f.bleedTurns, 'turn')} left`
        : `${String(f.health)} of ${String(f.maxHealth)} health`,
      ...f.conditions.map((c) => CONDITION_INFO[c.id].name.toLowerCase()),
    ];
    return parts.join(', ');
  }
</script>

<nav aria-label="Turn order">
  <p class="round"><span>Round</span> <b>{fight.round}</b></p>
  <ol role="list" bind:this={row}>
    {#each shown as f (f.id)}
      <li>
        <button
          class="card {f.side}"
          class:now={f.id === current.id}
          class:down={f.state === 'downed'}
          class:pointed={f.id === pointed}
          data-id={f.id}
          aria-label={described(f)}
          aria-current={f.id === current.id ? 'step' : undefined}
          title={described(f)}
          onclick={() => lookAt(f.id)}
          onpointerenter={() => lookAt(f.id)}
        >
          <span class="emblem">
            <Emblem initials={names.get(f.id)?.initials ?? '?'} side={f.side} isFriend={f.ally} />
          </span>
          <span class="name">{names.get(f.id)?.title ?? f.name}</span>
          {#if f.state === 'downed'}
            <span class="left">
              {f.steadied ? 'steady' : count(f.bleedTurns, 'turn')}{#if !f.steadied}<span
                  class="rest"
                >
                  &nbsp;left
                </span>{/if}
            </span>
          {:else}
            <span class="health"><i style:width="{(f.health / f.maxHealth) * 100}%"></i></span>
          {/if}
          {#if f.conditions.length > 0}
            <span class="conditions">
              {#each f.conditions as { id } (id)}<Mark {id} />{/each}
            </span>
          {/if}
        </button>
      </li>
    {/each}
  </ol>
</nav>

<style>
  nav {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    max-width: 100%;
  }

  .round {
    flex: none;
    margin: 0;
    padding: 0.25rem 0.6rem 0.3rem;
    text-align: center;
    line-height: 1.1;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.72);
    border-radius: 0.25rem;
  }

  .round span {
    display: block;
    font-size: 0.72rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.06em;
  }

  .round b {
    font-size: 1.2rem;
    font-weight: normal;
  }

  ol {
    position: relative;
    display: flex;
    gap: 0.25rem;
    align-items: flex-start;
    min-width: 0;
    margin: 0;
    padding: 0 2px 0.5rem;
    overflow-x: auto;
    scrollbar-width: none;
    list-style: none;
  }

  .card {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 0.15rem;
    box-sizing: border-box;
    width: 5.2rem;
    padding: 0.3rem 0.35rem 0.35rem;
    line-height: 1.1;
    color: var(--ink);
    background: #e4d1a3;
    border: 1px solid var(--leather);
    border-radius: 0.25rem;
    box-shadow: 0 2px 6px rgb(0 0 0 / 0.35);
    cursor: pointer;
    pointer-events: auto;
    transition:
      width 0.2s,
      background 0.2s;
  }

  /* Enemies' cards end in a point, like their shields. */
  .foes {
    padding-bottom: 0.7rem;
    border-width: 0;
    border-radius: 0;
    clip-path: polygon(0 0, 100% 0, 100% calc(100% - 0.45rem), 50% 100%, 0 calc(100% - 0.45rem));
    box-shadow: inset 0 0 0 1px var(--leather);
  }

  .now {
    width: 6.4rem;
    background: #f4e6bf;
    border-top: 3px solid var(--rust);
  }

  .pointed,
  .card:hover {
    background: #fbf2d6;
  }

  .card:focus-visible {
    outline-offset: -3px;
  }

  .emblem {
    width: 1.75rem;
  }

  .now .emblem {
    width: 2.5rem;
  }

  .name {
    max-width: 100%;
    overflow: hidden;
    font-size: 0.72rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .now .name {
    font-size: 0.88rem;
  }

  .health {
    width: 100%;
    height: 0.35rem;
    background: rgb(43 33 24 / 0.28);
    outline: 1px solid rgb(43 33 24 / 0.6);
  }

  .health i {
    display: block;
    height: 100%;
    background: var(--rust);
    transition: width 0.3s;
  }

  .down .emblem {
    transform: rotate(90deg);
    opacity: 0.6;
  }

  .left {
    font-size: 0.72rem;
    font-style: italic;
    white-space: nowrap;
    color: #6d2f16;
  }

  .conditions {
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    display: grid;
    gap: 0.1rem;
    font-size: 0.8rem;
    color: #6d2f16;
  }

  @media (max-width: 48rem) {
    .round span {
      font-size: 0.65rem;
    }

    .card {
      width: 2.9rem;
      padding-inline: 0.25rem;
    }

    .rest,
    .card:not(.now) .name {
      display: none;
    }

    .now {
      width: 5.6rem;
    }

    .now .name {
      font-size: 0.78rem;
    }

    /* No room beside the emblem. */
    .conditions {
      position: static;
      display: flex;
      font-size: 0.7rem;
    }

    .left {
      font-size: 0.62rem;
    }

    .now .emblem {
      width: 2rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .card,
    .health i {
      transition: none;
    }
  }
</style>
