# Worldly

A choice-driven 3D RPG set in one seamless, procedurally generated open world.
Create a character, walk across continents, countries, cities, towns, and
villages, recruit from an endless pool of generated adventurers with their own
stories, and survive a nation sliding into rebellion. Combat is turn-based and takes place in the world, where cover, height, and
everything around you matter.
Food, water, sleep, mood, and relationships all matter. Death is permanent.

> **Status:** pre-alpha. Version 0.1.0 is a first playable shell: a title
> screen, a new game, and one short scene. See the [roadmap](docs/ROADMAP.md).

## Playing

Download the installer for your system from the latest
[release](https://github.com/cubanmm21/worldly/releases/latest), or
[play in your browser](https://cubanmm21.github.io/worldly/). Worldly runs
fully offline once installed; no account or store is required.

| System | File |
|---|---|
| Windows 10 or 11 | `Worldly_<version>_x64-setup.exe` |
| macOS (Intel or Apple Silicon) | `Worldly_<version>_universal.dmg` |
| Linux | `Worldly_<version>_amd64.AppImage` |

The installers are not signed yet, so your system will warn before opening
them:

- **Windows:** "Windows protected your PC". Choose **More info**, then
  **Run anyway**.
- **macOS:** "Worldly cannot be opened" or "Apple could not verify". Open the
  `.dmg`, drag Worldly to Applications, and try to open it once. Then go to
  **System Settings → Privacy & Security** and choose **Open Anyway**.
- **Linux:** make the file runnable (`chmod +x Worldly_*.AppImage`), then
  open it.

Each file has a `.sha256` file next to it, to check the download (for
example `sha256sum -c Worldly_0.1.0_amd64.AppImage.sha256`).

In the browser version, characters are saved in that browser only.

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
| `npm run build:pages` | Build the browser version for GitHub Pages (served from `/worldly/`) |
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
| [docs/releasing.md](docs/releasing.md) | How to publish a release |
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
| `fight.attack` | A sword held out, point up. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.shoot` | A drawn bow with an arrow on the string. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.off-hand` | A dagger held point down. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.shove` | A broad arrow that knocks someone off their feet. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.whirl` | A sword with a ring of motion around it. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.charge` | A shield driven forward, with lines of speed behind it. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.hold-the-line` | A planted spear beside a tall shield. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.run` | A boot with lines of speed behind it. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.jump` | An arrow that leaps over a rock. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.guard` | A shield with a boss. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.switch` | Two arrows that change places. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.drink` | A corked bottle, half full. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.steady` | A roll of linen bandage with its end hanging. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.give` | A bottle in an open hand. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.drag` | Someone lying down, pulled along by an arrow. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.use` | A hand that takes hold of a tied sack. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.flee` | An open door, and an arrow out of it. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.yield` | A white flag on a staff. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.more` | Three lozenges in a row. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.targets` | A ring with a cross, for choosing a target. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.careful-aim` | An eye above an arrow. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.slip-away` | A leaf on the wind. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.pinning-shot` | An arrow through a boot into the ground. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.weak-spot` | A cuirass with a mark on its gap. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.dress-wounds` | A finger wound in a bandage, with a drop of blood. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.flash-powder` | A jagged burst of light. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.rime` | A crystal of frost. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.kick-dirt` | A boot that throws up clods of earth. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.trip` | A staff sweeps a leg away. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `fight.second-wind` | Three curls of breath. For the controls of a fight. | Claude (Anthropic): SVG code written by the AI assistant |
| `map.serpent` | A sea serpent rising from the waves in three coils, for the edges of the world map. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `map.kraken` | A kraken with eight curling arms, for the edges of the world map. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `map.leviathan` | A tusked whale that spouts, for the edges of the world map. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `map.boarfish` | A fish with the head of a boar, for the edges of the world map. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `map.wyrm` | A coiled land dragon on a rock, for unknown land on the world map. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `map.turtle` | A turtle that carries a wooded island, for the edges of the world map. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `map.ship` | A three-masted ship under sail, for the seas of the world map. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `map.compass` | A sixteen-pointed compass rose, for the corner of the world map. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `map.signs` | A sheet of map signs, eight across: mountains, hills, conifers, broadleaved trees, reeds, grass, waves, a village, a town, a city, and an anchor. | Claude (Anthropic): sculpted and engraved by code written by the AI assistant (src/ui/stage/chart/studio/) |
| `reference.longsword` | The quality bar for gear, for whoever makes more of it; not shown in the game. In each pair, the first longsword on the left and the one the owner approved on the right. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/swords.py) |
| `model.longsword` | A longsword with a fullered blade, a brass guard with turned rings, a grip wound in leather cord, and a wheel pommel. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/swords.py) |
| `model.plate` | The plates of a knight's suit, laid flat: breast, plackart, back, hoops, tassets, collar, shoulders, arms, gauntlets, legs, and shoes, with flutes, gilt borders, rivets, and buckled straps. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/plate.py) |
| `model.greathelm` | A great helm of riveted steel plates that lap over each other, with holes for breath and a gilt cross that frames the slits for the eyes. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/greathelm.py) |
| `model.heater` | A curved heater shield with raised, painted arms on a patterned field, a studded iron rim, a quilted pad, and a hand strap. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/heater.py) |
| `model.armingsword` | A one-handed sword with a fullered, tapering blade, a brass guard, a grip wound in leather cord, and a wheel pommel. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/swords.py) |
| `model.mace` | A mace with seven pierced steel flanges, a wooden haft held by riveted straps, a leather grip, and brass fittings. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/mace.py) |
| `model.kettlehelm` | A wide-brimmed kettle helm with a comb, a riveted band, and a rolled edge. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/kettlehelm.py) |
| `model.dagger` | A dagger with a fullered blade, a brass guard, a grip wound in leather cord, and a wheel pommel. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/swords.py) |
| `model.rapier` | A rapier with a narrow blade, a swept hilt of rings and bars with a knuckle guard, and a grip wound in wire. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/rapier.py) |
| `model.buckler` | A small round shield of beaten steel with a riveted boss, a gilt band, flutes, and a leather-wound bar behind. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/buckler.py) |
| `model.bow` | One limb of a wooden recurve bow with cord bindings and a tip of horn, and its leather grip. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/bow.py) |
| `model.staff` | A gnarled wooden staff with a curled head of twisted roots, metal fittings, and a leather grip. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/staff.py) |
| `model.spear` | A spear with a leaf blade and midrib on a riveted socket, a tassel of ribbons, a leather-bound haft, and an iron butt. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/spear.py) |
| `model.torch` | An unlit torch: rags tied with cord and charred at the top, an iron collar, and a rough branch. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/torch.py) |
| `model.samurai` | A samurai's armour laid flat: cuirass of laced plates with a crest, skirt panels, shoulder guards, straps, and a tied sash. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/samurai.py) |
| `model.kabuto` | A samurai's helmet: a ridged and riveted bowl, a brim, a laced neck guard with turned-back wings, and gilt horns with a crest. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/kabuto.py) |
| `model.katana` | A curved, single-edged sword with a temper line, a brass collar, a pierced round guard, and a grip wrapped in diamonds over ray skin. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/katana.py) |
| `model.sandals` | Straw sandals tied with rope over split-toed socks. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/sandals.py) |
| `model.leather` | The hard parts of leather gear: a buckle with its tongue, a turned stud, splinted shin guards, and beaten knee caps. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/leather.py) |
| `model.norsehelm` | A northern helm: an iron bowl under ridged brass bands, a browband with an engraved twist, a knob, and a guard of nasal, brows, and bows around the eyes. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/norsehelm.py) |
| `model.roundshield` | A round shield of planks painted in a whirl of two colours, chipped and cut, with an iron boss and clamped rim, laths behind, and a bound grip. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/roundshield.py) |
| `model.axe` | A bearded axe with a brass knot let into its cheeks, riveted langets, a wedged ash haft, a grip bound in crossed leather, and a brass butt. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/axe.py) |
| `model.scale` | Parts of a coat of scales, laid flat: bands of overlapping, riveted scales, a shoulder cap with a leather yoke, stitched binding, and a toggle. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/rows.py) |
| `model.lamellar` | Parts of a lamellar armour, laid flat: bands of small laced plates, a bound shoulder guard, stitched binding, and a polished disc for the chest. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/rows.py) |
| `model.sabre` | A curved riding sabre with a fuller, a broader last third, a cross guard with drooping, beaded ends, and an angled grip with a cap and a ring. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/sabre.py) |
| `model.turban` | A turban of four rolls of pleated linen with a woven stripe, wound over a ribbed cap, with a jewel in a beaded setting. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/turban.py) |
| `model.furhat` | The crown of a pointed felt hat: six panels with piped seams and embroidered clouds, and a turned brass knob. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/furhat.py) |
| `model.halfplate` | An army officer's half-plate: a breastplate in three makes (plain, chased with a gold crest, and dented from service), a back, hoops and layered plates over the hips, a high collar, a shoulder in many layers, a forearm, a belt with a round buckle, a brooch in the shape of the sun, and a pin of rank. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/halfplate.py) |
| `model.regalia` | What soldiers carry besides armour: a commander's baton of dark wood with gold ends, a close helm with a visor, a plain sword in its scabbard, and a dress sword with a gilt bow, shell, and crowned pommel. | Claude (Anthropic): modelled in Blender by a script written by the AI assistant (tools/blender/regalia.py) |
<!-- ART-DISCLOSURE:END -->

## License

All rights reserved. You may download and play Worldly for personal,
non-commercial use. See [LICENSE](LICENSE) for the full terms.
