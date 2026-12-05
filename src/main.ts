/**
 * App entry point: mounts the root Svelte component into the #app element
 * of index.html.
 *
 * Depends on: svelte (mount) and src/ui/App.svelte.
 */
import { mount } from 'svelte';
import App from './ui/App.svelte';

const target = document.getElementById('app');
if (!target) {
  throw new Error('index.html is missing the #app element.');
}

/** The mounted root component. Exported so tooling and tests can reach it. */
export const app = mount(App, { target });
