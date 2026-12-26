# Worldly: working rules

Worldly is a choice-driven 3D RPG in the spirit of Octopath Traveler: one
seamless, procedurally generated open world, walked with WASD and the mouse,
with turn-based combat in the world itself, survival needs, and permanent death. Text belongs in
dialogue and cutscenes; this is **not** a text game. It is built with
TypeScript, three.js, Svelte, and Tauri, targets desktop (Steam-ready, but
fully playable offline), and is distributed for free through GitHub Releases
for now.

**This repository is the only source of context.** A new session must be able
to pick up the next task from these files alone. Anything decided in a
conversation that a future session needs must be written into the repo
(design doc, roadmap, or plan) before the session ends.

## Start of every session

1. Read this file.
2. Read [docs/ROADMAP.md](docs/ROADMAP.md). Find the current milestone and the
   first task whose status is `in progress` or, if none, `next`.
3. If `docs/plans/<task-id>.md` exists, the task already has a plan: read it
   and continue from it.
4. Read [docs/design/overview.md](docs/design/overview.md), plus the design
   doc for the system the task touches (`docs/design/<system>.md`) if one
   exists.
5. Read [docs/methods.md](docs/methods.md): ways of working that proved themselves,
   and mistakes not to repeat. Every helper (subagent) gets a link to it in its brief.

## Workflow for every task

1. **Discuss.** Confirm the task's goal with the owner. If anything is unclear
   or you are not certain what is wanted, stop and ask. Do not guess.
2. **Plan.** Write `docs/plans/<task-id>.md` covering:
   - what is being added and what it does,
   - where it goes (files added or changed, and why each new file is needed),
   - dependencies: new packages (name, version, reason) and links to
     existing code,
   - how it will be tested.
   Keep it concise. Get the owner's approval before writing code.
3. **Implement** on a branch named `<type>/<task-id>-<short-name>`, for
   example `feat/m0-04-core-skeleton`. Types: `feat`, `fix`, `docs`, `chore`,
   `refactor`, `test`.
4. **Finish** in the same pull request: set the task to `done` in the
   roadmap, add an entry under Unreleased in [CHANGELOG.md](CHANGELOG.md), and
   delete the plan file (it stays in git history).
5. **Open a PR** using the template. Never push directly to `main`.

Branches serve speed (the owner's word, 2026-12-26): one branch may carry several
tasks, and a pull request does not wait for the owner's review. It is merged only
when every automatic check has passed.

When a new system's milestone starts, its first task is writing
`docs/design/<system>.md` with the owner. Do not write system design docs
ahead of time.

## Code rules

- **Clarity first.** Every file starts with a comment explaining its purpose
  and what it depends on. Every exported function, type, and constant has a
  doc comment. Explain any logic that is not obvious. Data files (JSON) are
  documented by their schema, with descriptions on each field.
- **Layers stay separate** (see the design overview):
  - `src/core/` holds pure game logic. It never touches the DOM, storage,
    network, or Tauri, and never uses `Math.random()` or the system clock.
    All randomness comes from the seeded RNG so the same seed gives the same
    world.
  - `src/content/` holds game data, validated against a schema on load.
  - `src/ui/` holds the 3D stage (`src/ui/stage/`, three.js) and the Svelte
    screens over it. It reads state and sends actions; it does not contain
    game rules.
  - `src/platform/` holds saving, loading, and (later) Steam, behind one
    interface with browser and desktop implementations.
- **Keep systems compartmentalized,** so any one can be polished or replaced
  later without rebuilding the others:
  - Each system owns its own core file(s), its part of the state schema, its
    data files, its tests, and its screen component. Other systems use it only
    through its exported functions.
  - Numbers a designer would tune are named constants at the top of the
    system's file, or fields in its data. Never bury them in the logic.
  - Words, people, items, and events are data in `src/content/`, not code.
    Adding more of something should need no code change.
  - Shared moments go through one place: time through `passTime.ts`, scene
    building blocks through `conditions.ts` and `effects.ts`, actions through
    `reducer.ts`.
- **Reuse before rebuilding** (the owner's rule, 2026-12-26). A new idea is not
  a reason to start over. Before changing how something works, list what
  already does part of it, and adjust that. Say so in the plan, and tell the
  owner if something really has to be replaced, and why.
- **No unnecessary files or dependencies.** Each new file or package needs a
  stated reason in the plan. Prefer small, focused files with one job.
  When a tool is added or removed, update [docs/tools.md](docs/tools.md).
- **TypeScript strict mode.** No `any` without a comment explaining why.

## Quality bar

A milestone is not done when its tests pass. Before marking it done:

- Play it in the real app, on a wide and a narrow window, and fix what feels
  wrong, unclear, or unfinished.
- Run the random-play robot (`src/core/robot.testing.ts`) with the new
  actions, and check the numbers it produces make sense for a real player.
- Review the finished code and content critically, as someone who did not
  write it would.
- Look at every new image at the size it is shown.

**Every system gets a detail pass** (the owner's standard, 2026-12-26), whether
it exists already or is new. It is not done until all four are:

1. **Research.** Look up how the industry solves it, and write down in its
   design doc what was chosen, what was not, and why.
2. **Performance.** Measure it in the real game before and after, against the
   budgets in `docs/design/performance.md`. Consider culling, detail by
   distance, and memory, and give players a setting where machines differ.
3. **Detail.** Look at it up close and in motion, and refine it until it holds
   up at the nearest distance a player can see it from.
4. **Proof.** Tests for its rules, and a play-through of it in the real app.

## Security rules

- The Tauri app may only access its own save folder. Grant no other
  capabilities without the owner's approval.
- Strict content security policy: no remote scripts, no `eval`, nothing
  loaded from the internet.
- Treat save files and any loaded data as untrusted: validate against the
  schema before use.
- Pin dependency versions and commit the lockfile. Keep dependencies few.
- Never commit secrets, keys, or personal data.

## Art and assets

- Every image is listed in `assets/manifest.json` with an ID, file path,
  `source` (`ai`, `original`, or `licensed`), and, for AI art, the tool and
  prompt used.
- Code refers to assets by ID, never by file path, so art can be replaced by
  editing one manifest entry.
- The AI art disclosure (README section and in-game credits) is generated
  from the manifest. Never write it by hand. After changing the manifest,
  run `npm run generate` and commit the result; CI fails if a file in
  `assets/` is unlisted, a listed file is missing, or a generated file (the
  README section, `assets/manifest.schema.json`, or
  `src/content/scene.schema.json`) is out of date.
- SVG drawn by the AI assistant counts as AI art (`source: "ai"`, with the
  request as the prompt).
- Simple art (tiles, icons, UI frames, emblems) is drawn as SVG. Rich art
  (portraits, scenes) is made by the owner in ComfyUI from prompts written in
  the repo. All art and screens follow [assets/STYLE.md](assets/STYLE.md);
  prompts and manifest records follow [assets/PROMPTS.md](assets/PROMPTS.md).

## Git and attribution

- The owner, cubanmm21, is the author of all work. Commits use the owner's
  git identity.
- **Do not add AI co-author trailers** (such as `Co-Authored-By`) to commits,
  and do not add any AI as a contributor anywhere.
- AI assistance is disclosed only by the line in the README and the PR
  template: "Authored by cubanmm21, with AI code assistance."
- Commit messages: a short imperative summary line, then detail if needed.

## Process

Efficiency matters. If you notice a weakness in this process, the docs, or the
codebase, raise it with the owner rather than working around it. Whatever is learned
goes into [docs/methods.md](docs/methods.md), so that it is not repeated.
