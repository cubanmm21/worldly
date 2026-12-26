# How we work: methods that proved themselves

The rules are in [CLAUDE.md](../CLAUDE.md). This is the shorter, living list of
*how* to do things quickly and well here, each learned from something that went
slowly or wrong. The owner asked for it (2026-12-26): once an inefficiency is
found, it is written here and not repeated.

**Who reads it.** Most work happens in one long session with the owner, whose older
parts get summarised, so what is not written down is lost. Helpers (subagents) start
without the conversation and know only the repo's rules and their brief. So read
this at the start of a session and after a summary, and **give every helper a link
to it in its brief**.

## After every finished task

Take a minute: what was slow, redone, or judged wrong? Fix the cause, add a line
here, or bring it to the owner if it is their decision. Take a line out once a tool
or a test makes it unnecessary.

## Build systems, not pieces

- Before a second copy of anything, make the shared maker, and describe each case
  with a few numbers or a line of data. A new hairstyle is an entry in `LOOSE`
  (`figure/hair.ts`), a furry animal is `"fur": "long"` in its data, and a fur trim
  is one call of `furTrim`.
- When a maker improves, move the old uses to it in the same change, or list in
  the plan which ones still wait and why.

## Tools to use instead of writing one again

| For | Use |
|---|---|
| Pictures of people, animals, and pieces, side by side | `npm run pictures -- out/<sheet> "<name>=<gallery query>" ...` |
| A conversation, at any moment, with anyone | `gallery.html?show=play&talk=miguel&hour=22&second=6`; the options are in `playExhibit.ts` |
| What a figure costs to build, against the last run | `npm run cost`, once before a change and once after |
| Arms, hands, and weapons that pass through the body | `npm run clipping`; `GEAR=two` or `GEAR=shield` for one of them, both at once in two shells |
| Frame time in a village or city | the trials in `src/ui/stage/trials.ts` |
| How often heroes win fights, and how fast enemies decide | `npm run fights`, before and after changing a weapon or foe |
| Many edits by script | `scripts/edit_code.py`: ignores layout, and writes nothing unless every edit fits |
| Shapes with real relief (weapons, plate, buckles) | Blender, `tools/blender/` |

## Measuring

- Take the "before" picture and numbers first; afterwards they are gone.
- Give every measured build a look of its own. Figures that look alike are kept, so
  the second build of the same one costs nothing and says nothing.
- Measure the case you mean. Grips for two hands were first measured on a knight with
  a shield, and the numbers meant nothing.
- When one step is slow, print every step's time first. Finer mail was blamed for a
  slow suit; it was a sum done seven times for each point, and no pause between plates.
- Frame times right after loading a world are up to twice as slow as settled ones.
  Run each trial until two runs agree, with nothing else running.

## Judging by eye

- Check types before taking pictures (`npx tsc --noEmit -p . && npm run pictures ...`):
  a sheet of a page that did not load is a minute lost.
- Look from the front, from behind, in motion, from afar, and with a hat on.
- Show the owner one small, finished example before a look goes on everything.

## Modelling in Blender

- Describe a new helmet, shield, or weapon as a list of `Solid`s and call `make` in
  `tools/blender/kit.py`. It lays out, bakes, paints, and writes them.
- Dark, ragged patches on a finished model mean that the fine shape stands out further
  from the simple one than the bake looks (`lift`). They are not dirt or clipping.

- A part whose picture repeats (`copies`) needs `alone=True`, or the shade of whatever
  touches one copy shows on all of them.
- A part that bakes nearly black is usually inside out: `u` must run right and `v` up as
  seen from outside, and a shape open at one end should not be `closed`.
- Shared shapes: `laid.py` for armour laid around a body, `rows.py` for bands of scales or
  plates, `rods.py` for anything that runs along a line, `leather.py` for buckles and studs.
- Never hang swinging skirt pieces inside a mirrored `within`: the bones are chosen before
  mirroring, so the right side follows the left leg. Mirror the angle instead.
- Clipping is measured at corners only, so a finer model reads a little worse than a coarse
  one of the same shape. Compare shapes, not only numbers.

## Bringing helpers' work together

- Pieces that each keep to their budget can break it together: the warden wore three new
  sets and went over. After a merge, test the whole figures, then look at them all on one sheet.
- Play the merged game. Each part passed alone, yet the courier no longer reached the hero
  in one world, because the way there had changed. Whoever walks uses `Walker`, which goes
  around things; never move a person in a straight line.
- `scripts/pictures.mjs` adds `hour=15` by itself; look at the clock before judging dusk.

## Side by side by default

The owner's rule (2026-12-26): one thing after another is too slow, so work is split
among helpers whenever it can be. One suit of plate took most of an hour alone.

- Make **one** finished example and the shared tools first. Then give out all the rest
  at once, and judge it together.
- At the start of every task, ask: which parts touch different files and do not wait
  for each other? Those go to helpers in worktrees of their own, on branches of their own.
- Write one brief in the plan, with the measure, limits, files, and what done means,
  and give each helper only what is special about its part.
- While helpers work, the main session does something else that is on the roadmap.
- At most five at once that use Blender or take pictures: they share one graphics card.

## Speed

- Before a push, run the very commands CI runs (`npm run check`, `lint`, `format:check`, `test`):
  `svelte-check` alone calls warnings a success, and CI does not.
- Run checks that do not depend on each other at the same time: types, lint, and
  the tests of the folders that changed. Run the whole suite before a merge.
- Building a figure is the slow part of a test (a tenth of a second or more). Build it
  once and try many things on it.
- Give a helper work with files of its own, and say which those are. Work that
  touches the same files, or that needs one eye for the look, stays in one pair of hands.

## Fights, and anything else that is played from events

- Test the showing against the rules: play whole fights with stand-in actors that only note
  what they are told, and after every action compare what is shown with what core says
  (`staging.test.ts`). It found nothing the day it was written, and will later.
- Agree on the contract between the parts first (`actor.ts`, `view.ts`), with a stand-in for
  each part that is not there yet. Then rules, movements, creatures, and controls can be built
  at the same time, and the whole can be played long before they are done.
- Put the parts together early and look at **when** things happen: a jump that raised itself was
  also raised by the stage, and a block began when the blow had already landed. Both parts were
  right alone, and every test passed.
- Judge a movement as a strip of moments beside each other, and measure every blow by a test at
  exactly the moment it lands. Stills chosen by hand hide the bad ones.
- Joint limits of a ragdoll must take speed away. If they only push back, the dead jump up.
- To blend from one pose to another, never blend towards the bone's own place unless something puts
  it there again each frame: it then walks towards itself and never arrives. A shield ended up
  floating beside the hand.
- A change that gives other worlds from the same seed is worth a look over 40 seeds at once: it
  found a broken bridge and a camp in a pond that three seeds never showed.
- A mind that plays the hero as well (`decide`) lets a whole fight be watched in seconds.

## With several helpers and the editor (2026-12-26)

- **The browser pane keeps about three tabs.** A fourth closes someone else's. Let at most three
  helpers look at pages at once; the others work on rules and data first.
- **Give looks a name, not a place in a row.** Dice thrown one after the other mean that adding one
  thing changes all that come after it. Seed each thing by its own name.
- **Contracts first, then helpers.** The shared schema, files, and saving were written and tested before
  the two rooms were begun side by side. They joined without a conflict.
- **What the owner changes by hand is never refused by a test.** Tests check what was built; the editor
  warns, and the owner decides.
- Measure a posed figure only after updating its matrices and skeleton, point by point. Keep one
  WebGL renderer for the life of a page, and a fixed number of lamps.
- Scripted clicks come without a movement first, so a press must read its own position.
- On Windows, stopping `npx vite` can leave its process on the port. Check, and stop only your own.
- Stop the stage's own draw loop when taking pictures at set moments, or the same second looks
  different each time. A tab in the background draws no frames: drive `stage.draw` by hand there.
- Run at most three headless browsers at once. With six, pictures time out.
- **Search cheaply first.** Building the land of a world takes over a second, its map a few
  thousandths. Looking for a world for the story went from 60 to 1,800 worlds in the same time by
  asking the map before the land.
- When one class is too strong, look for the habit that wins (backing away and shooting) before
  changing its numbers. Eight changes of price did nothing; one rule fixed it.
- After edits by script, a running vite server can go on serving an old file. If a change does not
  show, `curl` the module from the server first, then restart it.
- **To look at any spot of a site:** `npm run pictures -- out/x "a=show=play&site=rooks-hollow&spot=rim&hour=7"`,
  with `flags=`, `beaten=`, and `heading=` for its states. `measure=1&crowd=25` prints frame times to the
  console, but only a browser pane keeps real time: the pictures script runs on a virtual clock.
- `GROUP`, `CLASS`, `RANK`, and `SEED` narrow `npm run fights`, so its rows can run side by side.
- **Looking at a place in a hidden browser pane:** set `session.game.position`, fill `explored` (or fog
  covers it), then call `worldly.stage.draw(time)` in a loop, 17 ms further each time, until
  `stage.busy` is false. Only then take the picture.
- `conditions.ts` and `effects.ts` must not import a file that uses their schemas at its top level, or
  loading fails with "reading '_zod'". Give the part of the state a small file, as `guardLog.ts`.
- CSS `rotate` comes before `transform` and turns a `translate` too. Rotate a pseudo-element instead.
- Load a save made in the middle of a fight, a scene, and a film. It found what no test had.
- Test what takes minutes (walking home, a column breaking up) by running its stage part in vitest, in
  steps of 0.1 s with nobody watching. It takes seconds, and pictures cannot show it.
- `src/core` has no sine, arctangent, or `Math.hypot`: turn a direction by the half-angle fraction
  (`turned` in `posts.ts`). Run lint before building on new core code.
- New armour or a held thing also needs numbers in `armour.json` or `weapons.json` and a place in the
  editor's catalogue. Look at every new pose in a skirt, up close.
- For frame times open `gallery.html?show=play`, run `delete worldly.stage.draw`, then `runTrials()`.
  Pictures without a window use a clock of their own.
- Make a large layout with a small script that checks for overlaps and draws a map, then let the real
  tests judge it. In tests over hundreds of things, work out the plan once.
- Where a near and a far shape swap, light both the same way: the seam came from the light, not the
  shapes. Fill dense planting with a low, uneven body and put a few real blades on top.
- After a merge that changes modules, restart Vite before believing an error in the page.
- Before placing anything on a road, look up where the story's people stand, and run the story's tests:
  one bridge parapet on one person's spot broke 17 of them.
- The drawn ground is coarser than `heightAt`. Beside a steep bank take heights from the middle of the
  road and cover the edge with a kerb. A thing's y = 0 is the ground under its own middle.
- Look at caves from inside every passage, not only the rooms: that is where rock hid the hero.
- Joining tables that several branches added to: by ID, with base, ours, and theirs, never by text. Take
  either side of a generated schema and run `npm run generate`.
- Balance with a player who errs (`HOW=ordinary`), not only with minds on both sides: minds won 93 to
  100 % where an ordinary player won 75 to 100 %.
- Before tuning a slow frame, hide whole groups and measure again, and count meshes: each that casts a
  shadow is drawn twice. Bodies at rest should cost nothing.
- The first scene of a sitting measures slow, since the world map is surveyed in the background. In the
  gallery `stage.draw` does nothing until the exhibit has finished playing.
- Do not edit source while pictures are being taken: the rest come out blank. Look at the file sizes.
- Flags that choose a scene's text must be set before the scene, not by its first passage.
- Two banks close together turn a creek into a gorge: cut a wide, shallow valley first and the creek
  inside it. Whoever moves the ground checks trees placed by hand against the ways.
- **A shader that Direct3D cannot take** fails without a message, and then every WebGL context of the
  browser is lost. Link halves of it in a bare context until the line is found; ours was one `else if`.
  Restart the headless browser afterwards.
- Judge a great picture on the finished land. The dark grass of the crest did more for the fire than any
  flame. What is right before the eyes of someone who looks into a fire is black.
- Flat dark rectangles on grass look like graves. Fray the edge, and mix three tints.
- Rerun the tests of `storyFixtures.ts` after adding a data table: the sample shares the real ones.
- Judge whether a camera is calm by numbers: draw frames with a clock of your own while a key is held, and
  look at how much its speed changes from one frame to the next. A plain exponential blend starts with a
  jerk; a damped spring does not.
- In the gallery's play exhibit, `before=0` puts the hero on a named spot. Otherwise they stand seven
  metres in front of it, often inside a house. `hold=KeyD&play=3` walks.
- Things on walls that may be cut away need faces only toward the room, or they float when seen from behind.
- Many animals of one kind: one instanced mesh with their bones in a texture, not a skeleton for each.
- What is made only "in the time left of a frame" may never be made during a battle. Give it a small share.
- Walk the whole way in simulated time with a player that follows the marker, answers, and presses E. It
  found in minutes what no test saw: a talk left blank behind a film, and Calt answering for the tree.
- After setting `session.game` by hand, wait a moment before drawing, or people and clouds are still on the
  way. To see whether somebody is there twice, count skinned meshes near the spot.
- A storyboard from the states that the test reader goes through shows the whole story on seven sheets.
- **Play the story as a player would, from its first scene to its last.** Every scene had been seen alone
  and was fine; only walking through showed a talk that stayed blank after a film, tasks that stayed on
  screen over the burning village, and dogs that were merry in the ash.
- **Many bodies of one kind:** sculpt a few moulds and cast them (`mouldGoblin`, `castGoblin`). A mould takes
  110 to 300 ms, a cast 1 to 6 ms.
- **When a ground is closed to the player,** test it against the ways the story uses.
- **In a hidden browser pane** `requestAnimationFrame` hardly runs. Call `draw` in a loop, and read one pixel
  back so that the time counts the graphics card's work too.
