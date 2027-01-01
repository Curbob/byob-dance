// tracker.worker.js — finds the player's joints in one camera frame at a time. Runs beside the game, not in it, so a slow
// frame here never makes the dancing stutter. Frames are dropped as soon as they've been read; only joint positions leave.
import { FilesetResolver, PoseLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';
const here = new URL('../vendor/mediapipe', import.meta.url).href; let pose = null, last = 0;
onmessage = async ({ data }) => {
  if (data.start) {
    try {
      pose = await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(here, true), { baseOptions: { modelAssetPath: here + '/pose_landmarker_lite.task', delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
      postMessage({ ready: true });
    } catch (e) { postMessage({ error: String(e?.message || e) }); }
    return;
  }
  const t0 = performance.now(); let L = null;
  try { last = Math.max(last + 1, Math.round(data.at)); const r = pose.detectForVideo(data.frame, last); L = r.landmarks[0]?.slice(0, 29).map(p => ({ x: p.x, y: p.y, visibility: p.visibility })) || null; r.close?.(); } catch (e) { postMessage({ error: String(e?.message || e) }); }
  data.frame.close(); postMessage({ L, at: data.at, ms: performance.now() - t0 });
};
