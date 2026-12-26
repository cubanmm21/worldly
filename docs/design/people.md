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
- **Looks are stand-ins. Stop and ask before finalizing them.** The owner has
  distinct looks in mind for each. When the work reaches character visuals
  (faces, hair, clothes; M1-08's character creation at the latest), go through
  all four with the owner, one by one.
- The text avoids pronouns for Miguel and Christian, which the owner has not
  said.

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
| **Noxus** | Miguel and Angelle | Small and stocky, short legs. Dark brindle: near-black with tawny streaks; almost black muzzle and feet, a small white patch on the chest. Short, broad muzzle with an **underbite: a row of small lower teeth always shows**. Ears fold over and out to the sides. Red collar with a bow | Energetic. Tears around the house and around both of them |
| **Nezuko** | Miguel and Angelle | The biggest. White, short-coated, with a few small dark specks. **Black patches over both eyes and ears, with a wide white blaze between**. Black nose, speckled muzzle, ears folded over, long tail that is black at the root. Red and pink collar with a bow and a blue tag | Lives outside. Sits, watches, and guards the house; now and then comes over to both of them for affection |
| **Toqui** | Nobody, so everybody | Small and foxy. Dark brown back, warm tan face and legs, **big upright pointed ears**, greying muzzle, white chest and paws, tail carried up. **One eye is closed for good (the right one)**; the other is clouded with age | The village stray. Wanders the square and the shops, and is fed and looked after by all |
