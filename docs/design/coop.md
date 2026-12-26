# Co-op: everyone drives the story

The owner's wish (2026-12-26), and meant to be **what is unique about this game**: a party RPG in
the line of Pathfinder: Wrath of the Righteous, Kingmaker, and Rogue Trader, in which the other
players start conversations, make choices, and matter, and do not just watch the host talk.

Co-op itself is built after the single-player game is solid. Its foundation in the conversations
is laid now (M1-20), because every scene written before it would have to be gone through again.

## Decided by the owner

- **One main player** hosts. **Friends join** as a member of the Company or in a plain place in the
  party, as nobody has to found a Company.
- **Companion Dialogue Agency** is a setting of the host. When it is on, any player may talk to
  anyone, with every choice, as if they were the main character.
- **What is said once is said.** If a friend has used up a one-time choice, nobody is offered it
  again, the host included.
- When someone starts a conversation, a **notice** offers the others to join:

| Where the friend is | What joining does |
|---|---|
| Beside them | Their character turns to the speakers, and the view goes over to the conversation |
| Near | Their character walks over, then the same |
| Far away | Only their view goes over. Their character stays where it is |

## How it works

**One memory, many speakers.** What the world remembers (flags, scenes had, choices used up)
belongs to the campaign, not to a player. Each choice used up is kept with **who** made it and
when, so that people can say "your friend was here about that".

**Whoever talks is the one who is judged.** Their race, class, background, and standing open the
choices, not the host's. Skill tests are rolled by the speaker and whoever is *in the
conversation*. So who walks up to someone matters, and joining a conversation helps.

**Several conversations at once.** Each player can be in one. Each person in the world is in one at
a time: whoever comes second joins it. The host's game makes all decisions one after the other and
checks a choice again at the moment it is made; if it was used up elsewhere meanwhile, it goes away
with a word on who did so.

**Nobody loses the thread.** What others learned and decided is in a shared journal, told
briefly and naming who did it.

## What needs care, and the proposed answers

| Trouble | Proposed answer |
|---|---|
| A friend could end or turn the main story while the host is out hunting | A few scenes are marked as **crossroads**: they call everyone together, all players pick, and the most picks win. Who breaks a tie, or whether the host always decides: **open, for the owner** |
| A friend could kill or insult someone the host needs | The host can turn agency off at any time. Later perhaps levels: talk only, all but crossroads, everything |
| Choices that take hours move the clock for everyone | Only the speaker is busy for that long. A long rest or a journey needs everyone's yes |
| The party's money is one purse | A friend spends from it up to a sum that the host sets |
| Scenes that speak to the one the Prologue is about | Marked as the hero's own. If a friend comes, the person asks for the hero, in a line of their own, and never with a grey button |
| Twice the writing if everyone reacted to every speaker | Lines are written for *the speaker*. Only where it pays does a scene have lines for a friend |

## Open questions, for when it starts

- What friends can do in dialogue while agency is off: at least pick a choice as a suggestion that
  the speaker sees (proposed).
- How far apart players may go, and what the clock does while one of them reads.
- What a friend's death means, as death is permanent.
- Whether a friend's character can come back in their own campaign, and who plays it when the
  friend is away.

## What it asks of everything built from now on

- **Nothing in core assumes one person in one place.** A new rule takes who acts as a parameter.
- **Everything that changes the game is an action** (`core/actions.ts`), so that a host can
  receive one from someone else.
- **Any member of the party or Company can belong to any player** (M4).
- **Conversation is separate from its view**, and the stage can show one that its own hero is not
  part of.

**Where the code stands** (2026-12-26). Good: conversations are data, their memory is already kept
by the campaign, and choices are actions. In the way, and M1-20's work:

- `state.scene` is one conversation for the whole game, without a speaker.
- `conditions.ts`, `text.ts`, and `effects.ts` ask `playerOf` for traits, race, and background,
  where they should ask the speaker. Skills ask the whole party, wherever it is.
- No choice can be marked as one-time. A scene has to set a flag by hand for that, and nobody is
  remembered as the one who said it.
