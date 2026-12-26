# The great fire

How Ashfield burns, and what is left of it. The story is in [story.md](story.md)
and [ashfield.md](ashfield.md#the-night-ashfield-burns); this is how it is made.

## In one page

- **Core decides, the stage shows.** `src/core/blaze.ts` works out from the state how far
  the fire is: a clock from 0 to 1, the smokes seen from afar, and the lines of flame that
  stop the hero. Nothing about it is saved, so a loaded game shows the same fire.
- **The numbers are data:** `src/content/data/fires.json`. Which flag, cue, or place
  brings the clock how far, how fast it goes on by the hours of the game, the order in
  which houses catch (by their number in chalk), how long each burns, what is spared
  (shrine, smithy, well), what falls down (`razed`: the hall), the smokes, the wind, the lines
  of fire (`barriers`), and where the camera stops to look (`overlook`: the crest).
- **Nothing is rebuilt.** Every point of a building carries its part and its number. A
  small table on the graphics card (`uBurnt`) says how far each has burnt, and the shader leaves
  out the roof, chars the frame, and soots the walls. The ruin under a house (stumps,
  beams, ash) is in the model from the start and shown late.

| Seen | When |
|---|---|
| One thin smoke | flag `a4-slept` |
| Four smokes | flag `a4-morning` |
| One wide column, a glow after dark | flag `a4-midday` |
| Deep in fire, from the hill | chapter `hill`, cue `the-hill` |
| Later still, with lines of fire in the lanes | going down, chapter `ash` |
| Burnt | `places.ashfield` is `burnt` |

## The pieces (`src/ui/stage/blaze/`)

| File | What |
|---|---|
| `fire.ts` | The shared table, nets, and GLSL that towns, ground, and trees read |
| `light.ts` | The light of the fire and the scorched ground, as two small nets over the village |
| `flames.ts` | Flames, sparks, flakes of ash, and smoke, each one instanced draw |
| `ruins.ts` | What is left: beams, stumps, the hatches, the board, buckets, traces of the camps |
| `blaze.ts` | Puts them together, and follows the clock |

**The way down** stays open: tests walk from the edge to everybody who is needed, while it burns and
after. Lines of fire turn the hero away in `walking.ts`; the figure flinches and heat shimmers
before one gets there. Nothing wounds the hero.

**Films** may say where they are seen from: `view` with `from`, `high`, `aim`, `lens`, and `drift` in
a `film` effect ([narrative.md](narrative.md)). The four pictures of the hill use it.

## Chosen, and not

- **Flames: flat pictures worked out in the shader, in coarse pixels.** *Not* films of real fire on
  flat pictures, which NVIDIA chose for its Vulcan demo after trying worked-out flames, because
  they wanted a realistic blaze. Ours is drawn in pixels like the rest of the world, needs no
  files, and never repeats. *Not* smoke and fire in volumes: too dear for a laptop. The known
  price of flat pictures is drawing over the same pixel many times, so flames are cut out hard,
  their number is bounded, and they fade right before the camera.
- **Order: from data.** *Not* fire that spreads by itself from cell to cell, as in Far Cry 2, where
  each cell has strength that burning neighbours use up. This fire is told, not played, and must look
  the same on the hill in every game. Fire in fights (M3-07) may well want cells.
- **Burning away: a threshold in noise with a glowing edge,** the usual way to dissolve things.
- **Light: one net of 96 x 96 spots, 5 m apart,** filled from all burning houses a few times a second
  and read by every surface. *Not* a real light for each house: their cost grows with their number.
- **Shadows:** the moon behind smoke throws hardly any, so its shadows are left out. That pays for much
  of the fire.

## Measured

1440 x 900, preset high, same machine and session, `whole` frame median / slowest 5% in ms.

| View at night | Before the fire | Burning |
|---|---|---|
| The square | 12.4 / 14.0, 188 draws, 0.67 M | 6.2 / 6.9, 99 draws, 0.30 M |
| A lane | 9.9 / 13.8, 167 draws, 0.70 M | 7.1 / 10.9, 110 draws, 0.37 M |
| The crest | 8.3 / 8.9, 439 draws, 1.37 M | 9.8 / 10.5, 405 draws, 1.13 M |
| First picture of the film | 8.8 / 10.1, 382 draws, 1.24 M | 12.0 / 18.4, 345 draws, 1.01 M |
| The square, morning after | 9.2 / 12.1, 200 draws, 0.72 M | 8.2 / 10.9, 215 draws, 0.72 M |

Frames vary by several milliseconds between runs on this machine. From the hill, the presets low,
medium, and high draw 299, 310, and 322 times (10.9, 10.5, and 11.2 ms). Low is within the most a laptop
may draw (400), but over the 250 aimed at and the 0.8 M triangles (0.89 M). `fire` in `quality.ts` sets the
number of flames, sparks, and smoke.

## Open

- There is no place for sounds of the world in the game yet, only music and voices.
- Trees far away are flat pictures with coarse holes, which shows in the still pictures of the hill.
- Not measured on a laptop with integrated graphics.

## Sources

[Fire in the Vulcan Demo](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-6-fire-vulcan-demo) (GPU Gems);
[how Far Cry 2's fire spreads](https://gamedeveloper.com/game-platforms/interview-how-i-far-cry-2-i-s-fire-fuels-spreads) and
[a description of its cells](https://symmetricaldatasecurity.blogspot.com/2020/12/far-cry-how-fire-burns-and-spreads.html);
[dissolving with shaders in three.js](https://tympanus.net/codrops/2025/02/17/implementing-a-dissolve-effect-with-shaders-and-particles-in-three-js/).
Read in summary, by search.
