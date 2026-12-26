<!--
  One of several kinds, changed with an arrow on either side.

  Depends on: nothing.
-->
<script lang="ts">
  let {
    label,
    text,
    index,
    count,
    choose,
  }: {
    label: string;
    /** What the current kind is called. */
    text: string;
    index: number;
    count: number;
    choose: (index: number) => void;
  } = $props();
</script>

<div class="row">
  <span>{label}</span>
  <div>
    <button
      aria-label="{label}: the one before"
      onclick={() => {
        choose((index + count - 1) % count);
      }}
    >
      ‹
    </button>
    <output>{text}</output>
    <button
      aria-label="{label}: the next"
      onclick={() => {
        choose((index + 1) % count);
      }}
    >
      ›
    </button>
  </div>
</div>

<style>
  .row {
    display: grid;
    grid-template-columns: 6.2rem 1fr;
    align-items: center;
    padding: 0.12rem 0;
  }

  .row > div {
    display: grid;
    grid-template-columns: 2rem 1fr 2rem;
    align-items: center;
    max-width: 17rem;
    border: 1px solid var(--line);
    border-radius: 2px;
    background: rgb(20 14 9 / 0.45);
  }

  output {
    text-align: center;
  }

  button {
    padding: 0.1rem 0;
    font-size: 1.2rem;
    line-height: 1.3;
    background: none;
    border: 0;
    cursor: pointer;
  }

  button:hover {
    color: var(--ember);
  }
</style>
