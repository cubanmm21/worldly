<!--
  The character sheet: who someone of the party is, what they wear, their
  attributes, skills, and progress, and the pack that all share.

  Depends on: core (state, party, character, gear, content, medicine, text).
-->
<script lang="ts">
  import {
    ATTRIBUTE_INFO,
    ATTRIBUTES,
    maxHealth,
    progressForRank,
    SKILL_INFO,
    SKILLS,
    skillBonus,
    xpForLevel,
    type Skill,
  } from '../core/character';
  import type { GameContent } from '../core/content';
  import type { Action } from '../core/actions';
  import { treatmentChance } from '../core/medicine';
  import { DAY } from '../core/time';
  import { OUTFIT_SLOTS } from '../core/appearance';
  import { PLAYER_ID } from '../core/character';
  import { partyMembers, playerOf } from '../core/party';
  import type { GameState } from '../core/state';
  import { fillText } from '../core/text';

  let {
    game,
    content,
    canChange,
    memberId = $bindable(),
    act,
  }: {
    game: GameState;
    content: GameContent;
    /** Whether anyone can bind wounds and change clothes now. */
    canChange: boolean;
    /** Whose sheet it is. The hero's if nobody is named. */
    memberId?: string | undefined;
    /** Performs an action. */
    act: (action: Action) => void;
  } = $props();

  /** How long it takes to heal, in words. */
  function daysLeft(hours: number): string {
    const days = Math.ceil(hours / DAY);
    return days === 1 ? 'a day left' : `${days} days left`;
  }

  const members = $derived(partyMembers(game));
  const member = $derived(members.find((m) => m.id === memberId) ?? playerOf(game));
  const worn = $derived(
    OUTFIT_SLOTS.flatMap((slot) => {
      const gear = content.gear[member.worn[slot] ?? ''];
      return gear ? [{ slot, gear }] : [];
    }),
  );
  const pack = $derived(
    Object.entries(game.pack).flatMap(([id, count]) => {
      const gear = content.gear[id];
      return gear ? [{ gear, count }] : [];
    }),
  );
  const characterClass = $derived(content.classes[member.classId]);
  /** Whether this is the hero, the only one sure to be from Ashfield. */
  const isHero = $derived(member.id === PLAYER_ID);
  /** Why the hero went to ask for help. It is the first village that `{place}` in the words means. */
  const errand = $derived(
    fillText(
      content.backgrounds[member.backgroundId]?.errand ?? '',
      { ...game, placeId: game.world.startId },
      content,
    ),
  );
</script>

{#if members.length > 1}
  <div class="members" role="group" aria-label="The party">
    {#each members as { id, givenName } (id)}
      <button aria-pressed={id === member.id} onclick={() => (memberId = id)}>{givenName}</button>
    {/each}
  </div>
{/if}

<h1>{member.name}</h1>
<p class="line quiet">
  {characterClass?.name}{isHero ? ' of Ashfield' : ''}, {content.backgrounds[
    member.backgroundId
  ]?.name.toLowerCase()}, of a {content.cultures[member.cultureId]?.name} family
</p>
<p>
  {#each member.traits as id (id)}
    <span class="trait" title={content.traits[id]?.description}>{content.traits[id]?.name}</span>
  {/each}
</p>

{#if isHero}<p class="quiet">{errand}</p>{/if}

<dl class="vitals">
  <div>
    <dt>Health</dt>
    <dd>{member.health} of {maxHealth(member)}</dd>
  </div>
  <div>
    <dt>Level</dt>
    <dd>{member.level}</dd>
  </div>
  <div>
    <dt>Experience</dt>
    <dd>{member.xp} of {xpForLevel(member.level)}</dd>
  </div>
</dl>

{#if member.injuries.length > 0}
  <h2>Injuries</h2>
  <ul class="injuries">
    {#each member.injuries as { id, hoursLeft, treated } (id)}
      {@const injury = content.injuries[id]}
      <li>
        <strong>{injury?.name}</strong>
        <span class="quiet">
          {treated ? 'bound' : 'untreated'}, {daysLeft(hoursLeft / (treated ? 3 : 1))}
        </span>
        <p class="quiet">
          {injury?.description}
          {Object.entries(injury?.skills ?? {})
            .map(([skill, amount]) => `${SKILL_INFO[skill as Skill].name} −${-(amount ?? 0)}`)
            .join(', ')}.
        </p>
        {#if !treated}
          <button
            class="link-button"
            disabled={game.supplies.bandages < 1 || !canChange}
            onclick={() => act({ type: 'treat', characterId: member.id, injuryId: id })}
          >
            Bind it ({treatmentChance(game, content, id)}%, one of {game.supplies.bandages} bandages)
          </button>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

{#if worn.length > 0 || pack.length > 0}
  <h2>Gear</h2>
  <ul class="gear" role="list">
    {#each worn as { slot, gear } (slot)}
      <li>
        <strong title={gear.about}>{gear.name}</strong>
        <button
          class="link-button"
          disabled={!canChange}
          aria-label="Take off {gear.name}"
          onclick={() => act({ type: 'take-off', slot, by: member.id })}
        >
          Take off
        </button>
      </li>
    {/each}
    {#each pack as { gear, count } (gear.id)}
      <li class="spare">
        <span title={gear.about}>{gear.name}{count > 1 ? `, ${count}` : ''}</span>
        <button
          class="link-button"
          disabled={!canChange}
          aria-label="Wear {gear.name}"
          onclick={() => act({ type: 'wear', gearId: gear.id, by: member.id })}
        >
          Wear
        </button>
      </li>
    {/each}
  </ul>
{/if}

<h2>Attributes</h2>
<dl class="attributes">
  {#each ATTRIBUTES as attribute (attribute)}
    <div title={ATTRIBUTE_INFO[attribute].about}>
      <dt>{ATTRIBUTE_INFO[attribute].name}</dt>
      <dd>{member.attributes[attribute]}</dd>
    </div>
  {/each}
</dl>

<h2>Skills</h2>
<table>
  <thead>
    <tr>
      <th scope="col">Skill</th>
      <th scope="col">Rank</th>
      <th scope="col">Added to rolls</th>
      <th scope="col">Next rank</th>
    </tr>
  </thead>
  <tbody>
    {#each SKILLS as skill (skill)}
      {@const { rank, progress } = member.skills[skill]}
      <tr title={SKILL_INFO[skill].about}>
        <th scope="row">{SKILL_INFO[skill].name}</th>
        <td>{rank}</td>
        <td>+{skillBonus(content, member, skill)}</td>
        <td>{progress} of {progressForRank(rank)}</td>
      </tr>
    {/each}
  </tbody>
</table>
<p class="quiet">
  Tests roll a twenty-sided die, plus your rank, an attribute, and your traits. Skills grow with
  use, and faster from failure.
</p>

<style>
  h1 {
    margin-bottom: 0;
  }

  .line {
    margin-top: 0;
  }

  .trait {
    display: inline-block;
    margin-right: 0.35rem;
    padding: 0 0.6rem;
    color: var(--parchment);
    background: var(--leather);
    border-radius: 1rem 0.8rem 1.1rem 0.7rem;
  }

  .members {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-bottom: 0.75rem;
  }

  .members button {
    padding: 0.15rem 0.8rem;
    color: var(--ink);
    background: none;
    border: 1px solid var(--edge);
    border-radius: 0.3rem;
    cursor: pointer;
  }

  .members button:hover,
  .members button[aria-pressed='true'] {
    color: #f8edcd;
    background: var(--rust);
  }

  .gear {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .gear li {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    justify-content: space-between;
    padding: 0.15rem 0;
    border-bottom: 1px dotted var(--edge);
  }

  .injuries {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .injuries li {
    margin-bottom: 0.75rem;
  }

  .injuries p {
    margin: 0 0 0.35rem;
  }

  dl {
    display: grid;
    gap: 0.5rem 1rem;
    margin: 0;
  }

  .vitals {
    grid-template-columns: repeat(3, 1fr);
  }

  .attributes {
    grid-template-columns: repeat(6, 1fr);
    text-align: center;
  }

  dt {
    font-size: 0.9rem;
    font-style: italic;
  }

  dd {
    margin: 0;
    font-size: 1.15rem;
  }

  .attributes dd {
    font-size: 1.6rem;
    line-height: 1.2;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 0.2rem 0;
    text-align: right;
    font-weight: normal;
    border-bottom: 1px dotted var(--edge);
  }

  thead th {
    font-size: 0.9rem;
    font-style: italic;
  }

  th:first-child {
    text-align: left;
  }

  @media (max-width: 30rem) {
    .attributes {
      grid-template-columns: repeat(3, 1fr);
    }
  }
</style>
