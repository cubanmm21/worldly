# Characters

System 4 in the [design overview](overview.md#systems): what a character is,
how the player makes one, and how characters grow. Recruits (M4) use the same
model. The data is in `src/content/data/` (classes, races, backgrounds, traits).

## The mix: attributes, skills, class, traits

| Part | What it is | Changes |
|---|---|---|
| **Attributes** | Six numbers, 1 to 10: Might, Grace, Grit, Wits, Will, Charm. What you are born with. | Rarely: one point every second level |
| **Skills** | Eight ranks, 0 to 10: Melee, Archery, Athletics, Stealth, Survival, Medicine, Persuasion, Lore. What you have practised. | With use |
| **Class** | How you fight and what you are known for. Gives abilities as you practise it. | At rest, to any class you have learned |
| **Race** | The people your body belongs to. Sets looks, height, and a small gift. | Never |
| **Background** | The life you led for years, such as Farmer, Soldier, or Scribe. Sets starting skills and silver. | Never |
| **Traits** | Two words of personality, such as Brave or Greedy. They open choices, bend tests, and decide who gets along. | Rarely, through story |
| **Homeland** | The culture you come from. Sets your name, and whose masters will teach you gladly. To become [Lineage](starting.md#lineage-not-homeland): the hero is from Ashfield | Never |

### Classes are jobs

Classes work like the job system of the older Final Fantasy games: a
character has one class at a time, can change it, and keeps what they learned
(the owner's direction, 2026-12-26).

| Tier | Who | How it is taken up |
|---|---|---|
| **First** | Wanderer | Everyone starts as one |
| **Base** | Fighter, Ranger, Scholar (the **starters**, built first), Cutpurse, Physic, Minstrel | The first from the Adventurers' Company; others from any trainer in a town |
| **Advanced** | Guardian, Reaver, Outrider, Warden, Sage, Alchemist, Shadow, Surgeon, Herald | From a trainer in a city, after rank 4 in the class (or both classes) it grows from |
| **Regional** | Knight, Huskarl, Samurai, Duellist, Faris, Keshik; more to come | From a **master** in that culture's land, after rank 4 in an advanced class, and after earning it: each master asks for something |

- **Class rank** runs from 1 to 6 for each class on its own, and rises by
  fighting and working in it. Ranks 1, 2, 4, and 6 give an ability.
- A character uses their current class's abilities, plus those learned from
  **one other class** of their choice. Which two go together is the fun of it:
  a Samurai who can Shove, a Surgeon who can Track.
- Changing class happens at rest, never in a fight, and costs nothing once the
  class has been learned. Attributes, skills, and level stay.
- A master teaches their own people for less: someone raised in that culture
  needs only the rank.
- Classes are data. Each culture can have several regional classes; the second
  one for each is added after M3.

**Regional classes** are the pride of one culture, and make far-off places
worth the journey.

| Culture | Drawn from | Regional class | Grows from |
|---|---|---|---|
| Aldermark | England and northern France | Knight | Guardian |
| Skerrin | Norse Scandinavia | Huskarl | Reaver |
| Kaihara | Japan | Samurai | Guardian |
| Valdoro | Italian city-states | Duellist | Shadow |
| Qasiri | Persia and the Levant | Faris | Outrider |
| Oruun | The Mongolian steppe | Keshik | Outrider |

All six are invented peoples in an invented world. They borrow names and
craft from history, never a real nation's story.

### The Wanderer and the first calling

Nobody starts with a class (the owner's direction, 2026-12-26). Everyone sets
out as a **Wanderer**: a staff, a knife, a little Survival and Athletics, and
Grit. The **Adventurers' Company** keeps a chapter beside the inn of the first
village; joining is what the first hours lead to, and there a Wanderer takes up
their **first calling**: Fighter, Ranger, or Scholar. What they learned as a
Wanderer stays, and the calling adds to it (`takeFirstCalling`). Odile keeps
the chapter's book.

While attributes are chosen, the game names a **recommended class**. Each
attribute speaks for one starter: Might and Grit for the Fighter, Grace and
Will for the Ranger, Wits and Charm for the Scholar, the first of each pair
counting double. It is advice only.

## Races

Decided with the owner on 2026-12-26. All races are **humanoid and share one
frame**, so that every piece of armour, clothing, and jewellery fits everyone:
a race changes height, build, ears, and colours, and the whole figure is scaled
together. That includes the small ones. Except for the Elfin, races are our own
and are never copies of the traditional ones.

| Race | Lives in | Looks | Gift |
|---|---|---|---|
| **Human** | Everywhere, and most common | As in life | 2 more attribute points |
| **Elfin** | Everywhere, few | Tall, spare, long ears | Grace, Lore |
| **Burrowen** | Aldermark | Small and broad, amber eyes, pointed ears | Grit, Survival |
| **Hrimborn** | Skerrin | A head taller, frost-pale skin and hair | Might, Athletics |
| **Tsukari** | Kaihara | Paper-pale, silver eyes, white hair that darkens with age | Will, Stealth |
| **Marenti** | Valdoro | Sea-green skin | Charm, Persuasion |
| **Sahrim** | Qasir | Copper skin, ember eyes | Wits, Medicine |
| **Suvarin** | Oruun | Small and light, storm-coloured hair | Grace, Archery |

Homeland and race are separate: a Hrimborn is a Skerrin too. Townsfolk are
drawn from the races of their land, and some greet you by yours.

### The starters

Each starter leads into one part of the game, and its abilities are built to
try that part out (the owner's request, 2026-12-26).

| Rank | Fighter: the battlefield | Ranger: the land | Scholar: what is hidden |
|---|---|---|---|
| 1 | **Shove**: push someone up to 4 m, into things or off ledges | **Track**: fresh footprints show in the world, with who made them and when | **Inspect**: closer looks at things and people show what others miss |
| 2 | **Whirl**: spin once, striking and driving back everyone in reach | **Pathfinder**: wading and climbing no longer slow the party | **Kindle**: set something dry alight, or put a fire out |
| 4 | **Charge**: run up to 8 m and carry the first one hit along | **Eagle eye**: see farther, and mark places of interest on the map | **Know the foe**: see an enemy's health, armour, and weakness |
| 6 | **Hold the line**: no one passes; whoever tries is stopped | **Snare**: lay traps before or during a fight | **Rime**: freeze water or wet ground; it can be walked on, and slipped on |

- Tracks and hidden things are found by **walking and looking**: they appear
  in the world, not in a list.
- Those without a class can still try most of this with the skill behind it
  (Athletics, Survival, Lore), but worse.
- The Scholar's **magic** follows [STYLE.md](../../assets/STYLE.md): rare,
  subtle, and feared. It works on the world (fire, frost, light, sound) more
  than on people, costs stamina, and being seen using it has consequences.

## Tests

When the outcome of a choice is uncertain the game rolls a **test**:

> d20 + skill rank + attribute ≥ difficulty

Each skill has one attribute (Melee and Athletics use Might, Archery and
Stealth use Grace, Survival uses Grit, Medicine and Lore use Wits, Persuasion
uses Charm). Difficulties run from 10 (easy) through 15 (fair) and 20 (hard)
to 25 (desperate). A natural 1 always fails and a natural 20 always succeeds.
The player always sees the chance of success before choosing.

From M4 on, the party member with the best total rolls.

## Growth

- **Skills** gain progress when tested: more for a failure than for a
  success, because failure teaches. Rank `n + 1` needs `(n + 1) × 4` progress.
- **Experience** comes from quests, fights, discoveries, and story. Level
  `n + 1` needs `n × 100` more experience. Each level adds health; every
  second level adds an attribute point, which goes to the class's main
  attribute.
- **Class abilities** arrive at class ranks 1, 2, 4, and 6.

## Health

Maximum health is `16 + 4 × Grit + 4 × (level − 1)`. Combat, injuries, and
death are designed in M3; needs are designed in M2.
