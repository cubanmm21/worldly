<!--
  The one whose turn it is: health, stamina, the movement left (with what the
  previewed way would use), the action and the quick action as tokens that are
  spent, and the conditions that hold for them.

  Depends on: Emblem.svelte, Mark.svelte, names.ts, pointer.ts (metres),
  core/fight.
-->
<script lang="ts">
  import { CONDITION_INFO, type Fighter } from '../../core/fight';
  import type { Hint } from './actions';
  import Emblem from './Emblem.svelte';
  import Mark from './Mark.svelte';
  import type { Name } from './names';
  import { metresShown } from './pointer';

  let {
    who,
    name,
    taking,
    tiring,
    explain,
  }: {
    who: Fighter;
    name: Name | undefined;
    /** Metres the previewed way would use. */
    taking: number | undefined;
    /** Stamina that the chosen action would use. */
    tiring: number;
    /** Shows a hint above something, or takes it away. */
    explain: (over: HTMLElement, hint: Hint | undefined) => void;
  } = $props();

  /** Running gives more than a turn's worth, so the bar grows with it. */
  const room = $derived(Math.max(who.speed, who.movement, 0.1));
  const used = $derived(Math.min(who.movement, taking ?? 0));
  const left = $derived(`${(Math.floor(who.movement * 10 + 1e-6) / 10).toString()} m`);
</script>

<div class="acting" role="group" aria-label={name?.title}>
  <div class="who">
    <span class="emblem">
      <Emblem initials={name?.initials ?? '?'} side={who.side} isFriend={who.ally} />
    </span>
    <p class="title">{name?.title}</p>
  </div>

  <div
    class="gauge health"
    role="meter"
    aria-label="Health"
    aria-valuemin="0"
    aria-valuemax={who.maxHealth}
    aria-valuenow={who.health}
  >
    <span class="words"><span>Health</span> <b>{who.health} of {who.maxHealth}</b></span>
    <span class="bar"><i style:width="{(who.health / who.maxHealth) * 100}%"></i></span>
  </div>

  <div
    class="gauge movement"
    role="meter"
    aria-label="Movement left, in metres"
    aria-valuemin="0"
    aria-valuemax={room}
    aria-valuenow={who.movement}
  >
    <span class="words">
      <span>Movement</span>
      <b>
        {left}{#if used > 0.05}<em>, takes {metresShown(used)}</em>{/if}
      </b>
    </span>
    <span class="bar">
      <i style:width="{((who.movement - used) / room) * 100}%"></i>
      <i class="used" style:width="{(used / room) * 100}%"></i>
    </span>
  </div>

  <div
    class="gauge stamina"
    role="meter"
    aria-label="Stamina"
    aria-valuemin="0"
    aria-valuemax={who.maxStamina}
    aria-valuenow={who.stamina}
  >
    <span class="words"><span>Stamina</span> <b>{who.stamina}</b></span>
    <span class="pips">
      {#each { length: who.maxStamina }, i (i)}
        <i class:full={i < who.stamina} class:used={i < who.stamina && i >= who.stamina - tiring}
        ></i>
      {/each}
    </span>
  </div>

  <ul class="tokens" role="list">
    <li class:spent={!who.action}>
      <Mark id="action" spent={!who.action} />
      <span>Action</span><span class="unseen">{who.action ? ' left' : ' spent'}</span>
    </li>
    <li class:spent={!who.quick}>
      <Mark id="quick" spent={!who.quick} />
      <span>Quick</span><span class="unseen">{who.quick ? ' action left' : ' action spent'}</span>
    </li>
  </ul>

  {#if who.conditions.length > 0}
    <ul class="conditions" role="list" aria-label="Conditions">
      {#each who.conditions as { id, turns } (id)}
        {@const { name: title, about } = CONDITION_INFO[id]}
        {@const hint = { title, about }}
        <li>
          <button
            aria-label="{title}. {about}"
            onpointerenter={(e) => explain(e.currentTarget, hint)}
            onpointerleave={(e) => explain(e.currentTarget, undefined)}
            onfocus={(e) => explain(e.currentTarget, hint)}
            onblur={(e) => explain(e.currentTarget, undefined)}
          >
            <Mark {id} />
            {title}{#if id === 'bleeding'}&nbsp;{turns}{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .acting {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 1.4rem;
    align-items: center;
    line-height: 1.2;
  }

  .who {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .emblem {
    width: 1.9rem;
  }

  .title {
    margin: 0;
    font-size: 1.15rem;
  }

  .gauge {
    display: grid;
    gap: 0.2rem;
    font-size: 0.8rem;
  }

  .health {
    width: 8.5rem;
  }

  .movement {
    width: 11.5rem;
  }

  .words {
    display: flex;
    gap: 0.5rem;
    justify-content: space-between;
    white-space: nowrap;
  }

  .words > span {
    font-variant-caps: small-caps;
    letter-spacing: 0.04em;
  }

  b {
    font-weight: normal;
    font-variant-numeric: tabular-nums;
  }

  em {
    color: #7c3517;
  }

  .bar {
    display: flex;
    height: 0.5rem;
    background: rgb(43 33 24 / 0.2);
    outline: 1px solid rgb(43 33 24 / 0.7);
  }

  .bar i {
    background: var(--rust);
    transition: width 0.25s;
  }

  .movement .bar i {
    background: #8a6128;
    transition: none;
  }

  /* What would be used: hatched, like a part crossed out with a pen. */
  .movement .bar .used {
    background: repeating-linear-gradient(-45deg, var(--ink) 0 1.5px, #dcb877 1.5px 4.5px);
  }

  .pips {
    display: flex;
    gap: 0.2rem;
    height: 0.5rem;
  }

  .pips i {
    box-sizing: border-box;
    width: 0.42rem;
    border: 1px solid rgb(43 33 24 / 0.7);
  }

  .pips .full {
    background: #4f6673;
  }

  .pips .used {
    background: repeating-linear-gradient(-45deg, var(--ink) 0 1px, #c5d2d8 1px 3px);
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.9rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tokens li {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    font-size: 0.9rem;
    color: var(--rust);
  }

  .tokens li span {
    color: var(--ink);
  }

  .tokens .spent {
    color: #6b5a44;
  }

  .tokens .spent span {
    color: #5c4c39;
    text-decoration: line-through;
  }

  .conditions button {
    padding: 0.1rem 0.5rem;
    font-size: 0.85rem;
    color: #f8edcd;
    background: var(--leather);
    border: none;
    border-radius: 0.2rem;
    cursor: help;
  }

  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  @media (max-width: 48rem) {
    .acting {
      gap: 0.35rem 0.9rem;
    }

    .health,
    .movement {
      flex: 1 1 8rem;
      width: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bar i {
      transition: none;
    }
  }
</style>
