/**
 * ESLint rules for the project (flat config).
 *
 * Besides the recommended rules for JavaScript, TypeScript (type-aware), and
 * Svelte, this file enforces the layer rules from CLAUDE.md and
 * docs/design/overview.md, so breaking them fails `npm run lint`:
 * - src/core/ is pure game logic: no randomness outside the seeded RNG, no
 *   clock, no DOM, storage, network, or Tauri, and no imports from the UI or
 *   platform layers.
 * - src/content/ is game data: it may use core types, but not the UI or
 *   platform layers.
 *
 * Depends on: @eslint/js, typescript-eslint, eslint-plugin-svelte,
 * eslint-config-prettier (turns off style rules Prettier handles), globals,
 * and svelte.config.js.
 */
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';
import { defineConfig } from 'eslint/config';
import svelteConfig from './svelte.config.js';

/** Import patterns that would pull the app entry, UI, or platform layer into another layer. */
const uiAndPlatformImports = [
  {
    group: ['**/main', '**/ui', '**/ui/**', '**/platform', '**/platform/**', '@tauri-apps/*'],
    message: 'This layer must not depend on the UI or platform layers (see CLAUDE.md).',
  },
];

/** Explains why a browser or system API is banned in core. */
const coreMessage =
  'src/core/ is pure game logic: no DOM, storage, network, or clock access (see CLAUDE.md).';

export default defineConfig(
  { ignores: ['dist/', 'coverage/', 'node_modules/', 'src-tauri/target/'] },

  js.configs.recommended,
  ts.configs.recommendedTypeChecked,
  svelte.configs.recommended,
  prettier,
  svelte.configs.prettier,

  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: {
        projectService: true,
      },
    },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parserOptions: {
        parser: ts.parser,
        extraFileExtensions: ['.svelte'],
        svelteConfig,
      },
    },
  },
  {
    // Root config files run in Node, not the browser.
    files: ['*.config.js', '*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // Release scripts and measuring tools are run by Node. They are outside the
    // TypeScript project, so type-aware rules are off for them.
    files: ['scripts/**/*.{mjs,ts}'],
    extends: [ts.configs.disableTypeChecked],
    languageOptions: { globals: { ...globals.node } },
  },

  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: uiAndPlatformImports }],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use the seeded RNG so the same seed gives the same world.',
        },
        // Browsers may round these differently, which would make the same seed
        // give different worlds. + - * / and Math.sqrt are exact everywhere.
        ...['sin', 'cos', 'tan', 'atan', 'atan2', 'pow', 'exp', 'log', 'hypot', 'cbrt'].map(
          (property) => ({
            object: 'Math',
            property,
            message: 'Not exact on every machine; use + - * / and Math.sqrt.',
          }),
        ),
      ],
      'no-restricted-globals': [
        'error',
        ...[
          'Date',
          'performance',
          'fetch',
          'XMLHttpRequest',
          'WebSocket',
          'window',
          'document',
          'navigator',
          'localStorage',
          'sessionStorage',
          'indexedDB',
          'crypto',
          'setTimeout',
          'setInterval',
        ].map((name) => ({ name, message: coreMessage })),
      ],
    },
  },
  {
    files: ['src/content/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: uiAndPlatformImports }],
    },
  },
);
