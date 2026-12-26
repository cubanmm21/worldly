<!--
  The map: one seamless drawing of the world in ink and wash. Scrolling or
  pinching zooms, dragging moves, and detail fades in and out with distance,
  from the villages around the party to whole continents. Clicking a place
  shows what is known of it, and offers to set out if a road leads there.

  Known means visited, next to somewhere visited, or a city, which everyone
  has heard of. Colours come from CSS variables, so the map ages with the rest
  of the book.

  Depends on: camera.svelte.ts and core (state, world, geometry, travel,
  content, reducer, actions).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Action } from '../core/actions';
  import type { GameContent } from '../core/content';
  import { cellAround, type Point } from '../core/geometry';
  import { modeOf } from '../core/reducer';
  import type { GameState } from '../core/state';
  import { mapPosition, seaFare } from '../core/travel';
  import { countryOf, exitsFrom, regionOf, settlementById } from '../core/world';
  import { ASPECT, Camera, fade, MAX_WIDTH } from './camera.svelte';

  let {
    game,
    content,
    act,
  }: {
    game: GameState;
    content: GameContent;
    act: (action: Action) => Promise<void>;
  } = $props();

  /** How wide the view is when the map opens: the party and its neighbours. */
  const OPENING_WIDTH = 230;
  /** How far one press of a button or key zooms, and one step of the wheel. */
  const ZOOM_STEP = 0.7;
  const WHEEL_SPEED = 0.0016;
  /** Dragging less than this many pixels still counts as a click. */
  const CLICK_SLOP = 5;

  const world = $derived(game.world);
  const party = $derived(mapPosition(game));
  const place = $derived(settlementById(world, game.placeId));

  const camera = untrack(() => new Camera(party.x, party.y, OPENING_WIDTH));
  /** One screen-size unit in map units, so lines and labels keep their size at any zoom. */
  const unit = $derived(camera.width / 560);

  // Follow the party when it moves, without changing the zoom.
  $effect(() => {
    const { x, y } = party;
    untrack(() => camera.glideTo(x, y));
  });

  let svg = $state<SVGSVGElement | undefined>(undefined);
  /**
   * Fingers or the mouse button held down on the map, by pointer ID. A plain
   * Map: nothing on screen is drawn from it, so it need not be reactive.
   */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const pointers = new Map<number, Point>();
  /** How far the current drag has moved, in pixels. */
  let dragged = 0;

  /** The map point under a spot on the screen. */
  function toMap(clientX: number, clientY: number): Point {
    const box = svg?.getBoundingClientRect();
    if (!box) return { x: camera.x, y: camera.y };
    const height = camera.width * ASPECT;
    return {
      x: camera.x - camera.width / 2 + ((clientX - box.left) / box.width) * camera.width,
      y: camera.y - height / 2 + ((clientY - box.top) / box.height) * height,
    };
  }

  function onwheel(event: WheelEvent): void {
    event.preventDefault();
    // Some mice report lines instead of pixels.
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 30 : event.deltaY;
    const at = toMap(event.clientX, event.clientY);
    camera.zoom(Math.exp(pixels * WHEEL_SPEED), at.x, at.y);
  }

  function onpointerdown(event: PointerEvent): void {
    if (pointers.size === 0) dragged = 0;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function onpointermove(event: PointerEvent): void {
    const last = pointers.get(event.pointerId);
    if (!last || !svg) return;
    const now = { x: event.clientX, y: event.clientY };
    dragged += Math.abs(now.x - last.x) + Math.abs(now.y - last.y);
    // Capture only once it is a drag, so clicks still reach the places.
    if (dragged > CLICK_SLOP) svg.setPointerCapture(event.pointerId);
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      // Two fingers: zoom by how much farther apart they are now.
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      const middle = toMap((now.x + other.x) / 2, (now.y + other.y) / 2);
      if (after > 0) camera.zoom(before / after, middle.x, middle.y);
    } else {
      const scale = camera.width / svg.getBoundingClientRect().width;
      camera.pan((last.x - now.x) * scale, (last.y - now.y) * scale);
    }
    pointers.set(event.pointerId, now);
  }

  function onpointerup(event: PointerEvent): void {
    pointers.delete(event.pointerId);
  }

  /** Moves and zooms with the keyboard when the map has focus. */
  function onkeydown(event: KeyboardEvent): void {
    const step = camera.width / 8;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => camera.pan(-step, 0),
      ArrowRight: () => camera.pan(step, 0),
      ArrowUp: () => camera.pan(0, -step),
      ArrowDown: () => camera.pan(0, step),
      '+': () => camera.zoom(ZOOM_STEP),
      '=': () => camera.zoom(ZOOM_STEP),
      '-': () => camera.zoom(1 / ZOOM_STEP),
      Home: () => camera.glideTo(party.x, party.y, OPENING_WIDTH),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  }

  /** The place the player clicked, shown below the map. */
  let selectedId = $state<string | undefined>(undefined);
  const selected = $derived(
    selectedId === undefined ? undefined : settlementById(world, selectedId),
  );
  /** The way to the selected place, if a road leads straight there. */
  const way = $derived(
    modeOf(game) === 'place'
      ? exitsFrom(world, game.placeId).find((e) => e.to.id === selectedId)
      : undefined,
  );
  const fare = $derived(way ? seaFare(way.road) * game.party.length : 0);

  function select(id: string): void {
    if (dragged <= CLICK_SLOP) selectedId = id;
  }

  /** Each country's land: the part of its continent nearest to its site. */
  const countries = $derived(
    world.countries.map((country, i) => {
      const coast = world.continents.find((c) => c.id === country.continentId)?.coast ?? [];
      const others = world.countries
        .filter((c) => c !== country && c.continentId === country.continentId)
        .map((c) => c.site);
      return { country, tint: `tint-${i % 4}`, land: cellAround(country.site, others, coast) };
    }),
  );

  /** IDs of the settlements the player knows about. */
  const known = $derived(
    new Set([
      ...game.visited,
      ...game.visited.flatMap((id) => exitsFrom(world, id).map((e) => e.to.id)),
      ...world.settlements.filter((s) => s.kind === 'city').map((s) => s.id),
    ]),
  );
  const settlements = $derived(world.settlements.filter((s) => known.has(s.id)));
  /** Roads show once either end has been visited. */
  const roads = $derived(
    world.roads
      .filter((r) => game.visited.includes(r.from) || game.visited.includes(r.to))
      .map((road) => ({
        road,
        from: settlementById(world, road.from),
        to: settlementById(world, road.to),
      })),
  );

  /** How visible each layer is at this zoom. */
  const layers = $derived({
    countryNames: fade(camera.width, 720, 600),
    regionNames: fade(camera.width, 300, 200) * fade(camera.width, 480, 640),
    marks: fade(camera.width, 520, 900),
    villages: fade(camera.width, 380, 620),
    villageNames: fade(camera.width, 260, 380),
    townNames: fade(camera.width, 420, 640),
    // Far out, country names take over from the cities' own.
    cityNames: fade(camera.width, 520, 620),
    tracks: fade(camera.width, 420, 720),
  });
  /** Settlements far from view are not drawn, which keeps zooming smooth. */
  const inView = (p: Point): boolean =>
    Math.abs(p.x - camera.x) < camera.width * 0.6 && Math.abs(p.y - camera.y) < camera.width * 0.55;

  /** Points as an SVG path that closes on itself. */
  const path = (points: readonly Point[]): string =>
    `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`;
  /** A slightly bent line, as a hand would draw a road. */
  const bend = (a: Point, b: Point): string => {
    const x = (a.x + b.x) / 2 + (b.y - a.y) * 0.08;
    const y = (a.y + b.y) / 2 - (b.x - a.x) * 0.08;
    return `M${a.x} ${a.y}Q${x.toFixed(1)} ${y.toFixed(1)} ${b.x} ${b.y}`;
  };

  /** Small ink marks for each kind of land, drawn around (0, 0) about 12 units wide. */
  const MARKS: Readonly<Record<string, string>> = {
    mountains: 'M-7 4L-1 -7L2 -2L4 -5L9 4M-1 -7L0 -1',
    hills: 'M-8 3Q-4 -4 0 3M-1 1Q4 -5 8 3',
    forest: 'M-5 4V0M-8 0Q-5 -9 -2 0ZM3 5V1M0 1Q3 -8 6 1Z',
    marsh: 'M-8 3H-2M1 3H8M-5 1V-4M-3 1L-1 -3M4 1V-5M6 1L8 -3',
    plains: 'M-7 2Q-4 0 -1 2M2 3Q5 1 8 3',
    steppe: 'M-6 3L-7 -1M-5 3V-2M-4 3L-3 -1M3 3L2 -1M4 3V-3M5 3L6 -1',
  };
  /** Where each region's marks go: around its middle, clear of settlements. */
  const marks = $derived(
    world.regions.flatMap((region) =>
      [
        [22, -14],
        [-22, 10],
        [8, 22],
        [-10, -22],
        [28, 14],
        [-30, -10],
      ]
        .map(([dx = 0, dy = 0]) => ({ x: region.site.x + dx, y: region.site.y + dy }))
        .filter((p) =>
          world.settlements.every((s) => (s.x - p.x) ** 2 + (s.y - p.y) ** 2 > 13 ** 2),
        )
        .map((p) => ({ ...p, mark: MARKS[region.terrain] ?? '', key: `${region.id}:${p.x}` })),
    ),
  );
</script>

<div class="frame">
  <!-- The map is one control that takes the arrow keys; places inside it are buttons. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <svg
    bind:this={svg}
    viewBox={camera.viewBox}
    role="application"
    tabindex="0"
    aria-label="Map. You are {game.journey
      ? 'on the road from'
      : 'in'} {place.name}. Arrow keys move, plus and minus zoom, Home returns to you."
    {onwheel}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
    {onkeydown}
  >
    <rect class="sea" x="-200" y="-300" width="1400" height="1300" />
    {#each world.continents as continent (continent.id)}
      <!-- Soft shallows around the coast, in two washes. -->
      <path class="shallows" d={path(continent.coast)} stroke-width="26" />
      <path class="shallows" d={path(continent.coast)} stroke-width="12" />
    {/each}
    {#each countries as { country, tint, land } (country.id)}
      <path
        class="land {tint}"
        d={path(land)}
        stroke-width={unit * 1.4}
        stroke-dasharray="{unit * 6} {unit * 4}"
      />
    {/each}
    {#each world.continents as continent (continent.id)}
      <path class="coast" d={path(continent.coast)} stroke-width={unit * 2.4} />
    {/each}
    <g opacity={layers.marks}>
      {#each marks as { x, y, mark, key } (key)}
        <path class="mark" d={mark} transform="translate({x} {y}) scale(0.8)" />
      {/each}
    </g>

    {#each roads as { road, from, to } (`${from.id}-${to.id}`)}
      <path
        class="road {road.kind}"
        d={bend(from, to)}
        opacity={road.kind === 'track' ? layers.tracks : 1}
        stroke-width={unit * (road.kind === 'track' ? 1.3 : 2)}
        stroke-dasharray={road.kind === 'road' ? undefined : `${unit * 5} ${unit * 4}`}
      />
    {/each}

    {#if layers.regionNames > 0}
      <g opacity={layers.regionNames}>
        {#each world.regions as region (region.id)}
          <text class="area" x={region.site.x} y={region.site.y + 2} font-size={unit * 14}>
            {region.name}
          </text>
        {/each}
      </g>
    {/if}
    {#if layers.countryNames > 0}
      <g opacity={layers.countryNames}>
        {#each world.countries as country (country.id)}
          <text class="area" x={country.site.x} y={country.site.y - 14} font-size={unit * 22}>
            {country.name}
          </text>
        {/each}
      </g>
    {/if}

    {#each settlements.filter(inView) as s (s.id)}
      {@const visited = game.visited.includes(s.id)}
      {@const here = s.id === game.placeId}
      {@const size = unit * (s.kind === 'city' ? 7 : s.kind === 'town' ? 5.5 : 4)}
      {@const shown = here || s.kind !== 'village' ? 1 : layers.villages}
      {@const named =
        s.kind === 'city'
          ? layers.cityNames
          : s.kind === 'town'
            ? layers.townNames
            : layers.villageNames}
      {#if shown > 0.05}
        <g
          class="settlement"
          class:visited
          class:selected={s.id === selectedId}
          opacity={shown}
          role="button"
          tabindex="-1"
          aria-label="{s.name}, {s.kind}"
          onclick={() => select(s.id)}
          onkeydown={(event) => {
            if (event.key === 'Enter') selectedId = s.id;
          }}
        >
          <!-- A generous invisible target, so small marks are easy to click. -->
          <circle class="target" cx={s.x} cy={s.y} r={unit * 16} />
          {#if s.kind === 'village'}
            <circle class="mark-shape" cx={s.x} cy={s.y} r={size} stroke-width={unit * 1.4} />
          {:else}
            <path
              class="mark-shape"
              d="M{s.x - size} {s.y + size}V{s.y - size}L{s.x} {s.y - size * 1.9}L{s.x +
                size} {s.y - size}V{s.y + size}Z"
              stroke-width={unit * 1.4}
            />
          {/if}
          {#if named > 0}
            <text
              x={s.x}
              y={s.y + size + unit * 14}
              opacity={named}
              font-size={unit * (s.kind === 'village' ? 13.5 : 16)}
              stroke-width={unit * 3.5}
            >
              {s.name}
            </text>
          {/if}
        </g>
      {/if}
    {/each}

    <!-- The party: a rust pennant. -->
    <g class="pennant" transform="translate({party.x} {party.y - unit * 7}) scale({unit})">
      <path d="M0 6V-24L16 -18L0 -12" stroke-width="2.2" />
    </g>
  </svg>
  <div class="controls">
    <button aria-label="Look closer" title="Look closer" onclick={() => camera.zoom(ZOOM_STEP)}>
      +
    </button>
    <button
      aria-label="See farther"
      title="See farther"
      disabled={camera.width >= MAX_WIDTH}
      onclick={() => camera.zoom(1 / ZOOM_STEP)}
    >
      −
    </button>
    <button
      aria-label="Find yourself on the map"
      title="Find yourself"
      onclick={() => camera.glideTo(party.x, party.y, OPENING_WIDTH)}
    >
      ⚑
    </button>
  </div>
</div>

<div class="caption" aria-live="polite">
  {#if selected}
    <h2>{selected.name}</h2>
    <p>
      A {selected.kind} in {regionOf(world, selected).name}, {countryOf(world, selected).name}.
      {#if selected.id === game.placeId && !game.journey}
        You are here.
      {:else if way}
        {way.road.hours} hours by {way.road.kind}{way.road.kind === 'sea'
          ? `, ${fare} silver`
          : ''}.
        <button
          class="link-button"
          disabled={way.road.kind === 'sea' && game.silver < fare}
          onclick={() => void act({ type: 'set-out', to: way.to.id })}
        >
          Set out
        </button>
      {:else if modeOf(game) === 'place'}
        No road leads straight there from {place.name}.
      {/if}
    </p>
  {:else}
    <h2>{regionOf(world, place).name}</h2>
    <p>
      {countryOf(world, place).name}, home of the {content.cultures[
        countryOf(world, place).cultureId
      ]?.people}, ruled by {countryOf(world, place).ruler}. Scroll to look farther or closer, and
      drag to move.
    </p>
  {/if}
</div>

<style>
  .frame {
    position: relative;
  }

  svg {
    display: block;
    width: 100%;
    aspect-ratio: 1 / 0.8;
    border: 1px solid var(--ink);
    outline: 1px solid var(--edge);
    outline-offset: 3px;
    cursor: grab;
    /* The map handles dragging and pinching itself. */
    touch-action: none;
    user-select: none;
  }

  svg:active {
    cursor: grabbing;
  }

  .controls {
    position: absolute;
    top: 0.6rem;
    right: 0.6rem;
    display: grid;
    gap: 0.3rem;
  }

  .controls button {
    width: 2rem;
    height: 2rem;
    padding: 0;
    font-size: 1.1rem;
    line-height: 1;
    background: var(--parchment);
    border: 1px solid var(--ink);
    border-radius: 0.2rem;
    cursor: pointer;
  }

  .controls button:hover:not(:disabled) {
    color: var(--parchment);
    background: var(--rust);
  }

  .controls button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .caption {
    min-height: 7rem;
  }

  .caption h2 {
    margin-top: 1rem;
  }

  .caption p {
    margin: 0;
  }

  .sea {
    fill: color-mix(in srgb, var(--sky) 55%, var(--parchment));
  }

  .shallows {
    fill: none;
    stroke: var(--parchment);
    stroke-opacity: 0.35;
    stroke-linejoin: round;
  }

  .land {
    stroke: var(--rust);
    stroke-opacity: 0.6;
  }

  .tint-0 {
    fill: color-mix(in srgb, var(--ochre) 28%, var(--parchment));
  }

  .tint-1 {
    fill: color-mix(in srgb, var(--moss) 26%, var(--parchment));
  }

  .tint-2 {
    fill: color-mix(in srgb, var(--rust) 16%, var(--parchment));
  }

  .tint-3 {
    fill: color-mix(in srgb, var(--parchment) 88%, white);
  }

  .coast {
    fill: none;
    stroke: var(--ink);
    stroke-linejoin: round;
  }

  .mark {
    fill: none;
    stroke: var(--ink);
    stroke-width: 0.8;
    stroke-opacity: 0.45;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .road {
    fill: none;
    stroke: var(--leather);
    stroke-linecap: round;
  }

  .road.sea {
    stroke: color-mix(in srgb, var(--sky) 40%, var(--ink));
    fill: none;
  }

  text {
    fill: var(--ink);
    text-anchor: middle;
    font-family: inherit;
  }

  .settlement text {
    paint-order: stroke;
    stroke: var(--parchment);
    stroke-opacity: 0.85;
    stroke-linejoin: round;
  }

  .area {
    font-style: italic;
    letter-spacing: 0.08em;
    paint-order: stroke;
    stroke: var(--parchment);
    stroke-opacity: 0.7;
    stroke-width: 0.25em;
    pointer-events: none;
  }

  .settlement {
    cursor: pointer;
  }

  .settlement .target {
    fill: transparent;
  }

  .settlement .mark-shape {
    fill: var(--parchment);
    stroke: var(--ink);
    stroke-linejoin: round;
  }

  .settlement.visited .mark-shape {
    fill: var(--ink);
  }

  .settlement:hover .mark-shape,
  .settlement.selected .mark-shape {
    fill: var(--rust);
  }

  .pennant {
    fill: var(--rust);
    stroke: var(--ink);
    stroke-linejoin: round;
    stroke-linecap: round;
    pointer-events: none;
  }
</style>
