<!--
  A list of options of which exactly one is chosen (radio buttons), used by
  character creation. The chosen option shows its description.

  Depends on: nothing.
-->
<script lang="ts">
  /** One option. */
  interface Option {
    readonly id: string;
    readonly name: string;
    readonly description: string;
    /** A short remark beside the name, such as "taught in Kaihara". */
    readonly note?: string | undefined;
  }

  let {
    legend,
    options,
    value = $bindable(),
  }: { legend: string; options: readonly Option[]; value: string } = $props();

  /** The chosen option, whose description is shown. */
  const chosen = $derived(options.find((o) => o.id === value));
  /** Ties the radio buttons together; unique per list. */
  const group = $props.id();
</script>

<fieldset>
  <legend>{legend}</legend>
  <div class="options">
    {#each options as option (option.id)}
      <label class:chosen={option.id === value}>
        <input type="radio" name={group} value={option.id} bind:group={value} />
        {option.name}
        {#if option.note}<small>{option.note}</small>{/if}
      </label>
    {/each}
  </div>
  <p class="quiet" aria-live="polite">{chosen?.description}</p>
</fieldset>

<style>
  fieldset {
    min-width: 0;
    margin: 0 0 1.25rem;
    padding: 0;
    border: none;
  }

  legend {
    width: 100%;
    padding: 0;
    margin-bottom: 0.4rem;
    font-size: 1.05rem;
    font-variant-caps: small-caps;
    letter-spacing: 0.06em;
    border-bottom: 1px solid var(--edge);
  }

  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem 1.1rem;
  }

  label {
    display: inline-flex;
    align-items: baseline;
    gap: 0.35rem;
    padding: 0.15rem 0;
    cursor: pointer;
  }

  label:hover {
    color: var(--rust);
  }

  label.chosen {
    font-weight: bold;
  }

  input {
    margin: 0;
    accent-color: var(--rust);
    transform: translateY(0.1em);
  }

  small {
    font-weight: normal;
    font-style: italic;
  }

  p {
    min-height: 4.8em;
    margin: 0.4rem 0 0;
  }
</style>
