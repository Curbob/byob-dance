# Routine grammar: what dance-game routines are made of

> Development notes, kept as written. "Just Dance" and related names belong to Ubisoft, which has nothing to do with this
> project; they appear here only to say which public videos were watched. No routine from them is copied or transcribed.

Design note for the procedural composer. It is based on watching 9 YouTube gameplay videos, sampling
frames with the player and looking at them, plus Just Dance Wiki pages on mechanics. **Only general
patterns are recorded here.** No routine is transcribed and no move sequence is kept for reuse.

Confidence tags: **[M]** measured from sampled frames, with timestamps · **[E]** estimated from coarse
sampling · **[W]** from the Just Dance Wiki · **[I]** my inference.

BPMs below are commonly published values, not ones I measured: Timber ≈130, Waka Waka ≈127,
Let It Go ≈137, Watch Me ≈140. Beat counts are therefore approximate (±1 beat).

---

## 1. Move unit: length, repetition, mirroring

| Observation | Evidence |
|---|---|
| One pictogram (one move) usually lasts **about 1 bar (4 beats)** | Timber hook: a new pictogram enters about every 1.3–2.0 s (85.3, 87.3, 89.0, 90.3 s), about 3–4 beats **[M]**. Waka Waka: pictograms hit the target at about 61.5, 63.2 and 65.5 s, about 2 s = 4 beats **[M]** |
| Fast hooks use **2-beat** moves | Let It Go chorus: pictogram pairs about 0.8 s apart (64–69 s), about 2 beats **[M]** |
| "Called" or named moves are held for **up to 2 bars** | Watch Me: pictogram groups about 3 s apart (40–46 s), about 7–8 beats **[M]** |
| **Back-to-back repeats are common** (the same pictogram twice in a row) | Waka Waka 60–63 s: the same pictogram passes the target twice running **[M]**. Let It Go: the whole hook cue set at 72–75 s repeats the one at 65.5–69 s, so the hook phrase is done twice inside one chorus **[M]** |
| **Rests and holds** exist: the cue strip goes empty for ≥1.5 s | Let It Go 70.0–71.5 s: no pictogram on the strip while the coaches hold a pose on a lyric peak **[M]** |
| Left/right mirrored repeats | Not reliably countable at my sample resolution. Pictograms alone don't show handedness well. Wiki: a glove/circle marker was added to pictograms "to avoid confusion between the two hands" **[W]**, so handedness matters but it is cued explicitly **[I]** |

Rough rate across sampled choruses: **about 1 move per bar, often in pairs (X X) or X X', with 2-beat
"hook" moves concentrated on the lyric hook** **[E]**.

## 2. Sections and choreography

- **The chorus/hook is a signature block, repeated identically.**
  - Timber: frames at 28/32/34/36 s match 86/90/92/94 s pose for pose (offset 58 s) **[M]**.
  - Let It Go: hook frames 64↔127↔188 s and 66↔129↔190 s match across all three choruses. The same
    background FX (heart-shaped swirl) also returns with each chorus **[M]**.
- **What comes right after a chorus varies.** Timber's post-chorus differs: chorus 1 ends with the
  coaches close together (40–44 s); chorus 2 ends with them **swapping sides** (≈98 s) **[M]**.
- **Gold Moves repeat with their section.** Wiki listings reuse Gold Moves (for example "Gold Moves 1
  and 3" are the same move, and so are "2 and 4"), so a Gold Move belongs to a repeated block
  **[W, Timber/Let It Go]**.
- **Section changes are staged visually.** I Gotta Feeling alternates between two environments by
  section: classroom ≈3–51, 107–131 and ≈163–171 s; night-disco ≈59–99, 139–155 and 179–219 s
  **[E, 8 s sampling]**. Waka Waka uses comic-panel wipes at section joins (≈11, ≈99 s) **[E]**.
- **Breakdown/bridge = different staging, not just different moves.** Waka Waka 131–155 s: the
  4-coach line breaks up, with coaches on the floor, staggered, one lying down. Everywhere else they
  dance in a unison line **[M]**. Ghostbusters ≈195–203 s: the character coach "multiplies", a set-piece
  moment **[E]**.
- **Lyric-driven moves.** Watch Me's verses follow moves named in the lyrics. Kinetic typography of
  the move name fills the background (≈51–59, 115–139 s). The cue says *what* as well as *how* **[M]**.
- **Intro/outro.** Let It Go: title card until ≈9 s, then the coaches walk in from the sides (11–13 s)
  before any pictograms. The routine ends on a held final pose (215–221 s) before the score screen
  **[M]**. Macarena: coaches start as black silhouettes frozen in a pose (3 s) **[M]**. Timber: a
  "wanted poster" intro card (3 s), and coaches already in place by 11 s **[M]**.

## 3. Body usage, travel, energy

Coarse frame sampling (about 25–28 frames per song, 8–10 s apart) supports only qualitative
proportions **[E]**:

- **Arm-dominant moves are the majority.** Let It Go (gown costumes) is almost all upper body plus
  weight shifts. Timber and Waka Waka have more full-body moves (lunges, step-touches, hip work), but
  most frames still have the arms making the readable shape.
- **Footwork/travel is light and happens in bursts.** Coaches mostly dance on the spot. Travel shows
  up as **side swaps** (Timber ≈98–107 s, coaches on opposite sides) and **converging into partner
  work** (Timber 40–44 s). Waka Waka's line stays fixed outside the breakdown.
- **Jumps and turns are rare.** I saw no clear airborne frame in the regular sections of the sampled
  songs. Floor work appears only in breakdowns (Waka 139–147 s) **[E]**. The wiki notes that
  pictograms get a shadow "whenever the dancer(s) jump(s)", so jumps are special enough to need
  their own cue **[W]**.
- **Energy is staged, not linear.** Visual FX intensity (snowflake bursts in Let It Go at 79–83 and
  200–212 s, the disco environment in IGF) peaks in the choruses and the last chorus. Verses go back
  to calmer staging **[M/E]**.

## 4. Cue UI: pictograms and Gold Moves

- **Layout**: pictograms slide **right → left** along a strip in the bottom-right corner and pass a
  target marker (a white flash box) at about 65% of screen width (JD2018 Waka Waka) **[M]**. Duets put
  both figures on one strip, side by side, colour-coded per player. In crews (4 players) each pictogram
  is a 4-figure group **[M]**. Wiki: crew pictograms "slide at a faster rate" because the target sits
  further left **[W]**.
- **Lead time ≈ 2–2.5 s, about 4–5 beats.** Let It Go: a pair enters at ≈71.8 s and reaches the target
  at ≈74.3 s. Waka Waka: enters ≈63.5 s, target ≈65.5 s. Watch Me: ≈40.75 → ≈43.25 s **[M]**.
- **Visible at once: 2–3 upcoming pictograms** (sometimes 4 during 2-beat hooks), plus the current
  one fading out at the target **[M]**.
- **Pulse to the beat**: the JD2018 target box flashes every ≈1.0 s (≈2 beats) in Waka Waka 60–67 s
  **[M]**. Wiki: in JD2018 "pictograms pulse to the beat" **[W]**. On hit, pictograms enlarge, fade and
  drift upward **[W]**.
- **Motion arrows** sit on pictograms that move or travel (Waka ≈66–67 s) **[M]**.
- **Gold Moves** **[W]**: every song has them. They are worth about 5 "Perfects", rated YEAH or X only,
  and shown as a golden pictogram (solo) or a gold outline (crews). Counts in the sampled songs:
  Timber 4, Let It Go 4, Watch Me 3, I Gotta Feeling 3, Macarena 2, Ghostbusters 1. **Median 3 per
  song**, usually reusing 1–2 distinct moves. Group songs often use a **"Wave" Gold Move**, where
  players hit their pose one after another (Timber, Ghostbusters, Macarena) **[W]**. I saw a "YEAH"
  rating at ≈188 s in Let It Go, the start of the final chorus hook **[M]**. I couldn't confirm by frame
  whether gold moves usually sit on the *last* beat of a chorus or on the hook.

## 5. Multi-coach routines (2–4 dancers)

- **Unison is the default for crews.** Waka Waka (4) dances identically in a line outside the
  breakdown **[M]**.
- **"Character" roles**: Ghostbusters has 3 coaches in unison plus a ghost coach with its own moves
  **[M]**.
- **Canon and variation**: some Macarena frames (≈35, 43 s) show different arm positions across the
  4 coaches, either staggered or as a wave **[E]**. That fits its wave Gold Move **[W]**.
- **Duets use complementary roles.** Timber and I Gotta Feeling coaches do related but different
  moves (partner shapes, one pointing at the other) and swap sides. Let It Go's two coaches have
  different Gold Move poses for 1/3 **[M/W]**.

## 6. Dance-fitness videos (DANCE MODE #20, Brazil challenge)

These are **not coach-led choreography**. They are rhythm-lane "runner" games **[M]**:

- **No coach on stage.** Cubes and tiles with hand icons fly toward the camera down a lane, in
  pink/cyan for left/right. DANCE MODE adds a small silhouette window that demonstrates the pose.
- **Much higher cue density, simpler actions**: the combo counter rose 55→79 over 11.25 s in DANCE
  MODE (≈2.1 hits/s, about one per beat) and 49→66 over ≈11 s in Brazil (≈1.5 hits/s) **[M]**. The
  description lists the vocabulary as "steps, jumps, dodges, full body movements". There is no
  phrase-level structure **[M]**.
- **Levels instead of song sections**: 3 themed levels of about 3 min each, separated by text
  interstitials ("VERY GOOD! THAT WAS JUST A WARM-UP!" ≈165 s, "INSANE!" ≈365 s in DANCE MODE;
  "Next level in…" countdown ≈185 and ≈385 s in Brazil). Each video ends with a motivational card
  (≈565 s) **[M]**.
- **Feedback text** ("EXCELLENT!", "FLAWLESS") and fire/streak trails reward combos **[M]**.
- **Takeaway** **[I]**: their mechanic is the streak and the reaction, not learning a routine. If we
  add a workout mode, it should be a separate mode, not our default grammar.

---

## 7. Recommendations for the composer and cue UI (prioritised)

1. **Make the move unit 1 bar (4 beats), and allow 2-beat moves on the hook.** Most observed moves
   take about 1 bar (§1). Our 4- and 8-beat clips fit, but add a 2-beat class (or a half-time cut of
   4-beat clips) for chorus hooks. Treat 8-beat clips as "held/called" moves for low-energy or
   lyric-called spots.
2. **Replace `A A' B B' C C' D D'` with an 8-bar phrase grammar that allows plain repeats.**
   Back-to-back repeats are common, and the hook phrase itself repeats within a chorus (§1). Use
   `[X X Y Y' | X X Z hold]`-style templates, where `X X` is a plain repeat, `Y Y'` is a mirror, and
   the last bar can be a hold or pose. Mirroring stays an option, not the rule. Pick a mirror for at
   most about 50% of pairs.
3. **Make the chorus a signature block: identical every time, starting on the lyric hook.** This is
   confirmed in Timber and Let It Go (§2). Keep "choruses repeat exactly", but anchor the most
   distinctive move (highest energy, arm-led, readable silhouette) at the first downbeat of the hook.
   Repeat the hook phrase twice inside the chorus.
4. **Vary the post-chorus (the last 1–2 bars of each chorus).** Timber keeps the chorus body and
   changes its exit: a side swap the second time (§2). Rule: chorus bars 1–6 are frozen, and the exit
   bar(s) change each occurrence (a travel move, side swap, or pose).
5. **Keep "returning verse swaps one move", and add verse staging.** Verses get calmer and different
   staging (§2, §3). Use lower energy, more on-the-spot arm moves, and allow 8-beat held moves.
6. **Give bridges/breakdowns special treatment.** Break formation and allow floor or low-level moves
   and the rare big moves (jump, turn, travel), plus one set-piece (Waka, Ghostbusters; §2). Rule:
   any section labelled bridge/breakdown, or a low-energy section after ≥2 choruses, draws from a
   "special" tag pool (travel, low, jump). Don't reuse those moves elsewhere.
7. **Script the intro and outro.** Intro: 2–4 bars of walk-in or idle-to-pose, with no cues before
   the first downbeat of the first sung section. Outro: end on a held pose for the last 2–4 beats
   (Let It Go, Macarena; §2). Add `pose_start` and `pose_end` tags to the library.
8. **Gold Moves: about 3 per song, tied to repeated sections.** Put one Gold Move in each of chorus
   1, a middle chorus and the final chorus. Reuse the same 1–2 moves (wiki "1 & 3 / 2 & 4" pattern;
   §4). Pick a pose-like, arm-led move. Default position: the **hook downbeat or the chorus's final
   bar**. Make this configurable, because the evidence for "last beat of chorus" is unconfirmed. Score
   it as about 5× a perfect, and rate it hit/miss only.
9. **Make the cue lead time beat-based: show each card about 4 beats (≈2 s) before its move.**
   Measured 2–2.5 s ≈ 4–5 beats (§4). Our "current + next two" matches the 2–3 visible cards. Make
   them scroll continuously right → left to a fixed target, so the distance to the target shows the
   time. Clamp the lead time to 1.6–2.6 s for very fast or slow songs.
10. **Show every repeat on the cue track, not just the next *different* moves.** Games show each
    occurrence, including repeats (§1). Our "next two different moves" hides the repeat count, which
    is the thing players most need to know. Show repeats as their own cards, or add an "×2" badge.
11. **Beat-pulse the target, and add cue glyphs.** Pulse the target every beat (or every 2), and add
    a mirror/handedness marker, a motion arrow for travel moves, and a jump shadow (§4).
12. **Body balance.** Aim for most moves being arm-led: roughly 60% arm-led, 30% full-body steps, 10%
    travel/jump/turn **[I, from §3]**. Cap jumps and turns at about 1 per 8 bars outside bridges. Use
    travel moves mainly for side swaps or at section boundaries.
13. **Energy arc.** Map energy to staging intensity as well as move intensity. Verses ≤2, choruses 2–3,
    final chorus 3 plus FX, bridge a contrast drop or set-piece. Add a "final chorus +1" bump when the
    song has ≥3 choruses (§3).
14. **Later: multi-dancer modes.** Duets use complementary moves and side swaps; crews dance in
    unison, with one "wave"/canon Gold Move and optionally a "character" dancer (§5).
15. **Out of scope for now: a fitness mode.** It would mean about one cue per beat, simple
    left/right/jump actions, 3-minute levels, and streak feedback (§6).

The current 0.6-beat crossfade wasn't contradicted by anything I observed. I couldn't measure
transition blending from video.

---

## Method / limits

- Each watch page was opened in a cloud browser, and the `<video>` element was paused and seeked with
  JS. I captured only the player area, as contact sheets saved in a scratch folder, **not** in
  the project, and inspected them visually. I downloaded no video or audio, extracted no streams, and
  transcribed no move sequences.
- Sampling: whole-song overviews every 8–10 s (fitness videos every 20 s), plus dense windows at
  0.25–1 s for cue timing and chorus comparison.
- **Could not observe**: audio (the player was muted), so beats come from published BPMs plus timing.
  Reliable left/right mirroring counts (pictograms are too small and side-ambiguous at my
  resolution). Exact Gold Move timestamps (an automated colour scan of the cue strip failed because
  seeks stalled and the browser daemon crashed). Body-part proportions are qualitative only.
- Videos are mostly fan uploads of 2014–2018 games. Later editions may change the UI timing.

## Sources

Videos observed (timestamps sampled):

- Just Dance 2015 – Let It Go (official): https://www.youtube.com/watch?v=gkstiMe2Ybs — overview
  2–232 s every 10 s; 60–83 s @1 s; cue strip 64–75.5 s @0.5 s and 71.5–76.25 s @0.25 s; chorus compare
  62–69, 126–133, 186–193 s @1 s; intro/outro 3–13, 215–230 s.
- Just Dance 2014 – Timber: https://www.youtube.com/watch?v=WCDRkTDtsFM — overview 3–219 s every 8 s;
  hooks 22–44 and 78–100 s @2 s; cue strip 84–91.7 s @0.33 s.
- Just Dance 2018 – Watch Me (4p): https://www.youtube.com/watch?v=C1hheoqQOM4 — overview 3–203 s every
  8 s; cue strip 40–45.75 s @0.25 s.
- Just Dance 2018 – Waka Waka (4p): https://www.youtube.com/watch?v=OobR681KUTo — overview 3–219 s every
  8 s; cue strip 60–66.75 s @0.25 s; 30–69 s @1 s.
- Just Dance 2014 – Ghostbusters: https://www.youtube.com/watch?v=RYgIVc5Jvjg — overview 3–275 s every 8 s.
- Just Dance 2018 – I Gotta Feeling: https://www.youtube.com/watch?v=Eye-D7U89J4 — overview every 8 s.
- Just Dance Unlimited – Macarena: https://www.youtube.com/watch?v=Nt-0yK9gPv4 — overview 3–163 s every 8 s.
- DANCE MODE #20 warm-up: https://www.youtube.com/watch?v=W8VdR2QLnis — overview 5–545 s every 20 s;
  60–71.25 s @0.75 s; description.
- Brazil Dance Challenge: https://www.youtube.com/watch?v=XsXTptqpQOg — overview 5–585 s every 20 s;
  60–71.25 s @0.75 s; description.

Reference pages: https://justdance.fandom.com/wiki/Pictogram ·
https://justdance.fandom.com/wiki/Gold_Move · song pages on justdance.fandom.com for Timber,
Let_It_Go, Watch_Me_(Whip/Nae_Nae), I_Gotta_Feeling, Ghostbusters and Macarena. I used these only for
Gold Move counts and the wave/repeat pattern, not for move descriptions.
