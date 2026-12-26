<!--
  Who is in the party, once the hero is not alone: an emblem, a name, and how
  they are. The hero opens the character sheet; the others are talked to, or
  open it too if they have nothing to say.

  Depends on: core (party, character, residents), fight/Emblem.svelte,
  game.svelte.ts (the session).
-->
<script lang="ts">
  import { maxHealth, PLAYER_ID } from '../core/character';
  import { partyMembers } from '../core/party';
  import { sceneWith } from '../core/residents';
  import Emblem from './fight/Emblem.svelte';
  import type { GameSession } from './game.svelte';

  let {
    session,
    open,
    talk,
  }: {
    session: GameSession;
    /** Opens the character sheet at someone. */
    open: (memberId: string) => void;
    /** Talks to a companion. */
    talk: (memberId: string) => void;
  } = $props();

  const { game, content } = $derived(session);
  const members = $derived(
    (game ? partyMembers(game) : []).map((m) => {
      const resident = content.residents[m.id];
      const most = maxHealth(m);
      return {
        id: m.id,
        name: m.givenName,
        initials: m.givenName.charAt(0) + m.familyName.charAt(0),
        health: m.health,
        most,
        hurt: m.injuries.length > 0,
        talks:
          m.id !== PLAYER_ID &&
          !!game &&
          !!resident &&
          sceneWith(game, content, resident) !== undefined,
      };
    }),
  );
</script>

{#if members.length > 1}
  <ul role="list" aria-label="The party">
    {#each members as { id, name, initials, health, most, hurt, talks } (id)}
      <li>
        <button
          aria-label="{talks ? `Talk to ${name}` : name}, {health} of {most} health{hurt
            ? ', injured'
            : ''}"
          onclick={() => (talks ? talk(id) : open(id))}
        >
          <span class="emblem"><Emblem {initials} side="party" /></span>
          <span class="name">{name}</span>
          <span class="health" class:low={health * 2 <= most}>
            <span style:width="{(health / most) * 100}%"></span>
          </span>
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    position: absolute;
    left: 1.25rem;
    bottom: 1.25rem;
    display: flex;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Above the hints, which reach this far to the side on a narrow window. */
  @media (max-width: 1100px) {
    ul {
      bottom: 4.75rem;
    }
  }

  button {
    display: grid;
    gap: 0.2rem;
    justify-items: center;
    width: 4.6rem;
    padding: 0.35rem 0.3rem 0.4rem;
    color: #f4e6bf;
    background: rgb(43 33 24 / 0.6);
    border: 1px solid rgb(244 230 191 / 0.3);
    border-radius: 0.3rem;
    cursor: pointer;
  }

  button:hover,
  button:focus-visible {
    background: var(--rust);
  }

  .emblem {
    width: 2.3rem;
  }

  .name {
    max-width: 100%;
    overflow: hidden;
    font-size: 0.85rem;
    line-height: 1.2;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .health {
    width: 100%;
    height: 0.35rem;
    background: rgb(16 10 6 / 0.7);
    border: 1px solid rgb(244 230 191 / 0.4);
  }

  .health span {
    display: block;
    height: 100%;
    background: #8c9c48;
  }

  .health.low span {
    background: #c5532c;
  }
</style>
