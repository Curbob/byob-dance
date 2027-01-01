// tracker.worker.js — finds the player's joints in one camera frame at a time. Runs beside the game, not in it, so a slow
// frame here never makes the dancing stutter. Frames are dropped as soon as they've been read; only joint positions leave.
import { FilesetResolver, PoseLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';
const here = new URL('../vendor/mediapipe', import.meta.url).href; let pose = null, last = 0, files = null;
// (the library throws its loader away after one use, so the second copy is asked for under a slightly different address)
const make = (delegate) => PoseLandmarker.createFromOptions(delegate === 'GPU' ? { ...files, wasmLoaderPath: files.wasmLoaderPath + '?gpu' } : files, { baseOptions: { modelAssetPath: here + '/pose_landmarker_lite.task', delegate }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
// If the processor is slow at this, try the graphics chip for a few frames and keep whichever is quicker. It must also agree
// about where the joints are: some drivers are fast and wrong.
let gpu = null, trial = null, times = [], mode = 'auto', engine = 'CPU';
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
async function consider(frameMs) {
  times.push(frameMs); if (mode === 'done' || times.length < 12) return; const slow = mid(times) > 35 || mode === 'force'; mode = 'done'; if (!slow) return;
  try { gpu = await make('GPU'); trial = { cpu: [], gpu: [], off: [] }; } catch (e) { gpu = null; postMessage({ engine: 'CPU (no GPU: ' + String(e?.message || e).slice(0, 90) + ')' }); }
}
function compare(frame, at, L, cpuMs) {
  const t0 = performance.now(); let G = null; try { const r = gpu.detectForVideo(frame, at); G = r.landmarks[0] || null; r.close?.(); } catch { trial = null; gpu = null; return; }
  trial.n = (trial.n || 0) + 1; if (trial.n > 3) { trial.cpu.push(cpuMs); trial.gpu.push(performance.now() - t0); if (L && G) trial.off.push([11, 12, 13, 14, 15, 16].reduce((s, i) => s + Math.hypot(L[i].x - G[i].x, L[i].y - G[i].y), 0) / 6); }
  if (trial.n < 14) return; const c = mid(trial.cpu), g = mid(trial.gpu), use = trial.off.length >= 6 && mid(trial.off) < 0.04 && g < 0.7 * c;
  (use ? pose : gpu).close(); if (use) { pose = gpu; engine = 'GPU'; } postMessage({ engine: `${engine} (CPU ${c.toFixed(0)} ms, GPU ${g.toFixed(0)} ms, differ ${trial.off.length ? (100 * mid(trial.off)).toFixed(1) : '?'}%)` }); trial = null; gpu = null;
}
onmessage = async ({ data }) => {
  if (data.start) {
    try {
      mode = data.gpu || 'auto'; files = await FilesetResolver.forVisionTasks(here, true); pose = await make('CPU');
      postMessage({ ready: true });
    } catch (e) { postMessage({ error: String(e?.message || e) }); }
    return;
  }
  const t0 = performance.now(); let L = null, ms = 0;
  try { last = Math.max(last + 1, Math.round(data.at)); const r = pose.detectForVideo(data.frame, last); L = r.landmarks[0]?.slice(0, 29).map(p => ({ x: p.x, y: p.y, visibility: p.visibility })) || null; r.close?.(); } catch (e) { postMessage({ error: String(e?.message || e) }); }
  ms = performance.now() - t0; if (trial && data.settling) compare(data.frame, last, L, ms);
  data.frame.close(); postMessage({ L, at: data.at, ms }); if (data.settling && L && !trial) consider(ms);
};
