# Figures: 3D characters and what they wear

How people look in the world. Decided with the owner on 2026-12-25: characters
are 3D, so that armour, weapons, and jewellery show on the body as they are
equipped. Rules for characters are in [characters](characters.md).

## The idea

People are **painted miniatures** walking in a diorama: stylised bodies about
five heads tall, with clear silhouettes, slightly large hands and heads, and
textures in the same pixel art as the world.

## Skeleton and sockets

Every figure shares one skeleton, so any piece fits anyone and every animation
works for everyone. Pieces attach to named **sockets**:

| Slot | Shows on | Seen from |
|---|---|---|
| Head | Helmets, hoods, hats | World |
| Body | Clothes, gambeson, mail, plate; reshapes torso, arms, and hips | World |
| Legs and feet | Hose, boots, greaves | World |
| Hands | Gloves, gauntlets | World |
| Back | Cloaks, quivers, packs, sheathed weapons | World |
| Main hand, off hand | Weapons, shields, torches, tools | World |
| Belt (three hooks) | Charms, pouches, a knife | World, clearly up close |
| Neck | Amulets, torcs | Close up |
| Fingers (two) | Rings | Close-ups: character screen and dialogue |

The character screen and dialogue bring the camera close, so jewellery is worth
wearing for its looks as well as its use.

## Data, not code

- A character has an **appearance** (build, skin, hair, face, colours), made
  at creation and saved.
- An item that can be worn has a **look**: the name of a piece and its
  colours. The same mail piece in different colours is many items.
- Core knows only these names. `src/ui/stage/figure/` turns them into shapes,
  one small file per kind of piece. Replacing a piece built in code with a
  modelled one (glTF) later changes that file and nothing else.

## Animation

Poses are keyframes on the shared skeleton, blended smoothly: stand, walk, run,
use, talk, sit, sleep, and in M3 ready, strike, shoot, cast, guard, hurt,
downed. Cloaks, hair, and belt charms swing with movement.

## Bodies and layered armour

The owner's direction, 2026-12-26.

- **Every piece is shaped from the wearer's own measurements** (`measure`),
  never from a fixed size, so it fits any race, build, and form by itself.
  Feminine bodies have a clear bust, waist, hips, and thighs. Cloth follows
  the bust; thick layers and armour bridge it in one curve (`bustAt`).
- **Outfits are worn in layers**, from the skin outward (`OUTFIT_LAYERS`):

| Slot | Pieces |
|---|---|
| `body` | Tunic, dress, robe, kimono, deel, doublet, long coat, under-suit |
| `padding` | Gambeson, leather jerkin, mail (so plate can go over it) |
| `armour` | Scale, plate, lamellar, samurai armour |
| `straps` | Harness, baldric |
| `over` | Surcoat, over-robe. Cloaks go on the back |

- **A piece makes only itself**, and gives its sizes as if on bare skin. It is
  handed a body *already wearing* the layers beneath (`wearing`), so any
  layers can be combined without special cases. A layer with another closed
  over it is pressed flatter and hides its belt. Skirts are never narrower
  than those beneath them.
- To check a fit: `gallery.html?show=fit&wear=samurai,robe` shows clothes on
  seven bodies, from the smallest to the tallest.
