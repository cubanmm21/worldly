<!--
  A hint above a button of the bar: what it does, what it costs, and why it is
  not possible now. Screen readers get the same words from the button itself.

  Depends on: actions.ts (types).
-->
<script lang="ts">
  import type { Hint } from './actions';

  let { hint }: { hint: Hint } = $props();
</script>

<div class="tip" aria-hidden="true">
  <p class="title">{hint.title}</p>
  {#if hint.problem !== undefined}<p class="problem-now">Not now: {hint.problem}</p>{/if}
  <p>{hint.about}</p>
  {#if hint.cost}<p class="cost">{hint.cost}</p>{/if}
</div>

<style>
  .tip {
    width: 17rem;
    box-sizing: border-box;
    padding: 0.5rem 0.8rem 0.6rem;
    font-size: 0.88rem;
    line-height: 1.35;
    color: var(--ink);
    background: #f1e3bd;
    border: 1px solid var(--leather);
    border-radius: 0.25rem;
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.45);
  }

  p {
    margin: 0;
  }

  .title {
    margin-bottom: 0.2rem;
    font-size: 1rem;
    color: var(--rust);
  }

  .problem-now {
    margin-bottom: 0.25rem;
    font-weight: bold;
  }

  .cost {
    margin-top: 0.25rem;
    font-style: italic;
  }
</style>
