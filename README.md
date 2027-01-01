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
| `js/skeleton.js` | pose to joint positions, mirroring, cue-card pictograms |
| `js/avatar.js` | puts the motion on a VRM avatar |
| `tools/` | checks and build scripts |

Motion controls: **Snap** sets how sharply the coach hits each pose, and **Motion** switches between the current timing and
the first version for comparison (`N` key).

`node tools/timing-check.mjs` checks that every new move lands on its beat. Most of the other checks also need a motion-capture
file that isn't in this repo; the game itself runs fine without it, using the hand-made moves.

The browser-based checks need `cd _npm && npm install` and Google Chrome.

Songs should be 4/4 with a steady tempo. Bluetooth speakers add delay: use the A/V offset slider.

See [CREDITS.md](CREDITS.md) for music, avatar and library licences.
