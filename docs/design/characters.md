# Characters

System 4 in the [design overview](overview.md#systems): what a character is,
how the player makes one, and how characters grow. Recruits (M4) use the same
model. The data is in `src/content/data/` (classes, backgrounds, traits).

## The mix: attributes, skills, class, traits

| Part | What it is | Changes |
|---|---|---|
| **Attributes** | Six numbers, 1 to 10: Might, Grace, Grit, Wits, Will, Charm. What you are born with. | Rarely: one point every second level |
| **Skills** | Eight ranks, 0 to 10: Melee, Archery, Athletics, Stealth, Survival, Medicine, Persuasion, Lore. What you have practised. | With use |
| **Class** | How you fight and what you are known for. Gives abilities as you level. | By training under a master |
| **Background** | What you did before. Sets starting skills, money, and goods. | Never |
| **Traits** | Two words of personality, such as Brave or Greedy. They open choices, bend tests, and decide who gets along. | Rarely, through story |
| **Homeland** | The culture you come from. Sets your name, and which regional class is open to you. | Never |

### Common and regional classes

**Common classes** exist everywhere: Soldier, Hunter, Cutpurse, Physic,
Wayfarer.

**Regional classes** belong to one culture and are its pride. Only someone
raised in that culture can start as one. Anyone else can become one later by
training under a master in a city of that culture, which costs money and
needs level 3. That makes far-off places worth the journey.

| Culture | Drawn from | Regional class |
|---|---|---|
| Aldermark | England and northern France | Knight |
| Skerrin | Norse Scandinavia | Huskarl |
| Kaihara | Japan | Samurai |
| Valdoro | Italian city-states | Duellist |
| Qasiri | Persia and the Levant | Faris |
| Oruun | The Mongolian steppe | Keshik |

All six are invented peoples in an invented world. They borrow names and
craft from history, never a real nation's story.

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
- **Class abilities** arrive at levels 1, 2, 4, and 6.

## Health

Maximum health is `16 + 4 × Grit + 4 × (level − 1)`. Combat, injuries, and
death are designed in M3; needs are designed in M2.
