/**
 * Vite build and dev-server settings, plus Vitest test settings (Vitest reads
 * this same file, so there is no separate test config).
 *
 * `vite build --mode pages` makes the browser build for GitHub Pages (see
 * docs/releasing.md): it is served from /worldly/, and since Pages cannot
 * send headers, the content security policy goes into a <meta> tag.
 *
 * Depends on: @sveltejs/vite-plugin-svelte (compiles .svelte files, using the
 * options in svelte.config.js), vitest, scripts/editorSaves.mjs, and src-tauri/tauri.conf.json (the
 * release content security policy).
 */
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vitest/config';
import { editorSaves } from './scripts/editorSaves.mjs';
import tauriConfig from './src-tauri/tauri.conf.json';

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

/** The path the GitHub Pages site is served from (the repository name). */
const pagesBase = '/worldly/';

/**
 * The release content security policy (from tauri.conf.json, so there is one
 * copy), without `frame-ancestors`, which browsers ignore in a <meta> tag.
 */
const pagesContentSecurityPolicy = tauriConfig.app.security.csp
  .split(';')
  .map((rule) => rule.trim())
  .filter((rule) => !rule.startsWith('frame-ancestors'))
  .join('; ');

/** Adds the content security policy to index.html as a <meta> tag. */
function cspMetaTag(policy: string): Plugin {
  return {
    name: 'worldly-csp-meta-tag',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/**
 * Refuses to build while placeholder media is present. Its licence does not
 * allow sharing it, even in a free game (docs/design/audio.md). Development
 * is not affected.
 */
function noPlaceholders(): Plugin {
  return {
    name: 'worldly-no-placeholders',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.values(bundle)
        .flatMap((file) => (file.type === 'asset' ? file.originalFileNames : []))
        .filter((name) => name.includes('placeholders/'));
      if (files.length > 0) {
        this.error(
          `Placeholder music may not be released: ${files.join(', ')}. ` +
            'Replace it, or move it away while building.',
        );
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? pagesBase : '/',
  plugins: [
    svelte(),
    noPlaceholders(),
    editorSaves(),
    ...(mode === 'pages' ? [cspMetaTag(pagesContentSecurityPolicy)] : []),
  ],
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
    // Much longer than any test needs. Several suites at once on one machine must not fail one.
    testTimeout: 60_000,
  },
}));
