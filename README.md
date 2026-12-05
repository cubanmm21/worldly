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
That is enough for the browser version. The desktop version also needs the
tools in [Desktop app](#desktop-app) below.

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
| `npm run generate` | Regenerate generated files: the AI art disclosure and the JSON Schemas for the asset manifest and scene files |
| `npm run tauri:dev` | Open the desktop app with live reload |
| `npm run tauri:build` | Build the desktop app and its installers into `src-tauri/target/release/` |

Dependencies are pinned to exact versions (`.npmrc` sets `save-exact`), and
the lockfile is committed. Use `npm ci`, not `npm install`, unless you are
deliberately changing a dependency.

### Desktop app

The desktop app is built with [Tauri](https://tauri.app/), which needs
[Rust](https://www.rust-lang.org/) 1.92 or newer and the operating system's
build tools.

**Windows** (in PowerShell). The web view (WebView2) is already part of
Windows 10 and 11.

```powershell
winget install --id Microsoft.VisualStudio.BuildTools --source winget --override "--passive --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id Rustlang.Rustup --source winget
```

Then open a new terminal and run `rustup default stable-msvc`.

**macOS and Linux:** follow Tauri's
[prerequisites guide](https://tauri.app/start/prerequisites/).

Check the setup with `rustc --version`, then run `npm run tauri:dev`. The
first build compiles Tauri and takes a few minutes; later builds are quick.
To build only the app, without installers, use
`npm run tauri:build -- --no-bundle`.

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

<!-- ART-DISCLOSURE:START (generated from assets/manifest.json by `npm run generate`; do not edit by hand) -->
### AI-generated art

Some of Worldly's art was made with AI tools. Each piece can be replaced
by original or licensed art, and drops off this list when it is. The same
list appears in the game's credits.

| Asset | What it shows | Made with |
|---|---|---|
| `app-icon` | A parchment-coloured globe with meridians and parallels on a dark rounded square. The desktop app icons in src-tauri/icons/ are generated from it. | Claude (Anthropic): SVG code written by the AI assistant |
| `ui.divider` | A page divider: two hand-drawn ink rules meeting a small ochre lozenge. Separates the story text from the choices. | Claude (Anthropic): SVG code written by the AI assistant |
<!-- ART-DISCLOSURE:END -->

## License

All rights reserved. You may download and play Worldly for personal,
non-commercial use. See [LICENSE](LICENSE) for the full terms.
