# Combat

System 7 in the [design overview](overview.md#systems). Combat happens **in the
world, where the party stands**, turn by turn, in the spirit of Divinity:
Original Sin and Baldur's Gate 3 (the owner's decision, 2026-12-26). There is
no separate battle screen and no grid. Built in M3; numbers are first guesses
to be tuned with the random-play robot.

## From walking to fighting

- When a fight begins, the clock stops, the camera rises a little, and
  everyone within the **battlefield** (about 30 m around) joins in.
- How it began matters: a side that was not noticed acts first. Coming from
  high ground, by night, or through trees makes going unnoticed easier.
- The battlefield is the real land: its heights, trees, rocks, houses, water,
  and roads, from the same functions walking uses (`land.ts`,
  `wayfinding.ts`). Choosing where to meet an enemy is part of the game.
- What a fight does to a place stays: burnt grass, broken carts, the dead.

## A turn

Fighters act in order of **initiative** (Grace and a die roll), shown along the
top. On a turn a fighter has:

- **Movement**, in metres, spent freely before and after acting. Wading,
  climbing, and rubble cost double. Leaving an enemy's reach lets them strike.
- **One action**: attack, ability, use, help, shove, throw, talk, or flee.
- **One quick action**: drink, switch weapon, jump, or guard.

Hovering shows where one can go, whom one can reach, the odds, and why.

## Where you stand matters

| Thing | Effect |
|---|---|
| High ground (2 m or more) | Ranged attacks reach farther and hit more often; below, less often |
| Half cover (walls, carts, barrels) | 20% harder to hit from beyond it |
| Full cover (houses, trunks, cliffs) | Cannot be targeted from beyond it |
| Flanked (enemies on both sides) | Easier to hit |
| Darkness | Harder to hit from afar, unless the target carries light |

## Using the world

- **Shoving** moves someone 1 to 4 m, by Might against Might or Grace. Into a
  wall or an object: both take damage. Off a ledge: damage by the height
  fallen. Into deep water: they must swim, and armour drags. Into a fire: they
  burn.
- **Things have health.** Barrels, crates, carts, fences, doors, and small
  trees break, and what they were (cover, a way in, a dam of logs) goes with
  them. Loose things can be thrown.
- **Surfaces.** Fire spreads over dry grass, hay, wood, and oil, faster with
  the wind, and dies in rain and water. Water puts out fire and leaves mud.
  Oil and ice make people slip. Smoke hides.
- Everything in the world that can take part is **data**: health, weight,
  whether it burns, what cover it gives, what it leaves behind. A new barrel
  needs no code.

## Hitting and damage

- Chance to hit: `75% + 3 × (skill bonus − defence)`, then cover, height, and
  light; from 5% to 95%. Defence is `Grace + 2`, plus shields.
- Damage: weapon power + half the skill bonus, ± 20%, minus armour, at least 1.
- One hit in twenty is **critical**: half again as much, ignoring armour.
- Conditions: bleeding, burning, stunned, prone, weakened, marked, rallied.
- Abilities come from classes ([the starters](characters.md#the-starters)
  first), one each at class ranks 1, 2, 4, and 6, and cost
  **stamina** (`6 + Will`, 1 back each turn).

## Going down, and dying

- At 0 health a fighter is **downed** where they stand, and bleeds out after
  **3 of their own turns**. Being shoved, burnt, or struck brings it closer.
- An ally beside them can **steady** them (a Medicine test, or a bandage,
  which never fails) or drag them behind cover. Healing puts them on their
  feet.
- If the fight is won or fled in time, downed allies survive with 1 health and
  an **injury**. If they bleed out, or everyone goes down, they are dead for
  good.
- A hero alone who goes down may rise once in a fight with a Will test. Some
  enemies would rather rob than kill.

Injuries heal slowly and may fester untreated; treated by a healer or anyone
with the skill and supplies, they heal three times as fast. A severe one can
leave a scar.

## Enemies

- People fight to live, not to the last. They use cover and height, flank,
  shove those who stand near ledges, protect their leader, and flee or yield
  when losing. Yielding, robbing, sparing, and killing are all choices with
  consequences.
- Each decision scores a sample of places and actions with the same functions
  that show the player their odds. Enemies never know more than they can see.
- Beasts are simpler, and fear fire.

## Fighting movements

People's part of a fight on the stage (M3-04). The stage says what someone does (`Deed`, in
`src/ui/stage/fight/actor.ts`); `Person` (`fight/person.ts`) makes their figure do it, and answers
when it lands and how long it lasts.

**Chosen: keys as data, solved by the figure's own joints.** A movement is a short list of moments
(`figure/keys.ts`): where the hips, chest, hands, and feet are, with smooth curves between them that
never overshoot. Hands and feet are then put in place by the solver every figure already has, so one
blow fits every body, and both palms stay on a long handle. Not chosen: recorded animations (they
would need a skeleton like the recording's, a tool, and licences, and would not fit our short arms),
and movement by physics alone (weight comes free, but nobody can say when a blow lands).

**What gives weight.** The step comes first, then the hips, the chest, and the arm last. The blow is
the fastest part; it runs on past its mark, hangs there, and only then does the body gather itself.

**Blows** are in `figure/blows.ts`, three for each way of fighting (`Style`): sword, curved, fence,
chop, knife, great, katana, spear, pike, staff, fists. A weapon names its style in
`figure/pieces/weapons.ts`, and `bothHands` if it is held differently when the other hand is empty.
To add a blow, add an entry with its four times (wound up, lands, swung through, over), how far the
body turns, and the hands at the first three. The body turns by itself so that it lands straight ahead.

**When it lands.** `lands` is the moment the blow arrives. For a block, parry, or dodge it is the
moment they meet the blow, so start them that much before it.

**Lying** (`figure/lying.ts`, `figure/rest.ts`): the lowest point of the body, with what is worn on
the head, is measured each frame and rests on the ground.

**Looking at it.** The gallery shows any deed as a strip of moments, with a dark tile where it lands:
`gallery.html?show=deed&class=knight&deed=strike&variant=1&face=45`. `deed`, `variant`, `mainHand`,
`offHand`, `from` (degrees), `force`, and `after` (a deed before it) can be set; see
`figure/exhibits.ts`. `person.test.ts` plays every blow of every style and measures weapons in the
body, palms off handles, feet that slide, and anything in the ground.

## How it is built

| Part | Job |
|---|---|
| `src/core/fight/` | Pure rules: turns, movement, line of sight, cover, damage, surfaces, enemy decisions. All dice from the seed |
| `src/content/` | Weapons, abilities, enemies, objects, surfaces |
| `src/ui/stage/` | Fighters, objects, fire, and aiming aids in the 3D world |

The fight reads the world through one interface (height, what blocks walking
or sight, what stands where), so it can be tested on small made-up
battlefields, and handcrafted places can shape their own.

Order of work: movement and basic attacks in the world first; then cover,
height, and shoving; then objects and surfaces; then abilities, injuries, and
cleverer enemies.
