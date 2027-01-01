// camera.js — webcam in, joint positions out. Nothing is recorded, stored or sent: frames go to tracker.worker.js on this
// computer and are thrown away.
export const WHY = {
  NotAllowedError: 'The camera is blocked. Allow it with the camera icon in the address bar, then try again.',
  NotFoundError: "I can't find a camera on this computer.",
  NotReadableError: 'Another program is using the camera. Close it, then try again.',
  insecure: 'Browsers only allow the camera on https pages or on 127.0.0.1 (this computer).',
};
export class Camera {
  constructor(onPose) { this.onPose = onPose; this.video = document.createElement('video'); this.video.muted = true; this.video.playsInline = true; this.gen = 0; this.fps = 0; this.ms = 0; this.engine = 'CPU'; this.settling = true; }
  get aspect() { return this.video.videoWidth / (this.video.videoHeight || 1) || 4 / 3; }
  async start() {
    this.stop(); const gen = this.gen, fail = (k) => { const e = new Error(WHY[k] || 'The camera did not start.'); return e; };
    if (!navigator.mediaDevices?.getUserMedia) throw fail('insecure');
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' } }); } catch (e) { throw WHY[e.name] ? fail(e.name) : new Error('The camera did not start: ' + e.message); }
    if (gen !== this.gen) { stream.getTracks().forEach(t => t.stop()); return false; } // left while the browser was asking
    this.stream = stream; stream.getVideoTracks()[0].onended = () => { if (this.stream === stream) this.onLost?.(); };
    this.video.srcObject = stream; await this.video.play().catch(() => {}); if (gen !== this.gen) return false;
    await this.loadTracker(); if (gen !== this.gen) return false;
    this.busy = false; this.count = 0; this.since = performance.now(); this.pump(gen); return true;
  }
  loadTracker() { // kept for the next song: it takes a moment to load
    return this.tracker ||= new Promise((res, rej) => {
      const w = this.worker = new Worker(new URL('./tracker.worker.js', import.meta.url), { type: 'module' });
      w.onerror = (e) => { this.tracker = null; rej(new Error('The body tracker did not load. ' + (e.message || ''))); };
      w.onmessage = ({ data }) => {
        if (data.engine) { this.engine = data.engine; return; }
        if (data.ready) return res(); if (data.error) { console.warn('tracker', data.error); this.tracker && rej(new Error('The body tracker did not load: ' + data.error)); this.busy = false; return; }
        this.busy = false; this.ms = this.ms * 0.9 + data.ms * 0.1; this.count++; const dt = performance.now() - this.since; if (dt > 1000) { this.fps = this.count * 1000 / dt; this.count = 0; this.since = performance.now(); }
        if (this.stream) this.onPose(data.L, data.at);
      };
      w.postMessage({ start: true, gpu: new URLSearchParams(location.search).get('camgpu') });
    }).catch((e) => { this.worker?.terminate(); this.tracker = null; throw e; });
  }
  pump(gen) {
    const v = this.video, next = (f) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(f) : requestAnimationFrame(() => f(performance.now(), {})));
    const step = async (now, meta) => {
      if (gen !== this.gen) return; next(step); if (this.busy || v.readyState < 2) return; this.busy = true;
      try { const at = meta.captureTime || now, frame = await createImageBitmap(v, { resizeWidth: 480, resizeHeight: Math.round(480 / this.aspect) }); if (gen !== this.gen) return frame.close(); this.worker.postMessage({ frame, at, settling: this.settling }, [frame]); } catch { this.busy = false; }
    };
    next(step);
  }
  stop() { this.gen++; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null; this.fps = 0; }
}
