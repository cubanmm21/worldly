/**
 * App entry point: mounts the root Svelte component into the #app element
 * of index.html. While developing, the address `?story=sample` adds the sample
 * story of the tests, to try the story systems on screen.
 *
 * Depends on: svelte (mount) and src/ui/App.svelte; in development also
 * core/storyFixtures.ts, which is not part of the built game.
 */
import { mount } from 'svelte';
import App from './ui/App.svelte';

const target = document.getElementById('app');
if (!target) {
  throw new Error('index.html is missing the #app element.');
}

const props =
  import.meta.env.DEV && new URLSearchParams(location.search).get('story') === 'sample'
    ? { content: (await import('./core/storyFixtures')).storyContent }
    : {};

/** The mounted root component. Exported so tooling and tests can reach it. */
export const app = mount(App, { target, props });
