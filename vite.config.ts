/**
 * Vite build and dev-server settings, plus Vitest test settings (Vitest reads
 * this same file, so there is no separate test config).
 *
 * Depends on: @sveltejs/vite-plugin-svelte (compiles .svelte files, using the
 * options in svelte.config.js) and vitest.
 */
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte()],
  test: {
    // Tests sit next to the code they test, named *.test.ts.
    include: ['src/**/*.test.ts'],
    // Core logic is pure and needs no browser, so tests run in Node.
    environment: 'node',
    // No tests exist until roadmap task M0-04; don't fail the run before then.
    passWithNoTests: true,
  },
});
