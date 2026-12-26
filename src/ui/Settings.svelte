<!--
  The settings: music, remarks, and graphics. Used from the menu while playing, where
  every change shows at once behind it, and from the title screen.

  Depends on: graphics.svelte.ts, music.svelte.ts, remarks.svelte.ts, stage/quality.ts.
-->
<script lang="ts">
  import { FRAME_LIMITS, graphics, PART_NAMES, type Part } from './graphics.svelte';
  import { music } from './music.svelte';
  import { OFTEN, remarks, WORD_SIZES } from './remarks.svelte';
  import { PRESET_NAMES, type PresetName } from './stage/quality';

  /** Called to go back. */
  let {
    close,
    world,
  }: {
    close: () => void;
    /** The seed of the world being played, for reports of what went wrong in it. */
    world?: string | undefined;
  } = $props();

  const LEVELS: Record<PresetName, string> = {
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    ultra: 'Ultra',
  };
  const HOW_OFTEN: Record<(typeof OFTEN)[number], string> = {
    off: 'Off',
    fewer: 'Fewer',
    normal: 'Normal',
  };
  const SIZES: Record<(typeof WORD_SIZES)[number], string> = {
    small: 'Small',
    medium: 'Medium',
    large: 'Large',
  };
  /** The usual name of each part, as other games call it. */
  const PARTS: Record<Part, string> = {
    sharpness: 'Resolution & Anti-Aliasing',
    shadows: 'Shadow Quality',
    lamps: 'Dynamic Lights',
    grass: 'Grass Density',
    trees: 'Tree Draw Distance',
    people: 'Crowd Density',
  };
  const SWITCHES = [
    { key: 'glow', name: 'Bloom' },
    { key: 'focusBlur', name: 'Depth of Field' },
    { key: 'steady', name: 'Dynamic Resolution' },
  ] as const;

  let filling = $state(document.fullscreenElement !== null);

  async function fill(on: boolean): Promise<void> {
    try {
      await (on ? document.documentElement.requestFullscreen() : document.exitFullscreen());
    } catch {
      // Not allowed here. The box goes back to what is true.
    }
    filling = document.fullscreenElement !== null;
  }
</script>

<svelte:document onfullscreenchange={() => (filling = document.fullscreenElement !== null)} />

<div class="settings">
  <h2>Settings</h2>

  {#if music.available}
    <h3>Audio</h3>
    <label class="row">
      <span>Music Volume</span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={music.volume}
        oninput={(event) => {
          music.setVolume(event.currentTarget.valueAsNumber);
        }}
      />
    </label>
  {/if}

  <h3>Interface</h3>
  <label class="row">
    <span>Ambient Dialogue</span>
    <select
      value={remarks.choices.often}
      onchange={(event) => {
        const wanted = event.currentTarget.value;
        remarks.set({ often: OFTEN.find((o) => o === wanted) ?? 'normal' });
      }}
    >
      {#each OFTEN as often (often)}<option value={often}>{HOW_OFTEN[often]}</option>{/each}
    </select>
  </label>
  <label class="row">
    <span>Speech Bubble Font Size</span>
    <select
      value={remarks.choices.size}
      onchange={(event) => {
        const wanted = event.currentTarget.value;
        remarks.set({ size: WORD_SIZES.find((s) => s === wanted) ?? 'medium' });
      }}
    >
      {#each WORD_SIZES as size (size)}<option value={size}>{SIZES[size]}</option>{/each}
    </select>
  </label>

  <label class="row">
    <span>Cinematic Camera</span>
    <input
      type="checkbox"
      checked={remarks.choices.cinematic}
      onchange={(event) => {
        remarks.set({ cinematic: event.currentTarget.checked });
      }}
    />
  </label>

  <h3>Display</h3>
  <label class="row">
    <span>Fullscreen</span>
    <input
      type="checkbox"
      checked={filling}
      onchange={(event) => void fill(event.currentTarget.checked)}
    />
  </label>
  <label class="row">
    <span>Frame Rate Limit</span>
    <select
      value={graphics.choices.mostFrames}
      onchange={(event) => {
        const wanted = Number(event.currentTarget.value);
        graphics.set({ mostFrames: FRAME_LIMITS.find((n) => n === wanted) ?? 240 });
      }}
    >
      {#each FRAME_LIMITS as limit (limit)}
        <option value={limit}>{limit === 240 ? 'Unlimited' : limit}</option>
      {/each}
    </select>
  </label>

  <h3>Graphics</h3>
  <fieldset class="presets">
    <legend>Quality Preset</legend>
    {#each PRESET_NAMES as name (name)}
      <button aria-pressed={graphics.preset === name} onclick={() => graphics.use(name)}>
        {LEVELS[name]}
      </button>
    {/each}
    {#if !graphics.preset}<span class="own">Custom</span>{/if}
  </fieldset>

  {#each PART_NAMES as part (part)}
    <label class="row">
      <span>{PARTS[part]}</span>
      <select
        value={graphics.choices[part]}
        onchange={(event) => {
          graphics.set({ [part]: event.currentTarget.value as PresetName });
        }}
      >
        {#each PRESET_NAMES as name (name)}<option value={name}>{LEVELS[name]}</option>{/each}
      </select>
    </label>
  {/each}

  {#each SWITCHES as { key, name } (key)}
    <label class="row">
      <span>{name}</span>
      <input
        type="checkbox"
        checked={graphics.choices[key]}
        onchange={(event) => {
          graphics.set({ [key]: event.currentTarget.checked });
        }}
      />
    </label>
  {/each}
  <p class="quiet">FPS Counter: F3</p>
  <button class="link-button" onclick={close}>Back</button>
  {#if world !== undefined}<small>World Seed: {world}</small>{/if}
</div>

<style>
  .settings {
    display: grid;
    gap: 0.45rem;
    width: 100%;
  }

  h2 {
    margin: 0;
  }

  h3 {
    margin: 0.5rem 0 0;
    font-size: 0.95rem;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  small {
    display: block;
    font-size: 0.8rem;
    line-height: 1.2;
    font-style: italic;
    opacity: 0.75;
  }

  select {
    min-width: 7rem;
    padding: 0.15rem 0.4rem;
    font: inherit;
    color: inherit;
    background: transparent;
    border: 1px solid var(--edge);
    border-radius: 0.25rem;
  }

  input[type='range'] {
    flex: 1;
  }

  input {
    accent-color: var(--rust);
  }

  input[type='checkbox'] {
    width: 1.1rem;
    height: 1.1rem;
  }

  .presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    margin: 0.4rem 0 0.2rem;
    padding: 0;
    border: none;
  }

  .presets button {
    padding: 0.2rem 0.8rem;
    font: inherit;
    color: inherit;
    background: transparent;
    border: 1px solid var(--edge);
    border-radius: 0.3rem;
    cursor: pointer;
  }

  .presets button:hover {
    border-color: var(--rust);
  }

  .presets button[aria-pressed='true'] {
    color: #f4e6bf;
    background: var(--rust);
  }

  .own {
    font-style: italic;
  }

  .quiet {
    margin: 0;
  }
</style>
