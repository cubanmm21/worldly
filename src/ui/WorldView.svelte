<!--
  The 3D world on the screen, with the few things that lie over it: names,
  the clock, a prompt for what E does, the black bars and words while a new
  place is shown, and whatever is given as children
  (dialogue, menus). Starts the stage and stops it when it leaves the screen.

  Depends on: Opening.svelte, Hints.svelte, stage/stage.ts, game.svelte.ts, graphics.svelte.ts,
  remarks.svelte.ts, core/time.ts.
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { clockAt, partOfDay } from '../core/time';
  import type { GameSession } from './game.svelte';
  import { graphics } from './graphics.svelte';
  import Hints from './Hints.svelte';
  import Opening from './Opening.svelte';
  import { remarks } from './remarks.svelte';
  import type { Sight } from './stage/cameraRig';
  import Aftermath from './fight/Aftermath.svelte';
  import FightControls from './fight/FightControls.svelte';
  import type { FightView } from './fight/view';
  import { Stage, type Cinema, type Lesson, type Prompt } from './stage/stage';

  let {
    session,
    onPlace,
    quiet,
    children,
  }: {
    session: GameSession;
    /** Called when the player clicks a settlement on the map. */
    onPlace: (settlementId: string) => void;
    /** Whether a panel is open, which has the keys. */
    quiet: boolean;
    children?: Snippet;
  } = $props();

  let host = $state<HTMLElement | undefined>();
  let labels = $state<HTMLElement | undefined>();
  let prompt = $state<Prompt | undefined>();
  let sight = $state<Sight>('hero');
  let fight = $state.raw<FightView | undefined>();
  /** The place shown as in a film. Its words stay in the bars until those have closed. */
  let cinema = $state.raw<Cinema | undefined>();
  let last = $state.raw<Cinema | undefined>();
  let done = $state<Lesson | undefined>();
  let stage = $state.raw<Stage>();
  /** How often the stage was made. More than once for one screen is a bug, and a costly one. */
  let made = 0;

  $effect(() => {
    if (!host || !labels) return;
    const [picture, names] = [host, labels];
    // Untracked: the stage reads the game while it is being made, and must not
    // be made anew whenever the game changes. It watches the game by itself.
    // Read from here, not from `stage`: this must not run again because it set that.
    const built = untrack(
      () =>
        new Stage(picture, names, {
          game: () => {
            if (!session.game) throw new Error('No game is being played.');
            return session.game;
          },
          content: session.content,
          waits: () => session.opening,
          onDone: (lesson) => (done = lesson),
          quality: graphics.quality,
          remarks: () => remarks.choices.often,
          cinematic: () => remarks.choices.cinematic,
          covered: () => session.covered,
          onCinema: (next) => {
            cinema = next;
            last = next ?? last;
          },
          act: (action) => {
            session.act(action);
          },
          onFight: (view) => (fight = view),
          onPrompt: (next) => (prompt = next),
          onSight: (next) => (sight = next),
          onPlace: (id) => {
            onPlace(id);
          },
          onError: (error) => {
            session.problem = `The world could not be drawn. ${String(error)}`;
          },
        }),
    );
    stage = built;
    if (import.meta.env.DEV && ++made > 1) {
      session.problem = 'Bug: the 3D world was built again while playing. See WorldView.svelte.';
    }
    // For looking around from the browser's console while developing.
    if (import.meta.env.DEV) Object.assign(window, { worldly: { stage: built, session } });
    return () => {
      built.dispose();
      stage = undefined;
    };
  });

  // Changes in the settings show at once.
  $effect(() => {
    const { quality } = graphics;
    untrack(() => stage?.configure(quality));
  });

  /** Ends the opening: the view comes down from the map to the hero. */
  function descend(): void {
    session.opening = false;
    stage?.comeHome();
  }

  const clock = $derived(clockAt(session.game?.hour ?? 0));
</script>

<div class="world">
  <div class="picture" bind:this={host}></div>
  <div class="labels" data-words={remarks.choices.size} bind:this={labels}></div>
  <p class="clock" class:hidden={session.opening || cinema !== undefined}>
    <span>{partOfDay(clock.hour)}</span>
    Day {clock.dayOfSeason} of {clock.season}, year {clock.year}
  </p>
  {#if prompt && !fight && !cinema && !session.game?.scene}
    <button class="prompt" onclick={() => stage?.use()}><kbd>E</kbd> {prompt.text}</button>
  {/if}
  <div class="film" class:on={cinema !== undefined}>
    <div class="bar"></div>
    <p class="name">{last?.name}</p>
    <div class="bar"><p aria-live="polite">{cinema ? last?.words : ''}</p></div>
  </div>
  {#if sight !== 'hero' && !session.opening}
    <button class="home" onclick={() => stage?.comeHome()}><kbd>M</kbd> Back to you</button>
  {/if}
  {#if session.opening && session.game}
    <Opening game={session.game} content={session.content} {descend} />
  {:else}
    {#if fight && stage}
      <FightControls view={fight} controls={stage.fight} content={session.content} {quiet}>
        {#snippet aftermath()}<Aftermath bout={fight!.bout} />{/snippet}
      </FightControls>
    {/if}
    {@render children?.()}
    <Hints
      {done}
      quiet={sight !== 'hero' ||
        !!fight ||
        !!cinema ||
        session.mode === 'over' ||
        !!session.game?.scene ||
        !!prompt}
    />
  {/if}
</div>

<style>
  .world {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: #cbbd94;
    user-select: none;
  }

  .picture,
  .labels {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }

  .picture :global(canvas) {
    display: block;
    touch-action: none;
  }

  .labels :global(.gauge) {
    position: absolute;
    left: 1rem;
    bottom: 1rem;
    margin: 0;
    padding: 0.5rem 0.75rem;
    color: #f4ecd8;
    background: rgb(20 16 12 / 75%);
    font:
      12px/1.4 ui-monospace,
      monospace;
  }

  .labels {
    pointer-events: none;
  }

  /* A new place, shown as in a film, over the buttons too. Clicks go through to the world. */
  .film {
    z-index: 1;
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    pointer-events: none;
  }

  .film .bar {
    display: grid;
    flex: none;
    place-items: center;
    height: 0;
    overflow: hidden;
    background: #0d0a08;
    transition: height 0.9s ease-in-out;
  }

  .film.on .bar {
    height: 12vh;
  }

  .film .bar p {
    margin: 0 1.5rem;
    font-size: 1.25rem;
    color: #f4e6bf;
    text-align: center;
    text-wrap: balance;
  }

  .film .name {
    margin: auto 0 1rem clamp(1rem, 4vw, 4rem);
    font-size: clamp(1.8rem, 5vw, 3.2rem);
    font-variant-caps: small-caps;
    letter-spacing: 0.12em;
    color: #fbf1d3;
    text-shadow:
      0 2px 4px rgb(16 10 6 / 0.85),
      0 0 22px rgb(16 10 6 / 0.7);
    opacity: 0;
    transition: opacity 0.6s;
  }

  .film.on .name {
    opacity: 1;
    transition: opacity 1.2s 1s;
  }

  .labels :global(.label) {
    position: absolute;
    left: 0;
    top: 0;
    padding: 0;
    border: none;
    background: none;
    white-space: nowrap;
    color: #2b2118;
    text-shadow:
      0 0 3px #e8d5a8,
      0 0 6px #e8d5a8,
      0 0 2px #e8d5a8;
    will-change: transform;
  }

  .labels :global(button.label) {
    pointer-events: auto;
    cursor: pointer;
  }

  .labels :global(button.label:hover) {
    color: #9a4a2a;
  }

  .labels :global(.country) {
    font-size: 1.7rem;
    font-style: italic;
    letter-spacing: 0.16em;
  }

  .labels :global(.region) {
    font-size: 1.05rem;
    font-style: italic;
    letter-spacing: 0.08em;
    opacity: 0.8;
  }

  .labels :global(.city) {
    font-size: 1.15rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.05em;
  }

  .labels :global(.town) {
    font-size: 1rem;
  }

  .labels :global(.village) {
    font-size: 0.88rem;
  }

  .labels :global(.site) {
    font-size: 0.78rem;
    font-style: italic;
    opacity: 0.9;
  }

  .labels :global(.heard) {
    font-style: italic;
    color: #6b5540;
  }

  .labels :global(.you) {
    width: 0.8rem;
    height: 0.8rem;
    background: #9a4a2a;
    border: 2px solid #f4e6bf;
    border-radius: 50%;
    box-shadow: 0 1px 5px rgb(0 0 0 / 0.6);
  }

  /* What someone says: a scrap of parchment whose tail points at them. */
  .labels :global(.speech) {
    box-sizing: border-box;
    max-width: min(17em, calc(100vw - 2rem));
    padding: 0.3em 0.75em;
    font-size: 1rem;
    text-align: center;
    text-wrap: balance;
    line-height: 1.35;
    white-space: normal;
    width: max-content;
    text-shadow: none;
    background: #f1e3bd;
    border: 1px solid #3a2a1e;
    border-radius: 0.6rem;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.4);
  }

  .labels :global(.speech)::after {
    position: absolute;
    bottom: -0.36rem;
    left: calc(50% + var(--tail, 0px) - 0.3rem);
    width: 0.6rem;
    height: 0.6rem;
    content: '';
    background: #f1e3bd;
    border: solid #3a2a1e;
    border-width: 0 1px 1px 0;
    transform: rotate(45deg);
  }

  .labels[data-words='small'] :global(.speech) {
    font-size: 0.85rem;
  }

  .labels[data-words='large'] :global(.speech) {
    font-size: 1.3rem;
  }

  .labels :global(.band) {
    padding: 0.05rem 0.5rem;
    font-size: 0.9rem;
    color: #f4e6bf;
    background: rgb(58 24 16 / 0.75);
    border-radius: 0.2rem;
    text-shadow: none;
  }

  .labels :global(.blow) {
    font-size: 1.25rem;
    font-weight: bold;
    color: #f4e6bf;
    text-shadow:
      0 0 3px #1c1008,
      0 1px 2px #1c1008,
      0 0 7px #1c1008;
  }

  .labels :global(.blow.harm) {
    font-size: 1.6rem;
    color: #ff9d7a;
  }

  .labels :global(.blow.grave) {
    font-size: 2.1rem;
    color: #ff7350;
  }

  .labels :global(.blow.heal) {
    color: #bfe39a;
  }

  .labels :global(.blow.miss) {
    font-style: italic;
    font-weight: normal;
  }

  /* Something to use: a small diamond over it. */
  .labels :global(.point) {
    width: 1.5rem;
    height: 1.5rem;
  }

  .labels :global(.point)::after {
    display: block;
    width: 0.6rem;
    height: 0.6rem;
    margin: auto;
    content: '';
    background: #f4e6bf;
    border: 2px solid #6b4a1e;
    box-shadow: 0 1px 5px rgb(0 0 0 / 0.6);
    transform: rotate(45deg);
  }

  .labels :global(button.point:hover)::after {
    background: #d9a441;
  }

  /* Where the quest that is followed leads: a golden drop, in the world and on the map. */
  .labels :global(.goal) {
    width: 1.35rem;
    height: 1.35rem;
    background: #d9a441;
    border: 2px solid #3a2a1e;
    border-radius: 50% 50% 0;
    box-shadow:
      0 0 0 2px #f4e6bf,
      0 2px 8px rgb(0 0 0 / 0.6);
    rotate: 45deg;
  }

  /* Someone with a quest to give. */
  .labels :global(.mark.quest) {
    color: #2b2118;
    background: #d9a441;
  }

  .labels :global(.mark) {
    width: 1.7rem;
    height: 1.7rem;
    font-size: 1.15rem;
    font-weight: bold;
    line-height: 1.6rem;
    color: #f4e6bf;
    background: #9a4a2a;
    border: 2px solid #f4e6bf;
    border-radius: 50% 50% 50% 0;
    box-shadow: 0 2px 6px rgb(0 0 0 / 0.5);
    text-shadow: none;
  }

  .clock {
    position: absolute;
    top: 1rem;
    left: 1.25rem;
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.35;
    color: #f4e6bf;
    text-shadow: 0 1px 4px rgb(0 0 0 / 0.75);
    pointer-events: none;
  }

  .clock.hidden {
    visibility: hidden;
  }

  .clock span {
    display: block;
    font-size: 1.15rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.05em;
  }

  .prompt,
  .home {
    position: absolute;
    left: 50%;
    bottom: 22%;
    padding: 0.35rem 0.9rem;
    transform: translateX(-50%);
    color: #2b2118;
    background: #e8d5a8;
    border: 1px solid #2b2118;
    border-radius: 0.3rem;
    box-shadow: 0 3px 10px rgb(0 0 0 / 0.4);
    cursor: pointer;
  }

  .home {
    bottom: 1.5rem;
  }

  kbd {
    padding: 0 0.4rem;
    margin-right: 0.3rem;
    font: inherit;
    font-weight: bold;
    color: #e8d5a8;
    background: #3a2a1e;
    border-radius: 0.2rem;
  }
</style>
