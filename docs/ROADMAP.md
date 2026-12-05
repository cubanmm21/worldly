# Roadmap

Milestones are worked in order. Each one ends in something playable. Only the
current milestone is broken into tasks; the next milestone is broken down when
the current one finishes, with the owner.

**Task status:** `next` (ready to start) · `todo` · `in progress` · `blocked`
· `done`. Plans for tasks live in `docs/plans/<task-id>.md` while the task is
in progress. See [CLAUDE.md](../CLAUDE.md) for the workflow.

## Milestones

| ID | Name | Playable result | Status |
|---|---|---|---|
| M0 | Foundation | Title screen, new game, one scene, save and load, installers on Releases | **current** |
| M1 | A walk in the world | Create a character, travel between generated settlements, read scenes | todo |
| M2 | Survive | Food, water, sleep, mood; items, money, and shops | todo |
| M3 | Fight | Turn-based combat and encounters on the road | todo |
| M4 | Companions | Generated recruits with stories, party, relationships, permanent death | todo |
| M5 | Work | Context-aware quests offered by settlements | todo |
| M6 | The Company | Founding a company, hero roster, paid missions, resurrection | todo |
| M7 | Rebellion | Main story and the decay of civil order | todo |
| M8 | Release polish | Art pass, settings, accessibility, Steam readiness | todo |

Systems covered by each milestone are described in the
[design overview](design/overview.md#systems).

## M0: Foundation tasks

| ID | Task | Depends on | Status |
|---|---|---|---|
| M0-01 | Toolchain: Vite, TypeScript (strict), Svelte, ESLint, Prettier, Vitest, `.gitignore`, `.gitattributes` (LF line endings), the four `src/` layer folders, build instructions in README | none | done |
| M0-02 | Tauri desktop shell: minimal `src-tauri/`, capabilities limited to the app save folder, strict CSP | M0-01 | done |
| M0-03 | CI on every PR: typecheck, lint, tests, build; Dependabot; CodeQL | M0-01 | done |
| M0-04 | Core skeleton: `GameState` type with a save-format version counter (separate from the game version), seeded RNG, action and reducer pattern, determinism tests | M0-01 | done |
| M0-05 | Save and load: platform interface, browser and Tauri implementations, schema validation on load | M0-02, M0-04 | done |
| M0-06 | Asset manifest: schema, load-by-ID helper, CI check (no unlisted or missing files), generated README and credits disclosure | M0-03 | next |
| M0-07 | Art direction: agree on the visual style with the owner; write the style guide and prompt conventions in `assets/` | none | next |
| M0-08 | Playable shell: title screen, new game, one scene with choices, save and load from the UI | M0-05, M0-06 | todo |
| M0-09 | Releases: tagged builds for Windows, macOS, and Linux attached to GitHub Releases; browser build on GitHub Pages. The first release is `0.1.0` (see [versioning](../CHANGELOG.md#versioning)) | M0-02, M0-03 | todo |

## Later (unscheduled)

- Local image generation (for example ComfyUI or Stable Diffusion) connected
  to the asset manifest, so placeholders can be regenerated from stored
  prompts.
- Steam integration (achievements, cloud saves) through a Tauri plugin.
- Code signing for installers, to remove operating-system warnings.
