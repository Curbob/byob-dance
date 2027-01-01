# Move catalogue: simple arm-led moves (video study 2)

> Development notes, kept as written. "Just Dance" and related names belong to Ubisoft, which has nothing to do with this
> project; they appear here only to say which public videos were watched. No routine from them is copied or transcribed.

Source for `js/moves-extra.js`. I watched 12 dance-game gameplay videos (2017–2022 editions, kids-style, pop,
latin, 70s/80s/90s tracks). **Observe only:** each watch page was opened in a browser, paused, seeked, and frames
were drawn into an on-page contact sheet that I screenshotted and looked at. Nothing was downloaded, no streams
were extracted, no pose estimation was run, and no routine, move order or combo was written down. I recorded only
generic single moves that anyone knows (points, punches, waves, claps, pushes, hands on the head and so on). Each
got our own name and cue. Signature hook moves of songs were skipped on purpose, and I left out one video (Dame
Tu Cosita) because its hook move is famous.

Goal (from playtest feedback): **more arm movement, fewer feet-only moves, simpler moves (1–2 key poses), and
more of them so routines repeat less.** The library had 26 hand-made moves; this adds 41.

## Videos studied

| # | Video | Style / era | Frames sampled |
|---|---|---|---|
| V1 | JD2020 – Taki Taki (fan gameplay, player + small coach inset) https://www.youtube.com/watch?v=J4SkPjpJEdI | latin pop | 20–152 s every 12 s |
| V2 | JD2020 – Sushi (fan 2-player gameplay) https://www.youtube.com/watch?v=iFBiMxQ7XiA | novelty pop | 15–224 s every 19 s (coach too small to use much) |
| V3 | JD2020 – Freeze Please (official track gameplay) https://www.youtube.com/watch?v=0-l27LyXXYM | kids / cartoon crew | 5–108 s every 9.3 s |
| V4 | JD2020 – High Hopes (official, 4 coaches) https://www.youtube.com/watch?v=9M-xibpRoak | pop rock | 6–66 s every 5.5 s |
| V5 | JD2021 – Say So (official, duet) https://www.youtube.com/watch?v=0KJz2FlY1A0 | disco pop | 6–65 s every 5.4 s; 28–33.5 s every 0.5 s |
| V6 | JD2017 – What Is Love (official) https://www.youtube.com/watch?v=CokKBzi1B9Q | 90s dance | 6–66 s every 5.4 s |
| V7 | JD2017 – Don't Stop Me Now (official) https://www.youtube.com/watch?v=rko1Qu8a8yg | 70s rock | 6–64 s every 5.3 s |
| V8 | JD2018 Kids Mode – Funky Robot (official) https://www.youtube.com/watch?v=ypaSbRyUijc | kids | 6–66 s every 5.5 s; 20–25.5 s every 0.5 s |
| V9 | JD2019 – Cosmic Party (official) https://www.youtube.com/watch?v=Gt3HOhQUYtc | kids / space pop | 6–92 s every 7.8 s; 50–55.5 s every 0.5 s |
| V10 | JD2022 – Level Up (official, trio) https://www.youtube.com/watch?v=1zwKqwekyUE | R&B / hip-hop | 6–67 s every 5.5 s |
| V11 | JD2022 – Sua Cara (official) https://www.youtube.com/watch?v=QifuXiWDoLw | latin / funk carioca | 6–66 s every 5.4 s |
| V12 | Decades of Hits (80s) – Celebration (fan full gameplay) https://www.youtube.com/watch?v=BsHGgU0Ow2A | 80s funk | 20–200 s every 16 s |

The official "Track Gameplay" uploads are about 60–90 s excerpts, so each covers one or two sections. Timestamps
are approximate (±0.5 s). A frame only shows a *shape*, so the arm path in the table is our own design for
getting into and out of that shape. Counts are **number of videos** in which I saw the shape at least once,
not how often it recurs.

## Observations that shaped the authoring

- **Arms make the readable shape in almost every frame**, even in full-body songs (V4, V10 squats and lunges still
  have a clear arm shape). Feet mostly do step-touches, bounces, a wide stance or a side lunge.
- **The most common single shapes:** one arm pointing (side, up, or diagonal down), the other hand on the hip; both
  arms in a V or T; hands on or near the head or face; fists pumped up; arms crossed at the chest; a squat with the
  hands reaching down. The kids songs (V3, V8, V9) lean on "everyday action" mimes: shading the eyes, hands at
  the mouth, hand to the ear, chicken wings, robot angles.
- **Moves read at a distance when the arm is in the picture plane** (side, up, diagonal). Arms pointed straight
  at the camera (zombie arms, level punches) nearly vanish on our 3/4 pictogram and the front-facing 3D coach.
  I dropped or reworked those (see the end of this file).
- **Left/right alternation inside a bar is the norm** for simple moves: pose, then the mirror on beat 3 (V9
  50–55 s dense window, V5 28–33 s). Two key poses per bar, so our `steps` metric gives 2.

## Catalogue

Limbs: L = own left, R = own right. Every move is authored as a 4-beat loop. "Unit" is the musical length of one
hit (2 = the shape changes every 2 beats, usually the mirror). Difficulty is the `HAND_DIFF` value (1 easy … 3
hard). Reach is `armReach` (mean hand distance from the hanging rest spot, m; hand-made median before this was
0.63, mocap 0.44). Arrows: how many direction arrows the cue card gets from `moveArrows`.

| id | Our name | Unit | Lead | Arm path | Legs | Diff | Reach | Arrows | Seen (videos) | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| pointSide | Side Point | 2 | L arm, then R | one arm shoots straight out to the side, other hand on hip; mirror | step-touch (toe tap) | 1.0 | 0.46 | 2 | 4 | V9 6.0 s, 60.7 s; V12 36 s, 151 s; V8 33.5 s; V5 22.1 s |
| pointFwd | Point at You | 2 | L, then R | arm points forward and a bit out at chest height, other hand on hip | step-touch | 1.0 | 0.39 | 2 | 2 | V8 50.0 s; V12 151 s |
| pointLow | Point Down | 2 | L, then R | arm points diagonally down and out, head looks at the finger | knee bend toward the point | 1.1 | 0.23 | 2 | 2 | V9 37.3 s, 50.0 s; V1 116 s |
| pointCross | Cross Point | 2 | L, then R | straight arm points across the chest to the other side, chest turns with it | step-touch | 1.4 | 0.56 | 2 | 3 | V7 27.2 s; V9 55.0 s; V1 152 s |
| skyPoint | Sky Point | 2 | L, then R | one arm straight up (finger to the sky), other arm down; switch on the hit | step-touch | 1.2 | 0.65 | 2 | 4 | V6 49.5 s; V7 48.3 s; V8 55.5 s; V10 17.1 s |
| bowPull | Bow & Arrow | 2 | both | front arm straight to the side, back hand pulled in to the chest, elbow out | side lunge | 1.5 | 0.56 | 2 | 2 | V12 36 s, 151 s; V9 60.7 s |
| fistPump | Fist Pump | 1 | L (R on mirror) | fist from the shoulder punches straight up on every beat, other hand on hip | soft bounce, one foot out | 1.1 | 0.53 | 1 | 3 | V4 6.0 s, 22.4 s; V10 33.7 s; V3 33.0 s |
| sidePunch | Side Punches | 2 | L, then R | fist from the ribs punches straight out to the side | side lunge | 1.6 | 0.59 | 2 | 2 | V11 49.4 s; V4 11.5 s |
| pushFront | Push Forward | 1 | both | palms from the shoulders push forward, hands apart; back to the shoulders | step back and in | 1.2 | 0.57 | 2 | 2 | V5 30.0 s; V11 11.4 s |
| pushSide | Push Aside | 2 | both | both palms push out to one side (near arm straight, far arm across) | side lunge | 1.5 | 0.80 | 2 | 2 | V11 49.4 s; V9 60.7 s |
| pushDown | Press Down | 1 | both | palms press down low and wide, then lift to the chest | sink to a crouch, stand | 1.0 | 0.38 | 2 | 2 | V9 52.5 s; V10 11.5 s |
| helloWave | Hello Wave | ½ | L (R on mirror) | one arm up, forearm wipes side to side twice a beat, other hand on hip | weight shift | 1.0 | 0.60 | 2 | 4 | V9 68.5 s; V12 135 s; V6 38.6 s; V3 14.3 s |
| wiper | Windshield Wipers | 2 | both | both straight arms overhead, parallel, tipping from one side to the other | weight shift | 1.2 | 0.99 | 2 | 2 | V1 20 s; V3 33.0 s |
| rainbow | Rainbow Reach | 2 | L, then R | one arm sweeps from the side up and over the head, body arches with it | weight shift | 1.3 | 0.60 | 2 | 1 | V6 11.4 s |
| openClose | Open & Close | 1 | both | arms fling wide into a T, then forearms cross at the chest | feet apart / together bounce | 1.1 | 0.57 | 2 | 2 | V9 51.0–53.0 s (dense); V7 21.9 s |
| xBlock | X Block | 1 | both | forearms cross in an X in front of the chest, then snap open to a low V | bounce | 1.2 | 0.45 | 2 | 3 | V11 16.9 s; V8 39.0 s; V7 32.5 s |
| shrug | Shrug | 2 | both | arms open low, palms up, head tilts; relax | step-touch | 1.0 | 0.42 | 1 | 3 | V5 32.5 s, 33.5 s; V9 76.4 s; V7 21.9 s |
| vCheer | High V, Low V | 1 | both | straight arms snap to a high V, then a low V | feet apart, bounce | 1.0 | 0.68 | 2 | 2 | V1 32 s, 80 s; V12 167 s |
| birdFlap | Bird Flap | ½ | both | straight arms at the sides flap up and down twice a beat | bounce | 1.2 | 0.68 | 2 | 1 | V9 52.9 s (wide T shape) |
| windmill | Windmill | 2 | both | straight arms swap through the side: one straight up, one straight down | step-touch, lean | 1.6 | 0.68 | 2 | 2 | V6 11.4 s; V7 48.3 s |
| armCircles | Arm Circles | 1 | both | arms out at shoulder height, circle forward (up–front–down–back) | bounce | 1.5 | 0.71 | 2 | 0 | not seen in the sample; generic warm-up move |
| sideClap | Side Claps | 2 | both | both hands meet out at one side at shoulder height, chest turns | step-touch | 1.3 | 0.74 | 2 | 1 | V9 84.2 s (hands together in front) |
| heartReach | Heart & Reach | 2 | R reaches, L on heart | one hand on the heart, the other reaches up and out diagonally | step-touch | 1.2 | 0.73 | 2 | 2 | V7 48.3 s; V6 6.0 s |
| handsHead | Hands on Head | 2 | hips | both hands on top of the head, hips sway side to side | weight shift (tagged `groove`) | 1.0 | 0.92 | 0 | 2 | V9 45.1 s; V5 38.1 s, 43.5 s |
| elbowUp | Elbow Up | 2 | L, then R | one hand behind the head (elbow high), other on hip, hip pops out | hip pop | 1.3 | 0.56 | 2 | 3 | V5 31.0 s, 32.8 s, 48.8 s; V9 54.5 s; V1 68 s |
| shoutOut | Shout Out | 1 | both | hands cupped at the mouth with a lean in, then arms open to a V | bounce | 1.4 | 0.76 | 2 | 1 | V3 42.4 s |
| lookout | Lookout | 2 | L, then R | one hand shades the eyes, body turns to look one way, then the other | step-touch, turn | 1.1 | 0.55 | 2 | 1 | V3 51.7 s |
| frameFace | Frame Your Face | 1 | both | hands frame the face, then push up to a V | bounce | 1.3 | 0.88 | 2 | 3 | V6 27.7 s; V5 6.0 s; V9 21.6 s, 29.5 s |
| listen | Can't Hear You | 2 | L, then R | hand cupped at the ear, lean toward it, other hand on hip | side lean | 1.2 | 0.54 | 2 | 2 | V9 29.5 s; V3 79.7 s |
| thumbOver | Thumb Over | 2 | L, then R | thumb points back over the shoulder, chest turns with it | step-touch | 1.3 | 0.45 | 2 | 0 | not seen; generic hitchhike-style social step |
| chickenWing | Chicken Wings | ½ | both | hands tucked at the armpits, elbows flap up and down | bounce (tagged `groove`) | 1.5 | 0.48 | 0 | 3 | V8 11.5 s; V7 16.6 s; V5 30.5 s |
| swim | Swim | 2 | L, then R | one arm reaches up and forward while the other pulls down and back; swap | soft bounce, chest twist | 2.0 | 0.61 | 2 | 0 | not seen; generic novelty dance |
| lawnmower | Lawnmower | 1 | R | bend and reach down across the body, then yank the "cord" back with the elbow high | lunge, stand | 2.1 | 0.36 | 1 | 0 | not seen; generic novelty dance |
| sprinkler | Sprinkler | 1 | R arm out, L behind head | hand behind the head, other arm straight forward; body ticks round in steps | on the spot | 2.2 | 0.76 | 1 | 0 | not seen; generic novelty dance |
| churn | Butter Churn | ½ | both | fists stacked at one side pump down twice a beat; switch sides | bounce | 1.3 | 0.38 | 2 | 0 | not seen; generic mime |
| paddle | Paddle | 2 | both | top hand across the chest, bottom hand pulls low on one side; switch | knee bend | 1.3 | 0.49 | 2 | 0 | not seen; generic mime |
| scoop | Scoop Up | 2 | both | squat and reach down to the floor, then rise with the arms to a V | squat, stand (tagged `groove`) | 1.7 | 0.59 | 2 | 4 | V4 38.8 s; V1 128 s; V9 37.3 s; V10 11.5 s |
| lowReach | Low Reach | 2 | L, then R | one arm reaches diagonally down and out, other fist by the shoulder | side lunge | 1.5 | 0.40 | 2 | 2 | V9 50.0–50.5 s; V4 44.2 s |
| thighSlap | Slap & Clap | 1 | both | hands slap the front of the thighs, then clap at chest height | bend, stand | 1.3 | 0.35 | 2 | 1 | V9 52.5 s |
| hipBump | Hip Bump | 2 | hips | hip bumps out to one side, the arm on that side swings down past it | hip shift (tagged `groove`) | 1.4 | 0.35 | 2 | 1 | V5 32.8 s |
| muscle | Muscle Pose | 1 | both | both arms flex (fists up, elbows at shoulder height), then drop to a low V | wide stance, crouch | 1.3 | 0.57 | 2 | 3 | V4 11.5 s, 16.9 s, 27.9 s; V10 28.2 s; V9 21.6 s |

In total: **41 moves**. Steps (distinct key poses per bar): 39 have 2 and 2 have 3 (armCircles, sprinkler).
Median reach is 0.57 m. 39 of 41 get cue arrows. The two without (handsHead, chickenWing) keep the hands in
place, and their motion is in the hips and elbows. 34 moves were seen in the sample; 7 are well-known generic
moves that I didn't see in these frames (marked "not seen").

## Dropped or reworked

| Candidate | Seen | Why |
|---|---|---|
| Sleepwalker (both arms straight forward, step side) | V8 22.5 s | Arms point at the camera, so the arm shape vanishes on the pictogram and the front-facing 3D coach. Dropped. |
| Front Punches (alternating forward jabs) | V5 30.0 s | Same foreshortening problem, even when raised. Punching is covered by Side Punches and Fist Pump. Dropped. |
| Uppercut | — | Read as "hands at the face" and had 4 steps. Dropped. |
| Row the Boat (reach forward, pull back) | — | Both arms foreshortened. Replaced by **Paddle**, where the arms work in the picture plane. |
| Shoulder pops / shoulder brush-off | V1 (shoulder work) | The rig has no shoulder-shrug parameter. The hand can't land on the opposite shoulder without the forearm cutting through the chest. Not authored. |
| Disco roll (arm roll + point) | — | A combination of existing `armRoll` and `disco`, so not a new single move. |
| Prop moves (keytar, microphone) | V6 44.1 s, V12 | These need props and mime an object. Not generic. |
| Point at You (first version, straight at the camera) | — | Reworked: the arm now points forward and 40° out, so it reads. |
| Cross Point (first version, low across the body) | — | Reworked: the low arm hid in front of the legs. It now points across at chest height. |
| Butter Churn (first version, fists in front of the belly) | — | Reworked: the fists hid in front of the body, so the churn now happens out at one side. |

## Verification

- `node tools/extra-moves-check.mjs` samples every extra move 48×/loop. It checks hand-in-head (<0.10 m from the
  head centre), forearm through torso (<0.085 m from the spine segment), and feet/knees crossing (in the
  body-local frame). It also reports steps, reach and arrows. Result: 0 clearance issues.
- `tools/moves-sheet.html` is a contact sheet of the extra moves (cue card with arrows, plus each key pose). The
  gallery (`moves.html`) renders them like every other move.
- The 3D coach (MakeHuman Lena) was checked at beat 0 and beat 2 of every move. I forced the routine timeline to
  the move, then took headless screenshots.
