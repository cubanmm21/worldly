<!--
  A real fight on a flat map, to try the controls of a fight without the 3D
  stage: the ground, everyone on it, how far one can go, and the way a click
  would take. Enemies decide with core's own minds. For development only; opened
  by fightExhibit.ts.

  Depends on: FightControls.svelte, tryout.ts, view.ts, names.ts; core/fight and
  core/content.ts (types).
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { GameContent } from '../../core/content';
  import {
    act,
    currentFighter,
    decide,
    planMove,
    problemWith,
    reachOf,
    type Battlefield,
    type Fight,
    type FightAction,
    type FightEvent,
    type Spot,
  } from '../../core/fight';
  import Controls from './FightControls.svelte';
  import { namesOf } from './names';
  import { after, previewAt } from './tryout';
  import type { Aim, FightControls, FightView, Told } from './view';

  let {
    begun,
    field,
    content,
    aimed = { kind: 'go' },
    pointAt,
  }: {
    begun: { readonly fight: Fight; readonly events: readonly FightEvent[] };
    field: Battlefield;
    content: GameContent;
    /** The aim to begin with. */
    aimed?: Aim;
    /** Where the pointer is to begin with: a spot, or whoever's id. */
    pointAt?: Spot | string | undefined;
  } = $props();

  /** How long an event is on screen, in milliseconds, and when hurried. */
  const PACE = 420;
  const HURRIED = 50;
  /** Enemies think at least this long. */
  const THINKING = 500;
  /** The part of the ground that is shown, in metres. */
  const MAP = { x: -5, z: -7, width: 40, height: 28 };
  /** How much of its width a narrow window shows, around whoever acts. */
  const NARROW = 15;
  /** The most events that are remembered. */
  const REMEMBERED = 60;

  // What it begins with; it never changes from outside.
  let real = $state.raw<Fight>(untrack(() => begun.fight));
  let shown = $state.raw<Fight>(untrack(() => begun.fight));
  let aim = $state.raw<Aim>(untrack(() => aimed));
  let told = $state.raw<readonly Told[]>(
    untrack(() => begun.events.map((event, id) => ({ id, event })).slice(-REMEMBERED)),
  );
  let playing = $state(false);
  let left = $state(false);
  let watched = $state<string | undefined>();
  let pointer = $state.raw<{ spot: Spot; at: { x: number; y: number } } | undefined>();
  let map = $state<SVGSVGElement | undefined>();
  let across = $state(innerWidth);
  const narrow = $derived(across < 768);
  let hurried = false;
  let nextId = untrack(() => begun.events.length);
  let plan: FightAction[] = [];

  const bout = $derived({ fight: shown, field, content });
  const who = $derived(currentFighter(shown));
  const yours = $derived(!playing && !shown.ending && who.side === 'party');
  const reach = $derived(yours ? reachOf(bout, who).spots : []);
  const preview = $derived(
    yours && pointer ? previewAt(bout, aim, pointer.spot, pointer.at) : undefined,
  );
  const way = $derived(
    preview?.action?.type === 'move' ? planMove(bout, who, preview.action.to).way : [],
  );
  const names = $derived(namesOf(shown));
  const view = $derived<FightView>({ bout, yours, aim, preview, told });

  const controls: FightControls = {
    aim: (next) => (aim = next),
    act: (action) => void perform(action),
    lookAt: (id) => (watched = id),
    hurry: (on) => (hurried = on),
    leave: () => (left = true),
  };

  const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

  async function perform(action: FightAction): Promise<void> {
    if (playing) return;
    playing = true;
    const next = act(real, field, content, action);
    for (const event of next.events) {
      shown = after(shown, event);
      told = [...told, { id: nextId++, event }].slice(-REMEMBERED);
      await wait(hurried ? HURRIED : PACE);
    }
    real = next.fight;
    shown = real;
    if (action.type !== 'move') aim = { kind: 'go' };
    playing = false;
    void think();
  }

  /** Lets an enemy whose turn it is do the next thing. */
  async function think(): Promise<void> {
    if (real.ending || currentFighter(real).side === 'party') {
      plan = [];
      return;
    }
    await wait(hurried ? HURRIED : THINKING);
    let action = plan.shift();
    if (!action || problemWith({ fight: real, field, content }, action) !== undefined) {
      const deciding = decide({ fight: real, field, content });
      let step = deciding.next();
      while (!step.done) step = deciding.next();
      plan = step.value;
      action = plan.shift() ?? { type: 'end' };
    }
    const turn = real.turn;
    await perform(action);
    if (real.turn !== turn) plan = [];
  }

  /** The pixel on the screen of a spot on the ground. */
  function pixelOf(spot: Spot): { x: number; y: number } {
    const matrix = map?.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const { x, y } = new DOMPoint(spot.x, spot.z).matrixTransform(matrix);
    return { x, y };
  }

  function onpointermove(event: PointerEvent): void {
    const matrix = map?.getScreenCTM();
    if (!matrix) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    pointer = { spot: { x, z: y }, at: { x: event.clientX, y: event.clientY } };
  }

  function onpointerdown(event: PointerEvent): void {
    onpointermove(event);
    if (preview?.action) void perform(preview.action);
  }

  onMount(() => {
    const spot =
      typeof pointAt === 'string' ? shown.fighters.find((f) => f.id === pointAt) : pointAt;
    if (spot) pointer = { spot: { x: spot.x, z: spot.z }, at: pixelOf(spot) };
    void think();
  });

  /** One square of the ground. */
  function colourAt(x: number, z: number): string {
    if (!field.holds(x, z)) return '#3a3a2c';
    const thing = field.standsAt(x, z);
    if (thing) return thing.top > 2 ? '#5b4030' : '#8a5f35';
    const water = field.waterAt(x, z);
    if (water > 1) return '#3f6377';
    if (water > 0) return '#7d9aa3';
    if (field.isRough(x, z)) return '#9a9377';
    const height = field.heightAt(x, z);
    return `hsl(66 28% ${String(38 + height * 7)}%)`;
  }
  const squares = $derived(
    Array.from({ length: MAP.width * MAP.height }, (_, i) => {
      const x = MAP.x + (i % MAP.width);
      const z = MAP.z + Math.floor(i / MAP.width);
      return { x, z, colour: colourAt(x + 0.5, z + 0.5) };
    }),
  );
</script>

<svelte:window bind:innerWidth={across} />

<div class="tryout">
  <svg
    role="presentation"
    bind:this={map}
    viewBox="{narrow ? who.x - NARROW / 2 : MAP.x} {MAP.z} {narrow
      ? NARROW
      : MAP.width} {MAP.height}"
    preserveAspectRatio="xMidYMid slice"
    {onpointermove}
    {onpointerdown}
    onpointerleave={() => (pointer = undefined)}
  >
    {#each squares as { x, z, colour } (`${String(x)},${String(z)}`)}
      <rect {x} y={z} width="1.02" height="1.02" fill={colour} />
    {/each}
    {#each reach as { x, z } (`${String(x)},${String(z)}`)}
      <circle cx={x} cy={z} r="0.12" fill="#f4e6bf" opacity="0.6" />
    {/each}
    {#if way.length > 0}
      <polyline
        points={[who, ...way].map(({ x, z }) => `${String(x)},${String(z)}`).join(' ')}
        fill="none"
        stroke="#f4e6bf"
        stroke-width="0.14"
      />
    {/if}
    {#each shown.fighters.filter((f) => f.state !== 'escaped') as f (f.id)}
      <g
        transform="translate({f.x} {f.z})"
        opacity={f.state === 'standing' ? 1 : f.state === 'downed' ? 0.6 : 0.25}
      >
        {#if f.id === who.id}<circle
            r="0.85"
            fill="none"
            stroke="#fff6dc"
            stroke-width="0.1"
          />{/if}
        {#if f.id === watched}<circle
            r="1.1"
            fill="none"
            stroke="#fff6dc"
            stroke-width="0.05"
          />{/if}
        <circle
          r="0.6"
          fill={f.side === 'party' ? '#4d5a2a' : '#8a3f22'}
          stroke="#2b2118"
          stroke-width="0.08"
        />
        <text y="0.03">{names.get(f.id)?.initials}</text>
      </g>
    {/each}
  </svg>
  {#if left}
    <p class="left">You have left the field. Load the page again for another fight.</p>
  {:else}
    <Controls {view} {content} {controls} />
  {/if}
</div>

<style>
  .tryout {
    position: fixed;
    inset: 0;
    overflow: hidden;
    user-select: none;
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  text {
    font-size: 0.55px;
    fill: #f8edcd;
    text-anchor: middle;
    dominant-baseline: central;
  }

  .left {
    position: absolute;
    inset: 40% 0 auto;
    text-align: center;
    color: #f8edcd;
  }
</style>
