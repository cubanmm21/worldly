<!--
  A small painted map of the world with one homeland coloured in. Drawn on a
  coarse grid and enlarged without smoothing, like the game's other pixel art.

  Depends on: core/land.ts, core/world.ts (sizes).
-->
<script lang="ts">
  import { METRES, type Land } from '../../core/land';
  import type { Terrain } from '../../core/culture';
  import { MAP_HEIGHT, MAP_WIDTH } from '../../core/world';

  let { land, cultureId, label }: { land: Land; cultureId: string; label: string } = $props();

  /** Map units each square of the picture covers. */
  const STEP = 4;
  const WIDTH = MAP_WIDTH / STEP;
  const HEIGHT = MAP_HEIGHT / STEP;
  type Rgb = readonly [number, number, number];
  const SEA: Rgb = [143, 156, 148];
  const SHALLOWS: Rgb = [170, 176, 156];
  const COAST: Rgb = [58, 42, 30];
  const BORDER: Rgb = [122, 94, 62];
  const HOME: Rgb = [196, 92, 48];
  const LANDS: Readonly<Record<Terrain, Rgb>> = {
    plains: [222, 205, 158],
    forest: [184, 180, 122],
    hills: [208, 184, 134],
    mountains: [184, 160, 124],
    marsh: [190, 188, 146],
    steppe: [230, 208, 146],
  };

  /** For each square: its colour, and the number of its country, or -1 at sea. */
  const base = $derived.by(() => {
    const colours: Rgb[] = [];
    const owner = new Int16Array(WIDTH * HEIGHT);
    const { countries } = land.world;
    for (let row = 0; row < HEIGHT; row++) {
      for (let column = 0; column < WIDTH; column++) {
        const [x, y] = [(column + 0.5) * STEP, (row + 0.5) * STEP];
        const shore = land.shoreAt(x * METRES, y * METRES);
        let nearest = -1;
        if (shore > 0) {
          let best = Infinity;
          for (const [i, { site }] of countries.entries()) {
            const away = (site.x - x) ** 2 + (site.y - y) ** 2;
            if (away < best) [best, nearest] = [away, i];
          }
        }
        owner[row * WIDTH + column] = nearest;
        colours.push(
          shore <= 0
            ? shore > -90
              ? SHALLOWS
              : SEA
            : shore < 35
              ? COAST
              : LANDS[land.terrainAt(x * METRES, y * METRES)],
        );
      }
    }
    return { colours, owner };
  });

  const home = $derived(land.world.countries.findIndex((c) => c.cultureId === cultureId));
  const country = $derived(land.world.countries[home]);

  let canvas = $state<HTMLCanvasElement>();
  $effect(() => {
    const context = canvas?.getContext('2d');
    if (!context) return;
    const image = context.createImageData(WIDTH, HEIGHT);
    const { colours, owner } = base;
    for (let i = 0; i < colours.length; i++) {
      const mine = owner[i];
      let [r, g, b] = colours[i] as Rgb;
      if (mine !== undefined && mine >= 0) {
        const edge =
          (i % WIDTH < WIDTH - 1 && (owner[i + 1] ?? -1) !== mine && (owner[i + 1] ?? -1) >= 0) ||
          ((owner[i + WIDTH] ?? -1) !== mine && (owner[i + WIDTH] ?? -1) >= 0);
        if (edge) [r, g, b] = BORDER;
        else if (mine === home) {
          [r, g, b] = [
            r * 0.35 + HOME[0] * 0.65,
            g * 0.35 + HOME[1] * 0.65,
            b * 0.35 + HOME[2] * 0.65,
          ];
        }
      }
      image.data.set([r, g, b, 255], i * 4);
    }
    context.putImageData(image, 0, 0);
  });
</script>

<figure>
  <canvas
    bind:this={canvas}
    width={WIDTH}
    height={HEIGHT}
    aria-label="Map of the world. {label} is marked."
  ></canvas>
  {#if country}
    <svg viewBox="0 0 {MAP_WIDTH} {MAP_HEIGHT}" aria-hidden="true">
      <text x={Math.min(MAP_WIDTH - 130, Math.max(130, country.site.x))} y={country.site.y}>
        {country.name}
      </text>
    </svg>
  {/if}
</figure>

<style>
  figure {
    position: relative;
    margin: 0;
    padding: 0.35rem;
    background: #cdb98c;
    box-shadow:
      0 0.5rem 1.75rem rgb(0 0 0 / 0.55),
      inset 0 0 0 1px rgb(58 42 30 / 0.6);
  }

  canvas {
    display: block;
    width: 100%;
    image-rendering: pixelated;
  }

  svg {
    position: absolute;
    inset: 0.35rem;
    width: calc(100% - 0.7rem);
  }

  text {
    font-size: 50px;
    text-anchor: middle;
    fill: #fff3d4;
    stroke: #3a1a0c;
    stroke-width: 10px;
    paint-order: stroke;
    letter-spacing: 0.03em;
  }
</style>
