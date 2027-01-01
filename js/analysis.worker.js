/* analysis.worker.js — runs analysis off the main thread. Classic worker. */
importScripts('analysis-core.js');

let essentia = null;
async function getEssentia() {
  if (essentia) return essentia;
  // the "web" build assumes a window; give it a minimal document stub inside the worker
  if (typeof document === 'undefined') self.document = { currentScript: { src: self.location.href }, title: '' };
  importScripts('../vendor/essentia-wasm.web.js', '../vendor/essentia.js-core.umd.js');
  const wasm = await EssentiaWASM({ locateFile: (p) => '../vendor/' + p });
  essentia = new Essentia(wasm);
  return essentia;
}

self.onmessage = async (ev) => {
  const { id, pcm, sr, method } = ev.data;
  try {
    const t0 = Date.now();
    let override = null;
    if (method === 'essentia' || method === 'essentia-degara') {
      self.postMessage({ id, progress: 'loading Essentia (WASM)…' });
      const e = await getEssentia();
      self.postMessage({ id, progress: 'Essentia RhythmExtractor2013…' });
      const t1 = Date.now();
      const vec = e.arrayToVector(pcm);
      const r = e.RhythmExtractor2013(vec, 208, method === 'essentia' ? 'multifeature' : 'degara', 40);
      const ticks = Array.from(e.vectorToArray(r.ticks));
      override = { bpm: r.bpm, beats: ticks, method, confidence: r.confidence, essentiaMs: Date.now() - t1 };
      try { vec.delete(); r.ticks.delete && r.ticks.delete(); } catch (_) {}
    } else {
      self.postMessage({ id, progress: 'custom JS beat tracker…' });
    }
    const res = DanceAnalysis.analyze(pcm, sr, override);
    if (override) { res.confidence = override.confidence; res.timings.essentia = override.essentiaMs; }
    res.timings.total = Date.now() - t0;
    self.postMessage({ id, result: res });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.stack || err) });
  }
};
