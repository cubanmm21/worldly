# Performance and motion

How the game stays smooth on ordinary computers, and how loose things move.
Researched and measured on 2026-12-26. **Not yet tried on a laptop:** the
numbers marked "to confirm" are starting points until someone has.

## Budgets (to confirm)

| | Integrated laptop, 60 fps | Desktop, 60 fps |
|---|---|---|
| Internal resolution | 720p to 900p | 1080p to 1440p |
| Draw calls, shadows included | 250 (most 400) | 800 (most 1,200) |
| Triangles, shadows included | 0.8 M | 3 M |
| Textures / render targets | 100 / 150 MB | 300 / 400 MB |
| Main thread | 7 ms, of which building at most 3 | 6 ms |
| of which figures and cloth | 1.5 ms | 2 ms |
| GPU | 12 ms | 10 ms |
| Slowest 1% of frames | under 25 ms | under 20 ms |

Measure with the median, 95th, and 99th percentile frame, draws, triangles,
programs, and textures (`renderer.info.autoReset = false`, because
post-processing renders many times a frame). Fixed scenes: town at noon, town
at night, forest, a run across country, and zoomed all the way out.

## Measured

On an RTX 2070 at 1440 x 900, on High. Milliseconds are the usual and the slowest
5% of frames; "whole" waits for the graphics card, "work" is the main thread.
F3 shows the same numbers while playing; `src/ui/stage/trials.ts` runs these
scenes (its opening comment says how). Run it before and after any change to
the stage.

| Scene | Before: whole / work | Draws, triangles | After: whole / work | Draws, triangles |
|---|---|---|---|---|
| Village, noon | 9.0, 10.7 / 4.0, 5.5 | 236, 0.87 M | 9.2, 12.4 / 4.7, 6.6 | 250, 0.84 M |
| City, noon | 16.3, 18.4 / 10.2, 11.8 | 111, 0.91 M | 6.6, 9.1 / 2.9, 4.2 | 150, 0.71 M |
| City, night | 7.2, 15.0 / 3.3, 10.1 | 94, 0.85 M | 6.4, 14.1 / 3.2, 9.3 | 135, 0.65 M |
| Forest | 10.6, 13.8 / 3.2, 4.8 | 320, 1.69 M | 7.8, 9.9 / 3.1, 4.0 | 325, 1.25 M |
| Running | 9.8, 11.6 / 3.1, 4.6 | 338, 1.64 M | 7.8, 10.6 / 3.1, 4.6 | 345, 1.22 M |
| From afar | 6.8, 8.6 / 2.8, 4.1 | 84, 0.37 M | 6.2, 8.8 / 2.5, 3.5 | 104, 0.18 M |
| The map | 5.2, 7.4 / 2.3, 3.4 | 39, 0.06 M | 4.7, 7.6 / 2.1, 3.2 | 38, 0.06 M |

*From afar* and *The map* measured the old far 3D view, which is gone. These
took their place on 2026-12-26, on a **wholly uncovered world**:

| Scene | Whole / work | Draws, triangles |
|---|---|---|
| Under the clouds | 10.2, 13.0 / 6.2, 7.9 | 364, 1.05 M |
| Map, near | 3.6, 6.1 / 0.6, 1.0 | 4, 0.01 M |
| Map, whole | 2.8, 5.4 / 0.6, 1.2 | 4, 0.01 M |

**Soldiers**, 2026-12-26, on the same machine while it was busy with other work, so compare only
within the table. "Soldiers" is the time spent on them each frame, usual and slowest 5%:

| Scene | Without them: draws, triangles | With them | Soldiers |
|---|---|---|---|
| Camp, noon | 232, 0.68 M | 258, 0.79 M | 0.8, 1.1 ms |
| Camp, night | 230, 0.67 M | 253, 0.78 M | 0.7, 1.3 ms |
| Village, noon | 257, 0.89 M | 272, 0.99 M | 0.8, 1.0 ms |
| Column of about 30 with two carts | not measured | 212, 0.52 M | 1.0, 1.3 ms |

A named figure has 6,500 to 10,000 triangles (1,900 to 2,900 from afar), a soldier 5,200 to 6,800
(1,600 to 2,000).

- Surveying the whole world for the map takes about a second of work in all,
  spread over some 140 frames, and happens once per sitting.
- Scrolling from the street to the map and back, three times over: usual frame
  8.3 ms, slowest 1% above 13.6 ms.
- Ten trips to far places and back: textures (59) and programs (37) do not
  change. Shapes level off, 814 after five trips and 743 after ten, as the
  ground lets go of squares left behind. The heap goes from 407 to 453 MB.

When Ashfield grew from a small village to 90 buildings and 114 fields (2026-12-26), measured in
a headless browser at the same size, while other work ran on the same machine:

| Scene | Before: whole / work | Draws, triangles | After: whole / work | Draws, triangles |
|---|---|---|---|---|
| Village, noon | 18.7, 21.9 / 10.4, 12.5 | 153, 0.49 M | 13.9, 17.0 / 10.3, 13.4 | 148, 0.57 M |
| Under the clouds | 20.1, 27.9 / 12.0, 14.1 | 301, 0.91 M | 16.6, 20.1 / 10.9, 13.1 | 293, 0.94 M |

It costs about the same, because small parts (`Mason.detail`) are left out beyond 85 m, crops far
away are one long low row each, and the model is cut into blocks that are culled by themselves.

When the wild land was given its own growth and places (2026-12-26), in a headless browser while
other work ran on the same machine, so that times differ by a few milliseconds between runs:

| Scene (hero on the wood path) | Before: whole | Draws, triangles | After: whole / work | Draws, triangles |
|---|---|---|---|---|
| South wood | 9.2, 12.1 | 297, 0.93 M | 14.9, 17.6 / 9.6, 11.6 | 260, 1.02 M |
| Ford | 6.8, 9.4 | 329, 1.09 M | 11.7, 15.3 / 6.9, 9.0 | 278, 1.21 M |
| Middle | 9.0, 11.2 | 330, 1.12 M | 10.5, 12.1 / 6.3, 7.7 | 297, 1.35 M |
| North | 9.5, 13.0 | 321, 1.27 M | 12.3, 17.5 / 7.7, 11.4 | 312, 1.58 M |
| Crest, looking south | - | - | 17.1, 23.7 / 11.6, 18.4 | 636, 1.75 M |

The south wood was measured first in its sitting, and a profile shows that the map of the world was
still being surveyed behind it. The crest looks over the whole village, and is the dearest view.

Low draws the village with 0.48 M triangles and the forest with 0.83 M. Runs
differ by up to a millisecond or two, so the village has not changed: it is
bound by its figures and draws, which is where to look next.

The Rooks' Hollow at 8:00, with 25 goblins about, on a machine that was busy with other work
(median of 200 frames, waited for; the window of the browser pane):

| Scene | Rough camp | Finished camp |
|---|---|---|
| From the rim | 11.2 ms, 305 draws, 1.21 M | 12.7 and 13.7 ms, 380 draws, 1.48 M |
| In the middle, in a fight | 18.9 ms, 308 draws, 1.21 M | 22.5 and 18.4 ms, 365 draws, 1.44 M |
| Far room of the cave, night, no goblins | not measured | 10.0 ms, 307 draws, 1.44 M |

The battle itself, there, with 15 standing and 31 bodies in view (window 1482 x 1249): 12.8 to 13.4 ms
for a frame, 413 draws, 1.69 M triangles. Without its bodies 11.6 ms, 339 draws. Its own work takes about
5.7 ms of a frame: posing, and up to 3 ms of thinking while others act. Two things were wasteful: four
goats in their pen were 72 meshes, each drawn again for its shadow, and are 4 now; and dead goblins
were posed anew in every frame, and now rest.

The march, on the north road at 9:00 (median of 200 frames, waited for, window 1482 x 1249, one run each):
13.6 ms, 270 draws, 0.81 M triangles with Calt and his six around the hero; 10.8 ms, 123 draws, 0.26 M
on the same spot without them.

Goats, the great room, and the gate (2026-12-26; window 1482 x 1249, a machine busy with other work, so
times are rough):

| Scene | Before | After |
|---|---|---|
| Kingstead's pen, 31 goats | 153 draws, 0.44 M | 157 draws, 0.49 M; with goats 16.9 ms, without 16.3 ms |
| The great room, by the table | 14.8 to 16.1 ms, 150 to 153 draws, 0.51 to 0.53 M | 11.4 to 14.2 ms, 157 to 161 draws, 0.56 to 0.58 M |

The herd's own work is 0.75 ms a frame for 31 goats. Their shape is made once, in about 235 ms spread
over frames.

Found by measuring, and worth remembering:

- Whatever makes things only in the time left in a frame may never get any in a battle. The cast
  always has 1.2 ms (`LEAST` in `cast.ts`).
- Every action once rebuilt the whole 3D world (`WorldView.svelte` now raises
  an alarm if that happens again in development).
- Ground near a city went through every street and house for every point.
- A long search for a way took 47 ms in one frame; people were sculpted whole
  in one frame. Both are now spread out (`seekWay`, `raiseFigure`).
- Shaders were thrown away with the last town in reach, and compiled again at
  the next. Materials shared by many are now kept as long as the world is.

**The great fire** draws less than the whole village, but takes about 3 ms more from the hill:
[fire.md](fire.md#measured).

## What we do, in order

Done: 1 to 5, 7 to 9, and most of 6 and 11. Left of 6: a simple version of a
town for far away.

1. A measuring overlay and the fixed scenes.
2. The scene gets its own multisampled target; the passes after it do not.
   (`post.ts` gave both of the composer's targets 4x samples, so every pass
   paid for them.) Merge passes and blur at half size.
3. Graphics settings with presets, and dynamic resolution as the safety net.
4. Steady shader variants: shadows and lamps are turned down, not taken away,
   when zooming, so nothing recompiles; shaders are warmed up while loading;
   daytime lamps cost nothing; an encounter's figure leaves the scene when
   its encounter does.
5. Shadows: 2048 by default, snapped along the light's own axes, with the sun
   moving in small steps so edges do not crawl.
6. Towns in blocks of about 40 m, so that out-of-view parts are culled, and a
   simple version of a town for far away.
7. Figures with less detail by distance, animated less often farther away,
   and not at all out of view.
8. Grass: a density setting, fewer cards far away, smaller vertices.
9. One shared time budget for building ground, nature, towns, and figures.
10. Spring bones (below).
11. No new objects every frame in hot paths.
12. Grass that remembers feet, then stones that can be kicked.

Afterwards: workers for pure data (ground, grass, and town arrays; bundled
files, never blobs), noise from a small texture, and a message when the
graphics context is lost.

**Already good:** instanced trees and grass, baked far trees, terrain detail by
distance, texture atlases, shared shaders, streaming of nature.

**Chosen against, and why**

- *A physics engine (Rapier):* needs WebAssembly, which our content security
  policy blocks, for things a few lines do well enough. Revisit only for
  ragdolls or stacking.
- *Full cloth simulation:* chains of bones look as good at our camera distance.
- *Occlusion culling:* a raised camera sees over most things.
- *Cascaded shadow maps:* three.js's version replaces the shader hook that
  `look.ts` relies on.
- *Compressed textures:* ours are small, generated pixel art.
- *Depth pre-pass:* doubles vertex work.
- *WebGPU:* every custom shader would have to be ported. Keep all shader
  changes behind `dress()` so that it stays possible.
- *Rendering in a worker:* input, labels, and the interface live on the main
  thread.

## Presets (to confirm)

| Setting | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Most pixels per point | 0.75 | 1 | 1.5 | 2 |
| Least share of that when slow | 65% | 70% | 70% | 100% |
| Edges | 2 samples | 2 | 4 | 4 |
| Shadows | 1024, every other frame | 2048 | 2048 | 4096 |
| Lamps | 2 | 4 | 7 | 7 |
| Grass density / range | 35% / 45 m | 65% / 58 m | 100% / 72 m | 100% / 95 m |
| Full trees / far trees | 70 / 500 m | 100 / 700 m | 135 / 900 m | 180 / 1,200 m |
| Townsfolk | 50% | 75% | 100% | 100% |
| Character detail | low | medium | high | high |
| Hair, gear / cloaks move | hero / 14 m | 18 / 43 m | 34 / 68 m | 50 / 94 m |
| Most loose stones | 24 | 60 | 110 | 200 |
| Glow / focus blur | on / off | on / half size | full | full |

Also offered: fullscreen, frame cap, brightness, reset, a frame counter, and
reduced motion (following the system setting at first). Never choose by the
graphics card's name: WebKit hides it. The first time, the living picture
behind character creation is measured, and its frames choose the preset. After that only the
resolution adjusts itself: down after half a second over budget, up after
three with 15% to spare, 5% at a time. Suggest a lower preset; never switch
silently.

## Loose things: hair, cloth, and gear

Neatness comes from restraint: short chains, roots fixed to the body, narrow
limits, a strong pull back to the pose, and few colliders. The top 30 to 40%
of hair never moves; only ends and locks behind the ear do. This follows the
VRM spring bone standard, extending `figure/sway.ts`.

**Step** (`figure/springs.ts`). A frame is split into steps of at most 1/60 s,
at most 4 of them. For each joint from root to tip: pull it towards its pose,
add gravity, wind, and the body's own movement, slow it down, hold it at its
length and within its limit, then push it out of colliders. Being pushed out
takes away the speed into the thing and adds none.

The numbers for each kind of thing are `FEELS` in `figure/sway.ts`. They were
tuned by eye on every pose. A cloak's flutter must stay well below its own
swing, or the two build up and it drops flat in the middle of a run.

| Hangs | Bones | Stays clear of |
|---|---|---|
| Cloak | 3 columns of 3 | arms, back, heels, the spread of skirts |
| Hair at the back | 3 | back or cloak |
| Side locks, twin braids | 2 each side | chest |
| Long beard, necklace | 1 each | chest |
| Belt things, pack, quiver | 1 each | held clear by the legs' pose |

Bones that nothing worn uses are not worked out. Skirts follow the legs.

**Start again at rest** on the first frame, a change of outfit, a gap of over
0.25 s, or any number that is not finite. Moving the whole figure cannot
disturb anything, because all of it is worked out in the figure's own space.

**By distance** (`looseRange`, part of the People setting): everything moves
within it; a little farther only cloaks do; beyond that nothing. The hero and
whoever is in a dialogue always have everything. It costs about 0.1 ms a
person, pose included.

## Grass and stones

- **Grass** reads a small wrapping map (64 x 64 over 32 m around the hero)
  that holds which way and how much it is pushed. Feet stamp it on the CPU
  (`nature/trail.ts`); it springs back as `e^(-2.5t) * cos(9t)` over about 1.5 s, and uploads only
  while something is moving. No loop over walkers in the shader.
- **Stones** (`nature/pebbles.ts`) are one instanced pool, for looks only and never saved: gravity,
  ground, a bounce of 0.25, rolling friction, sleep below 0.05 m/s, a push
  from feet of at most 2.5 m/s, and no contact between stones.

## Sources

VRM spring bone 1.0 and its limits; three-vrm; "Fix Your Timestep" (Gaffer);
"Small Steps in Physics Simulation"; Epic on cloth teleports, animation
optimization, and HLOD; Microsoft on shadow map stability; Intel's Xe-LP
guide; MDN WebGL best practices; the three.js manual; Tauri on Linux graphics;
PlayStation Blog on Ghost of Tsushima's effects; Xbox accessibility guideline
117.
