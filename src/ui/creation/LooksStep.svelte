<!--
  Step 3: what the hero looks like. The hero fills the picture, changes with
  every choice, and can be turned around.

  Depends on: draft.svelte.ts, Swatches, Stepper, core/appearance.ts (what
  there is to choose from).
-->
<script lang="ts">
  import {
    appearanceSchema,
    BEARDS,
    FACE_VARIATIONS,
    HAIR_STYLES,
    looksOnOffer,
    type Appearance,
  } from '../../core/appearance';
  import type { Draft } from './draft.svelte';
  import Stepper from './Stepper.svelte';
  import Swatches from './Swatches.svelte';

  let {
    draft,
    face = $bindable(),
  }: {
    draft: Draft;
    /** Whether the camera is close to the face. */
    face: boolean;
  } = $props();

  const MARKS = appearanceSchema.shape.face.shape.mark.options;
  const FORMS = appearanceSchema.shape.form.options;
  const PARTS = ['eyes', 'brows', 'nose', 'mouth'] as const;
  /** Names for kinds whose ID is not a plain word. */
  const NAMES: Readonly<Record<string, string>> = {
    twinBraids: 'Twin braids',
    shavedSides: 'Shaved sides',
    swept: 'Swept back',
    lines: 'Lines of age',
    paint: 'War paint',
    broad: 'Masculine',
    curved: 'Feminine',
  };
  const nameOf = (id: string): string => NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

  const looks = $derived(draft.appearance);
  const offer = $derived(looksOnOffer(draft.cultureId, draft.race.looks));
  const changeFace = (change: Partial<Appearance['face']>): void => {
    draft.look({ face: { ...looks.face, ...change } });
  };
</script>

<section class="words">
  <p class="lead">The mirror shows</p>
  <h1>Your own face</h1>
  <div class="options" role="group" aria-label="View">
    <button class="option" aria-pressed={face} onclick={() => (face = true)}>Face</button>
    <button class="option" aria-pressed={!face} onclick={() => (face = false)}>Whole body</button>
    <button
      class="option"
      onclick={() => {
        draft.randomLooks();
      }}
    >
      Surprise me
    </button>
  </div>

  {#if face}
    <Swatches
      label="Skin"
      colours={offer.skins}
      value={looks.skin}
      choose={(skin: string) => {
        draft.look({ skin });
      }}
    />
    <Stepper
      label="Hair"
      text={nameOf(looks.hair.style)}
      index={HAIR_STYLES.indexOf(looks.hair.style)}
      count={HAIR_STYLES.length}
      choose={(i: number) => {
        draft.look({ hair: { ...looks.hair, style: HAIR_STYLES[i] ?? 'short' } });
      }}
    />
    <Swatches
      label="Hair colour"
      colours={offer.hairs}
      value={looks.hair.colour}
      choose={(colour: string) => {
        draft.look({ hair: { ...looks.hair, colour } });
      }}
    />
    <Stepper
      label="Beard"
      text={nameOf(looks.beard)}
      index={BEARDS.indexOf(looks.beard)}
      count={BEARDS.length}
      choose={(i: number) => {
        draft.look({ beard: BEARDS[i] ?? 'none' });
      }}
    />
    {#each PARTS as part (part)}
      <Stepper
        label={nameOf(part)}
        text={`${looks.face[part] + 1} of ${FACE_VARIATIONS}`}
        index={looks.face[part]}
        count={FACE_VARIATIONS}
        choose={(i: number) => {
          changeFace({ [part]: i });
        }}
      />
    {/each}
    <Swatches
      label="Eye colour"
      colours={offer.eyes}
      value={looks.face.eyeColour}
      choose={(eyeColour: string) => {
        changeFace({ eyeColour });
      }}
    />
    <Stepper
      label="Mark"
      text={nameOf(looks.face.mark)}
      index={MARKS.indexOf(looks.face.mark)}
      count={MARKS.length}
      choose={(i: number) => {
        changeFace({ mark: MARKS[i] ?? 'none' });
      }}
    />
  {:else}
    <Stepper
      label="Body"
      text={nameOf(looks.form)}
      index={FORMS.indexOf(looks.form)}
      count={FORMS.length}
      choose={(i: number) => {
        draft.look({ form: FORMS[i] ?? 'broad' });
      }}
    />
    <Stepper
      label="Build"
      text={nameOf(looks.build)}
      index={offer.builds.indexOf(looks.build)}
      count={offer.builds.length}
      choose={(i: number) => {
        draft.look({ build: offer.builds[i] ?? 'average' });
      }}
    />
    <label class="height">
      <span>Height</span>
      <input
        type="range"
        min={offer.heights[0]}
        max={offer.heights[1]}
        value={looks.height}
        oninput={(event) => {
          draft.look({ height: event.currentTarget.valueAsNumber });
        }}
      />
      <output>{Math.round(looks.height * 1.75)} cm</output>
    </label>
    <Swatches
      label="Clothes"
      colours={offer.cloths.map(([main]) => main)}
      value={looks.cloth.main}
      choose={(main: string) => {
        const pair = offer.cloths.find((c) => c[0] === main);
        if (pair) draft.look({ cloth: { main: pair[0], second: pair[1] } });
      }}
    />
  {/if}
</section>

<style>
  .height {
    display: grid;
    grid-template-columns: 6.2rem minmax(0, 12rem) 4rem;
    align-items: center;
    gap: 0;
    padding: 0.4rem 0;
  }

  .height input {
    accent-color: var(--ember);
  }

  .height output {
    text-align: right;
  }
</style>
