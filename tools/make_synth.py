#!/usr/bin/env python3
"""Generate a synthetic test song with exact ground truth (beats, downbeats, sections).

128 BPM, 1.37 s lead-in silence, structure:
  intro 8 bars | verse 16 | chorus 16 | verse 16 | chorus 16 | outro 8
Writes music/Synth_128bpm.wav and music/Synth_128bpm.truth.json
"""
import json, math, os, wave
import numpy as np

SR = 44100
BPM = 128.0
LEAD = 1.37
BEAT = 60.0 / BPM
STRUCT = [("intro", 8), ("verse", 16), ("chorus", 16), ("verse", 16), ("chorus", 16), ("outro", 8)]
total_bars = sum(b for _, b in STRUCT)
dur = LEAD + total_bars * 4 * BEAT + 2.0
y = np.zeros(int(dur * SR), dtype=np.float64)
rng = np.random.default_rng(7)

def add(sig, t):
    i = int(round(t * SR))
    j = min(len(y), i + len(sig))
    y[i:j] += sig[: j - i]

def env(n, decay):
    return np.exp(-np.arange(n) / (decay * SR))

def kick():
    n = int(0.35 * SR); t = np.arange(n) / SR
    f = 50 + 90 * np.exp(-t / 0.04)
    return 0.9 * np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.12)

def snare():
    n = int(0.2 * SR)
    return 0.45 * rng.standard_normal(n) * env(n, 0.05) + 0.2 * np.sin(2*np.pi*190*np.arange(n)/SR) * env(n, 0.04)

def hat(a=0.12):
    n = int(0.05 * SR); s = rng.standard_normal(n)
    s = np.diff(s, prepend=0)  # crude highpass
    return a * s * env(n, 0.012)

def tone(freqs, length, amp):
    n = int(length * SR); t = np.arange(n) / SR
    s = sum(np.sign(np.sin(2*np.pi*f*t)) * 0.3 + np.sin(2*np.pi*f*t) for f in freqs)
    a = np.minimum(1, np.arange(n) / (0.01*SR)) * np.minimum(1, (n - np.arange(n)) / (0.05*SR))
    return amp * s * a / len(freqs)

# chord progressions (Hz) per section type: verse = Am F, chorus = C G (different harmony => SSM separation)
VERSE = [[220.0, 261.63, 329.63], [174.61, 220.0, 261.63]]
CHORUS = [[261.63, 329.63, 392.0], [196.0, 246.94, 293.66]]

beats, downbeats, sections = [], [], []
bar = 0
for name, nbars in STRUCT:
    sections.append({"label": name, "start": LEAD + bar * 4 * BEAT, "startBar": bar, "bars": nbars})
    for b in range(nbars):
        t0 = LEAD + (bar + b) * 4 * BEAT
        downbeats.append(t0)
        for k in range(4):
            tb = t0 + k * BEAT
            beats.append(tb)
            if name == "intro":
                add(hat(0.08), tb); add(hat(0.05), tb + BEAT/2)
                if k == 0: add(tone([110.0], BEAT*0.9, 0.25), tb)
            elif name == "outro":
                add(hat(0.06), tb)
                if k == 0: add(tone([110.0], BEAT*3.5, 0.2), tb)
            else:
                ch = (VERSE if name == "verse" else CHORUS)[(b // 2) % 2]
                loud = 1.0 if name == "chorus" else 0.6
                if k in (0, 2) or (name == "chorus"): add(kick() * loud, tb)
                if k in (1, 3): add(snare() * loud, tb)
                add(hat(0.1 * loud), tb); add(hat(0.07 * loud), tb + BEAT/2)
                if name == "chorus": add(hat(0.05), tb + BEAT/4); add(hat(0.05), tb + 3*BEAT/4)
                add(tone([ch[0] / 2], BEAT * 0.45, 0.35 * loud), tb)          # bass on each beat
                if k == 0: add(tone(ch, BEAT * 3.8, 0.22 * loud), tb)          # pad chord per bar
    bar += nbars
y /= np.max(np.abs(y)) * 1.05
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "..", "music", "Synth_128bpm.wav")
with wave.open(out, "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((y * 32767).astype("<i2").tobytes())
json.dump({"bpm": BPM, "beats": beats, "downbeats": downbeats, "sections": sections},
          open(out.replace(".wav", ".truth.json"), "w"), indent=1)
print("wrote", out, f"{dur:.1f}s", len(beats), "beats")
