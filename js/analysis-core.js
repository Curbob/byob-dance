/* analysis-core.js — music analysis for the dance spike (classic script; works in a Worker via importScripts).
 * Pure JS, no deps. Provides: features (STFT/mel/chroma/onset), tempo + DP beat tracking,
 * downbeat phase, bar-level self-similarity, novelty-based section boundaries and repeat labelling.
 */
(function (root) {
  'use strict';

  // ---------- FFT (radix-2, in place) ----------
  function makeFFT(n) {
    const rev = new Uint32Array(n);
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit; rev[i] = j;
    }
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(-2 * Math.PI * i / n); sin[i] = Math.sin(-2 * Math.PI * i / n); }
    return function fft(re, im) {
      for (let i = 0; i < n; i++) { const j = rev[i]; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let len = 2; len <= n; len <<= 1) {
        const half = len >> 1, step = n / len;
        for (let i = 0; i < n; i += len) {
          for (let k = 0; k < half; k++) {
            const a = i + k, b = a + half, wr = cos[k * step], wi = sin[k * step];
            const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
            re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          }
        }
      }
    };
  }

  const hz2mel = f => 2595 * Math.log10(1 + f / 700);
  const mel2hz = m => 700 * (Math.pow(10, m / 2595) - 1);

  function downsample2(x) { // 44.1k -> 22.05k, simple 4-tap lowpass then decimate
    const n = Math.floor(x.length / 2), y = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const j = 2 * i;
      y[i] = 0.25 * (x[j > 0 ? j - 1 : 0] + 2 * x[j] + (x[j + 1] || 0)) ;
    }
    return y;
  }

  /** Frame-level features from a mono signal. */
  function computeFeatures(sig, sr) {
    const N = 1024, hop = 256, nb = N / 2 + 1, NMEL = 40;
    const nFrames = Math.max(1, Math.floor((sig.length - N) / hop) + 1);
    const fft = makeFFT(N), win = new Float64Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    // mel filterbank (30 Hz .. 8 kHz)
    const mlo = hz2mel(30), mhi = hz2mel(Math.min(8000, sr / 2));
    const edges = []; for (let i = 0; i < NMEL + 2; i++) edges.push(mel2hz(mlo + (mhi - mlo) * i / (NMEL + 1)) * N / sr);
    const melW = []; // [band] -> {k0, w[]}
    for (let b = 0; b < NMEL; b++) {
      const l = edges[b], c = edges[b + 1], r = edges[b + 2];
      const k0 = Math.max(0, Math.floor(l)), k1 = Math.min(nb - 1, Math.ceil(r));
      const w = [];
      for (let k = k0; k <= k1; k++) w.push(k < c ? Math.max(0, (k - l) / (c - l || 1)) : Math.max(0, (r - k) / (r - c || 1)));
      melW.push({ k0, w });
    }
    const lowBands = []; for (let b = 0; b < NMEL; b++) if (mel2hz(mlo + (mhi - mlo) * (b + 1) / (NMEL + 1)) < 160) lowBands.push(b);
    // chroma map
    const pc = new Int8Array(nb).fill(-1);
    for (let k = 1; k < nb; k++) { const f = k * sr / N; if (f >= 55 && f <= 4200) pc[k] = ((Math.round(12 * Math.log2(f / 440)) % 12) + 12 + 9) % 12; }

    const mel = new Float32Array(nFrames * NMEL), chroma = new Float32Array(nFrames * 12);
    const flux = new Float32Array(nFrames), lowFlux = new Float32Array(nFrames), rms = new Float32Array(nFrames);
    const re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(nb);
    for (let f = 0; f < nFrames; f++) {
      const off = f * hop; let e = 0;
      for (let i = 0; i < N; i++) { const v = sig[off + i] || 0; e += v * v; re[i] = v * win[i]; im[i] = 0; }
      rms[f] = Math.sqrt(e / N);
      fft(re, im);
      for (let k = 0; k < nb; k++) mag[k] = Math.hypot(re[k], im[k]);
      for (let b = 0; b < NMEL; b++) {
        const { k0, w } = melW[b]; let s = 0;
        for (let i = 0; i < w.length; i++) s += w[i] * mag[k0 + i];
        mel[f * NMEL + b] = Math.log1p(10 * s);
      }
      for (let k = 1; k < nb; k++) if (pc[k] >= 0) chroma[f * 12 + pc[k]] += mag[k];
      if (f > 0) {
        let s = 0, sl = 0;
        for (let b = 0; b < NMEL; b++) { const d = mel[f * NMEL + b] - mel[(f - 1) * NMEL + b]; if (d > 0) s += d; }
        for (const b of lowBands) { const d = mel[f * NMEL + b] - mel[(f - 1) * NMEL + b]; if (d > 0) sl += d; }
        flux[f] = s; lowFlux[f] = sl;
      }
    }
    const fr = sr / hop, t0 = (N / 2) / sr; // frame f is centred at t0 + f/fr
    return { sr, hop, N, fr, t0, nFrames, NMEL, mel, chroma, flux, lowFlux, rms };
  }

  function movingAvg(x, w) {
    const n = x.length, y = new Float32Array(n); let s = 0; const h = w >> 1;
    const pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + x[i];
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - h), b = Math.min(n, i + h + 1); y[i] = (pre[b] - pre[a]) / (b - a); }
    return y;
  }

  function onsetEnvelope(F) {
    const avg = movingAvg(F.flux, Math.round(F.fr * 0.4));
    const o = new Float32Array(F.nFrames); let ss = 0;
    for (let i = 0; i < o.length; i++) { o[i] = Math.max(0, F.flux[i] - avg[i]); ss += o[i] * o[i]; }
    const sd = Math.sqrt(ss / o.length) || 1;
    for (let i = 0; i < o.length; i++) o[i] /= sd;
    return o;
  }

  function estimateTempo(o, fr, prior = 120) {
    const n = o.length, maxLag = Math.ceil(fr * 60 / 50) * 3;
    const acf = new Float64Array(maxLag + 2);
    for (let l = 1; l <= maxLag + 1; l++) { let s = 0; for (let i = 0; i + l < n; i++) s += o[i] * o[i + l]; acf[l] = s / (n - l); }
    let best = -1, bestL = 0;
    const lo = Math.floor(fr * 60 / 200), hi = Math.ceil(fr * 60 / 60);
    const score = new Float64Array(hi + 1);
    for (let l = lo; l <= hi; l++) {
      const bpm = 60 * fr / l;
      const harm = acf[l] + 0.5 * (acf[2 * l] || 0) + 0.25 * (acf[3 * l] || 0) + 0.25 * (acf[Math.round(l / 2)] || 0);
      const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / prior) / 0.9, 2));
      score[l] = harm * w;
      if (score[l] > best) { best = score[l]; bestL = l; }
    }
    // parabolic refinement on acf
    const a = acf[bestL - 1], b = acf[bestL], c = acf[bestL + 1];
    const d = (a - 2 * b + c) !== 0 ? 0.5 * (a - c) / (a - 2 * b + c) : 0;
    const lag = bestL + Math.max(-0.5, Math.min(0.5, d));
    return { bpm: 60 * fr / lag, lag };
  }

  /** Ellis-style dynamic programming beat tracker (as in librosa). Returns frame indices. */
  function trackBeats(o, fr, bpm, tightness = 100) {
    const n = o.length, period = 60 * fr / bpm;
    // local score: gaussian-smoothed onset
    const sd = Math.max(1, period / 16), R = Math.ceil(3 * sd), g = [];
    for (let k = -R; k <= R; k++) g.push(Math.exp(-0.5 * (k / sd) ** 2));
    const ls = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = -R; k <= R; k++) { const j = i + k; if (j >= 0 && j < n) s += g[k + R] * o[j]; } ls[i] = s; }
    const wmin = Math.max(1, Math.round(period / 2)), wmax = Math.round(2 * period);
    const pen = new Float64Array(wmax + 1); for (let d = wmin; d <= wmax; d++) pen[d] = -tightness * Math.log(d / period) ** 2;
    const cs = new Float64Array(n), bp = new Int32Array(n).fill(-1);
    let started = false; const thr = 0.01 * Math.max(...ls);
    for (let i = 0; i < n; i++) {
      let best = -Infinity, bj = -1;
      for (let d = wmin; d <= wmax; d++) { const j = i - d; if (j < 0) break; const v = cs[j] + pen[d]; if (v > best) { best = v; bj = j; } }
      if (!started || bj < 0) { cs[i] = ls[i]; bp[i] = -1; if (ls[i] > thr) started = true; }
      else { cs[i] = ls[i] + best; bp[i] = bj; }
    }
    // pick the last local max of cs that is above half the median of local maxima
    const maxima = []; for (let i = 1; i < n - 1; i++) if (cs[i] >= cs[i - 1] && cs[i] >= cs[i + 1]) maxima.push(i);
    const vals = maxima.map(i => cs[i]).sort((a, b) => a - b), med = vals[vals.length >> 1] || 0;
    let end = maxima.length ? maxima[maxima.length - 1] : n - 1;
    for (let k = maxima.length - 1; k >= 0; k--) if (cs[maxima[k]] >= 0.5 * med) { end = maxima[k]; break; }
    const beats = []; for (let i = end; i >= 0; i = bp[i]) { beats.push(i); if (bp[i] < 0) break; }
    beats.reverse();
    // trim weak leading/trailing beats
    const st = beats.map(i => ls[i]); const rmsS = Math.sqrt(st.reduce((s, v) => s + v * v, 0) / (st.length || 1));
    let a = 0, b = beats.length - 1;
    while (a < b && st[a] < 0.5 * rmsS) a++;
    while (b > a && st[b] < 0.5 * rmsS) b--;
    return beats.slice(a, b + 1);
  }

  // ---------- helpers ----------
  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))) || 1; };
  const zs = a => { const m = mean(a), s = std(a); return a.map(v => (v - m) / s); };
  function cosine(a, b) { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return d / (Math.sqrt(na * nb) || 1); }

  /** Beat-synchronous features: chroma, mfcc-ish timbre, rms dB, low onset at beat. */
  function beatFeatures(F, beatTimes, duration) {
    const fIdx = t => Math.max(0, Math.min(F.nFrames - 1, Math.round((t - F.t0) * F.fr)));
    const out = [];
    for (let i = 0; i < beatTimes.length; i++) {
      const a = fIdx(beatTimes[i]), b = Math.max(a + 1, fIdx(i + 1 < beatTimes.length ? beatTimes[i + 1] : Math.min(duration, beatTimes[i] + (beatTimes[i] - (beatTimes[i - 1] || 0)))));
      const ch = new Float64Array(12), ml = new Float64Array(F.NMEL); let r = 0, cnt = 0;
      for (let f = a; f < b && f < F.nFrames; f++, cnt++) {
        for (let k = 0; k < 12; k++) ch[k] += F.chroma[f * 12 + k];
        for (let k = 0; k < F.NMEL; k++) ml[k] += F.mel[f * F.NMEL + k];
        r += F.rms[f] * F.rms[f];
      }
      cnt = cnt || 1;
      const chs = ch.reduce((s, v) => s + v, 0) || 1; for (let k = 0; k < 12; k++) ch[k] /= chs;
      for (let k = 0; k < F.NMEL; k++) ml[k] /= cnt;
      // DCT-II -> coeffs 1..12
      const mf = new Float64Array(12);
      for (let c = 1; c <= 12; c++) { let s = 0; for (let k = 0; k < F.NMEL; k++) s += ml[k] * Math.cos(Math.PI * c * (k + 0.5) / F.NMEL); mf[c - 1] = s; }
      let low = 0; for (let f = Math.max(0, a - 2); f <= Math.min(F.nFrames - 1, a + 2); f++) low = Math.max(low, F.lowFlux[f]);
      out.push({ chroma: ch, mfcc: mf, rmsDb: 10 * Math.log10(r / cnt + 1e-10), low });
    }
    return out;
  }

  function downbeatPhase(bf) {
    const low = zs(bf.map(b => b.low));
    const nov = bf.map((_, i) => {
      if (i < 2 || i + 2 > bf.length) return 0;
      const pre = bf[i - 2].chroma.map((v, k) => v + bf[i - 1].chroma[k]);
      const post = bf[i].chroma.map((v, k) => v + bf[i + 1].chroma[k]);
      return 1 - cosine(pre, post);
    });
    const nz = zs(nov);
    const scores = [0, 1, 2, 3].map(p => { const s = []; for (let i = p; i < bf.length; i += 4) s.push(low[i] + nz[i]); return mean(s); });
    let best = 0; for (let p = 1; p < 4; p++) if (scores[p] > scores[best]) best = p;
    return { phase: best, scores };
  }

  /** Bars, bar SSM, novelty, segments, labels. */
  function structure(bf, beatTimes, phase, duration) {
    const bars = [];
    for (let i = phase; i < beatTimes.length; i += 4) {
      const beatsIn = []; for (let k = i; k < Math.min(i + 4, beatTimes.length); k++) beatsIn.push(k);
      bars.push({ beatIdx: i, start: beatTimes[i], end: i + 4 < beatTimes.length ? beatTimes[i + 4] : duration, beats: beatsIn });
    }
    const nb = bars.length;
    if (nb < 4) return { bars, segments: [{ startBar: 0, endBar: nb, label: 'A', role: 'verse', energy: 0.5 }], ssm: null, novelty: [] };
    // bar features (z-scored per dimension)
    const barChroma = bars.map(b => { const v = new Float64Array(12); b.beats.forEach(k => bf[k].chroma.forEach((x, j) => v[j] += x)); return Array.from(v); });
    const barMf = bars.map(b => { const v = new Float64Array(12); b.beats.forEach(k => bf[k].mfcc.forEach((x, j) => v[j] += x / b.beats.length)); return Array.from(v); });
    const barDb = bars.map(b => mean(b.beats.map(k => bf[k].rmsDb)));
    const zcols = M => { const d = M[0].length, out = M.map(r => r.slice()); for (let j = 0; j < d; j++) { const col = M.map(r => r[j]); const m = mean(col), s = std(col); out.forEach(r => r[j] = (r[j] - m) / s); } return out; };
    const C = zcols(barChroma), T = zcols(barMf);
    const S = []; for (let i = 0; i < nb; i++) { S.push(new Float64Array(nb)); }
    for (let i = 0; i < nb; i++) for (let j = i; j < nb; j++) { const v = 0.5 * cosine(C[i], C[j]) + 0.5 * cosine(T[i], T[j]); S[i][j] = v; S[j][i] = v; }
    // checkerboard novelty, kernel half-size K bars
    const K = 4, nov = new Float64Array(nb);
    for (let i = 0; i < nb; i++) {
      let s = 0, wsum = 0;
      for (let a = -K; a < K; a++) for (let b = -K; b < K; b++) {
        const x = i + a, y = i + b; if (x < 0 || y < 0 || x >= nb || y >= nb) continue;
        const sign = ((a < 0) === (b < 0)) ? 1 : -1;
        const g = Math.exp(-0.5 * (((a + 0.5) / K) ** 2 + ((b + 0.5) / K) ** 2) / 0.5);
        s += sign * g * S[x][y]; wsum += g;
      }
      nov[i] = wsum ? s / wsum : 0;
    }
    // energy novelty
    const en = new Float64Array(nb);
    for (let i = 0; i < nb; i++) { const a = barDb.slice(Math.max(0, i - 4), i), b = barDb.slice(i, i + 4); en[i] = (a.length && b.length) ? Math.abs(mean(b) - mean(a)) : 0; }
    const nmax = Math.max(...nov) || 1, emax = Math.max(...en) || 1;
    const total = Array.from(nov).map((v, i) => Math.max(0, v) / nmax + 0.6 * en[i] / emax);
    // peak picking
    const m = mean(total), s = std(total);
    let cands = [];
    for (let i = 2; i < nb - 2; i++) {
      let isMax = true; for (let k = -3; k <= 3; k++) if (k && total[i + k] !== undefined && total[i + k] > total[i]) isMax = false;
      if (isMax && total[i] > m + 0.3 * s) cands.push(i);
    }
    cands.sort((a, b) => total[b] - total[a]);
    const maxSeg = Math.max(2, Math.round(nb / 6)), acc = [];
    for (let c of cands) {
      // snap to 4-bar phrase grid if close and strong enough
      const snap = Math.round(c / 4) * 4;
      if (snap !== c && Math.abs(snap - c) <= 1 && snap > 1 && snap < nb - 1 && total[snap] >= 0.6 * total[c]) c = snap;
      if (acc.every(a => Math.abs(a - c) >= 4) && acc.length < maxSeg - 1) acc.push(c);
    }
    acc.sort((a, b) => a - b);
    const bounds = [0, ...acc, nb];
    const segs = [];
    for (let k = 0; k + 1 < bounds.length; k++) segs.push({ startBar: bounds[k], endBar: bounds[k + 1] });
    // diagonal-alignment similarity between segments
    const segSim = (A, B) => {
      const L = Math.min(A.endBar - A.startBar, B.endBar - B.startBar); let best = -1;
      for (let sh = -1; sh <= 1; sh++) { let s = 0, c = 0; for (let t = 0; t < L; t++) { const x = A.startBar + t, y = B.startBar + t + sh; if (y < 0 || y >= nb || y < B.startBar - 1) continue; s += S[x][y]; c++; } if (c) best = Math.max(best, s / c); }
      const lenRatio = L / Math.max(A.endBar - A.startBar, B.endBar - B.startBar);
      return best * (0.7 + 0.3 * lenRatio);
    };
    const letters = 'ABCDEFGHIJKLMNOP'; let next = 0; const TH = 0.4;
    segs.forEach((sg, k) => {
      let bestK = -1, bestV = -2;
      for (let j = 0; j < k; j++) { const v = segSim(sg, segs[j]); if (v > bestV) { bestV = v; bestK = j; } }
      sg.sim = bestV;
      sg.label = (bestK >= 0 && bestV > TH) ? segs[bestK].label : letters[next++ % letters.length];
    });
    // energy: loudness relative to the song's median section (±~8 dB spans the range), nudged by kick/onset density.
    // Absolute min-max normalisation made every non-intro section "max energy" on mastered pop.
    const segDb = segs.map(sg => mean(barDb.slice(sg.startBar, sg.endBar)));
    const segLow = segs.map(sg => { const ks = []; for (let b = sg.startBar; b < sg.endBar; b++) bars[b].beats.forEach(k => ks.push(bf[k].low)); return mean(ks); });
    const weighted = []; segs.forEach((sg, k) => { for (let i = sg.startBar; i < sg.endBar; i++) weighted.push(segDb[k]); });
    weighted.sort((a, b) => a - b); const medDb = weighted[weighted.length >> 1];
    const lowZ = zs(segLow);
    segs.forEach((sg, k) => {
      const e = 0.5 + (segDb[k] - medDb) / 6 + 0.08 * Math.max(-2, Math.min(2, lowZ[k]));
      sg.energy = +Math.max(0.05, Math.min(1, e)).toFixed(3); sg.start = bars[sg.startBar].start; sg.end = bars[sg.endBar - 1].end;
    });
    // roles
    const byLabel = {}; segs.forEach(sg => (byLabel[sg.label] = byLabel[sg.label] || []).push(sg));
    let chorus = null, ce = -1;
    for (const [L, arr] of Object.entries(byLabel)) { const e = mean(arr.map(x => x.energy)); if (arr.length >= 2 && e > ce) { ce = e; chorus = L; } }
    segs.forEach((sg, k) => {
      const cnt = byLabel[sg.label].length;
      if (sg.label === chorus) sg.role = 'chorus';
      else if (k === 0 && cnt === 1 && sg.energy < 0.6) sg.role = 'intro';
      else if (k === segs.length - 1 && cnt === 1 && sg.energy < 0.6) sg.role = 'outro';
      else sg.role = cnt >= 2 ? 'verse' : 'bridge';
    });
    return { bars, segments: segs, novelty: total, ssm: S.map(r => Array.from(r, v => +v.toFixed(3))) };
  }

  /**
   * Full analysis. sig44: mono Float32Array @44.1k. beatOverride: optional {bpm, beats:[sec]} (e.g. Essentia).
   */
  function analyze(sig44, sr44, beatOverride) {
    const T = {}; let t = Date.now();
    const sig = sr44 >= 40000 ? downsample2(sig44) : sig44, sr = sr44 >= 40000 ? sr44 / 2 : sr44;
    const duration = sig44.length / sr44;
    const F = computeFeatures(sig, sr); T.features = Date.now() - t; t = Date.now();
    const o = onsetEnvelope(F);
    let bpm, beats, method;
    if (beatOverride) { bpm = beatOverride.bpm; beats = beatOverride.beats.slice(); method = beatOverride.method; }
    else {
      const tempo = estimateTempo(o, F.fr);
      const bf = trackBeats(o, F.fr, tempo.bpm);
      beats = bf.map(f => F.t0 + f / F.fr + BEAT_OFFSET);
      // sub-frame refinement: parabolic peak of onset envelope around each beat frame
      beats = bf.map((f, i) => {
        const a = o[f - 1] || 0, b = o[f], c = o[f + 1] || 0, den = a - 2 * b + c;
        const d = den < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den)) : 0;
        return F.t0 + (f + d) / F.fr + BEAT_OFFSET;
      });
      bpm = regressionBpm(beats) || tempo.bpm; method = 'custom-js';
    }
    T.beats = Date.now() - t; t = Date.now();
    const bfeat = beatFeatures(F, beats, duration);
    const db = downbeatPhase(bfeat);
    const st = structure(bfeat, beats, db.phase, duration);
    T.structure = Date.now() - t;
    return {
      version: 1, method, duration, bpm: +bpm.toFixed(2), beats: beats.map(b => +b.toFixed(4)),
      downbeatPhase: db.phase, downbeatScores: db.scores.map(v => +v.toFixed(3)),
      bars: st.bars.map(b => ({ beatIdx: b.beatIdx, start: +b.start.toFixed(4), end: +b.end.toFixed(4) })),
      segments: st.segments, novelty: st.novelty.map(v => +v.toFixed(3)), timings: T,
      onsetRate: F.fr, onset: Array.from(o, v => +v.toFixed(2)) // kept for debug plots
    };
  }

  // BPM from least-squares slope of beat time vs index, over the longest run of steady IBIs
  function regressionBpm(beats) {
    if (beats.length < 8) return null;
    const ibi = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b), med = ibi[ibi.length >> 1];
    let bestA = 0, bestB = 0, a = 0;
    for (let i = 1; i <= beats.length; i++) {
      const ok = i < beats.length && Math.abs(beats[i] - beats[i - 1] - med) < 0.15 * med;
      if (!ok) { if (i - a > bestB - bestA) { bestA = a; bestB = i; } a = i; }
    }
    const xs = [], ys = []; for (let i = bestA; i < bestB; i++) { xs.push(i); ys.push(beats[i]); }
    const mx = mean(xs), my = mean(ys); let num = 0, den = 0;
    xs.forEach((x, k) => { num += (x - mx) * (ys[k] - my); den += (x - mx) ** 2; });
    return den ? 60 / (num / den) : 60 / med;
  }

  // Constant latency correction for the custom tracker (calibrated against synthetic ground truth).
  var BEAT_OFFSET = 0.006;

  root.DanceAnalysis = { analyze, computeFeatures, onsetEnvelope, estimateTempo, trackBeats, setBeatOffset: v => { BEAT_OFFSET = v; } };
})(typeof self !== 'undefined' ? self : this);
