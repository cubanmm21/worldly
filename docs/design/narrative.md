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

## Events: when scenes happen

A scene with an `event` can be drawn by the world:

| `on` | Drawn when |
|---|---|
| `road` | Something happens during a journey |
| `explore` | The player looks around a settlement |
| `arrive` | The player reaches a settlement |
| `camp` | The party camps for the night |

Among the scenes for that moment whose `when` conditions hold, one is drawn by
`weight`. A scene marked `once` never repeats; others wait at least
`cooldownDays` (default 10) before they can be drawn again.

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
ruler), `{people}` (the local culture). An unknown placeholder is an error
caught by CI.

Write in the second person, present tense. Keep passages under about 120
words. End on something the player can act on.

## Remarks: short words above a head

Asked for by the owner on 2026-12-26: companions, and others, say small things
in a bubble as they go. This is colour, never the story: whatever matters is
said in dialogue.

- **Who:** companions first (M4), the hero's own murmured thoughts when alone,
  and townsfolk, who already greet the player this way (`greetings.json`,
  `core/greeting.ts`). Remarks extend that, with more moments and speakers.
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

## Checks

CI checks every scene: schema, links, unreachable passages, duplicate choices,
unknown placeholders, and unknown skill, trait, class, or item IDs. It also
checks that every passage keeps at least one choice with no conditions, so
the player can never be stuck.
