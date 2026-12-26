<!--
  The character sheet: who the player is, their attributes, skills, and
  progress.

  Depends on: core (state, party, character, content, text).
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
  } from '../core/character';
  import type { GameContent } from '../core/content';
  import { playerOf } from '../core/party';
  import type { GameState } from '../core/state';
  import { fillText } from '../core/text';

  let { game, content }: { game: GameState; content: GameContent } = $props();

  const player = $derived(playerOf(game));
  const characterClass = $derived(content.classes[player.classId]);
  /** Why they came to the first village. It is there that `{place}` in the words means. */
  const errand = $derived(
    fillText(
      content.backgrounds[player.backgroundId]?.errand ?? '',
      { ...game, placeId: game.world.startId },
      content,
    ),
  );
</script>

<h1>{player.name}</h1>
<p class="line quiet">
  {characterClass?.name} of {content.cultures[player.cultureId]?.name}, once a
  {content.backgrounds[player.backgroundId]?.name.toLowerCase()}
</p>
<p>
  {#each player.traits as id (id)}
    <span class="trait" title={content.traits[id]?.description}>{content.traits[id]?.name}</span>
  {/each}
</p>

<p class="quiet">{errand}</p>

<dl class="vitals">
  <div>
    <dt>Health</dt>
    <dd>{player.health} of {maxHealth(player)}</dd>
  </div>
  <div>
    <dt>Level</dt>
    <dd>{player.level}</dd>
  </div>
  <div>
    <dt>Experience</dt>
    <dd>{player.xp} of {xpForLevel(player.level)}</dd>
  </div>
</dl>

<h2>Attributes</h2>
<dl class="attributes">
  {#each ATTRIBUTES as attribute (attribute)}
    <div title={ATTRIBUTE_INFO[attribute].about}>
      <dt>{ATTRIBUTE_INFO[attribute].name}</dt>
      <dd>{player.attributes[attribute]}</dd>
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
      {@const { rank, progress } = player.skills[skill]}
      <tr title={SKILL_INFO[skill].about}>
        <th scope="row">{SKILL_INFO[skill].name}</th>
        <td>{rank}</td>
        <td>+{skillBonus(content, player, skill)}</td>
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
