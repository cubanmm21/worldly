# Audio

Music, and later sound effects. Started 2026-12-26.

## Music

Made with Suno (connected to the assistant) from prompts written here. The
owner judges every track; the assistant cannot hear.

**The style is set by the main theme's first draft**, which the owner loves:
soft felt piano and airy flute, a simple catchy tune, warm strings, slight
melancholy, D minor, about 93 beats a minute.

| Plays | File | State |
|---|---|---|
| Menu and character creation | `main-theme` | Placeholder |
| The open world | `open-country` | Placeholder |
| A fight, until it has ended | `combat-road` | Placeholder |
| Each homeland (six), the inn, night, danger, and fights elsewhere | | To make |

## Placeholders must never be released

**The tracks above were made on Suno's free plan, for personal use only.
They must be gone before anything is released, free or not** (the owner's
instruction). A later paid plan does not cover them: make each one again, from
the prompt, after upgrading.

- They live in `placeholders/music/`, which git ignores, because the
  repository is public. Without them the game is simply quiet.
- `vite build` fails while any file is in that folder.
- Final tracks go in `assets/`, are listed in the manifest with their prompt,
  and `src/ui/music.svelte.ts` then reads them from there. First check that
  Suno's terms allow the files to be in a public repository.

### Prompts

**Main theme:** Instrumental orchestral fantasy RPG theme, warm and
adventurous. Opens with a lone wooden flute over soft harp, like dawn on an
empty road. Strings and French horn join with a simple, hummable melody that
swells into a hopeful, sweeping chorus, then settles back to the solo flute.
Live acoustic instruments, slight melancholy, no vocals, no modern drums, no
synths, 90 BPM.

**Open country:** Calm ambient fantasy RPG exploration music for walking
through open countryside. Soft felt piano and airy wooden flute, gentle harp,
light warm strings held long. Sparse, spacious, unhurried, slightly melancholy
but hopeful, small simple motifs with long pauses, even quiet dynamics, no big
climax, no vocals, no drums, D minor, 72 BPM.

**A fight on the road:** Instrumental fantasy RPG battle theme, turn-based
combat, driving and adventurous rather than grim. Fast staccato string ostinato,
taiko and frame drums, felt piano in low octaves, wooden flute and solo violin
trading a short catchy melody, French horn answers. Live acoustic instruments,
D minor, 140 BPM, steady tempo. Starts at full energy with no intro, keeps even
intensity throughout, seamless loop, no fade out, no ending, no slow section.
The owner chose the second draft (2026-12-26), led by the flute. It repeats without a
pause: `LOOPS` in `music.svelte.ts` jumps back on the first beat of a bar, before the
piece begins to end.
