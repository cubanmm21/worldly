/**
 * Asset lookup by ID: the only way the game finds its images.
 *
 * Code asks for `assetUrl('app-icon')`, never for a file path, so replacing
 * art means changing one manifest entry. At startup this file reads
 * assets/manifest.json, checks it (assetManifest.ts), and throws if anything
 * is wrong. The same check runs in CI (assets.test.ts), so a broken manifest
 * never reaches players.
 *
 * Vite bundles every file in assets/ and gives each a URL with a content hash,
 * so browsers and the desktop app never show a stale image after an update.
 *
 * Models (assets/models/) are built into the program instead, as other game data
 * is, and are found with `assetModel('model.longsword')`.
 *
 * Depends on: assetManifest.ts, model.ts; Vite (`import.meta.glob` and `?raw`/`?url`
 * imports, resolved at build time).
 */
import manifestText from '../../assets/manifest.json?raw';
import { readModel, type Model } from './model';
import { checkManifest, type AssetEntry, type AssetManifest } from './assetManifest';

/** Prefix of the glob keys below; stripped to get paths relative to assets/. */
const ASSETS_PREFIX = '../../assets/';

/**
 * URLs of every asset file, keyed by path relative to assets/. The manifest,
 * its schema, and Markdown docs in assets/ are not images, so they are left out.
 */
export const assetFileUrls: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>(
      [
        '../../assets/**/*',
        '!../../assets/manifest.json',
        '!../../assets/manifest.schema.json',
        '!../../assets/**/*.md',
        '!../../assets/models/*',
      ],
      { eager: true, query: '?url', import: 'default' },
    ),
  ).map(([key, url]) => [key.slice(ASSETS_PREFIX.length), url]),
);

/** The unread contents of every model file, keyed by path relative to assets/. */
const modelFiles: Readonly<Record<string, unknown>> = Object.fromEntries(
  Object.entries(
    import.meta.glob<unknown>('../../assets/models/*.json', { eager: true, import: 'default' }),
  ).map(([key, data]) => [key.slice(ASSETS_PREFIX.length), data]),
);

/** The path of every asset file, relative to assets/. */
export const assetFiles: readonly string[] = [
  ...Object.keys(assetFileUrls),
  ...Object.keys(modelFiles),
];

/** The validated manifest. Loading this module throws if the manifest is invalid. */
export const manifest: AssetManifest = loadManifest();

/** Manifest entries by ID. */
const entriesById: ReadonlyMap<string, AssetEntry> = new Map(manifest.assets.map((a) => [a.id, a]));

/** Returns the URL of an asset. Throws if no asset has this ID. */
export function assetUrl(id: string): string {
  const entry = entriesById.get(id);
  // Every listed file exists (checked at load), so the URL is always found.
  const url = entry && assetFileUrls[entry.path];
  if (url === undefined) {
    throw new Error(`Unknown asset ID "${id}". Is it listed in assets/manifest.json?`);
  }
  return url;
}

const readModels = new Map<string, Model>();

/** Returns a model, reading it the first time it is asked for. Throws if there is none with this ID. */
export function assetModel(id: string): Model {
  let model = readModels.get(id);
  if (!model) {
    const data = modelFiles[entriesById.get(id)?.path ?? ''];
    if (data === undefined) throw new Error(`"${id}" is not a model in assets/manifest.json.`);
    model = readModel(data);
    readModels.set(id, model);
  }
  return model;
}

/** One line of the in-game credits for AI-made art. */
export interface AiArtCredit {
  /** The asset ID. */
  readonly id: string;
  /** What the image shows. */
  readonly description: string;
  /** The AI tool it was made with. */
  readonly tool: string;
}

/** Every AI-made asset, for the in-game credits. Empty when there are none. */
export function aiArtCredits(): AiArtCredit[] {
  return manifest.assets.flatMap((asset) =>
    asset.source === 'ai'
      ? [{ id: asset.id, description: asset.description, tool: asset.ai.tool }]
      : [],
  );
}

/** Parses and checks assets/manifest.json against the files that exist. */
function loadManifest(): AssetManifest {
  let data: unknown;
  try {
    data = JSON.parse(manifestText);
  } catch {
    throw new Error('assets/manifest.json is not valid JSON.');
  }
  const { manifest: checked, problems } = checkManifest(data, assetFiles);
  if (!checked || problems.length > 0) {
    throw new Error(`The asset manifest has problems:\n- ${problems.join('\n- ')}`);
  }
  return checked;
}
