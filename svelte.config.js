/**
 * Svelte compiler settings, read by the Vite plugin, svelte-check, and
 * eslint-plugin-svelte.
 *
 * Depends on: @sveltejs/vite-plugin-svelte for vitePreprocess, which lets
 * components use <script lang="ts">.
 */
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/vite-plugin-svelte').SvelteConfig} */
export default {
  preprocess: vitePreprocess(),
};
