#!/usr/bin/env python3
"""extract_aist.py — AIST++ 3D keypoints -> beat-aligned, retargeted dance clips (targets for IK fitting).

For every sequence:
  * BPM from the music id in the name (AIST Dance DB tempo table); beat phase from kinetic-velocity minima
    (dance "motion beats"), since we deliberately don't use AIST's research-only music.
  * face +Z, scale to our rig, direction-preserving retarget onto our bone lengths (so IK can fit near-exactly)
  * cut 4/8-beat windows (basic: best-looping window; advanced: every 4 beats), resample to SPB samples/beat
  * tags: speed (m/s of extremities), arm/leg ratio, travel, jump height, total turn; floor-work filtered out
Writes _data/aist_clips.json (targets only, consumed by tools/mocap/fit_ik.mjs).
"""
import glob, json, math, os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import safe_pkl

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "_data", "aist", "keypoints3d")
OUT = os.path.join(ROOT, "_data", "aist_clips.json")
SPB = 12  # samples per beat
FPS = 60.0
GENRES = {"BR": "Break", "PO": "Pop", "LO": "Lock", "MH": "Middle Hip-hop", "LH": "LA Hip-hop", "HO": "House",
          "WA": "Waack", "KR": "Krump", "JS": "Street Jazz", "JB": "Ballet Jazz"}
def bpm_for(music_id):
    g, i = music_id[1:3], int(music_id[3])
    return (110 + 5 * i) if g == "HO" else (80 + 10 * i)

# COCO-17 indices
NOSE, LEYE, REYE, LEAR, REAR, LSH, RSH, LEL, REL, LWR, RWR, LHIP, RHIP, LKN, RKN, LAN, RAN = range(17)
# our rig bone lengths (must match js/skeleton.js BONES)
HIP_OFF = math.hypot(0.10, 0.04); SH_OFF = math.hypot(0.19, 0.03)
THIGH, SHIN, UPARM, FOREARM = 0.45, 0.44, 0.29, 0.26
SPINE = 0.48; HEAD = 0.09 + 0.13
UP = np.array([0.0, 1.0, 0.0])

def unit(v):
    n = np.linalg.norm(v, axis=-1, keepdims=True); return v / np.maximum(n, 1e-9)

def gauss_smooth(x, sigma):
    r = int(3 * sigma); k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    pad = np.pad(x, [(r, r)] + [(0, 0)] * (x.ndim - 1), mode="edge")
    out = np.empty_like(x)
    for i in range(len(x)): out[i] = np.tensordot(k, pad[i:i + 2 * r + 1], axes=(0, 0))
    return out

def process(path):
    name = os.path.basename(path)[:-4]
    m = re.match(r"g(..)_s(..)_c\w+_d(\d+)_(m\w\w\d)_ch(\d+)", name)
    if not m: return []
    genre, style, dancer, music, ch = m.groups()
    bpm = bpm_for(music); P = FPS * 60.0 / bpm
    k = safe_pkl.load(path)["keypoints3d_optim"].astype(np.float64) / 100.0  # cm -> m
    if np.isnan(k).any() or len(k) < 4 * P * 2: return []
    k = gauss_smooth(k, 1.0)
    # orientation: rotate so mean facing is +Z
    left = k[:, LHIP] - k[:, RHIP]; fwd = np.cross(left, UP); fwd[:, 1] = 0; fwd = unit(fwd)
    ang = math.atan2(fwd[:, 0].mean(), fwd[:, 2].mean())
    c, s = math.cos(-ang), math.sin(-ang)
    R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    k = k @ R.T
    # scale to our rig (leg length)
    leg = np.median(np.linalg.norm(k[:, LHIP] - k[:, LKN], axis=1) + np.linalg.norm(k[:, LKN] - k[:, LAN], axis=1))
    sc = (THIGH + SHIN) / leg
    floor = np.percentile(np.minimum(k[:, LAN, 1], k[:, RAN, 1]), 3)
    k[:, :, 1] -= floor; k *= sc
    # beat phase from kinetic velocity minima
    vel = np.linalg.norm(np.diff(k, axis=0), axis=2).mean(axis=1) * FPS
    vel = gauss_smooth(vel, 2.0)
    best, phase = 1e9, 0.0
    for ph in np.arange(0, P, 0.5):
        idx = np.arange(ph, len(vel) - 1, P)
        v = np.interp(idx, np.arange(len(vel)), vel).mean()
        if v < best: best, phase = v, ph
    contrast = vel.mean() / max(best, 1e-6)  # >1 means clear motion beats
    # direction-preserving retarget onto our bone lengths
    pel = (k[:, LHIP] + k[:, RHIP]) / 2; shc = (k[:, LSH] + k[:, RSH]) / 2; ear = (k[:, LEAR] + k[:, REAR]) / 2
    T = {"pelvis": pel}
    T["lHip"] = pel + unit(k[:, LHIP] - pel) * HIP_OFF; T["rHip"] = pel + unit(k[:, RHIP] - pel) * HIP_OFF
    for sd, H, K, A in (("l", LHIP, LKN, LAN), ("r", RHIP, RKN, RAN)):
        T[sd + "Kn"] = T[sd + "Hip"] + unit(k[:, K] - k[:, H]) * THIGH
        T[sd + "An"] = T[sd + "Kn"] + unit(k[:, A] - k[:, K]) * SHIN
    T["chest"] = pel + unit(shc - pel) * SPINE
    T["head"] = T["chest"] + unit(ear - shc) * HEAD
    for sd, S, E, W in (("l", LSH, LEL, LWR), ("r", RSH, REL, RWR)):
        T[sd + "Sh"] = T["chest"] + unit(k[:, S] - shc) * SH_OFF
        T[sd + "El"] = T[sd + "Sh"] + unit(k[:, E] - k[:, S]) * UPARM
        T[sd + "Ha"] = T[sd + "El"] + unit(k[:, W] - k[:, E]) * FOREARM
    T["nose"] = T["head"] + unit(k[:, NOSE] - ear) * 0.1
    names = list(T.keys()); X = np.stack([T[n] for n in names], axis=1)  # (N, J, 3)
    standing_pelvis = np.percentile(pel[:, 1], 90)

    nbeats = int((len(k) - 1 - phase) // P)
    def window(b0, L):
        f0 = phase + b0 * P; f1 = f0 + L * P
        if f1 >= len(k) - 1: return None
        fi = f0 + np.arange(L * SPB) * (P / SPB)
        i0 = np.floor(fi).astype(int); a = (fi - i0)[:, None, None]
        Y = X[i0] * (1 - a) + X[np.minimum(i0 + 1, len(X) - 1)] * a
        endpose = X[int(round(f1))]
        rel = lambda Z: Z - Z[names.index("pelvis")]
        loop_err = float(np.linalg.norm(rel(Y[0]) - rel(endpose), axis=1).mean())
        return Y, loop_err, endpose
    clips = []
    def make(b0, L, Y, loop_err, endpose):
        pi = names.index("pelvis")
        if Y[:, pi, 1].min() < 0.55 * standing_pelvis or (Y[:, names.index("head"), 1] < Y[:, pi, 1] + 0.2).any():
            return None  # floor work / inverted: our rig can't do it
        # root: remove mean and net drift so the clip loops/recentres (keeps oscillating travel)
        root = Y[:, pi, :].copy(); u = (np.arange(len(Y)) / len(Y))[:, None]
        drift = (endpose[pi] - Y[0, pi]); drift[1] = 0
        off = root.mean(axis=0); off[1] = 0
        Y = Y - off - (u * drift)[:, None, :] + (drift * 0.5)[None, None, :]
        ext = [names.index(n) for n in ("lHa", "rHa", "lAn", "rAn", "head")]
        dt = (60.0 / bpm) / SPB
        sp = np.linalg.norm(np.diff(Y[:, ext], axis=0), axis=2) / dt
        hands, feet = sp[:, :2].mean(), sp[:, 2:4].mean()
        lft = Y[:, names.index("lHip")] - Y[:, names.index("rHip")]; fw = np.cross(lft, UP)
        yaw = np.unwrap(np.arctan2(fw[:, 0], fw[:, 2]))
        return {
            "id": f"{genre.lower()}-{style.lower()}-d{dancer}-ch{ch}-b{b0}", "genre": genre, "genreName": GENRES[genre],
            "style": "basic" if style == "BM" else "advanced", "src": name, "srcBpm": bpm, "beats": L, "startBeat": b0,
            "loopErr": round(loop_err, 3), "beatContrast": round(float(contrast), 3),
            "tags": {"speed": round(float(sp.mean()), 3), "armRatio": round(float(hands / max(feet, 1e-6)), 3),
                     "travel": round(float(np.linalg.norm(np.diff(root[:, [0, 2]], axis=0), axis=1).sum()), 3),
                     "jump": round(float(Y[:, pi, 1].max() - np.median(Y[:, pi, 1])), 3),
                     "turn": round(float(abs(yaw.max() - yaw.min()) * 180 / math.pi), 1)},
            "joints": names, "frames": np.round(Y, 3).reshape(len(Y), -1).tolist(),
        }
    if style == "BM":
        best = None
        for L in (4, 8):
            for b0 in range(0, max(1, nbeats - L + 1)):
                w = window(b0, L)
                if not w: continue
                score = w[1] + (0.015 if L == 8 else 0)  # prefer 4-beat loops unless 8 loops much better
                if best is None or score < best[0]: best = (score, b0, L, w)
        if best:
            c = make(best[1], best[2], *best[3])
            if c: clips.append(c)
    else:
        for b0 in range(0, nbeats - 4 + 1, 4):
            w = window(b0, 4)
            if w:
                c = make(b0, 4, *w)
                if c: clips.append(c)
    return clips

def main():
    files = sorted(glob.glob(os.path.join(SRC, "*.pkl")))
    if len(sys.argv) > 1: files = [f for f in files if sys.argv[1] in f]
    allc = []
    for i, f in enumerate(files):
        allc += process(f)
        if i % 100 == 0: print(f"{i}/{len(files)} files, {len(allc)} clips", flush=True)
    json.dump({"spb": SPB, "clips": allc}, open(OUT, "w"))
    print("wrote", OUT, len(allc), "clips")

if __name__ == "__main__":
    main()
