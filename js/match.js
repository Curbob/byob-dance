// match.js — is this the same recording, and how far apart do the two copies start? Needed because one person's file can
// have extra silence, another bitrate or another volume. A print is the rhythm of the loudness, 100 values a second:
// enough to line two copies up, far too little to hear anything.
const HZ = 100;
/** channels: [Float32Array...], sr -> Uint8Array print */
export function fingerprint(channels, sr) {
  const n = channels[0].length, N = Math.floor(n / sr * HZ), E = new Float32Array(N), C = channels.slice(0, 2);
  for (let i = 0; i < N; i++) {
    const a = Math.round(i * sr / HZ), b = Math.min(n, Math.round((i + 1) * sr / HZ)); let e = 0;
    for (const c of C) for (let k = Math.max(1, a); k < b; k++) { const d = c[k] - 0.9 * c[k - 1]; e += d * d; } // lean towards attacks, not bass
    E[i] = Math.log(1e-7 + e / ((b - a) * C.length));
  }
  const out = new Uint8Array(N), F = new Float32Array(N); for (let i = 2; i < N; i++) F[i] = Math.max(0, E[i] - 0.5 * (E[i - 1] + E[i - 2]));
  const top = [...F].sort((x, y) => x - y)[Math.floor(N * 0.97)] || 1; for (let i = 0; i < N; i++) out[i] = Math.min(255, Math.round(F[i] / top * 200)); return out;
}
function shrink(p, k) { const o = new Float32Array(Math.floor(p.length / k)); for (let i = 0; i < o.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += p[i * k + j]; o[i] = s / k; } return o; }
function corr(a, b, lag, from = 0, to = a.length) { // b is `lag` steps later than a
  const i0 = Math.max(from, -lag, 0), i1 = Math.min(to, a.length, b.length - lag), n = i1 - i0; if (n < 50) return -1;
  let sa = 0, sb = 0; for (let i = i0; i < i1; i++) { sa += a[i]; sb += b[i + lag]; } sa /= n; sb /= n;
  let x = 0, y = 0, z = 0; for (let i = i0; i < i1; i++) { const u = a[i] - sa, v = b[i + lag] - sb; x += u * v; y += u * u; z += v * v; } return y && z ? x / Math.sqrt(y * z) : 0;
}
const peak = (a, b, lo, hi, from, to) => { let best = [-1, 0]; for (let l = lo; l <= hi; l++) { const c = corr(a, b, l, from, to); if (c > best[0]) best = [c, l]; } return best; };
/**
 * Lines up two prints. { same, offset (s): time in B = time in A + offset, score, drift (s) }
 * Start and end of the song must agree: a longer mix or a sped-up copy matches in places but not all the way.
 */
export function align(A, B, maxShift = 20) {
  const a = shrink(A, 4), b = shrink(B, 4), m = Math.round(maxShift * HZ / 4), rough = peak(a, b, -m, m)[1] * 4, [score, lag] = peak(A, B, rough - 8, rough + 8);
  const n = A.length, part = (f, t) => peak(A, B, lag - 30, lag + 30, Math.round(n * f), Math.round(n * t)), P = [part(0.05, 0.3), part(0.35, 0.65), part(0.7, 0.95)], L = P.map(p => p[1]);
  const drift = (Math.max(...L) - Math.min(...L)) / HZ; const overlap = (Math.min(n, B.length - lag) - Math.max(0, -lag)) / n;
  return { same: overlap > 0.85 && score > 0.35 && Math.min(...P.map(p => p[0])) > 0.25 && drift <= 0.05, offset: lag / HZ, score, parts: P.map(p => +p[0].toFixed(2)), drift };
}
