/**
 * The AI art disclosure in the README, generated from the asset manifest.
 *
 * The README holds a section between two marker comments. `renderDisclosure`
 * produces its contents from the manifest, and `replaceDisclosure` puts them
 * into the README text. When no AI art remains, the section is empty and the
 * disclosure disappears. assets.test.ts fails if the README is out of date;
 * `npm run assets:update` rewrites it.
 *
 * Depends on: assetManifest.ts (the manifest types).
 */
import type { AssetManifest } from './assetManifest';

/** Opening marker of the generated section in README.md. */
export const DISCLOSURE_START =
  '<!-- ART-DISCLOSURE:START (generated from assets/manifest.json by `npm run assets:update`; do not edit by hand) -->';
/** Closing marker of the generated section in README.md. */
export const DISCLOSURE_END = '<!-- ART-DISCLOSURE:END -->';

/** The disclosure section's Markdown, or an empty string if no asset is AI-made. */
export function renderDisclosure(manifest: AssetManifest): string {
  const rows = manifest.assets.flatMap((asset) =>
    asset.source === 'ai'
      ? [`| \`${asset.id}\` | ${cell(asset.description)} | ${cell(asset.ai.tool)} |`]
      : [],
  );
  if (rows.length === 0) {
    return '';
  }
  return [
    '### AI-generated art',
    '',
    "Some of Worldly's art was made with AI tools. Each piece can be replaced",
    'by original or licensed art, and drops off this list when it is. The same',
    "list appears in the game's credits.",
    '',
    '| Asset | What it shows | Made with |',
    '|---|---|---|',
    ...rows,
  ].join('\n');
}

/**
 * Returns `readme` with the text between the disclosure markers replaced by
 * `section`. Throws if the markers are missing or out of order.
 */
export function replaceDisclosure(readme: string, section: string): string {
  const start = readme.indexOf(DISCLOSURE_START);
  const end = readme.indexOf(DISCLOSURE_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error('README.md is missing the ART-DISCLOSURE start and end markers.');
  }
  const body = section === '' ? '\n' : `\n${section}\n`;
  return readme.slice(0, start + DISCLOSURE_START.length) + body + readme.slice(end);
}

/** Makes text safe inside a Markdown table cell. */
function cell(text: string): string {
  return text.replaceAll('|', '\\|').replaceAll('\n', ' ');
}
