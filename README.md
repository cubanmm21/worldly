# Worldly

A text-and-image, choice-driven RPG set in a procedurally generated open world.
Create a character, travel across continents, countries, cities, towns, and
villages, recruit from an endless pool of generated adventurers with their own
stories, and survive a nation sliding into rebellion. Combat is turn-based.
Food, water, sleep, mood, and relationships all matter. Death is permanent.

> **Status:** pre-alpha. The project is in its foundation milestone (M0) and
> is not playable yet. See the [roadmap](docs/ROADMAP.md).

## Playing

When builds exist, installers for Windows, macOS, and Linux will be attached to
this repository's [Releases](https://github.com/cubanmm21/worldly/releases).
Worldly runs fully offline; no account or store is required.

## Building from source

Prerequisites: [Node.js](https://nodejs.org/) 24 or newer (includes npm).
The desktop build (Tauri) needs more tools; they will be listed here with
roadmap task M0-02.

```sh
npm ci          # install the exact dependency versions from package-lock.json
npm run dev     # run in a browser with live reload at http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Build the browser version into `dist/` |
| `npm run preview` | Serve the contents of `dist/` locally |
| `npm run check` | Typecheck all TypeScript and Svelte files |
| `npm run lint` | Lint, including the layer rules from [CLAUDE.md](CLAUDE.md) |
| `npm run format` | Format code with Prettier (`format:check` only reports) |
| `npm test` | Run the tests once with Vitest |

Dependencies are pinned to exact versions (`.npmrc` sets `save-exact`), and
the lockfile is committed. Use `npm ci`, not `npm install`, unless you are
deliberately changing a dependency.

## Project documents

| Document | Purpose |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Rules and workflow for anyone (human or AI) working on the code |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Milestones and the task queue |
| [docs/design/overview.md](docs/design/overview.md) | Game design, architecture, and recorded decisions |
| [docs/tools.md](docs/tools.md) | What each language and tool does, its history, and why Worldly uses it |
| [CHANGELOG.md](CHANGELOG.md) | Record of changes |

## Authorship and AI disclosure

Worldly is authored and created by cubanmm21, with AI code assistance.

<!-- ART-DISCLOSURE:START
This section will be generated from assets/manifest.json (roadmap task M0-06).
It lists every asset whose source is "ai" and disappears automatically when
none remain. Do not edit by hand once generation exists.
ART-DISCLOSURE:END -->

## License

All rights reserved. You may download and play Worldly for personal,
non-commercial use. See [LICENSE](LICENSE) for the full terms.
