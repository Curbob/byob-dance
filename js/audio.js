// audio.js — decode local files/URLs, make 44.1k mono PCM, run analysis in a worker.
export const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

export async function decodeArrayBuffer(ab) {
  const buffer = await audioCtx.decodeAudioData(ab.slice(0));
  // resample + downmix to 44.1k mono for analysis
  const len = Math.ceil(buffer.duration * 44100);
  const off = new OfflineAudioContext(1, len, 44100);
  const src = off.createBufferSource(); src.buffer = buffer; src.connect(off.destination); src.start();
  const rendered = await off.startRendering();
  return { buffer, pcm: rendered.getChannelData(0).slice(), sr: 44100 };
}

export async function sha256Hex(ab) {
  const h = await crypto.subtle.digest('SHA-256', ab);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

let worker = null, seq = 0; const pending = new Map();
function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./analysis.worker.js', import.meta.url));
  worker.onmessage = (ev) => {
    const p = pending.get(ev.data.id); if (!p) return;
    if (ev.data.progress) { p.onProgress && p.onProgress(ev.data.progress); return; }
    pending.delete(ev.data.id);
    ev.data.error ? p.reject(new Error(ev.data.error)) : p.resolve(ev.data.result);
  };
  return worker;
}

export function analyzePCM(pcm, sr, method = 'custom', onProgress) {
  const id = ++seq; const copy = pcm.slice();
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, pcm: copy, sr, method }, [copy.buffer]);
  });
}
