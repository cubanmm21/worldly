# Tools and languages

A plain-language guide to every language and tool Worldly uses: what each one
does, where it came from, and why it is here. For the commands that run them,
see [Building from source](../README.md#building-from-source). For exact
versions, see `package.json`.

Keep this file current: when a tool is added or removed, update its section in
the same pull request.

## How they fit together

```
You write  .ts and .svelte files
              │
   ┌──────────┼───────────────┬──────────────┐
   ▼          ▼               ▼              ▼
svelte-check  ESLint        Prettier       Vitest
(types)       (bugs, rules) (formatting)   (tests)
              │
              ▼
            Vite ──(vite-plugin-svelte)──► plain JS/HTML/CSS the browser runs
              │                             (wrapped by Tauri as a desktop app)
              ▼
        Node.js and npm run all of the above
```

Only Svelte, Tauri, and Worldly's own code ship to players. Everything else
is a developer tool that checks or builds the code.

| File | Tool it configures |
|---|---|
| `package.json`, `package-lock.json`, `.npmrc` | npm |
| `tsconfig.json` | TypeScript, svelte-check |
| `vite.config.ts` | Vite, Vitest |
| `svelte.config.js` | Svelte (read by Vite, svelte-check, ESLint) |
| `eslint.config.js` | ESLint, including the layer rules |
| `.prettierrc.json`, `.prettierignore` | Prettier |
| `.gitattributes`, `.gitignore` | git |
| `.github/workflows/ci.yml`, `.github/workflows/codeql.yml` | GitHub Actions, CodeQL |
| `.github/workflows/release.yml`, `.github/workflows/pages.yml`, `scripts/release-notes.mjs` | GitHub Actions, GitHub Releases, GitHub Pages |
| `.github/dependabot.yml` | Dependabot |
| `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | Cargo, Clippy |
| `src-tauri/tauri.conf.json`, `src-tauri/capabilities/` | Tauri |

## The foundation

### Node.js and npm

**What it does.** Node.js runs JavaScript outside a web browser. Every other
tool here is a JavaScript program, so Node is what runs them. npm, its package
manager, downloads libraries ("packages") from a public registry.

**History.** Ryan Dahl created Node in 2009 by taking Chrome's JavaScript
engine (V8) and giving it access to files and the network. That turned
JavaScript from a browser-only language into a general-purpose one. npm
followed in 2010 and is now the largest software registry in the world.

**In Worldly.** `package.json` lists the tools and the commands (`npm run dev`
and so on). `package-lock.json` records the exact version of every package,
including the packages those depend on, so every machine and CI installs an
identical set. `.npmrc` sets `save-exact`, so new packages are recorded as an
exact version (`5.60.2`) rather than a range (`^5.60.2`, meaning "any 5.x from
this one up"). Together these implement the "pin dependencies" rule in
[CLAUDE.md](../CLAUDE.md). Use `npm ci` to install exactly what the lockfile
says.

### TypeScript

**What it does.** TypeScript is JavaScript with type annotations. In
`function heal(hp: number): number`, the checker rejects `heal("lots")` before
the game ever runs. The types are removed at build time, so browsers still
receive plain JavaScript.

**History.** Microsoft released TypeScript in 2012. Its lead designer, Anders
Hejlsberg, also created C#, Delphi, and Turbo Pascal. JavaScript was being used
for ever-larger applications, and big untyped codebases were risky to change.
TypeScript is now the default choice for serious JavaScript projects.
TypeScript 7 is a rewrite of the compiler in Go and is roughly ten times
faster. Worldly stays on 6.x until the linting and Svelte tools support 7;
`.github/dependabot.yml` skips TypeScript 7 updates until then.

**In Worldly.** Strict mode is on, plus extra checks. The most useful is
`noUncheckedIndexedAccess`: reading `party[3]` gives "a character *or
undefined*", so the code must handle the missing case. For a game built on
save files and generated data, that catches real bugs.

## The UI

### Svelte

**What it does.** Svelte builds user interfaces from components. A `.svelte`
file holds a component's logic, its HTML, and its CSS together:

```svelte
<script lang="ts">
  let hunger = $state(40);
</script>

<p>Hunger: {hunger}</p>
<button onclick={() => (hunger -= 10)}>Eat</button>

<style>
  p { color: firebrick; } /* styles apply to this component only */
</style>
```

When `hunger` changes, the text updates by itself. The code never edits the
page directly.

**History.** Rich Harris created Svelte in 2016 while building interactive news
graphics at The Guardian. The leading frameworks then were React (Facebook,
2013) and Vue (Evan You, 2014). Both ship a runtime library to the browser
that tracks changes and works out what to redraw. Svelte is instead a
**compiler**: at build time it turns components into small, direct JavaScript
that updates exactly the parts of the page that changed. The result is less
code to download and less work while running. Svelte 5 (2024) introduced
"runes" such as `$state`, which make reactivity explicit. Harris now works on
Svelte full-time at Vercel. Svelte regularly ranks among the most-liked
frameworks in developer surveys, though React is far more widely used.

**Why Worldly uses it.** Components read like plain HTML, which suits the
"clarity first" rule, and a text-and-choices game has simple screens that do
not need React's large ecosystem. SvelteKit, Svelte's full website framework
(URL routing, server rendering), was deliberately not used. A desktop game has
one window and no server, so it would only add weight.

## Building

### Vite and @sveltejs/vite-plugin-svelte

**What it does.** Vite has two jobs:

1. `npm run dev` starts a local server with hot reload. Saving a file updates
   the page in about a second, often without losing the current state.
2. `npm run build` bundles everything into small, optimized files in `dist/`.

**History.** Evan You, creator of Vue, released Vite in 2020 ("vite" is French
for "quick"). Earlier tools such as webpack (2012) re-bundled the whole app on
every change, which grew slow on large projects. Vite's insight was that
modern browsers understand JavaScript modules natively. In development it
serves each file as it is requested, and bundles only for production. It
quickly became the standard build tool. Recent versions use Rolldown, a
bundler written in Rust, for faster builds.

**In Worldly.** `vite.config.ts` loads the Svelte plugin, which teaches Vite to
compile `.svelte` files. `svelte.config.js` lets components use TypeScript.
Vite does not check types while it compiles, so a type error never stops the
dev server; `npm run check` is the type gate.

### Blender

**What it does.** Blender is a free program for making 3D models. It can also
be run by a script without opening a window, which is how Worldly uses it.

**History.** Ton Roosendaal began it in 1994 at a Dutch animation studio. When
the company behind it closed in 2002, users raised 100,000 euros in seven
weeks to buy it free. It has been open source ever since.

**In Worldly.** Scripts in `tools/blender/` build weapons and other rigid
things twice, once very fine and once simple, and copy the look of the first
onto the second. What they share is in `kit.py`; `plate.py` makes armour flat, and
the game bends it around each wearer. Only the results ship with the game. It is a separate
program, not a package: install 5.3 from blender.org, and only if you want to
change a model.

## Checking

### svelte-check

**What it does.** Runs the TypeScript checker over `.svelte` files as well as
`.ts` files. TypeScript's own checker does not understand `.svelte` files, so
this fills the gap. `npm run check` fails on any type error or warning.

### ESLint, typescript-eslint, and eslint-plugin-svelte

**What it does.** ESLint is a *linter*: it reads code looking for likely bugs
and broken rules, such as a forgotten `await`, an unused variable, or an `any`
type that silently switches off type checking.

**History.** JavaScript linting began with Douglas Crockford's JSLint (2002),
known for being strict and opinionated, and continued with the more flexible
JSHint (2011). Nicholas Zakas created ESLint in 2013 with a new design: every
check is a separate, pluggable rule, so anyone can write new ones. That made it
the standard. TypeScript once had its own linter, TSLint, which was retired in
2019 in favor of **typescript-eslint**, which adds TypeScript-aware rules to
ESLint. **eslint-plugin-svelte** does the same for Svelte.

**In Worldly.** This is where the architecture is enforced. `eslint.config.js`
makes `npm run lint` fail if code in `src/core/` uses `Math.random()` or the
clock, touches the page, storage, or network, or imports UI or platform code.
It also fails if `src/content/` imports UI or platform code. Without these
rules, the layer rules in CLAUDE.md would rely on everyone remembering them.

Helper packages: `@eslint/js` provides ESLint's recommended base rules, and
`globals` tells ESLint which built-in names exist in each environment
(`window` in the browser, `process` in Node).

### Prettier, prettier-plugin-svelte, and eslint-config-prettier

**What it does.** Prettier formats code automatically: spacing, line breaks,
quotes, and so on, in one consistent style.

**History.** James Long released Prettier in 2017, inspired by formatters in
other languages (especially Go's `gofmt`). It deliberately offers very few
options. That ended teams' arguments about style, because the tool decides.
Within a few years it was used almost everywhere.

**In Worldly.** `npm run format` fixes formatting; `npm run format:check` only
reports problems. `prettier-plugin-svelte` lets Prettier format `.svelte`
files. `eslint-config-prettier` turns off ESLint's style rules so the two tools
never contradict each other: ESLint judges what code does, Prettier owns how it
looks. Markdown is excluded so documents keep their hand-written line wrapping.

## Validating data

### Zod

**What it does.** Checks that data has the expected shape: that a save file,
say, has a whole-number `turn` that is not negative, and nothing it should
not. A schema is written once in TypeScript; Zod derives the TypeScript type
from it and can also produce a JSON Schema file describing it, so the code,
the types, and the documentation cannot disagree.

**History.** Colin McDonnell released Zod in 2020. TypeScript's types vanish
when the code runs, so they cannot check data arriving from outside, such as
files and network responses. Zod filled that gap and became the most widely
used validation library for TypeScript. Zod 4 (2025) made it much faster and
added built-in JSON Schema output.

**In Worldly.** Save files are validated with it before the game uses them
(`src/core/save.ts`), and so is game data. Zod normally speeds itself up by
generating code with `new Function`, which Worldly's content security policy
forbids, so `src/core/schema.ts` switches that off (`jitless`). Every file
imports `z` from there.

## Testing

### Vitest

**What it does.** Runs automated tests: small programs that check the code
gives the right answers, such as "the same seed always produces the same
world."

**History.** For years the standard JavaScript test runner was Jest (Facebook,
2014). Jest needed its own separate setup for TypeScript and modern modules,
duplicating work Vite already does. Vitest came from the Vite team in 2021. It
reuses the Vite configuration and keeps a Jest-compatible API, so Jest
knowledge transfers directly.

**In Worldly.** Tests sit next to the code they test, named `*.test.ts`. Core
logic is pure, so its tests run in plain Node with no browser, which keeps them
fast. Settings are in `vite.config.ts`.

### Pictures and costs

**In Worldly.** Five scripts of our own, with no packages of their own.
`npm run battles` (`scripts/battles.cost.ts`) prints how often the battles of the story are won, stage by
stage (`LEVEL`, `CLASS`, `WAY`, and `HOW=ordinary` for a player who does something odd every third time).
`npm run pictures` (`scripts/pictures.mjs`, `--patience=400` for a whole battle) opens the gallery in Microsoft Edge
without a window and lays pictures of figures side by side; `npm run cost`
(`scripts/figures.cost.ts`) times how long figures take to build, beside the last
run; and `npm run clipping` (`scripts/clipping.cost.ts`) prints where arms and
weapons pass through the body. `npm run region` (`scripts/region.cost.ts`) prints the
handmade land as numbers, for whoever lays out places in it. `scripts/edit_code.py` is a small Python helper for making many edits at once.
None of them is part of the game or runs on GitHub.

## Git settings

- **`.gitattributes`** makes git store every text file with LF line endings.
  Windows traditionally ends lines with two invisible characters (CRLF, from
  the typewriter-era "carriage return, line feed"), while Linux and macOS use
  one (LF). Mixing them makes every line appear changed in diffs.
- **`.gitignore`** keeps generated files (`node_modules/`, `dist/`) and secrets
  (`.env` files) out of the repository.

## Automation on GitHub

These run on GitHub's servers, not on your machine. Nothing here ships to
players.

### GitHub Actions

**What it does.** Runs scripts ("workflows") on GitHub's servers when something
happens in the repository, such as a pull request being opened.

**History.** GitHub launched Actions in 2018 and made it generally available in
2019. Before it, projects connected separate services such as Travis CI
(2011) to run their tests on every change.

**In Worldly.** `.github/workflows/ci.yml` runs the same commands a developer
runs locally (typecheck, lint, formatting check, tests, build) on every pull
request and every push to `main`. A second job checks the desktop app's Rust
code (see [Clippy and rustfmt](#clippy-and-rustfmt)). A red check means the
change broke one of them. `release.yml` builds the installers when a version
tag is pushed, and `pages.yml` deploys the browser version when a release is
published (see [Releasing](releasing.md)). Each action a workflow uses is pinned to an exact commit, not a version
tag, because a tag can later be moved to different code.

### GitHub Releases and GitHub Pages

**What they do.** Releases attach downloadable files, such as installers, to
a tagged version of the code, with notes. Pages hosts a static website
straight from a repository.

**History.** GitHub added Pages in 2008, mainly for project websites and
blogs, and Releases in 2013, so projects no longer needed a separate download
site. Since 2022 Pages can be deployed by an Actions workflow instead of from
a branch.

**In Worldly.** Each release has one installer per platform plus checksum
files; its notes are the version's section of CHANGELOG.md, printed by
`scripts/release-notes.mjs`. Pages serves the browser version at
<https://cubanmm21.github.io/worldly/>, built by `npm run build:pages`.

### CodeQL

**What it does.** Scans the code for security problems, such as untrusted data
reaching a dangerous function. It treats code as a database and runs queries
over it that describe known kinds of vulnerability.

**History.** CodeQL came from Semmle, a company spun out of the University of
Oxford. GitHub bought Semmle in 2019 and made CodeQL free for public
repositories.

**In Worldly.** `.github/workflows/codeql.yml` scans the TypeScript code, the
Rust code, and the workflow files on every pull request and once a week, so newly written
queries also check code that has not changed. Findings appear in the
repository's Security tab.

### Dependabot

**What it does.** Watches the project's dependencies and opens a pull request
when a newer version is published, so updates are proposed, tested by CI, and
reviewed like any other change.

**History.** Dependabot began as an independent service in 2017. GitHub bought
it in 2019 and built it into every repository.

**In Worldly.** `.github/dependabot.yml` checks npm packages, Rust crates,
and the GitHub Actions used by the workflows once a week. Minor and patch updates are grouped
into one pull request; major updates, which can break things, come one at a
time.

## The desktop app

### Tauri

**What it does.** Packages the game as a desktop app for Windows, macOS, and
Linux: a native window that shows the web build from `dist/`.

**History.** Tauri began in 2019 as a lighter alternative to Electron, the
tool behind apps such as Discord and VS Code. Electron bundles a full copy of
Chrome, often over 100 MB per app. Tauri instead uses the web view the
operating system already has (WebView2 on Windows, WebKit on macOS and
Linux), plus a small backend in Rust, so apps are a few megabytes. Tauri 2
(2024) introduced capabilities: a web page can use only the system features
its window has been explicitly granted.

**In Worldly.** `src-tauri/tauri.conf.json` sets the window, the app's
permanent identifier (`io.github.cubanmm21.worldly`), and a strict content
security policy, which blocks anything from the internet, `eval`, and inline
scripts and styles. `src-tauri/capabilities/main.json` grants the window
exactly four permissions: the save commands in `src-tauri/src/saves.rs`,
which work only inside the app's save folder. `@tauri-apps/api` is the
JavaScript side that calls them (`src/platform/tauriSaveStore.ts`). The Vite dev server sends a matching
policy (`vite.config.ts`), because Tauri does not apply its own to pages
served by the dev server.

### Rust and Cargo

**What it does.** Rust is the language of Tauri's backend: the small program
in `src-tauri/src/main.rs` that opens the window. Cargo is Rust's build tool
and package manager, the equivalent of npm; packages are called "crates".

**History.** Rust started as Graydon Hoare's personal project in 2006, was
sponsored by Mozilla from 2009, and reached 1.0 in 2015. It is as fast as C
and C++ but prevents whole classes of memory bugs at compile time, which is
why it is used for security-sensitive code such as Tauri's backend.

**In Worldly.** Worldly writes almost no Rust: game code stays in
TypeScript. `Cargo.toml` pins the two crates (`tauri`, `tauri-build`) to exact
versions and forbids `unsafe` code, and `Cargo.lock` is committed, as
`package-lock.json` is for npm.

### Clippy and rustfmt

**What they do.** Clippy is Rust's linter, with hundreds of checks for
mistakes and unclear code; rustfmt is its formatter. They play the roles
ESLint and Prettier play for TypeScript. Both ship with Rust.

**In Worldly.** CI runs `cargo fmt --check` and `cargo clippy` (with Clippy's
stricter "pedantic" checks on) and fails on any warning.

## Learning more

- Svelte's interactive tutorial: <https://svelte.dev/tutorial>
- The TypeScript handbook: <https://www.typescriptlang.org/docs/handbook/>
- Vite's guide: <https://vite.dev/guide/>
- Tauri's documentation: <https://tauri.app/start/>
- The Rust book: <https://doc.rust-lang.org/book/>

## The world editor

`npm run editor` opens `editor.html` on the development server: every asset of the game in one room,
the template world to finish by hand in the other. It saves only the files listed in
`src/ui/editor/files.ts`, through `scripts/editorSaves.mjs`. No build contains it. See
[editor](design/editor.md).
