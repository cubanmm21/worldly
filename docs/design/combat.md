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

## What others do, and what was chosen

Written for M3-01 from knowledge of the genre, not from a new search.

| Question | Others | Chosen | Why |
|---|---|---|---|
| **What a turn holds** | D&D 5e and Baldur's Gate 3: movement, an action, a bonus action, a reaction. Original Sin 2: points for everything. XCOM: two actions, and shooting ends the turn | The first | Moving never competes with acting, so people walk about and use the ground. Points reward standing still and doing sums |
| **Hitting** | 5e: a d20 against armour. XCOM: a percentage with a list of reasons. Original Sin 2: nearly always hits | A percentage with reasons, from 5 to 95 | The player sees the whole sum before choosing. Certain hits would make cover and height worth nothing |
| **Armour** | 5e: harder to hit. Original Sin 2: a second bar of health that blocks conditions | Taken off damage; shields make hitting harder | Plate and a shield feel different. A second bar forbids tactics until it is gone |
| **Height** | Baldur's Gate 3: +2 or −2. Original Sin 2: more damage and range | ±10% and a quarter more range, for shots only | Worth a walk, never the only answer |
| **Cover** | XCOM: attached to squares, half and full. Original Sin 2: line of sight only | Half and full, found by lines from the eyes to legs, chest, and head | Gridless, and what the eye sees is what the rules say |
| **Flanking** | 5e: optional, a large bonus. XCOM: cancels cover | +10% in close fighting, from an angle of 120° | Rewards surrounding without deciding the fight |
| **Leaving reach** | 5e: one strike, once a round. Original Sin 2: only with a talent | As 5e, but not with a bow in hand | Makes a front line possible without a grid |
| **Going down** | 5e: death saves by dice. XCOM: a countdown | A countdown of 3 turns | Friends can plan around a number, not around luck |
| **Who acts when** | Baldur's Gate 3: friends in a row act in any order. Original Sin 2: sides take turns one by one | One by one, by initiative | Simple to show and to save. Friends in a row could share their turns later without changing the state |

## The rules as built

Built in M3-01, in `src/core/fight/`. All numbers are named constants at the top
of their file, or fields in the data. Where the design above was open:

- **Reach and shots.** Every weapon has a reach, or a good and a farthest range.
  A long shot is 15% harder, and so is one at someone lying down; an enemy within
  2 m makes any shot 20% harder. At night nobody unlit is seen beyond 16 m.
- **Run** is an action that gives a turn's movement again. **Flee** is the same
  and marks the runner: they are out when they come to the edge of the
  battlefield, or begin their next turn 16 m or more from every enemy.
- **A second weapon** strikes as the quick action, without the strength of skill.
- **Guard** makes a fighter 12% harder to hit until their next turn.
- **Shoving** can be done by anyone, 1 to 2 m. The Fighter's training makes it up
  to 4 m and 15% surer ("Trained at this"), for 1 stamina; without stamina they shove like others.
- **Falls** beyond 1 m do 3 damage a metre, and from 2 m on leave one lying down.
  A jump saves a metre. Running into something does 2, and 2 for each metre of
  the push that was left.
- **Deep water.** Nobody walks in by choice. Whoever is in it swims at three
  times the cost, cannot shoot, and tests Athletics each turn against going under.
- **Light weapons** (dagger, rapier, sabre, staff) use Grace if it is higher.
- **A held line** strikes and stops everyone who comes into reach or leaves it.
- **Beasts** die at 0; people and creatures are downed like anyone.
- **Quiet.** After 8 rounds in which nobody is hurt, both sides draw off
  (`parted`), so that every fight ends.
- **Losing to robbers** leaves everyone alive with 1 health and an injury.
- **Class rank** is not stored in a character yet, so `characterFighter` takes it
  (1 if left out): a new Fighter only knows Shove.

### Minds

A mind weighs up to about 60 places with `strikeOdds` and `shoveOdds`, takes off
what each place risks, works out the way to the best six, and adds a doubt that is
smaller the more cunning the enemy. An enemy that has gone out of sight and is
more than 10 m away is where it was last seen. Its doubt is not drawn from the
fight's dice, so it cannot foresee a roll. It never strikes the downed. Fear is
what they have lost, how the sides compare, and a little chance, against their
`nerve`.

### The classes' abilities

All are data (`abilities.json`), learned at class ranks 1, 2, 4, and 6. The first one carries a
class through its early fights, so balance rests on it. These are the abilities *for a fight*; the
ones for the road (Track, Inspect) are in [the starters](characters.md#the-starters).

| | Rank 1 | Rank 2 | Rank 4 | Rank 6 |
|---|---|---|---|---|
| **Fighter**: where people stand | Shove | Whirl | Charge | Hold the line |
| **Ranger**: distance and calm | **Careful aim**: needs half the movement and takes the rest; surer, harder, past half cover | **Slip away** (quick): nobody strikes as they leave | **Pinning shot**: weak, but the target cannot walk next turn | |
| **Scholar**: what others miss | **Weak spot** (quick): for 3 turns an enemy is hit more easily and more often critically, without armour, and their blows are foreseen | **Dress wounds**: health and an end to bleeding, for a bandage | **Flash powder**: blinds everyone within 2 m, better by night | **Rime**: the ground freezes, and whoever stands there may fall |
| **Wanderer**: anyone's dirty tricks | **Kick dirt** (quick): blinds one enemy up close for a turn | **Trip**: little harm, but down they go | **Second wind** (quick): some health back | |

**Kinds of ability** (`does`). `strike`, `hinder`, and `mend` were added, since no existing kind was
a better blow, a condition without a blow, or healing. `hold` became `stance`, which gives any
condition. Each is general: a new trick of these kinds is only data. Areas catch friends too.

**New conditions** (`conditions.ts`): *marked* (weak spot known), *blinded*, *pinned*, and
*nimble*. They end with the turn of whoever has them. Someone blinded or lying down cannot strike
at whoever walks away.

**In haste.** Whoever has walked more than half of their movement shoots 30% worse. It holds for
everyone with a bow, enemies too. Without it the best way to play a Ranger was to back away and
shoot each turn, which no enemy could answer (80% against two), and no price on Careful aim changed that.

**Not chosen.** The Ranger's Snare and the Scholar's Kindle wait for surfaces, since both leave
something lying on the ground. Healing that brings back the downed: that is what bandages and
draughts are for. A weaker bow: a Ranger who backs away still won
80% against two, and enemy archers became weaker as well.

### Balance

`npm run fights` prints this. 2026-12-26, 1000 fights each, 14 m apart in a clearing, level 1, class
rank 1, no draughts; wins and average rounds. Other seeds (`SEED=again`) agree within 3%.

| Alone against | Fighter | Ranger | Scholar | Wanderer |
|---|---|---|---|---|
| A bandit | 98%, 4.4 | 95%, 4.4 | 97%, 5.2 | 98%, 5.1 |
| Bandit and archer | 60%, 7.5 | 50%, 7.1 | 40%, 7.0 | 44%, 7.6 |
| Bandit and spearman | 54%, 6.3 | 55%, 8.1 | 46%, 6.7 | 42%, 7.5 |
| All three | 10%, 5.8 | 4%, 5.8 | 2%, 4.8 | 1%, 5.0 |
| Bandit captain | 69%, 7.4 | 28%, 10.2 | 81%, 7.5 | 46%, 10.1 |
| Two wolves | 100%, 4.1 | 99%, 3.7 | 100%, 4.5 | 100%, 4.4 |
| Old wolf and two wolves | 64%, 6.7 | 34%, 7.8 | 41%, 6.6 | 38%, 7.4 |
| Three goblins | 97%, 3.6 | 89%, 4.3 | 80%, 4.4 | 88%, 4.1 |

Before the abilities (400 fights each):

| Alone against | Fighter | Ranger | Scholar | Wanderer |
|---|---|---|---|---|
| A bandit | 99% | 99% | 84% | 94% |
| Bandit and archer | 53% | 54% | 13% | 19% |
| Bandit and spearman | 51% | 79% | 10% | 21% |
| All three | 7% | 2% | 0% | 0% |
| Bandit captain | 71% | 37% | 9% | 18% |
| Two wolves | 100% | 100% | 98% | 100% |
| Old wolf and two wolves | 69% | 36% | 11% | 19% |
| Three goblins | 95% | 98% | 66% | 82% |

- The goal: at least 90% against one, 35 to 60% against two, and nobody far better everywhere.
- Each class has an enemy that suits it: the Scholar undoes a captain's armour, and the Ranger,
  whose arrows it stops, should not meet one alone.
- The haste of enemy archers made them weaker, so the bandit archer has 20 health instead of 18.
- These are fights between minds, not people, on nearly open ground.
- A decision takes about 2 ms on average and under 9 ms in 99 of 100 cases, with three helpers at
  work on the same computer (budget: 10 ms). The longest took 24 ms; before the abilities it was
  22 ms. Most pause on the way.

## Connecting it

Everything is exported from `src/core/fight/index.ts`; use nothing behind it.

1. **Begin.** Make a field with `fieldOnLand(land, centre, more)`, where `more`
   tells what the stage planted (trunks, by `Standing`). Make fighters with
   `characterFighter` and `foeFighter`, and call `beginFight` with the game's
   dice. Keep the returned `fight` in the game state under `fightSchema`, and
   check a loaded one with `brokenFightReference`. The field is never saved: make
   the same one again, with the same trunks.
2. **Play events.** Every step returns `events`: play them in order
   (`events.ts` says how), then show the new state.
3. **The player's turn.** `currentFighter(fight).side` is `party`. For hovering:
   `reachOf` once a turn, then `planMove`, `strikeOdds`, `shoveOdds`,
   `planCharge`, `whirlTargets`; each gives a `problem` in words, or the result
   with its reasons. `problemWith` says whether any action is allowed now, and
   `act` does it.
4. **Everyone else's turn.** Run the generator `decide`, a pause at a time, over
   as many frames as it needs. `act` on each action it returns, in order. Stop and
   ask again when `problemWith` refuses one, or when the list is done and it is
   still their turn. Drop the rest of the list as soon as the turn has passed.
5. **The end.** `fight.ending` is set. `aftermath` says who lives, with what
   health and injury, the experience, and whether they were robbed; put its `rng`
   back into the game.

In the reducer, an action holds one `FightAction`; the state it returns holds the
new fight, and its events travel beside the state, not in the save.

**Left for later, and where it fits:** surfaces and breaking things change the
field, so wrap `Battlefield` with what the fight has changed and keep those
changes in the fight's state; `Standing.kind` is where an object's data will
hang. Throwing is an action. New abilities of the kinds there are need only data and an icon.
The real land is gentle: apart from bridges and mountains it has hardly a ledge,
so places meant for shoving must be built by hand.

## The controls

What lies over the 3D world during a fight (`src/ui/fight/`, M3-03). The world is
the picture, so everything sits at the edges and the middle stays free.

| Where | What |
|---|---|
| Top | Who acts after whom, the one acting now larger, and the round. Pointing at a card turns the view to them |
| Bottom | The one whose turn it is: health, movement, stamina, action and quick action, conditions; below that, what they can do |
| At the pointer | The chance, the damage, the reasons, where a shove leads, metres, and who gets to strike |
| Above the bar | The last thing that happened; the rest unfolds |
| Middle | Only once the fight has ended: how, and what that means |

**Keys.** 1 to 9 choose an action, 0 opens the rare ones, T lists the targets,
Space ends the turn or, while others act, hurries them, and Escape goes back one
step. An action keeps its key all fight long: help for a friend who goes down is
added at the end of the bar, or behind "More" if the bar is full, which then says
"help".

**Chosen, and why:**

- **The reasons are always beside the odds**, as in Baldur's Gate 3 and XCOM, and
  come from the same function as the dice. Showing only a number teaches nothing
  about cover, height, or flanking.
- **Costs are shapes:** a disc is the action, a lozenge the quick one, a bolt is
  stamina. The same shapes stand on the buttons and among what is left, so that no
  legend is needed. Sides differ in shape too: discs and flat cards for the
  party, shields and pointed cards for its enemies.
- **What is not possible stays in its place, grey, with the reason.** Hiding it
  would move everything else and hide what one could learn.
- **A picture above the word on every button** (M3-08), never instead of it. With up to
  eleven buttons a shape is found faster than a word, but nobody has to learn a sign for
  "steady". They are drawn in ink and flat washes, 28 pixels large; the asset ID is `fight.<id>`,
  and a test fails if an ability has none. Screen readers skip them.
- **A list of targets** offers every enemy with the odds, the way up to those out
  of reach, and the eight directions, so that a fight can be played by keyboard
  alone and with a screen reader. It calls the same actions as a click.
- **No question before ending a turn** that has an action left: it would be asked
  every round. Only fleeing and yielding ask, as they cannot be taken back.
- **Space does nothing for a moment after a turn begins,** so that hurrying an
  enemy never ends one's own turn.

**Its parts.** `view.ts` is all that the controls know of the stage. Pure and
tested: `names.ts` (numbers for those who are alike; use it for names in the world
too), `tell.ts` (events as sentences), `actions.ts` (the bar), `choices.ts` (the
list), `pointer.ts` (the words at the pointer, and where they go). Everything
drawn hangs on `FightControls.svelte`, which fills whatever lies over the world.

**Trying it without the 3D stage:** `gallery.html?show=fight` plays a real fight
on a flat map; `fightExhibit.ts` lists what the address can ask for.

## Enemies' looks

`raiseFoe` (`src/ui/stage/fight/foe.ts`) makes the body of any enemy in
`foes.json`, bit by bit, and gives back an actor (`actor.ts`). A seed decides
what is its own; the same seed always gives the same body.

| Enemy | Built from | What tells it apart |
| --- | --- | --- |
| Wolf, old wolf | The dogs' skeleton, gaits, and fur, with a wolf's measures (`animal/wolf.ts`) | Long legs, narrow chest, a ruff, a head held low, lips drawn back. The old one is bigger and grey, with scars and a torn ear. |
| Goblins | The skeleton people have, with a body and stances of its own (`goblinBody.ts`, `goblinDeeds.ts`) | Wide ragged ears that open forward, pale glaring eyes, a bristling hump, long claws, splayed feet. In a hurry it goes on all fours. |
| Goblins of the Rooks | The same body, with gear of its own for each rank (`goblinGear.ts`) | All wear a crow feather. Warriors have a worn sickle, others a pitchfork twice their height. The crossbow keeps one eye shut. The fire-thrower is singed on one side, with pots on its belt. The commando is black with soot and has two cleavers. Skreel has lost an ear, has a scar, and wears a plough horse's harness. Nib is smaller than the drum. |
| Goblin slinger | The same | Full cheeks, a coloured shawl, and a sling. It spits a stone into its palm before each throw. |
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
moment they meet the blow, so the stage starts them 0.19 seconds before it. In a jump people and
creatures raise their own bodies; the stage carries them along, and higher only over long gaps.

**Abilities** use movements there were: a kick for dirt (with a two-handed staff; otherwise the off
hand), `cast` for powder and frost, kneeling for wounds. `fight/puffs.ts` throws up the dirt, sparks, or
frost that `shows` in the data asks for. An ability that falls on a spot draws its circle on the
ground before it is used.

**Lying** (`figure/lying.ts`, `figure/rest.ts`): the lowest point of the body, with what is worn on
the head, is measured each frame and rests on the ground.

**Looking at it.** The gallery shows any deed as a strip of moments, with a dark tile where it lands:
`gallery.html?show=deed&class=knight&deed=strike&variant=1&face=45`. `deed`, `variant`, `mainHand`,
`offHand`, `from` (degrees), `force`, and `after` (a deed before it) can be set; see
`figure/exhibits.ts`. `person.test.ts` plays every blow of every style and measures weapons in the
body, palms off handles, feet that slide, and anything in the ground.

## Battles of a story

A battle is one long fight in stages, told as it is fought. It is data (`battles.json`; the shape and
its words are in `fight/battleData.ts`), run by `fight/battle.ts`. How a scene begins one is in
[narrative.md](narrative.md#battles).

**What others do, and what was chosen.** Total War and Divinity script big fights as triggers on a map;
Baldur's Gate 3 has allies act by themselves but one by one, which makes large fights slow; Octopath
splits a story fight into separate ones. Chosen: conditions and deeds in data, inside one fight, so
that wounds, fires, and the dead carry over from stage to stage. Not chosen: a script language (nobody
could check it), and commands for allies (they are people, not pieces).

- **Friends** fight with the same minds as enemies, by role: archer, shield, surgeon. They have a blue
  square where companions have a green circle, and a blue ring on the ground. Chance cannot kill someone
  marked `kept`; they get up after the stage. The story can.
- **Moments** come when their conditions hold (a round, who is down, how many are left). `sure` ones
  come before the stage ends in any case. A **set death** (`fall`) is played out: they run there or in
  front of the hero, say what they say, and are hit. It has no reward sound, and nothing calls it a
  failure.
- **Things** (`props.json`) can burn, be opened, or be dragged to safety. Fire spreads by chance to what
  is near. At a site a thing can *stand for* one that the place has (`stands`): it is then used where it
  is, and not drawn again.
- **Morale.** The drum calls back those who ran. When the chief falls, the band runs for the way out and
  is gone after two rounds.
- **Trying again.** A battle that is not won puts the party at its `retreat`. The cue that called for it
  can do so again, and stages whose flags are set are passed over.

**Keeping it quick.** Core decides up to four turns ahead while earlier ones are shown, and with more
than eight standing, turns of others overlap in three lanes at 1.3 times the speed. A turn of someone
else takes 1.2 s on average, and a round of the largest stage 14 s, without holding Hurry
(`staging.test.ts`). A decision in the crowd: usually 1.2 ms, 99 of 100 under 6.8, longest 8.1.

**What it costs to draw** is in [performance.md](performance.md).

`npm run battles` plays the camp of the Rooks. On 2026-12-26, with an ordinary player (every third
turn at random), 50 fights for each of the four classes; the ranges are over the classes:

| Way | Won, level 1 | Hero dead | Won, level 2 | Hero dead | Health left, both |
|---|---|---|---|---|---|
| Dawn | 88 to 98% | 2 to 22% | 88 to 96% | 2 to 8% | 60 to 72% |
| Infiltration | 100% | 0 to 8% | 100% | 0 to 4% | 75 to 82% |
| Lure | 90 to 100% | 2 to 10% | 96 to 100% | 0 to 8% | 67 to 77% |
| Loud | 90 to 98% | 0 to 14% | 90 to 100% | 0 to 14% | 63 to 74% |

With 50 fights, a number can be off by 5 to 10 points. It takes about 10 rounds and 155 turns. The hero
can die for good in a battle that the others win.

## The dead

Whoever dies or goes down falls limp (`src/ui/stage/ragdoll.ts`), pushed by the last blow, and lies
as the ground lies. Asked for by the owner: a fall that is always the same looks stiff.

**Chosen: a small solver of our own.** A body is about twenty weighted points at the joints and
corners of the trunk and head, held together by rods and moved in steps of a ninetieth of a second
(position based dynamics, as in Jakobsen's work for Hitman). Not chosen: a physics engine such as
Rapier (a megabyte and a dependency for one thing, and its bodies would have to be kept in step with
ours), and falls as movements (they fit neither slopes nor the side the blow came from).

- **Joints have limits:** hinges for elbows and knees, cones for the rest. A limit takes speed away
  and never gives any, or the body bounces up again.
- **Life leaves it over a moment:** muscles hold the last pose at first and let go, so that people
  crumple instead of dropping like a sack.
- **What is held comes loose** and falls beside the body, lying on its real edges.
- **It ends.** A body that is still, or has fallen for five seconds, rests and costs nothing.
- **The downed** fall in the same way. When they rise they gather themselves for 0.45 seconds, from
  how they lie to how the movement begins, face up or face down.
- A fight that is opened again shows the dead lying already.

What is particular to a kind of body is data: `figure/personLimp.ts`, `animal/dogLimp.ts`, and `LIMP`
in `fight/goblin.ts`. A new creature needs its points, its rods, and its limits, and no new code.

## How it is built

| Part | Job |
|---|---|
| `src/core/fight/` | Pure rules: turns, movement, line of sight, cover, damage, surfaces, enemy decisions. All dice from the seed |
| `src/content/` | Weapons, abilities, enemies, objects, surfaces |
| `src/ui/stage/` | Fighters, objects, fire, and aiming aids in the 3D world |
| `src/ui/fight/` | [The controls](#the-controls) |

The fight reads the world through one interface (height, what blocks walking
or sight, what stands where), so it can be tested on small made-up
battlefields, and handcrafted places can shape their own.

Order of work (the rules of the first two steps, and part of the last, are done): movement and basic attacks in the world first; then cover,
height, and shoving; then objects and surfaces; then abilities, injuries, and
cleverer enemies.
