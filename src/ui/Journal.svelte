<!--
  The journal: every quest that was begun, with what has happened so far and
  what to do next. One of them is followed: its marks show in the world and on
  the map. Once there is any, the evidence that was found has a page, and so
  have the papers that can be read again.

  Depends on: core/quests.ts, core/keepsakes.ts, game.svelte.ts (the session).
-->
<script lang="ts">
  import { ledgerOf, papersOf } from '../core/keepsakes';
  import { questViews } from '../core/quests';
  import type { GameSession } from './game.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  const ledger = $derived(session.game ? ledgerOf(session.game, session.content) : []);
  const papers = $derived(session.game ? papersOf(session.game, session.content) : []);
  /** The pages that have something on them. The quests always have theirs. */
  const pages = $derived([
    { id: 'quests', name: 'Quests' },
    ...(ledger.length > 0 ? [{ id: 'ledger', name: 'Ledger' }] : []),
    ...(papers.length > 0 ? [{ id: 'papers', name: 'Papers' }] : []),
  ]);
  let page = $state('quests');
  const canRead = $derived(['town', 'wild', 'journey'].includes(session.mode ?? ''));

  function read(paperId: string): void {
    session.act({ type: 'read', paperId });
  }

  const quests = $derived(session.game ? questViews(session.game, session.content) : []);
  const groups = $derived(
    [
      { name: 'Under way', list: quests.filter((q) => !q.ended) },
      { name: 'Over', list: quests.filter((q) => q.ended) },
    ].filter((g) => g.list.length > 0),
  );
  /** The quest being read. At first the one that is followed. */
  let chosen = $state<string | undefined>();
  const open = $derived(
    quests.find((q) => q.id === chosen) ?? quests.find((q) => q.followed) ?? quests[0],
  );
</script>

<h1>Journal</h1>
{#if pages.length > 1}
  <div class="pages" role="group" aria-label="Pages">
    {#each pages as { id, name } (id)}
      <button aria-pressed={page === id} onclick={() => (page = id)}>{name}</button>
    {/each}
  </div>
{/if}

{#if page === 'ledger'}
  <table>
    <thead>
      <tr><th scope="col">What we have</th><th scope="col">The Record</th></tr>
    </thead>
    <tbody>
      {#each ledger as { id, name, proves, from, paperId } (id)}
        <tr>
          <td>
            <strong>{name}</strong>
            {#if paperId !== undefined}
              <button class="link-button" disabled={!canRead} onclick={() => read(paperId)}>
                Read
              </button>
            {/if}
            <p>{proves}</p>
            <small>{from}</small>
          </td>
          <td></td>
        </tr>
      {/each}
    </tbody>
  </table>
{:else if page === 'papers'}
  <ul role="list">
    {#each papers as { id, title } (id)}
      <li><button class="title" disabled={!canRead} onclick={() => read(id)}>{title}</button></li>
    {/each}
  </ul>
{:else if quests.length === 0}
  <p class="quiet">Nothing is written here yet.</p>
{/if}
{#each page === 'quests' ? groups : [] as { name, list } (name)}
  <h2>{name}</h2>
  <ul role="list">
    {#each list as quest (quest.id)}
      {@const isOpen = quest.id === open?.id}
      <li>
        <button class="title" aria-expanded={isOpen} onclick={() => (chosen = quest.id)}>
          <span class="seal" class:main={quest.kind === 'main'} class:over={quest.ended}></span>
          {quest.title}
          {#if quest.followed}<small>followed</small>{/if}
          {#if quest.ended === 'failed'}<small>failed</small>{/if}
        </button>
        {#if isOpen}
          <div class="entry">
            {#if quest.giver}<p class="quiet">Given by {quest.giver}</p>{/if}
            {#each quest.story as text, i (i)}
              <p class:old={i < quest.story.length - 1}>{text}</p>
            {/each}
            {#if quest.task || quest.optional.length > 0}
              <ul class="tasks" role="list">
                {#if quest.task}<li>{quest.task}</li>{/if}
                {#each quest.optional as { task, done } (task)}
                  <li class="besides" class:done>
                    {task} <small>{done ? 'done' : 'if you like'}</small>
                  </li>
                {/each}
              </ul>
            {/if}
            {#if !quest.ended}
              <button
                class="link-button"
                aria-pressed={quest.followed}
                onclick={() =>
                  session.act({
                    type: 'follow-quest',
                    questId: quest.followed ? null : quest.id,
                  })}
              >
                {quest.followed ? 'Stop following' : 'Follow'}
              </button>
            {/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/each}

<style>
  .pages {
    display: flex;
    gap: 0.35rem;
    margin-bottom: 0.75rem;
  }

  .pages button {
    padding: 0.15rem 0.8rem;
    color: var(--ink);
    background: none;
    border: 1px solid var(--edge);
    border-radius: 0.3rem;
    cursor: pointer;
  }

  .pages button:hover,
  .pages button[aria-pressed='true'] {
    color: #f8edcd;
    background: var(--rust);
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th {
    padding-bottom: 0.3rem;
    font-weight: normal;
    font-style: italic;
    text-align: left;
    border-bottom: 1px solid var(--ink);
  }

  td {
    padding: 0.5rem 0.6rem 0.5rem 0;
    vertical-align: top;
    border-bottom: 1px dotted var(--edge);
  }

  /* The Record is ruled like the other column, and stays empty. */
  th + th,
  td + td {
    width: 36%;
    padding-left: 0.6rem;
    border-left: 1px solid var(--edge);
  }

  td p {
    margin: 0.15rem 0;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .title {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    width: 100%;
    padding: 0.3rem 0.4rem;
    font-size: 1.1rem;
    text-align: left;
    background: none;
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
  }

  .title:hover,
  .title:focus-visible {
    color: #f8edcd;
    background: var(--rust);
  }

  /* A wax seal: red for the main story, green for the rest. */
  .seal {
    flex: none;
    width: 0.7rem;
    height: 0.7rem;
    background: var(--moss);
    border-radius: 50% 45% 55% 48%;
  }

  .seal.main {
    background: var(--rust);
    box-shadow: 0 0 0 2px rgb(154 74 42 / 0.3);
  }

  .seal.over {
    opacity: 0.45;
  }

  .entry {
    padding: 0 0.4rem 0.75rem 1.7rem;
  }

  .entry p {
    margin: 0 0 0.5rem;
  }

  .old {
    opacity: 0.7;
  }

  .tasks {
    margin: 0.25rem 0 0.75rem;
  }

  .tasks li {
    padding-left: 1.3rem;
    font-weight: bold;
  }

  .tasks li::before {
    float: left;
    margin: 0.45em 0 0 -1.15rem;
    width: 0.45rem;
    height: 0.45rem;
    content: '';
    border: 2px solid var(--rust);
    transform: rotate(45deg);
  }

  .tasks .besides {
    font-weight: normal;
  }

  .tasks .done {
    opacity: 0.65;
  }

  .tasks .done::before {
    background: var(--rust);
  }

  small {
    font-style: italic;
    font-weight: normal;
  }
</style>
