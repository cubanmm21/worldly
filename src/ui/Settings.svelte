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
  /** What each part is called, and what it changes. */
  const PARTS: Record<Part, { name: string; about: string }> = {
    sharpness: { name: 'Sharpness', about: 'Pixels drawn, and how smooth edges are' },
    shadows: { name: 'Shadows', about: 'How fine shadows are' },
    lamps: { name: 'Lamplight', about: 'How many lamps light the ground at night' },
    grass: { name: 'Grass', about: 'How thick it grows, and how far away' },
    trees: { name: 'Trees', about: 'How far away they are seen' },
    people: { name: 'People', about: 'How many are about, and how detailed from afar' },
  };
  const SWITCHES = [
    { key: 'glow', name: 'Glow around bright things' },
    { key: 'focusBlur', name: 'Blur near and far, like a miniature' },
    { key: 'steady', name: 'Lower sharpness when the game slows down' },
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
    <label class="row">
      <span>Music</span>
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

  <label class="row">
    <span>Remarks <small>Short words above people's heads as you go</small></span>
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
    <span>Size of their words</span>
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

  <fieldset class="presets">
    <legend>Graphics</legend>
    {#each PRESET_NAMES as name (name)}
      <button aria-pressed={graphics.preset === name} onclick={() => graphics.use(name)}>
        {LEVELS[name]}
      </button>
    {/each}
    {#if !graphics.preset}<span class="own">Your own mix</span>{/if}
  </fieldset>

  {#each PART_NAMES as part (part)}
    <label class="row">
      <span>{PARTS[part].name} <small>{PARTS[part].about}</small></span>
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

  <label class="row">
    <span>Most frames a second <small>Fewer save battery and heat</small></span>
    <select
      value={graphics.choices.mostFrames}
      onchange={(event) => {
        const wanted = Number(event.currentTarget.value);
        graphics.set({ mostFrames: FRAME_LIMITS.find((n) => n === wanted) ?? 240 });
      }}
    >
      {#each FRAME_LIMITS as limit (limit)}
        <option value={limit}>{limit === 240 ? 'No limit' : limit}</option>
      {/each}
    </select>
  </label>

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
  <label class="row">
    <span>Fill the whole screen</span>
    <input
      type="checkbox"
      checked={filling}
      onchange={(event) => void fill(event.currentTarget.checked)}
    />
  </label>

  <p class="quiet">F3 shows how fast the game is running.</p>
  <button class="link-button" onclick={close}>Back</button>
  {#if world !== undefined}<small>World {world}</small>{/if}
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
