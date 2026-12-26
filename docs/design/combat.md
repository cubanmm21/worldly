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

## Enemies' looks

`raiseFoe` (`src/ui/stage/fight/foe.ts`) makes the body of any enemy in
`foes.json`, bit by bit, and gives back an actor (`actor.ts`). A seed decides
what is its own; the same seed always gives the same body.

| Enemy | Built from | What tells it apart |
| --- | --- | --- |
| Wolf, old wolf | The dogs' skeleton, gaits, and fur, with a wolf's measures (`animal/wolf.ts`) | Long legs, narrow chest, a ruff, a head held low, lips drawn back. The old one is bigger and grey, with scars and a torn ear. |
| Scrattlings | The skeleton people have, with a body and stances of its own (`scrattlingBody.ts`, `scrattlingDeeds.ts`) | Wide ragged ears that open forward, pale glaring eyes, a bristling hump, long claws, splayed feet. In a hurry it goes on all fours. |
| Scrattling slinger | The same | Full cheeks, a coloured shawl, and a sling. It spits a stone into its palm before each throw. |
| Bandits | People, in the outfit of the data (`outlaw.ts`) | Stern, scarred, or sooty faces, uncut hair, faded cloth. From afar: a bare head and an axe, a wide helmet and a spear, a green hood and a bow, a red fur cloak and a shield. |

- **Chosen:** new measures and coats on skeletons that already move well. A body
  modelled by hand would need its own movements, and would not match the rest.
- **Nobody small is a bandit.** People of the short races look like children
  from the height of the camera, so bandits are at least 95% of the usual height.
- **Nothing added for looks may count in a fight**: only pieces that are neither
  weapons nor armour.
- Limits: 11,000 triangles near and 3,500 far (`coarse`). `npm run cost` lists all.
- To look at them: `gallery.html?show=foe&foe=wolf&deed=strike&at=0.3&seed=2`; the
  other options are at the top of `fight/exhibits.ts`.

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
