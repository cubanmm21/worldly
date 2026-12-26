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
| `fight` | Some [guards](#guards-and-fights-that-a-scene-leads-to) attack; one passage if they are beaten, one if not |
| `end` | Leaves the scene and returns to the world |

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

## Writing a quest

Everything of a story is data in `src/content/data/*.json` and `src/content/scenes/*.json`. Nothing
needs code. Each file has a schema beside it, so an editor lists the fields with a description of
each. `src/core/storyFixtures.ts` is a whole small story that uses every part; to play it, run the
game in development and open `/?story=sample`.

| To have | Write in | In short |
|---|---|---|
| A person | `residents.json` | A face, where they are by day, evening, and night, what they say |
| What they say | `scenes/<id>.json` | Passages and choices |
| A thing to look at, take, or pull | `points.json` | A place, a word for the deed, what comes of it |
| The task on screen, in the journal, and on the map | `quests.json` | Stages |
| Enemies of a place, and who helps against them | `guards.json` | Who, where, and what it brings |
| A part of the story | `chapters.json` | In order, never back |
| Something that happens by itself | `cues.json` | Once, as soon as something holds |
| Someone who joins | `companions.json` | The numbers behind a resident |
| Something to wear or hold | `gear.json` | A piece and where it is worn |
| Something counted | `counters.json` | A bond, a clock with marks on screen |
| Something to read | `papers.json` | Official or by hand |
| People in the picture | `tableaux.json` | Who sits, lies, or stands where, and while what holds |
| People who walk along | `escorts.json` | Who goes with the hero, along which stretch of a way |
| Something that proves something | `evidence.json` | A line in the ledger |

**IDs** are lowercase words with dashes. **Mistakes** (a name that does not exist, a stage that can
never come, a flag nothing sets) stop the game on loading, with a sentence that says where and
what. Run `npx vitest run src/content` after changing data.

### Places

Wherever a place is asked for: a `settlement` (by its layout's ID) or a `site`, and in it one of

- `"spot": "hall-door"`, a spot named in the layout or site;
- `"building": "inn"`, before the door of a building, by its ID or use;
- `"thing": "well"`, in front of a thing, by its kind;
- `"at": [12, -4]`, metres east and north of its middle.

`aside` moves it along the front, in metres, and `faces` turns whoever stands there.

```json
{ "settlement": "ashfield", "building": "inn", "aside": 3 }
```

### People

`stays` says where someone lives: the first whose `when` holds counts, and while none does they are
not in the world. So people arrive, leave, and move by flags. Instead of a place, `patrol` (a list
of places) with `minutes` makes a round; `"indoors": true` puts them behind the door. `scenes` is
what begins when they are talked to: again, the first that fits, so put the usual one last.

```json
{
  "id": "wren", "name": "Wren", "appearance": {}, "outfit": {},
  "stays": [{ "when": [{ "not": { "flag": "wren-left" } }],
              "day": { "settlement": "ashfield", "building": "inn", "aside": 3 },
              "night": { "settlement": "ashfield", "building": "inn", "indoors": true } }],
  "scenes": [{ "when": [{ "quest": "lost-satchel", "is": "done" }], "sceneId": "wren-after" },
             { "sceneId": "wren" }]
}
```

### Conversations

Whoever talks is the **speaker**: any member of the party, not always the hero. `{name}` is their
name, `{hero}` the main player's. Conditions, effects, and tests are about them.

- `starts` in a scene picks where it begins: the first whose `when` holds, or else `start`.
- `versions` in a passage gives other words while something holds.
- `voice` in a passage has another resident say it.
- `"once": true` on a choice: once anyone has said it, nobody is offered it again. The condition
  `{ "said": "scene/passage/choice" }` asks whether it was, with `"by": "speaker"` or `"another"`
  for who it was. `{ "heard": "<scene>" }` asks whether a scene was ever begun.
- A passage needs a choice without `when` (or marked `once`), so that nobody is ever stuck.

### A thing to use

```json
{ "id": "satchel", "name": "The satchel", "does": "Take the satchel",
  "place": { "settlement": "ashfield", "thing": "well" },
  "when": [{ "quest": "lost-satchel", "stage": "find" }],
  "once": true, "says": "A satchel, wet but whole.",
  "effects": [{ "setFlag": "has-satchel" }] }
```

It is there only while `when` holds. `says` is a line for small things; `sceneId` begins a scene
instead.

### A quest

```json
{
  "id": "lost-satchel", "title": "The Lost Satchel", "kind": "side", "giver": "wren",
  "stages": [
    { "id": "find", "task": "Look for the satchel at the well",
      "journal": "Wren left a satchel at the well, and is afraid to go back for it.",
      "where": { "point": "satchel" }, "doneWhen": [{ "flag": "has-satchel" }] },
    { "id": "return", "task": "Bring the satchel to Wren",
      "journal": "The satchel was still there.", "where": { "person": "wren" } }
  ],
  "optional": [{ "id": "peek", "task": "Look inside", "from": "return" }],
  "endings": { "done": "Wren has the satchel back." },
  "reward": [{ "silver": 5 }]
}
```

1. The effect `{ "startQuest": "lost-satchel" }` begins it, usually on a choice.
2. A stage is over when its `doneWhen` holds, or when `{ "advanceQuest": "lost-satchel", "to":
   "return" }` says so. Stages may be skipped, never gone back to.
3. `{ "endQuest": "lost-satchel", "as": "done" }` ends it (or `"failed"`); a last stage with
   `doneWhen` ends by itself. `reward` comes only with `done`.
4. `{ "doneTask": "peek", "of": "lost-satchel" }` ticks off an optional task.

`where` puts the mark: a `person`, a `point`, or a place. Leave it out, and the player has to find
the way by what they were told. `giver` has a "!" overhead while they can begin it; `"secret": true`
hides that. Other data asks with `{ "quest": "lost-satchel", "is": "under-way" }`, `"stage":
"find"` (at it now), or `"reached": "return"` (at it or past it). Keep `task` under about forty
letters.

### Guards, and fights that a scene leads to

```json
{ "id": "cart-thieves", "name": "Thieves",
  "foes": [{ "foeId": "bandit", "as": "the-thief" },
           { "foeId": "goblin", "place": { "site": "rooks-hollow", "spot": "by-the-fire" } }],
  "allies": [{ "foeId": "bandit-spearman", "as": "bram", "when": [{ "flag": "bram-helps" }] }],
  "flag": "thieves-beaten", "silver": 12 }
```

- Foes with a `place` stand there and attack whoever comes near (`notices`, in metres; 0 for
  never). With a `sceneId` they speak instead, once, and only fight if the scene says so. Those
  without a `place` are nowhere until they are called.
- `as` makes one of them a resident: their face, clothes, and name. That resident is nowhere else
  meanwhile, and dead if they die. A resident who is only ever an enemy has no `stays`.
- `allies` fight at the party's side and decide for themselves. They live whatever happens, unless
  `"mayDie": true`; those who die are dead for good. Who is with the party already is left out.
- Beaten guards never come back. Those who fell stay dead even if the party flees.

A choice leads to a fight, and the scene goes on after it:

```json
{ "id": "drag", "text": "Drag them out.", "fight": "cart-thieves", "won": "won", "otherwise": "lost" }
```

`otherwise` is for a fight that was fled, lost to robbers, or yielded; the scene ends if it is left
out. Anywhere else, the effect `{ "fight": "cart-thieves" }` has them attack, wherever they are.
**A fight that must be lost** is written with `otherwise` and `won` leading on to the same story.

### Battles

A fight in stages, with friends and set moments, is a battle of `battles.json`. An effect calls for it,
in one of its ways, at a site. Usually a cue does, with one cue for each way:

```json
{ "id": "battle-lure",
  "when": [{ "flag": "a3-assault" }, { "flag": "a3-round-taken" }, { "not": { "flag": "a3-camp-taken" } },
           { "near": { "site": "rooks-hollow", "spot": "south-way" }, "within": 8 }],
  "effects": [{ "battle": "rooks-camp", "way": "lure", "site": "rooks-hollow" }] }
```

- **Results are flags.** The battle's own `flag` deeds set them as they happen, and `won` when it is won.
  Ask for them in cues and scenes like any other flag.
- **Conversations between stages** are the deed `{ "scene": "hollow-pell" }`, with `when` if it depends on
  something. The fight waits, and goes on when the scene ends.
- **Places** are the `points` of the battle, in metres east and south of the middle. A spot of the site
  with the same name wins over them, and the whole turns with the site.
- **People** with a `resident` have that resident's looks and name, and are nowhere else meanwhile.
- If it is not won, its cue may happen again once its conditions hold: make it ask for a place that the
  `retreat` lies outside of.

### Chapters and cues

A chapter begins when its `when` holds, but only after the one before it in the file. A cue happens
once, as soon as its `when` holds. With a `sceneId` it waits until nobody talks or fights.

```json
{ "id": "ash", "title": "Ash", "when": [{ "flag": "a1-saw-ashfield-burn" }] }
```

```json
{ "id": "the-burning", "when": [{ "chapter": "ash" }],
  "effects": [{ "untilHour": 21 },
              { "place": "ashfield", "becomes": "burning" },
              { "film": "Nobody rang the bell.", "at": { "settlement": "ashfield", "thing": "well" } }] }
```

| Effect of the story | Does |
|---|---|
| `untilHour` | Lets time pass until the clock shows this hour |
| `moveTo` | Puts the party at a place |
| `hearOf` | The party is told of a site, so that the map shows it if it is marked once heard of |
| `place`, `becomes` | Makes a settlement or site `whole`, `burning`, or `burnt` |
| `film` | Words between black bars, with `at` for where the camera goes and `title` for large words. Several come one after the other. A paper that is opened at the same time is read first. `stays` holds the picture for some seconds, and `shows` names a tableau made for films. With `view` it is seen from a place of its own: `from`, `high` and `aim` in metres, `lens` in degrees, `drift` in metres a second. |
| `endPrologue` | Shows the end. The player may walk on |

They are asked for with `{ "chapter": "ash" }` (and `"orLater": true`), `{ "beaten": "<guards>" }`,
`{ "place": "ashfield", "is": "burnt" }`, and `{ "dead": "<resident>" }`.

### Companions and gear

`companions.json` gives a resident numbers and `scenes` for while they are with the party. The
effects `join` and `leave` do the rest. Four is the most, with the hero, so ask for room:

```json
{ "id": "come", "text": "Come with me.", "when": [{ "partyRoom": true }],
  "effects": [{ "join": "wren" }], "end": true }
```

`{ "companion": "wren", "is": "with" }` asks after them: `with`, `away` (was with the party), or
`dead`. Someone who is away lives where their `stays` say. Their remarks are in `remarks.json`, with
`"by": ["companion"]` and `"who": { "companion": "wren" }`.

Gear goes into the pack with `{ "gear": "thiefs-hood" }`, and the player picks who wears it.
`loseGear` takes it, `{ "has": "thiefs-hood" }` asks for it. `bandages`, `draughts`, and `silver`
give or take by a number.

### People in the picture

What the words say must be seen. A **tableau** puts people at places, each doing one thing, while its
`when` holds (`core/tableaux.ts`, shown by `ui/stage/cast/`):

```json
{ "id": "had-fell", "note": "Had, far out on the east way.", "when": [{ "flag": "a3-had-dead" }],
  "people": [{ "look": "hadley-roke", "doing": "laid",
               "place": { "site": "rooks-hollow", "at": [36, 5.5], "faces": [1, -0.3] } }] }
```

- Somebody is a `resident` (who can then still be talked to there), a `look`, or `folk`: a made-up
  one, the same for the same word, with `child` for a child. With `voice` they answer a greeting.
- The living `eat`, `mend`, `play`, `rest`, `huddle`, `kneel`, `carry`, `work`, `sleep`, and so on. The dead are `slumped`,
  `shielding`, or `laid`: quiet and whole, never a resident, and never greeted.
- `cloaks` are spread over `one`, over a `row`, or on the `ground`.
- `"film": true` shows it only in a picture that names it in `shows`. Give people the same `id` in two
  tableaux and they walk from one place to the other, at their `pace`, `after` some seconds.
- The battle leaves its dead where they fell. Whoever a tableau shows by the look of the same ID is
  taken off the field, so nobody lies there twice. Things without people belong in `dressings.json`.

An **escort** has residents walk with the hero along a stretch of a drawn way (`core/escorts.ts`,
`ui/stage/escort.ts`). They keep the hero's pace, wait when the hero stops or falls back, step out of
the way, and talk when clicked. Nothing of it is saved: they are where the hero is on the way.

```json
{ "id": "to-the-rim", "when": [{ "quest": "the-silent-village", "stage": "the-rim" }],
  "way": { "along": "wood-path", "from": { "site": "last-camp", "spot": "by-calt" },
           "to": { "site": "rooks-hollow", "spot": "beside-the-rim" } },
  "people": [{ "resident": "mara-venn", "ahead": 3.5, "side": 1.2 }] }
```

`ahead` below zero is behind. Where the stretch ends, their `stays` take over. **Not chosen:** a
script that says step by step who goes where, because it breaks when the hero turns round.

`*Stars*` around words, in dialogue, papers, and films, show them in slanted letters.

### Counters, papers, and the ledger

```json
{ "id": "pace", "name": "Pace", "start": 0, "most": 8, "shownIn": ["wood"] }
```

`{ "count": "pace", "by": 1 }` moves a counter within 0 and `most`; `{ "count": "pace", "atLeast": 6
}` and `atMost` ask. Without `shownIn` it is never on screen, as with a bond.

```json
{ "id": "the-tally", "title": "The tally", "hand": "official", "heading": "Tithe barn, third count",
  "rows": [["Due", "Taken"], ["40 sacks", "61"]], "text": "Signed for.", "signed": "The clerk" }
```

`{ "read": "the-tally" }` opens a paper; it can be read again from the journal.
`{ "evidence": "raid-map" }` puts something into the ledger, `loseEvidence` takes it out. Each has a
`name`, what it `proves`, and where it is `from`; `paperId` lets it be read. The second column of the
ledger, *the Record*, stays empty.

### How it is built

After every action, `settleStory` (`src/core/story.ts`) moves quests, then chapters, then cues, until
nothing more is due, and then posts guards. Effects are described in `effects.ts` and applied in
`applyEffects.ts`. `findPlace` (`places.ts`) turns the name of a place into a spot;
sites are only in the template world, so whoever belongs in one is in no other.

## Text

Passage text may contain placeholders, filled in when shown: `{name}` (the
speaker), `{hero}` (the main player), `{place}`, `{region}`, `{country}`, `{realm}`, `{ruler}` (the Realm's
ruler), and `{people}` (the local culture). An unknown placeholder is an error caught by CI.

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
- **People of the story** speak unasked only by lines of their own: `by` names them by ID, and `to` who
  of them answers a `chat`. They are company, so while one who has something to say is near, the pause
  is 20 to 32 seconds instead of 90 and more. Otherwise the squad fell silent: the hero's own words
  about each place used up every pause of the march.
- The four friends, and others with dialogue, say nothing unasked.
- **Companions** speak at every moment that the hero does. `who` can name one of them, or ask
  for a background, class, race, or trait.
- **Residents** greet with lines of their own (`"who": { "resident": "<id>" }`, `by: ["folk"]`, moment
  `greeted`). Whoever has none that fits says what anyone would. For the people of one town, use
  the condition `near` with its settlement.

## Story ideas to build again

From the old text scenes, whose full words are in git before 2026-12-26. Each wants its
people and things in the world, and mostly deeds in place of choices. Four are back, in the
Prologue: the boundary stone, the coffin short of a bearer, the hidden pigs, and the letter read
aloud with a kinder ending.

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
