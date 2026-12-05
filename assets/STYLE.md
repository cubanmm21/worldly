# Worldly style guide

How Worldly looks. Every image and screen follows this guide, so the game
reads as one illustrated book. Prompt conventions for generated art are in
[PROMPTS.md](PROMPTS.md). Decisions were agreed with the owner on 2026-12-05
(roadmap task M0-07); change them only with the owner.

## The idea in one line

An old, well-used adventure book, illustrated in ink and watercolour, whose
pages grow greyer and colder as the realm falls apart.

## Illustration style (portraits and scenes)

**Ink and watercolour book illustration.**

Do:

- Confident ink linework, drawn with a pen or brush, of varying weight; it
  defines the forms.
- Loose, transparent watercolour washes that do not always stay inside the
  lines.
- Visible paper texture (cold-press watercolour paper), and soft vignetted
  edges that fade into the page.
- Limited colour: three or four colours from the current palette stage
  (below), plus ink.
- Natural, slightly weathered people: lived-in clothes, uneven faces, real
  proportions.
- Simple compositions that read at small sizes, with one clear subject.

Don't:

- Photorealism, 3D renders, glossy digital painting, or anime styles.
- Saturated or neon colours, lens flares, glowing effects.
- Text, lettering, signatures, borders, or frames inside the image (the
  interface supplies frames).
- Busy backgrounds that compete with the subject.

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
- **Avoid:** elves, dwarves, and other fantasy peoples; dragons and other
  monsters unless the design calls for them; modern objects.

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

## Interface: an open book on a dark desk

- The game sits on a dark desk (`#1E1712`). The story is set on a parchment
  page, framed by a leather or dark wood surround.
- **Body text:** ink colour on parchment, a serif book typeface, generous
  line height (about 1.6), and a comfortable line length (about 60 to 70
  characters).
- **Choices** look like entries in the book: a plain list, not glossy
  buttons. They underline or take the rust colour on hover and focus, and are
  always reachable by keyboard.
- **Ornaments** (dividers, corner flourishes, initials) are simple SVG,
  following the rules below.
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
