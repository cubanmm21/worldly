# Releasing

How a version of Worldly is published. Version numbers follow the rules in
[CHANGELOG.md](../CHANGELOG.md#versioning): `0.Y.Z` before launch, where Y
counts completed milestones.

A release produces:

- a GitHub release with one installer per platform, each with a `.sha256`
  checksum file:
  - Windows: `Worldly_X.Y.Z_x64-setup.exe`
  - macOS (Intel and Apple Silicon): `Worldly_X.Y.Z_universal.dmg`
  - Linux: `Worldly_X.Y.Z_amd64.AppImage`
- the browser version at <https://cubanmm21.github.io/worldly/>.

The installers are not code-signed yet (see "Later" in the
[roadmap](ROADMAP.md)), so Windows and macOS warn when they are opened. The
README's Playing section tells players how to open them.

## One-time setup

In the repository's **Settings → Pages**, set **Source** to
**GitHub Actions**. Without it the Pages workflow fails; after turning it on,
run the **Pages** workflow by hand from the Actions tab with the latest tag.

## Steps

1. **Release pull request.** On a branch such as `chore/release-0.2.0`:
   - In CHANGELOG.md, rename `## [Unreleased]` to
     `## [X.Y.Z] - YYYY-MM-DD` (today's date) and add a new, empty
     `## [Unreleased]` above it.
   - Run `npm version X.Y.Z --no-git-tag-version`. It sets the version in
     `package.json` and `package-lock.json`; the desktop app reads it from
     `package.json`.
   - Check the notes: `node scripts/release-notes.mjs X.Y.Z` prints exactly
     what the release page will say.
   - Open the PR and merge it once CI passes.
2. **Tag the merged commit** on `main`:

   ```sh
   git switch main
   git pull
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

3. **Wait for the Release workflow** (Actions tab, about 15 to 25 minutes).
   It checks the version, builds the three installers, and creates a
   **draft** release with them and the CHANGELOG section as notes. If it
   fails, fix the problem in a pull request, delete the tag
   (`git push origin :refs/tags/vX.Y.Z` and `git tag -d vX.Y.Z`), and tag
   again after the fix merges.
4. **Review the draft** on the Releases page: the notes, and ideally a quick
   install of at least one installer. Then press **Publish release**.
5. **Publishing deploys the browser version** (the Pages workflow). Check
   that <https://cubanmm21.github.io/worldly/> shows the new version.

## Trying the release workflow without releasing

A pull request that changes `.github/workflows/release.yml`,
`scripts/release-notes.mjs`, or `src-tauri/tauri.conf.json` runs the check
and build jobs without creating a release. The installers can be downloaded
from that run's **Artifacts** for 7 days.

To try the browser version locally: `npm run build:pages`, then
`npx vite preview --mode pages` and open <http://localhost:4173/worldly/>.
