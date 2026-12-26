# Narrative engine

System 1 in the [design overview](overview.md#systems). Scenes are data
(`src/content/scenes/*.json`). Quests, travel events, companion stories, and
the main story all run on this engine, so new story needs no new code.

## Scenes

A **scene** is a set of **passages**. A passage has text, optional effects
that happen on reading it, and choices. A **choice** can have:

- `when`: conditions. If they fail, the choice is not shown. Choices opened by
  a skill, trait, class, or item are labelled with it, so the player sees that
  their character mattered.
- `hours`: time it takes. None by default.
- `effects`: what it changes.
- exactly one outcome:

| Outcome | Meaning |
|---|---|
| `goto` | Always leads to one passage |
| `random` | Picks a passage by weight |
| `test` | A [skill test](characters.md#tests): one passage for success, one for failure |
| `end` | Leaves the scene and returns to the world |

M3 adds `fight`.

## Who is waiting, and when

A scene with an `event` can be given to someone who waits in the world
([encounters](open-world.md#people-and-encounters)). No page opens by itself:

| `on` | Drawn when |
|---|---|
| `road` | The player walks outside settlements |
| `arrive` | The player walks into a settlement, for the first person waiting |
| `explore` | The same, for the others |

Among the scenes for that moment whose `when` conditions hold, one is drawn by
`weight`. A scene marked `once` never repeats; others wait at least
`cooldownDays` (default 10) before they can be drawn again.

The 31 scenes of the text game were taken out on 2026-12-26 (the owner's word), so nobody
is drawn at present. **A new one is only added together with what it describes**, standing
there to be seen ([starting](starting.md#what-the-owner-found-when-playing-it-2026-12-26)).

## Conditions and effects

Both are lists of small objects such as `{ "skill": { "id": "lore", "min": 3 } }`
or `{ "flag": "met-the-widow" }`. The full lists, each with a description, are
in `src/core/conditions.ts` and `src/core/effects.ts`; editors show them from
the generated `scene.schema.json`. Each system adds its own.

**Flags** are how scenes remember: an effect sets a flag, a condition reads
it.

## Text

Passage text may contain placeholders, filled in when shown: `{name}` (the
player), `{place}`, `{region}`, `{country}`, `{realm}`, `{ruler}` (the Realm's
ruler), `{people}` (the local culture), `{errand}` and `{seal}` (from the player's background). An unknown placeholder is an error
caught by CI.

Write in the second person, present tense. Keep passages under about 120
words. End on something the player can act on.

## Remarks: short words above a head

Asked for by the owner on 2026-12-26: companions, and others, say small things
in a bubble as they go. This is colour, never the story: whatever matters is
said in dialogue.

- **Who:** companions first (M4), the hero's own murmured thoughts when alone,
  and townsfolk, whose greetings are remarks like any other.
- **When:** a landmark or place of interest comes into view, a new land or town
  is entered, the weather turns, night falls, someone is hungry or hurt, an old
  place is seen again, after a fight, a dog does something, or it has simply been
  quiet for a while. Companions also answer each other.
- **They help the player see.** A remark on a landmark turns the speaker's head
  toward it, so the words point at something real without a marker on screen.
- **They sound like the one who speaks:** by background, class, race, traits,
  and what they think of the hero.
- **Rarely, and briefly.** At most about ten words. One bubble at a time in a
  party, with a good pause between, and none during dialogue, fights, or
  cutscenes. The same remark is not repeated until long after.
- **Quiet to look at:** a small parchment bubble in the style of the interface,
  which fades by itself, is never clicked, and stays out of the way of names.
  Settings can turn remarks down or off, and set their size.
- Data only: a line, its moment, conditions, and who may say it.

**Built (M1-15):** the lone hero and townsfolk. The rules are in
`src/core/remarks.ts`, the lines in `src/content/data/remarks.json`, and the
bubble and the turning head in `src/ui/stage/speech.ts`.

- **Moments:** greeted, a new land (told on reaching its first settlement), a new
  place, an old place, hurt (half of full health lost), a dog and what it is doing, a
  sight ahead, nightfall, morning, two townsfolk standing together (one line and an
  answer), and quiet. Weather, hunger, and "after a fight" wait until the game has
  them.
- **Who decides:** the stage tells core which townsfolk and dogs are near, since only
  the stage knows them, and core picks the line and the speaker.
- **Pauses** run on time played, not slept: at least 90 seconds, and nearly three
  minutes when nothing happens; "fewer" is about three times that. A stroll of a real
  hour brings about 24 remarks, or 8 to 9 with "fewer". Dialogue makes it less.
- **A new settlement does not wait.** The first time one comes into view, someone speaks of it
  at once, the camera shows it (see [open world](open-world.md#looking-at-what-matters)), and it
  is on the map from then on. Never the hero's own village.
- **Not again** for twelve days of the game, over three hours of play. A greeting may
  come back after one day.
- **Dice of their own,** drawn from the seed and the number of remarks so far, so
  that turning remarks off never changes what happens in a world.
- **Greetings** answer the player, so they come at once, may be longer than ten
  words, and stay when remarks are off.
- The four friends, and others with dialogue, say nothing unasked.
- **Companions (M4):** lines may already name `companion` as a speaker, with `who`
  for their background, class, race, and traits. What they need is a place in
  `happenings`.

## Story ideas to build again

From the old text scenes, whose full words are in git before 2026-12-26. Each wants its
people and things in the world, and mostly deeds in place of choices.

- **Roads:** a big man with a bad tooth nobody dares to pull; an old woman moving a boundary
  stone by lamplight; a burial with turnips in the coffin, to hide a son from the muster; a
  rider who hands over a stolen mare and runs; a strangled man, centuries old, in the peat; a
  clerk alone with a rent chest; soldiers who pay for seed oats in paper; a girl who rebuilt a
  bridge and charges for it; a village shut in by fever behind a cord of white rags.
- **Towns:** a coffin short of a bearer; a village hiding its pigs from the collector; a
  stranger asked to work the scales; two toll tables in one gate; a blind mother who takes the
  hero for her child; a debt repaid to the wrong person; a drowned man whom neither quay will
  land; a dog to be shot by someone with no stake in it; a blind potter and his apprentice's
  lie; a dead rower, and a sister who must not ask; an ox down in a lane; an old rider who
  can no longer ride; a letter read aloud with a kinder ending; a family nailed into a sick
  house; a pillory run for the Watch's wages; a guest whose three nights are up.
- **Nights and sea:** a bundle hidden for an escape; a voice counting forty-one sheep; the
  hangman nobody will give a bed; a table with one place kept; the thief who brings a pack
  back out of pity; a landlord charging for three walls in the rain; a helmsman going blind;
  foul water and who to tell; a tax assessor hiding in the wool.

## Checks

CI checks every scene: schema, links, unreachable passages, duplicate choices,
unknown placeholders, and unknown skill, trait, class, or item IDs. It also
checks that every passage keeps at least one choice with no conditions, so
the player can never be stuck.
