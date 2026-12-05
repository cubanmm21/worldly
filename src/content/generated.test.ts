/**
 * Checks that every generated file is up to date, run in CI with the other
 * tests. Each file is compared with what its source produces now, using
 * Vitest file snapshots:
 *
 * - README.md's AI art disclosure, from assets/manifest.json;
 * - assets/manifest.schema.json, from the manifest schema;
 * - src/content/scene.schema.json, from the scene schema.
 *
 * `npm run generate` (this test with `--update`) rewrites them; commit the
 * result.
 *
 * Depends on: vitest, core/schema.ts, assetManifest.ts, assets.ts,
 * disclosure.ts, sceneSchema.ts, README.md.
 */
import { describe, expect, it } from 'vitest';
import readme from '../../README.md?raw';
import { z } from '../core/schema';
import { manifestSchema } from './assetManifest';
import { manifest } from './assets';
import { renderDisclosure, replaceDisclosure } from './disclosure';
import { sceneSchema } from './sceneSchema';

/** A JSON Schema as file text: two-space indent and a final newline. */
function schemaFile(schema: z.ZodType): string {
  return `${JSON.stringify(z.toJSONSchema(schema), null, 2)}\n`;
}

describe('generated files are up to date (run `npm run generate` if not)', () => {
  it('README.md AI art disclosure', async () => {
    await expect(replaceDisclosure(readme, renderDisclosure(manifest))).toMatchFileSnapshot(
      '../../README.md',
    );
  });

  it('assets/manifest.schema.json', async () => {
    await expect(schemaFile(manifestSchema)).toMatchFileSnapshot(
      '../../assets/manifest.schema.json',
    );
  });

  it('src/content/scene.schema.json', async () => {
    await expect(schemaFile(sceneSchema)).toMatchFileSnapshot('./scene.schema.json');
  });
});
