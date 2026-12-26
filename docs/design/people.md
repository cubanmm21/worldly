# People in the world

Who fills the towns and roads, and who among them is handcrafted.

## The four friends

**Without exception**, every world has these four people in the first village
(the owner's requirement, 2026-12-26): **Miguel, Angelle, Christian, and
Jake**. They are based on the owner and people very close to them. They are a
gift, not a joke: treat them warmly.

- They are in `src/content/data/residents.json`, with their dialogue in
  `src/content/scenes/resident-<name>.json`. A test fails if any is missing
  from any world, or cannot be reached and talked to.
- **Miguel and Angelle** are always married and live together. **Miguel**
  backs local adventurers and anyone who wants to start that life and learn
  about it. **Angelle** is the "adventurers' mother": she helps prepare
  everyone who goes into that life, and is kind to all except those who are
  cruel, intolerant, or rude. By day Miguel is at the notice board and she is
  at their house.
- **Jake** is a retired adventurer, once a Scholar, who fell into the
  scientific arts. He keeps the **alchemy shop**, with very basic magitech.
- **Christian** is a retired adventurer and the local **smith**, for weapons
  and armour.
- In the evening all four are at the inn, which is where the opening leads the
  hero. At night they are at home in bed.
- **Nobody is ever forced to deal with them.** The first village always also
  has a general store and a healer, which between them sell what a new
  adventurer needs. A test holds this for every world.
- They never die, turn on the hero, or become victims of the story without the
  owner's word.
- **First names only.** The repository is public.
- **Looks** come from the owner (2026-12-26), who shared private photos of
  three of them in costume. The photos stay out of the repository; what
  matters in them is under "Their looks". Show the owner each one before
  calling it final.
- The text avoids pronouns for Miguel and Christian, which the owner has not
  said.

### Their looks

| Who | Head and face | Body and clothes |
|---|---|---|
| **Miguel** | An elf's long pointed ears with small gold rings on one. Bald. Full, neat, dark brown beard and moustache; strong dark brows, brown eyes, a warm open smile. Light olive skin. Dark rectangular glasses, thin below | Tall and lean. Pale grey shirt with a laced neck, dark trousers and shoes, a long dark brown hooded robe worn open, a string of dark wooden beads |
| **Angelle** | A cat's upright black ears, hung with fine gold chain: a crescent moon at the brow, stars at the sides. Very long, straight, near-black hair past the waist. Fair skin, round soft face, grey-green eyes, rose lips. Large round-cornered glasses, clear taupe above and tortoiseshell below | Shorter, soft and curvy. Black dress with small ruffled sleeves and a layered ruffled skirt, shorter in front; layers of fine gold necklaces; a tooled brown leather belt bag; brown laced boots |
| **Christian** | Large ridged brown horns that curl back and down like a ram's. Medium brown hair to the ears, parted and swept to the sides. Thin moustache with short stubble along the jaw; straight brows, hazel eyes, a sidelong half smile. Fair, warm skin | Average height and build. All in black: a full-sleeved shirt, a draped scarf-hood at the neck, studded leather bracers and belt, dark trousers, black boots |
| **Jake** | Human, with a Nordic look: bald, with a long, heavy beard. No photo | Slightly heavyset |

This needs pieces the game does not have yet: horns, cat's ears, glasses, head
chains, stubble with a moustache, a laced shirt, and an open hooded robe. Build
them as pieces anyone can wear or be given at creation, not for these four alone.

### Their secret questlines

The game never points at these: no marker, no journal entry before they begin,
no hint louder than a line of dialogue (Jake's unfinished brass bird,
Christian's engraved blade). They are for players who grow curious.

- **Jake: the shop.** Bringing him rare parts and lost scholars' work expands
  the shop step by step, in looks and in stock, until it sells full magitech.
- **Christian: the commissions.** Earning Christian's trust unlocks unique
  commissions: arms and armour with engravings, trims, and augments, chosen by
  the player and visible on the character.

They need shops and items (M2) and quests (M5). Build each as soon as the
systems it needs exist.

## Residents

A **resident** is a handcrafted person who lives in a certain place in every
world, with their own looks, haunts by day and evening, and dialogue. Adding
one is data only. Story characters (M5, M7) will use the same thing with more
kinds of home than the first village.

A resident without `scenes` is greeted like anyone else in the street, and answers with words of
their own: remarks with `who.resident`, which nobody else says.

## The Crown's officers

Captain Vane, Lieutenants Hest, Rhys, and Mast, and Squad Leader Calt are in
the first village and its camps from the start. They are residents like any
other, with camps and halls as their haunts. Their looks, ways, and secrets are
in [ashfield.md](ashfield.md).

## Townsfolk

Everyone else in a settlement is generated from its culture and exists only on
the stage. They come and go between doors, stalls, and the square by day, and
go home at night. They greet the player with a line that suits the hour, but
hold no secrets: whoever has something to say has a mark above them.

## The dogs

Requested by the owner on 2026-12-26, from photos of the real dogs. In the
first village of every world, without exception, like the four friends. They
are the first animals in the game; others come later. The photos are private
and stay out of this public repository, so what matters in them is here:

| Dog | Whose | Looks | Behaviour |
|---|---|---|---|
| **Noxus** | Miguel and Angelle | Small and stocky, short legs. Dark brindle: near-black with tawny streaks; almost black muzzle and feet, a small white patch on the chest. Short, broad muzzle with an **underbite: a row of small lower teeth always shows**. Ears fold over and out to the sides. **A short stub of a tail with a little bend to his right.** Red collar with a bow | Energetic. Tears around the house and around both of them |
| **Nezuko** | Miguel and Angelle | The biggest. White, short-coated, with a few small dark specks. **Black patches over both eyes and ears, with a wide white blaze between**. Black nose, speckled muzzle, ears folded over, long tail that is black at the root. Red and pink collar with a bow and a blue tag | Lives outside. Sits, watches, and guards the house; now and then comes over to both of them for affection |
| **Toqui** | Nobody, so everybody | Small and foxy. Dark brown back, warm tan face and legs, **big upright pointed ears**, greying muzzle, white chest and paws, tail carried up. **One eye is closed for good (the right one)**; the other is a normal, bright brown eye (the owner's word) | The village stray. Wanders the square and the shops, and is fed and looked after by all |

- They are data: `src/content/data/animals.json` (schema in
  `src/core/animals.ts`), with a petting scene each. A `temper` picks how one
  spends its days, and `src/ui/stage/animal/pack.ts` plays it out. Nothing
  they do changes the game.
- `stays` gives one a place of its own while something holds, where it can `sit` or `lie`, as in the ash.
- At night Noxus is indoors; Nezuko lies by the door, and Toqui by the inn.
- Noxus and Toqui are "he", and Nezuko is "she" (the owner's word, 2026-12-26).
- A tail can have a kink (`looks.tailBend`). It is bent by the tail's own bones, so
  it wags and swings like any other.
- They have two levels of sculpture, chosen by `looks.sculpt`. `plain` is the
  first version. `fine` has a sculpted face with eyelids that blink, shaped
  joints, toes and claws, and a coat painted by its place on the body. Noxus
  was the first, approved by the owner on 2026-12-26; Nezuko and Toqui followed
  the same day.
- A fine dog is one mesh of at most 6,000 triangles with one 512 by 512
  texture. It takes about 55 ms to make, so it is made in steps
  (`raiseDog`) within the frame's shared allowance for building.
- `looks.fur: "long"` gives a fine dog a ruff, tufted cheeks and thighs, and a bushy
  tail. Toqui has it, and the owner chose it as the style to follow.
- Not chosen: fur in many see-through shells (every shell draws the whole body
  again), and separate meshes for eyes and collar (more draw calls).

## Hair and fur

One system for people, clothes, and animals, in `src/ui/stage/figure/`:

- **`fur.ts`** paints and trims. `pelt` paints fur of one colour, and `clumped` lays
  clumps of fur over any painter, so a coat keeps its markings. `fringe` is a strip
  of tufts with a ragged edge that breaks up an outline, and `furTrim` is a thick roll
  of fur for a collar, a brim, or a cuff. `tresses` paints fine strands in soft locks,
  and `plaited` paints a braid.
- **`drape.ts`** grows hair. A drape starts where hair does (a parting, the whorl, or
  the hairline), lies over the skull, and falls free or runs to a tie. Hair must
  never start as separate strands in a ring around the head: the owner saw that as
  "playdoh strands coming out the crown" (2026-12-26).
- **`hair.ts`** says which styles there are. A loose style is one entry in `LOOSE`.
- They move with the springs that hair, beards, and cloaks hang on (`sway.ts`).
- It is all part of the figure's one mesh and texture, so it adds no draw call.
