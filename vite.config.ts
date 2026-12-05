/**
 * Vite build and dev-server settings, plus Vitest test settings (Vitest reads
 * this same file, so there is no separate test config).
 *
 * Depends on: @sveltejs/vite-plugin-svelte (compiles .svelte files, using the
 * options in svelte.config.js) and vitest.
 */
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

/**
 * Content security policy for the development server, sent as an HTTP header
 * so it applies both in a browser and in the desktop dev window (Tauri does
 * not apply its own policy to pages served by the dev server). It matches the
 * release policy in src-tauri/tauri.conf.json, except that live reload needs
 * inline styles and a websocket to the dev server.
 */
const devContentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' ws://localhost:5173 ipc: http://ipc.localhost",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export default defineConfig({
  plugins: [svelte()],
  server: {
    // The desktop app (src-tauri/tauri.conf.json, devUrl) expects port 5173.
    // Fail instead of silently moving to another port if it is taken.
    strictPort: true,
    headers: { 'Content-Security-Policy': devContentSecurityPolicy },
  },
  test: {
    // Tests sit next to the code they test, named *.test.ts.
    include: ['src/**/*.test.ts'],
    // Core logic is pure and needs no browser, so tests run in Node.
    environment: 'node',
  },
});
