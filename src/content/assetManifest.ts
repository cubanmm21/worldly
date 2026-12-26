/**
 * The asset manifest's schema and its checks.
 *
 * `assets/manifest.json` lists every image and model in the game: an ID that code uses,
 * the file, a description, and where the image came from (AI, original, or
 * licensed). This file defines what a valid manifest looks like and checks a
 * manifest against the files that actually exist. It is pure: the caller
 * supplies the manifest data and the list of files, so the checks can be
 * tested with made-up inputs.
 *
 * assets/manifest.schema.json, which editors use, is generated from
 * `manifestSchema` (see assets.test.ts).
 *
 * Depends on: core/schema.ts (Zod).
 */
import { z } from '../core/schema';

/** Fields every manifest entry has, whatever its source. */
const commonFields = {
  id: z
    .string()
    .max(100)
    .regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/, 'Use lowercase words joined by "-" or "."')
    .describe(
      'Unique ID that code uses to refer to this asset, e.g. "portrait.guard-1". Lowercase words joined by "-" or ".".',
    ),
  path: z
    .string()
    .max(200)
    .regex(
      /^(?:[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(?:svg|png|webp|jpg)|models\/[a-z0-9_-]+\.json)$/,
      'Use a lowercase path relative to assets/, ending in .svg, .png, .webp, or .jpg, or models/<name>.json',
    )
    .describe(
      'The image file, relative to the assets/ folder, e.g. "portraits/guard-1.png". Lowercase; .svg, .png, .webp, or .jpg. Models made in Blender are "models/<name>.json".',
    ),
  description: z
    .string()
    .min(1)
    .max(300)
    .describe('What the image shows, in one sentence. Also used as alt text for screen readers.'),
};

/** Who made an asset, for original and licensed art. */
const author = z.string().min(1).max(200).describe('Who made the asset.');

/** An asset made with an AI tool. */
const aiEntry = z
  .strictObject({
    ...commonFields,
    source: z.literal('ai').describe('Made with an AI tool. Listed in the AI art disclosure.'),
    ai: z
      .strictObject({
        tool: z
          .string()
          .min(1)
          .max(200)
          .describe('The AI tool used, e.g. "Claude (Anthropic): SVG written by the assistant".'),
        prompt: z
          .string()
          .min(1)
          .max(4000)
          .describe('The prompt or request given to the tool, so the asset can be remade.'),
      })
      .describe('How the asset was made.'),
  })
  .describe('An asset made with an AI tool.');

/** An asset made by a person on the project. */
const originalEntry = z
  .strictObject({
    ...commonFields,
    source: z.literal('original').describe('Made by a person on the project, without AI tools.'),
    author,
  })
  .describe('Original art made by a person on the project.');

/** An asset used under a license. */
const licensedEntry = z
  .strictObject({
    ...commonFields,
    source: z.literal('licensed').describe('Made by someone else and used under a license.'),
    author,
    license: z
      .strictObject({
        name: z.string().min(1).max(200).describe('The license name, e.g. "CC BY 4.0".'),
        url: z.url().describe('Where the license or the asset page can be read.'),
      })
      .describe('The license the asset is used under.'),
  })
  .describe('Art by someone else, used under a license.');

/** One entry in the manifest. The `source` field decides which other fields it needs. */
export const assetEntrySchema = z.discriminatedUnion('source', [
  aiEntry,
  originalEntry,
  licensedEntry,
]);

/** Schema for assets/manifest.json. */
export const manifestSchema = z
  .strictObject({
    $schema: z.string().optional().describe("Path to this file's JSON Schema, for editors."),
    assets: z.array(assetEntrySchema).describe('Every image in the game.'),
  })
  .describe(
    'Worldly asset manifest: every image in the game, with its ID, file, and origin. See CLAUDE.md, "Art and assets".',
  );

/** One manifest entry. */
export type AssetEntry = z.infer<typeof assetEntrySchema>;
/** The whole manifest. */
export type AssetManifest = z.infer<typeof manifestSchema>;

/** The result of checking a manifest: the parsed manifest if valid, and every problem found. */
export interface ManifestCheck {
  /** The manifest, if it matched the schema (it may still have other problems). */
  readonly manifest: AssetManifest | undefined;
  /** Problems found, as readable sentences. Empty when all is well. */
  readonly problems: readonly string[];
}

/**
 * Checks manifest data against the schema and against the files that exist.
 * `files` lists every asset file in assets/, as paths relative to that folder
 * (the manifest itself, its schema, and Markdown docs excluded).
 */
export function checkManifest(data: unknown, files: readonly string[]): ManifestCheck {
  const parsed = manifestSchema.safeParse(data);
  if (!parsed.success) {
    return {
      manifest: undefined,
      problems: [
        `assets/manifest.json does not match its schema:\n${z.prettifyError(parsed.error)}`,
      ],
    };
  }
  const manifest = parsed.data;
  const problems: string[] = [];

  for (const id of duplicates(manifest.assets.map((a) => a.id))) {
    problems.push(`The ID "${id}" is used by more than one asset.`);
  }
  for (const path of duplicates(manifest.assets.map((a) => a.path))) {
    problems.push(`The file "${path}" is listed more than once.`);
  }

  const listed = new Set(manifest.assets.map((a) => a.path));
  const present = new Set(files);
  for (const asset of manifest.assets) {
    if (!present.has(asset.path)) {
      problems.push(`Asset "${asset.id}" lists "${asset.path}", but that file does not exist.`);
    }
  }
  for (const file of files) {
    if (!listed.has(file)) {
      problems.push(`The file "assets/${file}" is not listed in assets/manifest.json.`);
    }
  }

  return { manifest, problems };
}

/** The values that appear more than once in `values`, each reported once. */
function duplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    (seen.has(value) ? repeated : seen).add(value);
  }
  return [...repeated];
}
