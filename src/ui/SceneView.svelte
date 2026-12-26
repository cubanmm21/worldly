<!--
  A scene on the story page: title, text, what changed, and the choices.
  Choices show what opened them (such as "Lore 3"), the odds of a skill test,
  and the hours they take.

  Depends on: core/scene.ts and core/actions.ts (types), content/assets.ts
  (the divider), Notices.
-->
<script lang="ts">
  import { assetUrl } from '../content/assets';
  import type { Action } from '../core/actions';
  import type { PassageView } from '../core/scene';
  import Notices from './Notices.svelte';

  let {
    passage,
    notices,
    act,
  }: {
    passage: PassageView;
    notices: readonly string[];
    act: (action: Action) => Promise<void>;
  } = $props();

  /** Paragraphs are separated by blank lines in the scene file. */
  const paragraphs = $derived(passage.text.split(/\n\s*\n/));
</script>

<h1>{passage.title}</h1>
<div class="prose">
  {#each paragraphs as paragraph, i (i)}
    <p>{paragraph}</p>
  {/each}
</div>
<Notices {notices} />
<img class="divider" src={assetUrl('ui.divider')} alt="" />

<ol role="list">
  {#each passage.choices as choice (choice.id)}
    <li>
      {#each choice.labels as label (label)}<span class="label">{label}</span>{/each}
      <button class="link-button" onclick={() => void act({ type: 'choose', choiceId: choice.id })}>
        {choice.text}
      </button>
      {#if choice.test}
        <small>
          {choice.test.skill}, {choice.test.chance}% for {choice.test.who}
        </small>
      {/if}
      {#if choice.hours > 0}
        <small>{choice.hours} {choice.hours === 1 ? 'hour' : 'hours'}</small>
      {/if}
    </li>
  {/each}
</ol>

<style>
  .prose p {
    margin: 0 0 0.9em;
  }

  /* An opening initial, as in an old book. */
  .prose p:first-child::first-letter {
    float: left;
    padding: 0.08em 0.1em 0 0;
    font-size: 3.1em;
    line-height: 0.8;
    color: var(--rust);
  }

  /*
   * Numbers are drawn with a counter instead of list markers, which would sit
   * beside the last line of a choice that wraps instead of the first.
   */
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
    counter-reset: choice;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: first baseline;
    position: relative;
    margin-bottom: 0.5rem;
    padding-left: 1.6rem;
    counter-increment: choice;
  }

  li::before {
    content: counter(choice) '.';
    position: absolute;
    left: 0;
    width: 1.2rem;
    text-align: right;
    color: var(--rust);
  }

  li button {
    text-align: left;
  }

  small {
    margin-left: 0.35rem;
    font-style: italic;
    white-space: nowrap;
  }

  .label {
    margin-right: 0.35rem;
    padding: 0 0.45rem;
    font-size: 0.85rem;
    color: var(--parchment);
    background: var(--leather);
    border-radius: 0.2rem;
  }
</style>
