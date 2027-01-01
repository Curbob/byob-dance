# Dance spike — "bring your own music" (spikes 001 + 002)

> Development notes, kept as written. "Just Dance" and related names belong to Ubisoft, which has nothing to do with this
> project; they appear here only to say which public videos were watched. No routine from them is copied or transcribed.

Browser-only prototype: pick a local audio file → beat + structure analysis in a Web Worker → deterministic
choreography from a move library → glowing 3D dancer with Just-Dance-style cue cards. Watch/dance-along
mode only (no webcam scoring yet — that's spike 003).

## Run

```bash
python3 tools/serve.py 8742   # then open http://127.0.0.1:8742/
```

Your own audio files are read with the browser's file picker / drag-drop and never leave the browser.
Bundled test tracks are Kevin MacLeod (incompetech.com), CC BY 3.0, plus a generated synthetic track with exact
ground truth (`tools/make_synth.py`).

## Layout

| path | what |
|---|---|
| `js/analysis-core.js` | STFT/mel/chroma, onset envelope, tempo (ACF + prior), Ellis DP beat tracker, downbeat phase, bar SSM + checkerboard novelty, repeat labelling, energy |
| `js/analysis.worker.js` | runs analysis off-thread; optional Essentia.js RhythmExtractor2013 beats |
| `js/skeleton.js` | semantic pose params → FK joint positions, mirroring, pictogram renderer |
| `js/moves.js` | 19 hand-authored moves (keyframed per beat, energy-tagged) |
| `js/moves-extra.js` | 41 simple arm-led moves (2 key poses each) from the video study in `docs/move-catalog.md`; appended to `MOVES`. Check: `node tools/extra-moves-check.mjs`, sheet: `tools/moves-sheet.html` |
| `js/choreo.js` | phrase builder (A A′ B B′ per 16 beats, by section energy), timeline, sampling w/ crossfades + beat groove |
| `js/dancer.js` | three.js stage + capsule dancer |
| `js/app.js` | UI, transport, click track, cues, timeline, export |
| `tools/` | static server, synthetic track generator, headless harness / screenshot / playback checks |

---

### Round 2 (after a playtest: "clicks on beat, dance feels robotic, upcoming moves don't change much")
- Motion: cubic-Hermite splines through keys (per-move `feel`: robot / hit / groove / flow), overlapping action
  (hips lead → torso → upper arms → forearms → head trail by up to 0.12 beat), hip figure-8 + shoulder counter-rotation,
  weight shift toward the planted foot, loose-arm swing, breathing, organic drift. Spin primitive (full turn).
- `tools/motion-metrics.mjs`: dead-still frames 5.8% → **0.6%**, acceleration spikes 22.5% → **10.1%**.
- Variety: phrases are now 32 beats / 4 distinct moves (was 16 / 2); returning verses swap a move, choruses stay identical.
  8 new flowing moves (25 total). A test song now uses ~19 distinct moves, new move every 8 beats. Cue cards show
  the next two *different* moves; the mirrored repeat is a hint on the current card.
- Figure: tapered lathe limbs, two-piece bendable torso, outfit/shorts/skin/accent colours (outfit = section colour),
  hair + verlet ponytail (secondary motion), hand light-trails, UnrealBloom, sweeping stage beams.

### Round 11 — less repetition + Keep/Drop curation
- Repetition budget (user: "repeat them, but not for a long part of the song"): a move runs ≤ 2 bars in a row,
  ~4 moves per 8-bar section, vocabulary 12 / 14 / 16 per song (Easy / Normal / Hard). Long verses/bridges get a
  fresh phrase per 8 bars instead of looping; a post-pass breaks runs where phrases meet; the Gold Move is
  never also a regular move. Chorus stays identical every time (that repeat is the one players learn).
  `tools/repeat-check.mjs`: longest run 2 bars everywhere; avg run 3.1 → 1.7 bars.
- `moves.html`: 👍 Keep / 👎 Drop per move, Verdict filter, Export verdicts → `data/curation.json`.
  `js/curation.js` merges that file with this browser's localStorage; dropped moves (and combos using them)
  never enter a routine.
- 41 new hand-made arm-led moves (`js/moves-extra.js`, catalogue + video evidence in `docs/move-catalog.md`).
  Bridges may now reach past the song vocabulary for body moves (bridge rule: 0/40 seed failures at every
  level, was up to 31/40). Repeat, grammar and level checks: ALL PASS.

### Round 10 — faceless coaches + shoulder fix
- JD look: brows/lashes/mouth hidden, eyes painted skin (MakeHuman eye sockets are open holes — hiding the eyes
  showed two dark dots) and excluded from the glow hull per material group → blank pale mask like JD coaches.
- Glow hull bug: it offset the bind-pose vertex along the already-SKINNED normal, so limbs rotated far from the
  T-pose (arms overhead) got the outline pushed into the arm. Now `normal` (bind-pose) → skinning rotates it.
  Plus a small depth bias (0.0003·w) so concave spots (eye sockets, lips) don't show outline lines.
- Shoulder girdle: VRM shoulder (clavicle) bones now shrug up to 28° as the upper arm rises above horizontal
  (`?shrug=` to tune). Without it overhead arms looked narrow/pinched ("growing out of the neck"). Upper-arm world
  directions stay exact (vrm-check 0.0°); the "facing" metric moves ≤12° by design (shoulder points rise).
- `tools/arms-up.mjs` finds the both-hands-overhead frame for this check.

### Round 9 — MakeHuman dancers (Coach menu → "Dancers": Jay, Kenji, Lena, Priya)
- 4 CC0 VRM 0.0 coaches with adult athletic proportions, built headless by `tools/makehuman/build_dancer.py`
  (Blender 5.3.1 + MPFB 2.0.18 + VRM add-on 4.10.8): MakeHuman body + `game_engine` rig posed to T-pose and applied
  as rest, slight arm-length targets → arm/leg 0.61–0.62 (rig 0.62; Shino 0.55), shoulder/leg 0.41–0.48 (rig 0.43; Shino 0.27).
- Costumes are layered garments cut from the body surface along smooth iso-lines (scalar fields over the T-pose
  surface, so hems are curves, not face stair-steps), offset 3–13 mm, solidified, sharing the body's skin weights;
  skin under covering garments is deleted. Hats/cap/bun/ponytail are rigid primitives weighted 100 % to `head`.
  Flat MToon colours, no textures. Material names follow the JD-look convention: `Skin`, `Cloth_*`, `Hair`, `Eyes`, `Face_*`.
  Jay: fedora + band, shirt, vest, tie, slim trousers. Kenji: cap, track jacket + zip + sleeve stripes, joggers + side
  stripes + cuffs. Lena: tank + chest stripe, shorts, knee socks + stripe, wristbands, ponytail. Priya: crop top,
  leggings + stripes, wristbands, headband, bun. Sneakers = CC0 system `shoes06` mesh.
- Verified: `vrm-check` all limb errors 0.0° (hips 1.6–3.4° median, Shino 4.4°), no errors; `playcheck` errs [];
  closeups of clap/cross/kick/arms-high/squat via `tools/makehuman/closeup.mjs <coach> <prefix> auto`.
- Rebuild: `blender -b --python tools/makehuman/build_dancer.py -- mh_jay` (needs the asset pack, see
  `tools/makehuman/LICENSES.md`), proportions: `python3 tools/makehuman/vrm_ratios.py assets/avatars/*.vrm`,
  all checks: `sh tools/makehuman/verify_all.sh`.

### Round 8b — "JD look" for 3D avatars (checkbox, default on)
- `VrmDancer.applyJDLook()`: materials classified by name (VRoid `_SKIN/_CLOTH/_HAIR`, Blender `Skin/Cloth_*/Hair`):
  skin → pale #f6f0ff, garments → flat saturated (texture average; dull ones get a per-coach neon palette by
  garment type), hair darkened, face/eyes untouched; VRoid MToon "(Outline)" shells hidden; skinned glow hull
  (back faces pushed along the skinned normal, 1.7 cm, section colour ×1.35 → only it blooms).
- Materials are ~66 % emissive + 42 % lit: MeshToon under the stage lights alone came out grey (needed 3× lights).
- Look 'jd' = no tone mapping, bloom 0.35 / radius 0.08 / threshold 1.05.

### Round 8 — neon coach (default)
- `NeonDancer` (dancer.js): the rig's exact proportions (what the mocap is fitted to), Just-Dance-style flat
  colour blocks: top = section colour, dark bodysuit, complementary high-key gloves/forearms + boots, faceless
  head + smooth hair + ponytail, fresnel rim, glowing inverted-hull outline.
- Look: tone mapping OFF (ACES desaturated the blocks), body capped at 0.92 so only the outline (×1.35) passes
  the bloom threshold 1.05; bloom radius 0.08 (wider bloom hazed over thin limbs and made everything milky).
- Coach menu: Coach (Neon) / Dancers (MakeHuman, in progress) / Anime women / Anime men / Other.

### Round 7 — arm-led moves, combos, men coaches, VRM lighting
- Arm metric per move (`armActivity`: hand reach from hanging rest relative to chest, travel per beat).
  Mocap median reach 0.44 m vs hand-made 0.63 m; Pop / Street Jazz / footwork worst. With mocap, 71–73 % of
  Easy/Normal beats had small arms.
- Style menu removed: every song mixes all styles; vocabulary prefers arm reach ≥ 0.5 m.
- Combos (`makeCombo`): a small-arm clip keeps its legs/hips/travel and gets a big-arm donor's arm pattern
  (not jumps/turns, within level caps, each donor once per song). Routine export lists `combos`.
  `tools/routine-arms.mjs`: small-arm beats mocap Easy 71 → 15 %, Normal 73 → 4 %, mix Normal 34 → 1 %;
  arm reach 0.38–0.48 → 0.63–0.71 m. Grammar + level checks still pass.
- Coaches: + Shibu, Dark Shibu (women), Fumiriya, Kai (= VRoid HairSample_Male) (men); all CC0. Menu grouped.
- VRM light rig (`Stage.setLook('vrm')`): hemi 0.55 / key 1.15 / rims 0.9 (half-white) / exposure 0.85 /
  bloom 0.1, plus MToon normalisation (emission cap, guaranteed shade step). Victoria near-white pixels
  8.3 % → 1.2 % (`tools/avatar-lineup.mjs`).

### Round 6 — VRM anime coach
- `js/avatar.js` (`VrmDancer`): three-vrm 3.7 (MIT, vendored) + GLTFLoader. `solve(p, Q)` now also returns world
  bone rotations; retarget = `W = ours · R_rest · sceneQ`, local = parentWorld⁻¹·W on normalized bones
  (R_rest computed per model from its T-pose, so any VRM0/VRM1 humanoid works). Hips follow our pelvis x/z,
  feet ground-snapped, scaled to our leg length. Blink + light smile, eyes follow the camera, hand trails.
- Avatars (`assets/avatars/`, 46 MB): pixiv VRoid β samples Sendagaya Shino, Vivi, Victoria Rubin, embedded
  `licenseName: CC0`. Coach menu: 3 VRMs / procedural toon / "Load your own .vrm" (local file, ≤80 MB).
- Cloth: VRoid skirts ship drag 0.05 / gravity 0 → flipped fully over in kicks. Skirt joints now stiffness ≥2.2,
  drag 0.7, gravity 0.8; bust damped; physics sub-stepped at 60 Hz. `tools/cloth-check.mjs`: worst skirt angle
  max 175° → 53° (Shino), 75° (Vivi, A-line). `?rawcloth=1` = stock settings.
- `tools/vrm-check.mjs`: limb directions match the rig to 0.0° on every frame; spine 5° (model's own curve).

### Round 5 — fewer, simpler, more repeated moves (a playtest comparison with Just Dance "Waka Waka")
- Storyboard check of the video (YouTube seek-preview frames, 2 s apart; nothing downloaded/copied): a pose
  persists for ~3–8 consecutive frames ≈ 3–8 bars before changing. We were changing every 1–2 bars.
- Per-move `steps` = distinct key poses in what plays (speed-minima of hands/feet, merged if ≤12 cm apart).
  Level caps: Easy ≤2, Normal ≤3, Hard ≤5.
- Song vocabulary: Easy 5 / Normal 7 / Hard 12 moves, reused all song (≥2 body moves kept for bridges).
- Easy/Normal templates: each move 4 bars (2 bars + 2 mirrored); chorus hook 4 bars straight; returning verses
  repeat exactly. Hard keeps the busier round-4 templates.
- Normal, test song: distinct moves 16–17 → 7–8, avg run 1.7 → 3.1 bars, move changes 33 → 19, ~2–3 steps/move.

### Round 4 — routine grammar, levels, cue arrows, toon look
- `docs/routine-grammar.md` (video study, observe-only) → composer now uses 8-bar templates: 1-bar moves with
  plain repeats, ≤ ~half mirrored; chorus = 2-beat signature hook ×2, identical every time, only the exit bar varies
  (side swap); ~3 Gold Moves on chorus exits; bridges draw turns/jumps/travel/footwork; max 1 jump/turn move per
  section elsewhere; intro starts on a held pose; final chorus +25 % groove. `tools/grammar-check.mjs` asserts all of it.
- Levels Easy/Normal/Hard: per-move difficulty (hand-rated; mocap = speed percentile + freestyle + footwork/turn),
  pool capped/floored per level, Easy has no 2-beat switches. `tools/level-check.mjs`: avg difficulty strictly
  increases Easy < Normal < Hard for hand/mix/mocap.
- Cue strip: every entry is its own card scrolling right→left onto a fixed target, ~4 beats lead, current move
  pinned in the target; cards show the end pose with **direction arrows** (paths of the limbs that travel most).
- Figure: cel shading (4-step ramp), inverted-hull ink outlines, bigger anime head with eyes/brows/blush/mouth,
  spiky hair + bangs, ponytail. Bloom reduced so skin doesn't wash out. VRM avatar = possible next step.

### Round 3 — real human motion from mocap (AIST++)
- `tools/mocap/extract_aist.py`: AIST++ 3D keypoints (COCO-17, 60 fps, 1,408 sequences, 10 street genres) →
  face +Z, scale + direction-preserving retarget onto our bone lengths, BPM from the music id (AIST tempo table),
  **beat phase from kinetic-velocity minima** (we never touch AIST's research-only music/video), 4/8-beat windows,
  floor-work filtered. Pickles loaded with a restricted unpickler (`safe_pkl.py`, numpy-only).
- `tools/mocap/fit_ik.mjs`: Levenberg–Marquardt IK fit of our 28-param rig per frame (warm-started, joint limits,
  smoothness prior; added leg-twist params to the rig). Median fit error **2.5 cm**, p90 3.5 cm over 3,823 clips (~5 min).
  Foot-locking, QA gate (fit < 4.5 cm, loop error, foot slide < 30 cm/s), per-genre de-dup (mirror-aware),
  energy tiers by speed percentile → **352 moves**, ~35 per genre, `data/mocap-moves.json` (6.6 MB).
- Composer: per-song style = 3 seeded genres (or pick one), tempo-matched clips (time-warp ≤ ~±35 %),
  motion-graph picking (smoothest start pose of 6 candidates), root carry-over between moves, precomputed
  song-wide foot-lock track. Polish (overlap/groove) is scaled down on mocap — it already has real overlap.
- UI: Moves = mocap+hand / mocap only / hand only; Style = auto or any genre. Gallery `moves.html` filters by
  source/genre/energy/focus. CC BY attribution shown in-app and in the data file.

**Open issue — foot slide.** Planted-foot slide measured over a routine: hand-made 42 cm/s, mocap 62 cm/s
(was 85). Inside clips it's ~20 cm/s (Pop 8, House/Ballet-jazz ~45 — partly real glides); the rest is crossfades
where both feet are planted in different spots. Proper fix = two-bone leg IK pinning planted feet during blends.

**Licensing.** AIST++ annotations: CC BY 4.0 (Google) — credit required (done). AIST music/video: research-only —
not used. Dancers' choreography in the advanced (freestyle) clips is a residual risk for anything public; the
basic-dance clips are short simple routines. Before shipping publicly: CMU mocap ("free for all uses", no resale
of data) + our own webcam-recorded moves. `_data/` (raw AIST download + intermediates, ~950 MB) is not for redistribution.

## 001 beat-sync — Verdict: **VALIDATED**

Given a local file decoded in the browser, when analysed in-browser, BPM / beats / bars / sections come out right.

Harness (`node tools/run-harness.mjs "methods=custom,essentia,essentia-degara"`), headless Chrome on M4:

| track | listed BPM | custom JS | Essentia multifeature | custom vs Essentia beat agreement (F) |
|---|---|---|---|---|
| Synthetic (ground truth) | 128 | 128.0 — beat F **0.995**, mean err −0.5 ms, downbeats **100%**, sections **exact** (intro/verse/chorus/verse/chorus/outro) | 128.02 — F 0.991, err +21 ms | 0.986 |
| Enter the Party | 120 | 120.0 | 119.97 | 0.988 |
| Voltaic | 120 | 120.01 | 120.02 | 0.938 |
| Fork and Spoon | 120 | 120.02 | 118.64 | 0.848 |
| Funkorama | 101 | 101.0 | 101.01 | 0.912 |
| Disco con Tutti | 115 | 115.0 | 115.01 | 0.990 |
| Pixel Peeker Polka (faster) | 144 | 145.0 | 144.97 | 0.995 |

Speed for a 3–4 min song: custom **~0.3–0.5 s**, Essentia degara ~0.6 s, Essentia multifeature ~3 s.

### What worked
- Pure-JS tracker matches Essentia on tempo for every track; zero octave errors (101–145 BPM range).
- Synthetic ground truth confirms beats, downbeats and section boundaries/repeat labels are exactly right when the music has clear structure.
- Analysis cached per file SHA-256 in localStorage; the routine is deterministic per song (seeded by hash) — same song → same dance, which the community idea needs.

### What didn't / limits
- **Downbeat phase is the weakest link** on real music (methods disagree on 2 of 6 tracks). Needs ears — use the Click track (accented downbeat) to judge.
- Section segmentation on real songs is plausible but sometimes over-splits (Fork and Spoon → 12 sections, many unique). Fine for choreography, not "musicologically correct".
- Not yet tested: rubato/live recordings, songs with tempo changes, swing/shuffle, 3/4 time (assumes 4/4).

### Surprises
- **Essentia.js is AGPL-3.0.** Shipping it in a public web app would force the whole app open-source under AGPL. The custom tracker is ours (license-free), faster, and as accurate on this set → use custom; keep Essentia only as a dev comparison.
- Essentia's web build assumes a `window` (`document.currentScript`) — needed a stub to run in a Worker.
- Essentia multifeature has a ~+21 ms systematic offset vs ground truth; degara and custom are within a few ms.

## 002 choreo-composer — Verdict: **PARTIAL** (needs your eyes/ears)

Given the 001 analysis, the composer builds a full-song routine and the dancer plays it in sync; all mechanics work.
Whether it *feels* like dancing to the song is the open question only a human can answer.

### What worked
- Routine structure mirrors real dance games: each section label gets a 16-beat phrase (move, mirrored move, move, mirrored move); repeated sections (chorus) replay the *same* phrase; energy picks move intensity; star-pose finish on the last 4 beats.
- Smooth half-beat crossfades between moves, a knee/head groove on every beat scaled by section energy, ground-snapped feet (no floating/sinking).
- Cue cards show now / next / later with pictograms, "↔ other side" and "in 3-2-1" countdowns; colour + banner changes per section.
- Playback clock tracks wall time with no drift over the test window; no runtime errors; A/V offset slider for Bluetooth latency.
- Export routine → JSON (beat grid + sections + move timeline, **no audio**) = the community-sharing format, version 0.1.

### What didn't / limits
- 19 hand-keyed moves → routines will feel generic after a few songs. The move library is the product; it needs to grow (mocap-from-webcam authoring tool is the obvious next step).
- Energy mapping fixed once (min-max normalisation made all mastered pop "max energy" → 3 min of jumping jacks); now relative-to-median dB. Still heuristic.
- Capsule dancer is readable but not pretty. Headless measured 22–27 fps on software GL; real GPU should be 60.

### Recommendation
1. Playtest: play 2–3 samples + one of your own songs with the Click track on. Judge: are clicks on the beat? Does the accented click land on "the one"? Does the dance change when the song changes?
2. If yes → spike 003 (webcam scoring) and a move-authoring spike (record moves via MediaPipe).
3. Keep custom tracker; drop Essentia from any shipped build (AGPL).
