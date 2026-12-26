# The world editor

A development tool for the owner (roadmap M3-10): see every asset of the game, mark what needs
rework, and finish handcrafted places by hand. Start it with `npm run editor`. It is a page of
the development server, `editor.html`; no build or release contains it.

## What was chosen, and why

| Question | Chosen | Not chosen |
|---|---|---|
| Where it lives | A page of its own that uses the game's own models, light, and data | A mode in the game (its code would ship, and could change saves); an outside program such as Blender or Unity (it would not show the game's look, and would need an exporter) |
| Which world | **One template world**, always from the same seed (`TEMPLATE_SEED` in `core/handwork.ts`): plains and hills around Ashfield, no sea near, nothing else within 500 m. The owner's wish, 2026-12-26 | Any world by seed |
| What an edit is | A line in a **layer of its own** (`src/content/data/handwork.json`), applied over the layout when the game loads | Changing `layouts.json`: improving the layout would then undo the owner's work, or the other way round |
| What a place is measured from | The middle of its settlement, with the main road in as south. So an edit made in the template world is in **every** campaign at once | World coordinates, which mean something else in every seed |
| How it saves | The development server writes listed files only, checked against their schemas (`scripts/editorSaves.mjs`) | Downloads to be put in place by hand |

## The layer

`core/handwork.ts` describes it: `moved`, `removed`, new `buildings`, `fields`, `things`,
`plants`, and `cleared` ground. What has no ID is known by the place the layout gives it. If the
layout changes so that something named is gone, a test says so, and whoever changed the layout
sorts it out. How a thing looks (`variety`) hangs on its own name, so a change at one house never
changes another.

**Who does what:** the assistant builds the first full version of a place in `layouts.json`. The
owner finishes it in the editor. The assistant reads the layer, learns from it, and never edits
or drops it without asking.

## The rooms

- **Assets.** Every asset in one list that comes from the game's own data, so nothing is added by
  hand: people, gear, creatures, buildings, things, plants, movements, sounds, icons. Turn it,
  zoom, change the hour. Mark it *good* or *needs rework*, with a note. Marks are kept in
  `src/ui/editor/marks.json`; the assistant works through those that need rework.
- **World.** The template world with a free camera. Pick, move, turn, copy, delete; put down new
  things from a list; undo and redo; save.

Later, with the places that need them: roads and streets, the shape of the ground, people and
what they do, whole regions (M1-16), and places of interest (M1-17).
