# Changelog

All notable changes to Worldly are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/) (0.x.y while
in development). New entries go under **Unreleased** in the same pull request
as the change. When a version is released, the Unreleased entries move under a
new version heading with the release date.

## [Unreleased]

### Added
- Project foundation documents: README, LICENSE (all rights reserved, personal
  play permitted), CLAUDE.md (working rules and session workflow), roadmap with
  milestones M0 to M8 and the M0 task queue, game design overview with recorded
  decisions, and a pull request template.
- Toolchain (M0-01): Vite, Svelte, TypeScript in strict mode, ESLint,
  Prettier, and Vitest, with npm scripts for each and build instructions in
  the README. ESLint enforces the layer rules: `src/core/` may not use
  `Math.random`, the clock, the DOM, storage, or network, or import the UI or
  platform layers. A placeholder page shows the game's title.
- `.gitattributes` keeps LF line endings for all text files; `.gitignore`.
- `docs/tools.md`: a plain-language guide to each language and tool, with its
  history and its role in Worldly.
