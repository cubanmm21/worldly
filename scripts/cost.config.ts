/**
 * Runs the cost measurement in this folder, apart from the tests of the game:
 * `npm run cost`. Tests must stay quick and give the same answer every time;
 * this times things.
 *
 * Depends on: vitest.
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['scripts/*.cost.ts'], environment: 'node', fileParallelism: false },
});
