# BYOB Dance

**Bring your own beat.** Pick a song from your computer. BYOB Dance finds the beat and the song's sections, makes up
a routine for it, and a 3D coach dances it with cue cards. There is no score and no webcam, so nothing to get wrong.

Your music never leaves your browser. There is no server side and there are no accounts or API keys.

Early prototype: expect rough edges.

## Run it

```bash
python3 tools/serve.py 8742     # serves this folder on 127.0.0.1 only
```

Open http://127.0.0.1:8742/ for the game or http://127.0.0.1:8742/moves.html for the move library.

## How it works

| File | What it does |
|---|---|
| `js/analysis-core.js` | tempo, beats, bars, sections and energy (plain JS, in a Web Worker) |
| `js/moves.js`, `js/moves-extra.js` | hand-made moves as key poses on beats |
| `js/hands.js` | hand shapes and palm directions |
| `js/choreo.js` | builds the routine from the song's structure, then samples it smoothly |
| `js/steps.js` | footwork: which foot is planted, which one steps, and the leg bending to match |
| `js/skeleton.js` | pose to joint positions, mirroring, cue-card pictograms |
| `js/avatar.js` | puts the motion on a VRM avatar |
| `tools/` | checks and build scripts |

Motion controls: **Snap** sets how sharply the coach hits each pose. **Motion** (`N` key) switches between the current
motion and two earlier versions, for comparison.

## What you get from a download

The whole game: song analysis, routines, all four coaches, the sample songs and the hand-made moves. Two things the
author uses locally are left out because of their licence or size: a set of motion-capture test moves and some extra
anime avatars. The game notices they're missing and carries on without them. You can load your own `.vrm` avatar.

## Checks

`node tools/timing-check.mjs` (moves land on the beat) and `node tools/steps-check.mjs` (planted feet don't slide) work
from a plain download. The others need the motion-capture file.

The browser-based checks need `cd _npm && npm install` and Google Chrome.

Songs should be 4/4 with a steady tempo. Bluetooth speakers add delay: use the A/V offset slider.

See [CREDITS.md](CREDITS.md) for music, avatar and library licences.

## Licence

Code: [MIT](LICENSE). Music, avatars and libraries keep their own licences, listed in [CREDITS.md](CREDITS.md).
