<!--
  Character creation: seven full screens over a living view of the land the
  hero comes from. This file holds the picture, the steps, and the way between
  them; each step is a file of its own.

  Depends on: draft.svelte.ts, the step components, stage/vista.ts, core
  (worldgen, land), graphics.svelte.ts, and game.svelte.ts (the session).
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { randomAppearance, startingOutfit, townsfolkOutfit } from '../../core/appearance';
  import { TRAIT_COUNT } from '../../core/character';
  import { Dice } from '../../core/dice';
  import { firstLayout, landOf, type Land } from '../../core/land';
  import { racesOf } from '../../core/race';
  import { seedRng } from '../../core/rng';
  import { generateWorld } from '../../core/worldgen';
  import type { GameSession } from '../game.svelte';
  import { graphics } from '../graphics.svelte';
  import { BLINK, Vista, type Shot, type Standing, type View } from '../stage/vista';
  import BackgroundStep from './BackgroundStep.svelte';
  import { Draft } from './draft.svelte';
  import HomelandStep from './HomelandStep.svelte';
  import LooksStep from './LooksStep.svelte';
  import NameStep from './NameStep.svelte';
  import RaceStep from './RaceStep.svelte';
  import WandererStep from './WandererStep.svelte';
  import WordsStep from './WordsStep.svelte';

  /** The game session. */
  let { session }: { session: GameSession } = $props();

  // The screen is made anew for each hero, so the content never changes under it.
  const draft = new Draft(untrack(() => session.content));

  const STEPS = [
    { id: 'homeland', name: 'Homeland' },
    { id: 'race', name: 'Race' },
    { id: 'looks', name: 'Looks' },
    { id: 'background', name: 'Background' },
    { id: 'wanderer', name: 'Wanderer' },
    { id: 'words', name: 'Two words' },
    { id: 'name', name: 'Name' },
  ] as const;

  let step = $state(0);
  let face = $state(true);
  let starting = $state(false);
  let land = $state.raw<Land>();
  let host = $state<HTMLElement>();
  let vista = $state.raw<Vista>();
  /** The picture is dark while the land changes. */
  let dark = $state(true);
  let width = $state(0);

  const here = $derived(STEPS[step]?.id ?? 'homeland');
  /** What still has to be chosen, for each step in order. */
  const missing = $derived([
    undefined,
    undefined,
    undefined,
    draft.backgroundId === undefined ? 'Choose the life you had' : undefined,
    draft.pointsLeft > 0
      ? `Spend ${draft.pointsLeft} more ${draft.pointsLeft === 1 ? 'point' : 'points'}`
      : undefined,
    draft.traits.length < TRAIT_COUNT
      ? draft.traits.length === 0
        ? 'Choose two words'
        : 'Choose one more word'
      : undefined,
    draft.problem,
  ]);
  /** The farthest step that can be opened. */
  const reach = $derived.by(() => {
    const stop = missing.findIndex((m) => m !== undefined);
    return stop < 0 ? STEPS.length - 1 : stop;
  });

  const heroKey = $derived(`race-${draft.raceId}`);
  const heroOutfit = $derived(
    startingOutfit(draft.wanderer.id, draft.cultureId, draft.appearance.cloth),
  );

  /** Three of the people who live there, always the same ones. */
  const folk = $derived.by((): Standing[] => {
    const dice = new Dice(seedRng(`folk of ${draft.cultureId}`));
    return racesOf(session.content.races, draft.cultureId).map((race, i) => {
      const appearance = randomAppearance(dice, draft.cultureId, race.looks);
      return {
        key: `folk-${draft.cultureId}-${race.id}`,
        appearance,
        outfit: townsfolkOutfit(dice, draft.cultureId, appearance.form),
        right: (i - 1) * 1.25,
        near: i === 1 ? -0.5 : 0.1,
        turn: (1 - i) * 0.35,
        pose: 'stand' as const,
      };
    });
  });

  const people = $derived.by((): Standing[] => {
    const hero = { key: heroKey, appearance: draft.appearance, outfit: heroOutfit };
    if (here === 'homeland') return folk;
    if (here === 'race') {
      return draft.races.map((race, i) => {
        const appearance = race.id === draft.raceId ? draft.appearance : draft.looksOf(race);
        return {
          key: `race-${race.id}`,
          appearance,
          outfit: startingOutfit(draft.wanderer.id, draft.cultureId, appearance.cloth),
          right: (i - 1) * 1.3,
          near: race.id === draft.raceId ? 1 : -0.7,
        };
      });
    }
    if (here === 'words') {
      const neighbour = folk[0];
      return [
        { ...hero, right: -0.6, near: 0, turn: 0.75 },
        ...(neighbour
          ? [{ ...neighbour, right: 0.65, near: 0, turn: -0.75, pose: 'talk' as const }]
          : []),
      ];
    }
    // Nothing in the hand may stand between the mirror and the face.
    if (shot === 'face') hero.outfit = { ...hero.outfit, mainHand: null };
    return [{ ...hero, right: 0, near: 0 }];
  });
  const shot = $derived<Shot>(
    here === 'homeland'
      ? 'land'
      : here === 'race'
        ? 'people'
        : here === 'looks' && face
          ? 'face'
          : 'hero',
  );
  const alone = $derived(['looks', 'background', 'wanderer', 'name'].includes(here));

  onMount(() => {
    let gone = false;
    // Let the first words appear before the world is worked out, which takes a moment.
    const timer = setTimeout(() => {
      const seed = draft.shownSeed;
      const world = generateWorld(
        seed,
        Object.values(session.content.cultures),
        firstLayout(session.content.layouts).name,
      );
      const made = landOf({ seed, world });
      if (gone || !host) return;
      land = made;
      vista = new Vista(host, made, session.content.races, failed, graphics.quality);
      if (!graphics.settled) vista.measure((frame) => graphics.suit(frame));
    }, 60);
    return () => {
      gone = true;
      clearTimeout(timer);
      vista?.dispose();
    };
  });

  /** The choices still work without the picture, so say what happened and go on. */
  function failed(error: unknown): void {
    session.problem = `The land could not be drawn. ${String(error)}`;
  }

  function showIn(picture: Vista, view: View): void {
    try {
      picture.show(view);
    } catch (error) {
      failed(error);
    }
  }

  let shownCulture = '';
  $effect(() => {
    const view = { cultureId: draft.cultureId, shot, people };
    if (!vista) return;
    if (shownCulture === view.cultureId) {
      showIn(vista, view);
      return;
    }
    const shown = vista;
    dark = true;
    const timer = setTimeout(
      () => {
        shownCulture = view.cultureId;
        showIn(shown, view);
        dark = false;
      },
      shownCulture === '' ? 0 : BLINK,
    );
    return () => {
      clearTimeout(timer);
    };
  });

  $effect(() => {
    // Beside the words on a wide window, above them on a narrow one.
    if (width < 900) vista?.place(0, 0.24);
    else vista?.place(here === 'wanderer' ? 0 : 0.17, 0);
  });

  function go(to: number): void {
    if (to < 0) void session.returnToTitle();
    else if (to <= reach) step = to;
  }

  function leaveToFate(): void {
    draft.leaveToFate();
    step = STEPS.length - 1;
  }

  async function begin(): Promise<void> {
    if (draft.problem !== undefined) return;
    starting = true;
    // The button has to show before the world is worked out.
    await new Promise((done) => setTimeout(done, 30));
    // $state.snapshot: core must get plain objects, not Svelte's proxies.
    await session.startNewGame($state.snapshot(draft.choices), draft.seed);
    starting = false;
  }

  let dragging = false;
  const TURN_PER_PIXEL = 0.009;
</script>

<svelte:window bind:innerWidth={width} />

<div class="creation" class:both={here === 'wanderer'}>
  <!-- Dragging is a shortcut: the turn buttons do the same from the keyboard. -->
  <div
    class="picture"
    class:dark
    class:turnable={alone}
    bind:this={host}
    role="presentation"
    onpointerdown={(event) => {
      dragging = alone;
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onpointermove={(event) => {
      if (dragging) vista?.turn(event.movementX * TURN_PER_PIXEL);
    }}
    onpointerup={() => (dragging = false)}
    onpointercancel={() => (dragging = false)}
  ></div>
  <div class="shade"></div>
  {#if !vista && !session.problem}<p class="wait">Unrolling the map…</p>{/if}

  {#key step}
    <div class="step">
      {#if here === 'homeland'}<HomelandStep {draft} {land} />
      {:else if here === 'race'}<RaceStep {draft} />
      {:else if here === 'looks'}<LooksStep {draft} bind:face />
      {:else if here === 'background'}<BackgroundStep {draft} />
      {:else if here === 'wanderer'}<WandererStep {draft} />
      {:else if here === 'words'}<WordsStep {draft} />
      {:else}<NameStep {draft} />{/if}
    </div>
  {/key}

  {#if alone}
    <div class="turns">
      <button aria-label="Turn left" onclick={() => vista?.turn(-0.6)}>↺</button>
      <button aria-label="Turn right" onclick={() => vista?.turn(0.6)}>↻</button>
    </div>
  {/if}

  {#if session.problem}<p class="problem" role="alert">{session.problem}</p>{/if}

  <nav aria-label="Steps">
    <button
      class="way"
      onclick={() => {
        go(step - 1);
      }}
    >
      {step === 0 ? 'Leave' : 'Back'}
    </button>
    <ol>
      {#each STEPS as { id, name }, i (id)}
        <li>
          <button
            aria-current={i === step ? 'step' : undefined}
            class:done={i < step}
            disabled={i > reach}
            onclick={() => {
              go(i);
            }}
          >
            {name}
          </button>
        </li>
      {/each}
    </ol>
    {#if step < STEPS.length - 1}
      <button class="fate" onclick={leaveToFate}>Leave the rest to fate</button>
      <button
        class="way next"
        disabled={missing[step] !== undefined}
        onclick={() => {
          go(step + 1);
        }}
      >
        {missing[step] ?? 'Next'}
      </button>
    {:else}
      <button
        class="way next"
        disabled={starting || draft.problem !== undefined}
        onclick={() => void begin()}
      >
        {starting ? 'The road opens…' : (draft.problem ?? 'Begin the journey')}
      </button>
    {/if}
  </nav>
</div>

<style>
  .creation {
    --cream: #f4e6bf;
    --dim: rgb(244 230 191 / 0.72);
    --line: rgb(244 230 191 / 0.28);
    --ember: #e2904e;
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: #14100c;
    color: var(--cream);
  }

  .picture,
  .shade {
    position: absolute;
    inset: 0;
  }

  .picture {
    transition: opacity 0.36s ease;
    touch-action: none;
  }

  .picture.turnable {
    cursor: grab;
  }

  .picture.turnable:active {
    cursor: grabbing;
  }

  .picture.dark {
    opacity: 0;
  }

  .picture :global(canvas) {
    display: block;
  }

  /* Dusk gathers where the words are. */
  .shade {
    pointer-events: none;
    background:
      linear-gradient(to top, rgb(20 14 9 / 0.9), transparent 9rem),
      linear-gradient(to right, rgb(20 14 9 / 0.93) 18%, rgb(20 14 9 / 0.6) 38%, transparent 58%);
  }

  .both .shade {
    background:
      linear-gradient(to top, rgb(20 14 9 / 0.9), transparent 9rem),
      linear-gradient(to right, rgb(20 14 9 / 0.93) 14%, transparent 44%),
      linear-gradient(to left, rgb(20 14 9 / 0.93) 14%, transparent 44%);
  }

  .wait {
    position: absolute;
    right: 25%;
    top: 45%;
    font-style: italic;
    color: var(--dim);
  }

  .step {
    position: absolute;
    inset: 0 0 5rem;
    pointer-events: none;
    animation: arrive 0.6s ease both;
  }

  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateX(-1.5rem);
    }
  }

  /* The words of a step, shared by all of them. */
  .step :global(.words) {
    position: absolute;
    inset: 0 auto 0 0;
    box-sizing: border-box;
    width: min(33rem, 44vw);
    padding: clamp(1.25rem, 5vh, 3.5rem) 1rem 1rem clamp(1.25rem, 4vw, 4rem);
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    pointer-events: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;
  }

  .step :global(.words.right) {
    inset: 0 0 0 auto;
    padding: clamp(1.25rem, 5vh, 3.5rem) clamp(1.25rem, 4vw, 4rem) 1rem 1rem;
  }

  .step :global(.lead) {
    margin: 0 0 0.35rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.12em;
    color: var(--ember);
  }

  .creation .step :global(h1) {
    margin: 0 0 0.8rem;
    font-size: clamp(1.9rem, 5.4vh, 3.4rem);
    line-height: 1.05;
    letter-spacing: 0.01em;
    text-shadow: 0 2px 14px rgb(0 0 0 / 0.6);
  }

  .creation .step :global(h2) {
    margin: 1.2rem 0 0.4rem;
    font-size: 1rem;
    color: var(--dim);
    border-bottom: 1px solid var(--line);
  }

  .step :global(p) {
    margin: 0 0 0.7rem;
    line-height: 1.5;
    text-shadow: 0 1px 6px rgb(0 0 0 / 0.7);
  }

  .step :global(.dim) {
    color: var(--dim);
  }

  /* A list of things of which one is chosen. */
  .step :global(.options) {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.4rem 0 1.1rem;
    padding: 0;
    border: 0;
  }

  .step :global(.option) {
    padding: 0.3rem 0.8rem;
    background: rgb(20 14 9 / 0.45);
    border: 1px solid var(--line);
    border-radius: 2px;
    cursor: pointer;
    transition:
      background 0.15s,
      border-color 0.15s;
  }

  .step :global(.option:hover:not(:disabled)) {
    border-color: var(--cream);
  }

  .step :global(.option[aria-pressed='true']) {
    background: var(--cream);
    border-color: var(--cream);
    color: #2b2118;
  }

  .step :global(.option:disabled) {
    opacity: 0.35;
    cursor: default;
  }

  .creation :global(:focus-visible) {
    outline: 2px solid var(--ember);
    outline-offset: 2px;
  }

  .turns {
    position: absolute;
    left: 67%;
    bottom: 5.2rem;
    transform: translateX(-50%);
    display: flex;
    gap: 0.6rem;
  }

  .both .turns {
    left: 50%;
  }

  .turns button {
    width: 2.4rem;
    height: 2.4rem;
    font-size: 1.2rem;
    background: rgb(20 14 9 / 0.5);
    border: 1px solid var(--line);
    border-radius: 50%;
    cursor: pointer;
  }

  .creation .problem {
    position: absolute;
    right: 1.5rem;
    top: 1rem;
    max-width: 24rem;
    background: #3a1a10;
  }

  nav {
    position: absolute;
    inset: auto 0 0;
    height: 5rem;
    box-sizing: border-box;
    padding: 0 clamp(1.25rem, 4vw, 4rem);
    display: flex;
    align-items: center;
    gap: 1.25rem;
  }

  nav button {
    background: none;
    border: 0;
    cursor: pointer;
  }

  nav ol {
    flex: 1;
    display: flex;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  nav li button {
    padding: 0.35rem 0.8rem;
    font-size: 0.92rem;
    color: var(--dim);
    border-bottom: 2px solid var(--line);
  }

  nav li button.done {
    border-color: var(--ember);
  }

  nav li button[aria-current] {
    color: var(--cream);
    border-color: var(--cream);
  }

  nav li button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .fate {
    font-style: italic;
    color: var(--dim);
  }

  .fate:hover {
    color: var(--cream);
  }

  .way {
    padding: 0.5rem 1.1rem;
    border: 1px solid var(--line);
    border-radius: 2px;
  }

  .way:hover:not(:disabled) {
    border-color: var(--cream);
  }

  .way.next {
    min-width: 11rem;
    background: var(--rust);
    border-color: var(--ember);
  }

  .way.next:disabled {
    background: rgb(20 14 9 / 0.5);
    border-color: var(--line);
    color: var(--dim);
    cursor: default;
  }

  /* A narrow window: the picture above, the words below. */
  @media (max-width: 899px) {
    .shade,
    .both .shade {
      background: linear-gradient(to top, rgb(20 14 9 / 0.97) 46%, transparent 64%);
    }

    .step {
      inset: 44% 0 4rem;
      overflow-y: auto;
      pointer-events: auto;
    }

    .step :global(.words),
    .step :global(.words.right) {
      position: static;
      width: auto;
      padding: 0.75rem 1.25rem;
      overflow: visible;
    }

    .wait {
      top: 20%;
      right: 30%;
    }

    .turns,
    .both .turns {
      left: auto;
      right: 0.5rem;
      bottom: 57%;
      transform: none;
    }

    nav {
      height: 4rem;
      gap: 0.6rem;
    }

    nav ol {
      display: none;
    }

    .fate {
      flex: 1;
    }

    .way.next {
      min-width: 0;
      margin-left: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .step {
      animation: none;
    }
  }
</style>
