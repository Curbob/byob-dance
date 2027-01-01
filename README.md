<img src="assets/brand/logo.svg" alt="BYOB Dance" width="360">

# BYOB Dance

**Bring your own beat.** Pick a song from your computer. BYOB Dance finds the beat and the song's sections, makes up
a routine for it, and a 3D coach dances it with cue cards. There is no score and no webcam, so nothing to get wrong.

Your music never leaves your browser. There is no server side and there are no accounts or API keys.
No AI service is involved either: the routines are built by ordinary code in your browser.

Early prototype: expect rough edges.

## Run it

```bash
python3 tools/serve.py 8742     # serves this folder on 127.0.0.1 only
```

Open http://127.0.0.1:8742/ for the game (add songs once; they stay in your list, in that browser, until you remove them) or http://127.0.0.1:8742/moves.html for the move library.

## How it works

| File | What it does |
|---|---|
| `js/analysis-core.js` | tempo, beats, bars, sections and energy (plain JS, in a Web Worker) |
| `js/moves.js`, `js/moves-extra.js` | hand-made moves as key poses on beats |
| `js/combos.js` | 8-count combos, and the score for how well one move leads into the next |
| `js/hands.js` | hand shapes and palm directions |
| `js/choreo.js` | builds the routine from the song's structure, then samples it smoothly |
| `js/steps.js` | footwork: which foot is planted, which one steps, and the leg bending to match |
| `js/skeleton.js` | pose to joint positions, mirroring, cue-card pictograms |
| `js/avatar.js` | puts the motion on a VRM avatar; keeps skirt and hair outside the limbs |
| `js/title.js`, `js/library.js` | front page, and the song list kept in your browser (IndexedDB) |
| `js/camera.js`, `js/tracker.worker.js` | webcam in, joint positions out; frames are read and thrown away |
| `js/camplay.js`, `js/score.js` | Play mode: camera check, live feedback, result; the scoring maths, points and stars |
| `js/recap.js` | both players side by side after a challenge |
| `js/challenge.js`, `js/match.js` | challenge files (made and strictly checked), and lining up two copies of a song |
| `js/best.js` | best score per song and level, kept in your browser |
| `js/crew.js` | backup dancers: who joins, when, and the walk on and off |
| `js/stageset.js` | the set: LED wall, neon arches, floor and confetti, driven by the song |
| `tools/` | checks and build scripts |

Motion controls: **Snap** sets how sharply the coach hits each pose. **Motion** (`N` key) switches between the current
motion and two earlier versions, for comparison. **Routine** (`R` key) switches between 8-count combos and the earlier
one-move-at-a-time routines. Two of the other dancers join for each
chorus (**Backup dancers** turns that off). **Stage** switches between the full show and a plain stage for slow machines; the game lowers
its resolution, then sends the backup dancers home, then simplifies the stage, by itself if it can't keep up. The controls fade while a song plays: move the mouse to get
them back. In the move library, set Source to "8-count combos" to watch each one and keep or drop it.

## What you get from a download

The whole game: song analysis, routines, every avatar, the sample songs, and all the hand-made moves and combos. The
menu shows our four dancers; add `?coaches=all` to the address for the earlier anime, neon and toon ones. Everyone
gets the same moves; the scripts in `tools/mocap` are from an early experiment the game no longer uses. You can load your own `.vrm` avatar.

## Practice and Play

**Practice** needs no camera. **Play** uses a webcam to follow your arms and scores how well they match the coach (legs
aren't scored yet). A song is worth up to 10,000 points and five stars, Star Moves count triple, and your best for each
song and level is kept in your browser. It measures how far behind the coach you run, including the camera's own delay, and allows for it. Stand far enough back that your head, hips and raised hands fit in the picture, one person at a time.

The camera picture never leaves your computer. Body tracking is a copy of Google's MediaPipe that runs in your browser,
with its usage reporting to Google removed (see `vendor/mediapipe/README.md`), and the page's security policy only lets
it contact the address it was loaded from. Browsers allow the camera only on `https` pages and on `127.0.0.1`.

## Challenge a friend

After a dance in Play, **Challenge a friend** saves a small `.byob` file: the routine, how your arms moved, and your score.
No music, no pictures. Your friend drops it on their song page and dances
the same routine with the coach, racing your score. Then they can watch a recap: both of you side by side, each dancer
copying that player's real arms (legs follow the routine, since only arms are tracked). Their answer is a file too, with
both dances in it, so you can watch the same recap. They need this game and their own copy of the same recording; a different bitrate or a bit of extra silence is fine.
Scores come from each player's own computer, so this is for friends, not for leaderboards.

## Checks

`node tools/timing-check.mjs` (moves land on the beat), `node tools/steps-check.mjs` (planted feet don't slide),
`node tools/combo-check.mjs` (moves lead into each other) and `node tools/score-check.mjs` (standing still scores nothing) are the main ones; all of them work from a plain download.

The browser-based checks need `cd _npm && npm install` and Google Chrome.

Songs should be 4/4 with a steady tempo. Bluetooth speakers add delay: use the A/V offset slider.

Development notes are in [docs/](docs/). See [CREDITS.md](CREDITS.md) for music, avatar and library licences.

## Licence

Code: [MIT](LICENSE). Music, avatars and libraries keep their own licences, listed in [CREDITS.md](CREDITS.md).
