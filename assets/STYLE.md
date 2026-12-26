# Worldly style guide

How Worldly looks. Every image, model, and screen follows this guide. Prompt
conventions for generated art are in [PROMPTS.md](PROMPTS.md). The owner set
the direction on 2026-12-25 and sharpened it on 2026-12-26 ("both worlds",
below); change it only with the owner.

## The idea in one line

A hand-built diorama at golden hour, peopled by painted miniatures, that turns
into an old painted map as the camera rises, and grows greyer and colder as
the realm falls apart.

## The 3D world: a diorama with HD-2D light

- **Depth.** A low, tilted camera with a narrow lens. Near and far ground fall
  softly out of focus, like a photographed model.
- **Light does the work.** Low sun, long soft shadows, warm highlights and
  cool shade, haze in the distance. At night, moonlight, and warm windows and
  lamps that glow.
- **Pixels on real shapes.** Textures are pixel art, about 16 to 24 pixels per
  metre, always sharp, never smoothed. Buildings, trees, and cliffs are true
  3D shapes wearing them.
- **People are painted miniatures:** 3D figures about five heads tall, with
  readable silhouettes and pixel-art textures. What they wear and carry shows
  on them. See [figures](../docs/design/figures.md).
- **Nothing on a grid.** Roads curve, houses sit at angles, trees cluster, and
  the ground is never flat or evenly tiled.
- **Always moving.** Grass and leaves sway, water glints, smoke rises, dust
  and fireflies drift. The camera eases; it never snaps.
- **The map is the world.** Rising up, clouds close and part again over a flat
  parchment map in ink and wash: inked coasts, and bare parchment where the
  player has not been. See [the world map](#the-world-map-an-engraved-chart).

Don't: photorealism, smooth plastic low-poly, neon, visible tiles, hard cuts
between views, or cluttered screens.

Textures and models made by code in `src/ui/stage/` come from the AI
assistant and are covered by the code assistance line in the README. Image
files are listed in the manifest as always.

## Both worlds: PlayStation 1 charm, modern detail

The owner's direction, 2026-12-26: keep the look of the first PlayStation,
which they love, and give it fine textures, real layers, and true 3D detail on
everything: armour, weapons, clothes, accessories, buildings, objects. If the
two ever clash, detail may go beyond what that console could do.

| Keep from then | Take from now |
|---|---|
| Sharp, visible pixels, never smoothed | Many more of them: the closer a thing can be seen, the finer |
| Clear, chunky shapes and strong silhouettes | Edges, straps, rims, rivets, and folds that are really there, not painted on |
| Few, strong colours per material | Light that answers the material: steel glints, leather has a dull shine, wool has none |
| Painted shading | Relief in the texture, so that stitches, links, and dents catch the moving light |

- **If it sticks out more than about a centimetre, model it. If less, give it
  relief. Only colour is merely painted.**
- **Faking it is welcome** (the owner's word). Small things such as buckles,
  pins, belt holes, and stitches may be tricks of light instead of polygons, as
  long as they hold up at the nearest view and keep the same sharp pixels.
- **Layers are visible as layers:** an edge, a thickness, and a shadow between
  each and the one beneath.
- **Every piece has something to find up close:** a maker's stamp, a repair, a
  worn grip, a knot. Things look used by somebody.
- **Materials are told apart at a glance**, without colour: steel, iron, brass,
  leather, wool, linen, silk, fur, wood, bone.
- Finer by distance: this detail is for the hero, companions, and whoever is
  near. The crowd and the far side of the street stay cheap.
- Not: wobbling corners, swimming textures, or low resolution for its own sake.

### The bar: the longsword

![Two pairs of longswords. The right one of each is the bar.](reference/longsword.webp)

The sword on the right of each pair is, in the owner's words, "the perfect mix
of polygons and detail but the PS1 look" (2026-12-26). **All gear is held to
it**, whether made in Blender or in code. Put new work next to it and compare:

- **Few triangles, plain outline.** About 670 for a whole sword. The outline is
  simple but shaped: it swells, narrows, and ends in something.
- **Fine, sharp pixels.** About 450 to the metre along the sword, never
  smoothed, in five or six tones a material.
- **The small things are in the relief:** the cord's windings, the rings, the
  cut lozenge and star, the nicks. They catch the light as it moves.
- **Dark in every hollow, bright on every worn edge.** That is what makes it
  read from afar.
- **One calm place.** The blade is quiet, so that the hilt can be rich.

It is made by `tools/blender/longsword.py`. How such pieces reach the game:
[the gear plan](../docs/plans/m1-14.md#blender).

## Painted art (portraits and scenes)

**Ink and watercolour.** Confident ink lines of varying weight, loose
transparent washes, visible paper, three or four palette colours, and
natural, weathered people. No photorealism, glossy digital painting, anime, or
text inside images.

## The world map: an engraved chart

An old printed chart, coloured by hand, in the manner of Ortelius and the Carta
Marina.

- **Engraved, not sketched.** Beasts, the ship, the compass, and the signs look
  cut in copper: hatching follows the form, lines swell in the shade, thin out
  in the light, and cross where it is darkest. No outlines filled with flat
  colour.
- **Ink only, on a transparent ground.** The parchment shows through. Colour
  comes from the map itself, as thin washes over explored land; the sea leans
  toward the colour of paper.
- **Few and large.** One big beast with room around it, never clutter. They
  live where nothing is known, and fade as the land becomes known.
- **Flat.** Seen from straight above, north up. No 3D table, no tilt.
- **Names** are page text, never part of an image. Places only heard of are in
  italics, without a sign.

Away from the hero, explored land in 3D is bare and grey, and what lies
unexplored beyond it is dark.

## Setting

**Late medieval, low magic** (roughly the 14th and 15th centuries in feel,
not a historical period).

- **People and clothing:** wool and linen in earthy dyes, hoods, cloaks,
  tunics, gowns, leather belts and boots. Wealth shows as fur trim, brighter
  dyes, and silver.
- **Arms and armour:** spears, swords, axes, bows, crossbows; mail, padded
  gambesons, helmets, partial plate. **Avoid** full gothic plate, firearms,
  and anything Renaissance or later.
- **Places:** stone castles and walls, timber-framed towns, thatched
  villages, roadside shrines, monasteries, mills, mud roads, forests.
- **Magic** is rare and feared. When it appears it is subtle: a faint
  unnatural light, frost, smoke, a wrong colour. Never fireballs or glowing
  runes. Resurrection is treated like necromancy and is shown as unsettling.
- **Peoples** are all humanoid and grounded: humans, the Elfin, and races of our
  own, listed in [characters](../docs/design/characters.md#races). Never exact
  copies of traditional fantasy races.
- **Avoid:** dragons and other
  monsters unless the design calls for them (the beasts on the world map are
  mapmakers' tales); modern objects.

## Palette and order stages

The realm moves through four **order stages** as civil order decays (main
story, M7). The palette shifts with them: warm and earthy at first, then
greyer, colder, and darker. The interface can use the same stages.

| Colour | Stable | Strained | Fractured | Collapsed |
|---|---|---|---|---|
| Parchment (page, light) | `#E8D5A8` | `#DCCB9F` | `#CFC3A2` | `#BDB7A6` |
| Ochre (warm accent) | `#C08A3E` | `#A8823F` | `#8E7A52` | `#77705E` |
| Moss (greens) | `#6B7A3A` | `#5F6B40` | `#56604A` | `#4C5249` |
| Rust (reds, danger) | `#9A4A2A` | `#8A4B32` | `#7A4E3E` | `#6A4E46` |
| Sky wash (blues, shade) | `#8FA6B2` | `#8496A0` | `#7A868C` | `#6E7377` |

Constant across stages:

| Colour | Hex | Use |
|---|---|---|
| Ink | `#2B2118` | Lines, body text |
| Desk | `#1E1712` | Background around the book |
| Leather | `#3A2A1E` | Covers, panels, frames |
| Page edge | `#CDB98C` | Page borders, dividers |

Light and weather words for each stage, used in prompts:

| Stage | Light and weather |
|---|---|
| Stable | Warm late-afternoon light, clear air |
| Strained | Overcast, flat light |
| Fractured | Cold grey light, haze or smoke |
| Collapsed | Dim, ash-grey, rain or ash |

## Interface: quiet, over the world

- The world fills the screen. Interface sits lightly over it and only when it
  is needed.
- **Panels** (dialogue, character sheet, menus) are parchment with an ink
  rule and a leather edge, dark text, and generous spacing.
- **Dialogue** sits along the bottom, with the speaker's name on a small tab.
  The world stays visible and the camera leans in.
- **Choices** are a plain list. They take the rust colour on hover and focus,
  and are always reachable by keyboard.
- **Ornaments** (dividers, corners) are simple SVG, following the rules below.
- **Typeface:** for now the system's serif book fonts
  (`Georgia, 'Iowan Old Style', 'Palatino Linotype', serif`). No font files
  are bundled yet; an open-licence book typeface is a release-polish (M8)
  decision.
- **Accessibility:** text contrast at least 4.5:1 (ink on parchment is well
  above). Never show information by colour alone.

## SVG art drawn by the assistant

Simple art (icons, tiles, ornaments, emblems) is hand-written SVG. It is
listed in the manifest with `source: "ai"` (see [PROMPTS.md](PROMPTS.md)).

- Colours only from the palette above, written as hex values. Ink for lines.
- Strokes: rounded caps and joins. Line weights should look like a pen
  stroke: on a 1024-unit icon, about 24 to 40 units; on a 100-unit ornament,
  about 2 to 4.
- Must read clearly at the smallest size it is shown (32 × 32 for icons).
- Self-contained: no scripts, no external references, no embedded fonts, and
  no text (write words in the interface, not in images).
- Small: under 10 KB. A comment at the top names the asset ID.
