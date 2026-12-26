<!--
  Step 5: the Wanderer, the class everyone starts in, on the left; the hero's
  attributes on the right, with the first calling they lean toward.

  Depends on: draft.svelte.ts, core/character.ts.
-->
<script lang="ts">
  import {
    ATTRIBUTE_INFO,
    ATTRIBUTES,
    SKILL_INFO,
    SKILLS,
    starterClasses,
    startingNumbers,
    TRAIT_COUNT,
  } from '../../core/character';
  import type { Draft } from './draft.svelte';

  let { draft }: { draft: Draft } = $props();

  const numbers = $derived(
    startingNumbers(draft.content, {
      classId: draft.wanderer.id,
      raceId: draft.raceId,
      points: draft.points,
      ...(draft.backgroundId === undefined ? {} : { backgroundId: draft.backgroundId }),
    }),
  );
  const silver = $derived(draft.content.backgrounds[draft.backgroundId ?? '']?.silver ?? 0);
  const recommended = $derived(draft.recommended);
</script>

<section class="words">
  <p class="lead">You set out as a</p>
  <h1>{draft.wanderer.name}</h1>
  <p>{draft.wanderer.description}</p>
  <p class="dim">
    The Adventurers’ Company has taken you on trial. There are people in and around Ashfield who can
    start you on a first calling: {starterClasses(draft.content)
      .map((c) => c.name)
      .join(', ')}. What you learn as a Wanderer stays with you.
  </p>
  <h2>You begin with</h2>
  <dl class="vitals">
    <div>
      <dt>Health</dt>
      <dd>{numbers.health}</dd>
    </div>
    <div>
      <dt>Silver</dt>
      <dd>{silver}</dd>
    </div>
    <div>
      <dt>Words</dt>
      <dd>{TRAIT_COUNT}</dd>
    </div>
  </dl>
  <h2>Skills</h2>
  <dl class="skills">
    {#each SKILLS.filter((s) => numbers.ranks[s] > 0) as skill (skill)}
      <div title={SKILL_INFO[skill].about}>
        <dt>{SKILL_INFO[skill].name}</dt>
        <dd>{numbers.ranks[skill]}</dd>
      </div>
    {/each}
  </dl>
</section>

<section class="words right">
  <p class="lead">Your strengths</p>
  <p class="left" aria-live="polite">
    <strong>{draft.pointsLeft}</strong>
    {draft.pointsLeft === 1 ? 'point' : 'points'} left to spend
  </p>
  <ul>
    {#each ATTRIBUTES as attribute (attribute)}
      {@const { name, about } = ATTRIBUTE_INFO[attribute]}
      <li>
        <span class="name">{name}<small class="dim">{about}</small></span>
        <button
          aria-label="Less {name}"
          disabled={!draft.canSpend(attribute, -1)}
          onclick={() => {
            draft.spend(attribute, -1);
          }}
        >
          −
        </button>
        <output>{numbers.attributes[attribute]}</output>
        <button
          aria-label="More {name}"
          disabled={!draft.canSpend(attribute, 1)}
          onclick={() => {
            draft.spend(attribute, 1);
          }}
        >
          +
        </button>
      </li>
    {/each}
  </ul>
  <div class="advice" aria-live="polite">
    <p class="lead">Recommended class</p>
    {#key recommended?.id}
      <div class="calling">
        <p class="calling-name">{recommended?.name ?? 'Not clear yet'}</p>
        <p class="dim">
          {recommended?.description ??
            'Spend points, and see which of the Company’s teachers would want you. You can still choose any of them.'}
        </p>
      </div>
    {/key}
  </div>
</section>

<style>
  dl {
    margin: 0;
  }

  dd {
    margin: 0;
  }

  .vitals {
    display: flex;
    gap: 2rem;
  }

  .vitals dd {
    font-size: 1.7rem;
    line-height: 1.2;
  }

  .vitals dt {
    font-size: 0.9rem;
    color: var(--dim);
  }

  .skills {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.1rem 1.5rem;
  }

  .skills div {
    display: flex;
    justify-content: space-between;
  }

  .left {
    font-style: italic;
  }

  .left strong {
    font-size: 1.9rem;
    font-weight: normal;
    font-style: normal;
    color: var(--ember);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 1fr 2.1rem 2.2rem 2.1rem;
    align-items: center;
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--line);
  }

  li small {
    display: block;
    font-size: 0.82rem;
    line-height: 1.3;
  }

  li output {
    font-size: 1.45rem;
    text-align: center;
  }

  li button {
    height: 2.1rem;
    padding: 0;
    font-size: 1.2rem;
    line-height: 1;
    background: rgb(20 14 9 / 0.5);
    border: 1px solid var(--line);
    border-radius: 2px;
    cursor: pointer;
  }

  li button:hover:not(:disabled) {
    border-color: var(--cream);
  }

  li button:disabled {
    opacity: 0.3;
    cursor: default;
  }

  .advice {
    margin-top: 1.2rem;
  }

  .calling {
    padding-left: 0.9rem;
    border-left: 3px solid var(--ember);
    animation: settle 0.45s ease both;
  }

  @keyframes settle {
    from {
      opacity: 0;
      transform: translateY(0.5rem);
    }
  }

  .calling-name {
    margin: 0;
    font-size: 1.6rem;
    line-height: 1.2;
  }
</style>
