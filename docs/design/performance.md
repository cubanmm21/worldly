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

Low draws the village with 0.48 M triangles and the forest with 0.83 M. Runs
differ by up to a millisecond or two, so the village has not changed: it is
bound by its figures and draws, which is where to look next.

Found by measuring, and worth remembering:

- Every action once rebuilt the whole 3D world (`WorldView.svelte` now raises
  an alarm if that happens again in development).
- Ground near a city went through every street and house for every point.
- A long search for a way took 47 ms in one frame; people were sculpted whole
  in one frame. Both are now spread out (`seekWay`, `raiseFigure`).
- Shaders were thrown away with the last town in reach, and compiled again at
  the next. Materials shared by many are now kept as long as the world is.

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
| Cloth and hair | hero only | near | full | full |
| Grass trails / stones | off / 0 | on / 32 | on / 64 | on / 128 |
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

**Step.** Fixed at 1/60 s: gather time (at most 0.1 s), run at most 4 steps,
drop the rest, and draw between the last two. For each joint from root to tip,
with head `o`, tail `x`, last tail `p`, length `L`, and rest direction `a`:

1. `v = (x - p) * e^(-c*h)`, no longer than `L / 2`
2. `y = x + v + (gravity * G + wind + inertia) * h^2`, with `G = -7.5`
3. `y += (o + a*L - y) * (1 - e^(-k*h))`, the pull to the pose
4. `d = normalize(y - o)`, or `a` if there is none; held within the limit of `a`
5. `y = o + d*L`; push out of capsules, moving the past by the same amount so
   that contact adds no speed; repeat at most twice

Inertia is -0.35 times the figure's acceleration, at most 12 m/s². Cloak
columns stay within 70 to 130% of their usual distance from each other.

| Preset | drag c | pull k | gravity | limit per joint | radius |
|---|---|---|---|---|---|
| Lock behind the ear | 8 | 14 | 0.3 | 12° | 1 cm |
| Long hair, ends | 5 | 5 | 0.7 | 20/28/35° | 2 cm |
| Fringe, short hair | | | | fixed | |
| Cloak | 3 | 0.8 | 1 | 25/40/50° | 3 cm |
| Strap ends, tassels | 5 | 3 | 1 | 35° | 1 cm |
| Pouch, charm | 6 | 4 | 1 | 25° | 2 cm |
| Sheathed sword, quiver | 10 | 18 | 0.5 | 8° | 3 cm |
| Hanging armour plates | 9 | 12 | 0.8 | 12°, outward only | 1 cm |

**Colliders:** a head sphere, and capsules for chest, upper arms, and thighs,
from `measure()`; at most 4 for a chain. Skirts keep following the legs.

**Start again at rest** on the first frame, a change of outfit, a jump of over
2 m, a gap of over 0.25 s, or any number that is not finite.

| Tier | Who | Pose | Cloth |
|---|---|---|---|
| 0 | Hero, partner in dialogue | every frame | full |
| 1 | nearest 8 under 20 m | every frame | one collision pass |
| 2 | 20 to 45 m | 20 a second | cloak only |
| 3 | 45 to 75 m | 10 a second | none |
| 4 | farther, or out of view | none | none |

**Tests:** the same motion at 30, 60, and 144 frames a second ends within
1 cm; nothing leaves its limit or enters a collider by more than 5 mm; a
teleport moves nothing; lengths stay exact.

## Grass and stones

- **Grass** reads a small wrapping map (64 x 64 over 32 m around the hero)
  that holds which way and how much it is pushed. Feet stamp it on the CPU; it
  springs back as `e^(-2.5t) * cos(9t)` over about 1.5 s, and uploads only
  while something is moving. No loop over walkers in the shader.
- **Stones** are one instanced pool, for looks only and never saved: gravity,
  ground, a bounce of 0.25, rolling friction, sleep below 0.05 m/s, a push
  from feet of at most 2.5 m/s, and no contact between stones.

## Sources

VRM spring bone 1.0 and its limits; three-vrm; "Fix Your Timestep" (Gaffer);
"Small Steps in Physics Simulation"; Epic on cloth teleports, animation
optimization, and HLOD; Microsoft on shadow map stability; Intel's Xe-LP
guide; MDN WebGL best practices; the three.js manual; Tauri on Linux graphics;
PlayStation Blog on Ghost of Tsushima's effects; Xbox accessibility guideline
117.
