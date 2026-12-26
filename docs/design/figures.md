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

### Carried, drawn, and at rest

The owner's direction, 2026-12-26: weapons are sheathed and shields stowed when
not in use, stances have character, and nobody just stands there holding a
weapon. The work is roadmap M1-15; the holders themselves are made in M1-14.

**Where things go when put away.** Each held piece says in its data where it
rests, and brings its own holder, which stays visible when it is empty.

| Carried | At rest | Holder |
|---|---|---|
| Sword, sabre | Left hip, hilt forward | Scabbard on the belt |
| Second blade, dagger | Right hip, or small of the back | Sheath |
| Great sword, long axe | Slanted across the back | [The back harness](#the-back-harness) |
| Axe, mace, hammer | Hip | Belt loop or ring |
| Bow | Across the back, by the quiver | Strap |
| Shield | On the back, over the cloak | Its own strap |
| Spear, staff, halberd | Stays in the hand as a walking stick, or is leaned on | None |
| Tools, torch, book | Belt or pack | Loop, satchel |

- **Peaceful by default.** In towns, on the road, and in talk, weapons are away.
  They come out for a fight, when danger is near, or when the player says so.
  People notice a drawn blade in a village.
- **Nothing floats and nothing pops** (the owner's rule). Whatever is put away
  visibly hangs from something, and that from the body or the armour. A weapon is
  drawn along the path it could really take: the hand closes on the grip, the
  blade leaves its holder the way the holder is made to let it out, and only then
  does it swing free. It never passes through the body, the head, or a cloak.
- Drawing flows into the fight: it can be done while walking or turning, and ends
  in the class's guard. Putting away is slower, and a glance goes with it.
- Two things never rest in one place. What is worn decides: a pack moves the
  shield to the arm, and a cloak lies beneath a shield and over a scabbard.
- Things at rest swing and settle by the same springs as other gear
  ([performance](performance.md)), and clear the legs when walking and sitting.

- Settings can **hide** what is stowed, the harness, the helmet, or the cloak.
  Showing everything is the default.

#### The back harness

The owner's idea (2026-12-26): a leather harness with a **U-shaped socket** that
a great sword slots down into, and is pulled up out of, over the head.

- **How it holds.** The socket sits behind the shoulder, leather over an iron
  core, and the crossguard rests on its two arms. Lower down, a short open loop
  keeps the blade from swinging.
- **How it lets go.** An arm is shorter than such a blade, so it could never be
  pulled out of a full scabbard on the back. The U is therefore open to the
  outside: the sword is lifted a hand's breadth, until the guard clears the arms,
  and then the blade swings out through the opening and over the shoulder. The
  second hand joins as it comes down into the guard.
- **How it is worn** depends on what is beneath:

| Over | Straps |
|---|---|
| Cloth, leather, gambeson, mail | Three: one round the waist, one up over the shoulder, one below it under the armpit, meeting at a plate behind the shoulder |
| Plate | A **Y** of short straps from the socket to studs on the edges of the back plate. Nothing crosses the breastplate |
| A cloak | To be tried: the harness over the cloak, or the cloak thrown to the other shoulder |

- Long axes use the same harness, with a ring for the socket.
- It is a piece like any other, shaped by the wearer's measurements and the
  layers beneath. Exact shapes are settled with the owner by looking at them.

#### Ways of drawing

How a weapon is drawn is a **named way in its data**, separate from the weapon's
shape. Each kind has a usual one, and any single item may name another, so a
special weapon can be known by how it comes out (the owner's idea, 2026-12-26;
for later items, not needed for the first ones).

- **Yank and catch:** the blade is pulled halfway, let go with a tug, and caught
  again farther down to finish the draw. This also lets a long blade leave a
  closed scabbard, which one pull of the arm could not do. Catching it by the
  blade needs a glove or an unsharpened stretch above the guard.
- Others to consider: a draw that is already a cut, the scabbard pulled away from
  the blade, a slow draw meant to be seen, two blades at once.
- A way of drawing is only movement. If one should ever matter in a fight, that
  is a rule for M3 and belongs in the item's data.

**Stances** depend on three things, each a small change laid over the one before:

1. **What is held or worn:** hand on the pommel, thumbs in the belt, arms
   crossed, leaning on a staff, shield resting against the leg.
2. **Who it is:** each class has a bearing. A fighter stands square; a ranger
   is loose, with the weight on one leg; a scholar holds a book; a samurai
   rests a hand on the hilt. In a fight, each has its own guard.
3. **How they feel:** tired, hurt, cold, wary, at ease. It follows the state of
   the body once needs and injuries exist (M2, M3).

**Small life.** After some seconds of standing, one of a set of short movements
plays, never the same twice running: looks round, rolls a shoulder, shifts the
weight, tightens a strap, checks an edge, warms the hands, brushes off dust,
stretches. Which ones depends on the class, the gear, the weather, and the hour.

- **They look at things that matter:** whoever speaks, a passer-by, a dog, a
  sound, the way ahead, the weapon someone has drawn. Eyes go first, then the
  head, then the shoulders.
- **Eyes live** (the owner's request). They dart to something, rest, and dart
  on; they drift when somebody is lost in thought, meet the eyes of whoever they
  talk to and look away now and then, and lead every turn of the head. Lids
  follow the gaze, narrow in sun and wind, and widen in alarm.
  - Today iris and pupil are painted into the face and cannot move. They become
    pixels of their own that slide within the white, in whole pixels, so the look
    stays the same.
  - Only seen up close, so only done for those who are near.
- Any of it gives way at once when the player moves. Control never waits for
  an animation.
- Townsfolk share the same set, with their trades' own. People far off play
  only the simplest, by the usual limits on distance.

## Faces and bodies

- **Skull and face are one shape** (`skull.ts`) with real relief: brow, sockets,
  nose, cheeks, lips, jaw. Hair, hats, beards, and face paint all ask it where
  the skin is, so they fit every face.
- **Eyes, brows, lips, age, and stubble are painted** over it (`facePaint.ts`).
- Hands have four fingers and a thumb. Skin hidden by clothes, hair, or hats is
  left out of the model.
- Two open mouths wait inside the head, as shut eyelids do; `figure.mouth` shows them.
- `gallery.html?show=figure&folk=1&beard=goatee` tries a beard on somebody, and
  `&mouth=0,0.5,1` shows every mouth side by side.
- Known to be weak: very dark skin loses its features in shade; the cap of the
  upper arm shows at the shoulder; bare toes; tunic corners show through some
  cloaks when sitting.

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

### What nobody can see

The owner asked on 2026-12-26 that nothing be drawn which armour covers completely.
Three common ways were compared: a list for each garment of which others it hides
(must be kept by hand, and goes wrong with every new piece), pixels made see-through
(still costs the shapes), and leaving out the faces. We leave out the faces, by one
rule in `sculpt.ts` that every piece uses:

- A close layer says what it lies `around` (trunk, neck, an arm, a leg) and how far it
  stands off the skin. A closed layer over it calls `cover` with the heights it closes.
- Faces wholly beneath it are left out. The last 2 cm inside an opening stay, because
  one can look into a sleeve or a collar a little.
- **What has no faces left is not painted either**, and what shows in part is painted
  only there. This happens by itself, for people and dogs alike.
- Things that stand on a layer, such as straps, pouches, and badges, are never hidden
  by this, and open layers hide nothing.

### Hands and arms

- A weapon says how thick its handle is, and a glove how thick it is. Fingers and thumb
  close around exactly that (`grasp.ts`).
- With a weapon in both hands, the second palm is locked onto the handle, wherever the
  first one takes it (`solve.ts`).
- Arms know how far the clothes reach (`room`) and are pushed forward until hands and
  forearms are clear of them. So a pose is written once, for a bare body.
- `npm run clipping` prints how deep arms and weapons are in the body, for every pose
  on seven builds. A test keeps the hands within limits.
- Hit reactions and other movements that give fights their flavour come with combat
  (M3), when it is clear what they must show.

## Detail

Customization is a major part of the game (the owner's word, 2026-12-26): what a
class, a background, and a player's choices put on a figure must be a pleasure
to look at. The look is [both worlds](../../assets/STYLE.md#both-worlds-playstation-1-charm-modern-detail).
The work is roadmap M1-14.

## How dogs move

The owner's word (2026-12-26): limbs use inverse kinematics, and dogs must
not move "super stiff where the legs just rotate around". The same holds for
every animal and person. Dogs come first, in M1-15.

What was there already is kept: legs that bend to reach a paw
(`animal/dogRig.ts`, `bend`). What made them stiff was everything around it:
paws that moved with the body instead of standing on the ground, one rigid
trunk, and one curve for every step.

| Part | How it works | From |
|---|---|---|
| **Paws** | A paw that is down stays on its spot in the world, at the height of the ground there, until it is lifted. A swinging paw heads for where the body will be when it lands. `animal/dogGait.ts` | Foot planting, as usual in games |
| **Gaits** | By speed and size. Walk: four beats, hind then front on the same side. Trot: diagonal pairs. Gallop: hind pair, then front pair, with a moment in the air | Studies of walking dogs |
| **Standing** | A dog that stops or turns on the spot puts its paws right in diagonal pairs, the one farthest out of place first | |
| **Back** | Chest and hips are bones of their own. Walking bends the back from side to side, front first; galloping folds and stretches it | The same studies: a travelling wave from front to back |
| **Shoulders** | The shoulder blades slide: up while the leg carries, forward as it reaches | |
| **Swing** | The wrist folds back and the paw flicks as it leaves; the toes meet the ground first | |
| **Speed** | Dogs gather speed and slow down, and lean into turns | |
| **Follow-through** | Ears and tail are springs that lag behind. The head stays steadier than the body | |

Not chosen: recorded animation (none fits three different builds, and it
slides on slopes), and full physics (costly, and hard to keep pretty).

Checks: tests that a planted paw never moves and that no paw jumps, through
starting, turning, changing gait, and stopping; then pictures of each gait
frame by frame, on flat ground and on a slope.
