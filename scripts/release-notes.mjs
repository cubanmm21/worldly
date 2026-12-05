/**
 * Prints the release notes for a version: its section of CHANGELOG.md.
 * The release workflow (.github/workflows/release.yml) runs it before
 * building, so a release cannot go out with a wrong or missing version.
 *
 * Usage: node scripts/release-notes.mjs 0.1.0
 *
 * Fails (exit code 1, with a message) if:
 * - the version is not three numbers, `X.Y.Z` (see CHANGELOG.md, Versioning);
 * - it differs from the version in package.json;
 * - CHANGELOG.md has no `## [X.Y.Z] - YYYY-MM-DD` section, or it is empty.
 *
 * Depends on: Node.js (no packages), CHANGELOG.md, package.json.
 */
import { readFileSync } from 'node:fs';

/** Reads a file from the repository root as text. */
function readRootFile(name) {
  return readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
}

/** Stops with an error message. */
function fail(message) {
  console.error(`release-notes: ${message}`);
  process.exit(1);
}

const version = process.argv[2] ?? '';
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  fail(`"${version}" is not a version of the form X.Y.Z.`);
}

const packageVersion = JSON.parse(readRootFile('package.json')).version;
if (packageVersion !== version) {
  fail(`package.json has version ${packageVersion}, but the release is ${version}.`);
}

// The section runs from its heading to the next "## " heading or link list.
const lines = readRootFile('CHANGELOG.md').split(/\r?\n/);
const prefix = `## [${version}] - `;
const start = lines.findIndex(
  (line) => line.startsWith(prefix) && /^\d{4}-\d{2}-\d{2}$/.test(line.slice(prefix.length)),
);
if (start === -1) {
  fail(`CHANGELOG.md has no "## [${version}] - YYYY-MM-DD" section.`);
}
const rest = lines.slice(start + 1);
const end = rest.findIndex((line) => line.startsWith('## ') || /^\[[^\]]+\]: /.test(line));
const notes = (end === -1 ? rest : rest.slice(0, end)).join('\n').trim();
if (notes === '') {
  fail(`The CHANGELOG.md section for ${version} is empty.`);
}

console.log(notes);
