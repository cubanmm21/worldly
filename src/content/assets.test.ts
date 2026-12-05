/**
 * The asset manifest check, run in CI with the other tests.
 *
 * It fails if assets/manifest.json is invalid, if a file in assets/ is not
 * listed or a listed file is missing, or if a generated file is out of date:
 * the README's AI art disclosure and assets/manifest.schema.json.
 *
 * Generated files are compared with Vitest file snapshots. After editing the
 * manifest, `npm run assets:update` (this test with `--update`) rewrites
 * them; commit the result.
 *
 * Depends on: vitest, assetManifest.ts, assets.ts, disclosure.ts, core/schema.ts,
 * README.md.
 */
import { describe, expect, it } from 'vitest';
import readme from '../../README.md?raw';
import { z } from '../core/schema';
import { checkManifest, manifestSchema, type AssetManifest } from './assetManifest';
import { aiArtCredits, assetFileUrls, assetUrl, manifest } from './assets';
import {
  DISCLOSURE_END,
  DISCLOSURE_START,
  renderDisclosure,
  replaceDisclosure,
} from './disclosure';

describe('the real manifest', () => {
  it('is valid and matches the files in assets/', () => {
    // Loading assets.ts already throws on problems; this reports them clearly.
    const { problems } = checkManifest(manifest, Object.keys(assetFileUrls));
    expect(problems).toEqual([]);
  });

  it('gives a URL for each listed asset and rejects unknown IDs', () => {
    for (const asset of manifest.assets) {
      expect(assetUrl(asset.id)).toMatch(/\S/);
    }
    expect(() => assetUrl('no-such-asset')).toThrow(/Unknown asset ID/);
  });

  it('lists AI-made assets for the in-game credits', () => {
    const aiIds = manifest.assets.filter((a) => a.source === 'ai').map((a) => a.id);
    expect(aiArtCredits().map((c) => c.id)).toEqual(aiIds);
  });
});

describe('generated files are up to date (run `npm run assets:update` if not)', () => {
  it('README.md AI art disclosure', async () => {
    await expect(replaceDisclosure(readme, renderDisclosure(manifest))).toMatchFileSnapshot(
      '../../README.md',
    );
  });

  it('assets/manifest.schema.json', async () => {
    const schema = z.toJSONSchema(manifestSchema);
    await expect(`${JSON.stringify(schema, null, 2)}\n`).toMatchFileSnapshot(
      '../../assets/manifest.schema.json',
    );
  });
});

/** A valid AI entry for the tests below to vary. */
const aiAsset = {
  id: 'ui.frame',
  path: 'ui/frame.svg',
  description: 'A frame.',
  source: 'ai',
  ai: { tool: 'Some tool', prompt: 'Draw a frame.' },
};

/** Runs `checkManifest` on a manifest holding `assets`, with `files` on disk. */
function problemsFor(assets: unknown[], files: string[]): readonly string[] {
  return checkManifest({ assets }, files).problems;
}

describe('checkManifest catches mistakes', () => {
  it('accepts a correct manifest', () => {
    const original = {
      id: 'tile.grass',
      path: 'tiles/grass.svg',
      description: 'Grass.',
      source: 'original',
      author: 'cubanmm21',
    };
    const licensed = {
      id: 'tile.water',
      path: 'tiles/water.png',
      description: 'Water.',
      source: 'licensed',
      author: 'Someone',
      license: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
    };
    expect(
      problemsFor(
        [aiAsset, original, licensed],
        ['ui/frame.svg', 'tiles/grass.svg', 'tiles/water.png'],
      ),
    ).toEqual([]);
  });

  it('reports a file that is not listed', () => {
    expect(problemsFor([aiAsset], ['ui/frame.svg', 'ui/extra.svg'])).toEqual([
      'The file "assets/ui/extra.svg" is not listed in assets/manifest.json.',
    ]);
  });

  it('reports a listed file that does not exist', () => {
    expect(problemsFor([aiAsset], [])).toEqual([
      'Asset "ui.frame" lists "ui/frame.svg", but that file does not exist.',
    ]);
  });

  it('reports duplicate IDs and duplicate paths', () => {
    const sameId = { ...aiAsset, path: 'ui/other.svg' };
    const samePath = { ...aiAsset, id: 'ui.other' };
    expect(problemsFor([aiAsset, sameId], ['ui/frame.svg', 'ui/other.svg'])).toEqual([
      'The ID "ui.frame" is used by more than one asset.',
    ]);
    expect(problemsFor([aiAsset, samePath], ['ui/frame.svg'])).toEqual([
      'The file "ui/frame.svg" is listed more than once.',
    ]);
  });

  it('requires the fields each source needs', () => {
    const noPrompt = { ...aiAsset, ai: { tool: 'Some tool' } };
    const licensedNoLicense = { ...aiAsset, source: 'licensed', author: 'Someone', ai: undefined };
    const originalNoAuthor = { ...aiAsset, source: 'original', ai: undefined };
    for (const asset of [noPrompt, licensedNoLicense, originalNoAuthor]) {
      expect(problemsFor([asset], ['ui/frame.svg'])[0]).toMatch(/does not match its schema/);
    }
  });

  it('rejects unknown fields, unknown sources, and bad IDs or paths', () => {
    for (const asset of [
      { ...aiAsset, extra: true },
      { ...aiAsset, source: 'stolen' },
      { ...aiAsset, id: 'Frame Big' },
      { ...aiAsset, path: '../outside.svg' },
      { ...aiAsset, path: 'ui/frame.exe' },
    ]) {
      expect(problemsFor([asset], ['ui/frame.svg'])[0]).toMatch(/does not match its schema/);
    }
  });
});

describe('renderDisclosure and replaceDisclosure', () => {
  it('produces no section when there is no AI art', () => {
    const noAi: AssetManifest = {
      assets: [{ id: 'a', path: 'a.svg', description: 'A.', source: 'original', author: 'Me' }],
    };
    expect(renderDisclosure(noAi)).toBe('');
  });

  it('lists AI assets in a table, escaping table characters', () => {
    const withPipe: AssetManifest = {
      assets: [{ ...aiAsset, source: 'ai', description: 'A | B' }],
    };
    const section = renderDisclosure(withPipe);
    expect(section).toContain('| `ui.frame` | A \\| B | Some tool |');
  });

  it('replaces only the text between the markers', () => {
    const text = `before\n${DISCLOSURE_START}\nold\n${DISCLOSURE_END}\nafter`;
    expect(replaceDisclosure(text, 'new')).toBe(
      `before\n${DISCLOSURE_START}\nnew\n${DISCLOSURE_END}\nafter`,
    );
    expect(replaceDisclosure(text, '')).toBe(
      `before\n${DISCLOSURE_START}\n${DISCLOSURE_END}\nafter`,
    );
    expect(() => replaceDisclosure('no markers', 'x')).toThrow(/markers/);
  });
});
