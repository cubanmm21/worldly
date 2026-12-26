# Co-op

The owner's wish (2026-12-26): "I definitely want to do that." Not started, and not before the
single-player game is solid. It is written down so that nothing built until then stands in its way.

## What it is

- **One main player** hosts. The campaign, the world, and the story are theirs.
- **Friends join** by taking a place beside the main player: a member of the Company, or a plain
  **place in the party**. Nobody has to found a Company, so co-op may never need one.
- **Friends must have agency.** The owner's one firm condition: they are not to be spectators,
  least of all in dialogue.

## Dialogue with friends

- **Companion dialogue** is a setting of the host. When it is on, friends take part in
  conversations: they can speak up. Proposed by the assistant, not settled: they vote on a
  choice, and the host decides whether the vote binds.
- When anyone starts a conversation, a **notice** appears on the others' screens, to join it.

| Where the friend is | What joining does |
|---|---|
| Beside them | Their character turns to the speakers, and the view goes over to the conversation |
| Near | Their character walks over, then the same |
| Far away | Only their view goes over. Their character stays where it is |

## Open questions, for the owner when it starts

- What friends say and choose while the host has companion dialogue off.
- How far apart players may go, and what the constant clock does when one of them reads.
- What a friend's death means: death is permanent.
- Whether a friend's character can come back in their own campaign.

## What it asks of everything built before

- **Nothing in core assumes one person in one place.** A new rule takes who acts as a parameter.
- **Everything that changes the game is an action** (`core/actions.ts`), as now, so that a host
  can receive one from someone else.
- **Any member of the party or Company can belong to any player** (M4).
- **Conversation is separate from its view** (`core/scene.ts` and the stage), so that more than
  one person can look at it and answer.
- The stage must be able to show a conversation that its own hero is not part of.
