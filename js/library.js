// library.js — the player's own songs, kept in this browser (IndexedDB). Nothing is uploaded.
// 'songs' holds what the list shows (title, length, tempo, sections, analysis); 'audio' holds the files themselves, so
// opening the list never reads megabytes of music.
const DB = 'byob-dance', VERSION = 2;
let dbp = null; const memory = { songs: new Map(), audio: new Map(), challenges: new Map() }; // fallback when the browser won't store (private window, disk full)
export let volatile = false; // true once anything had to go to memory only

const done = (rq) => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
function open() {
  return dbp ||= new Promise((res, rej) => {
    const rq = indexedDB.open(DB, VERSION);
    rq.onupgradeneeded = () => { for (const s of ['songs', 'audio', 'challenges']) if (!rq.result.objectStoreNames.contains(s)) rq.result.createObjectStore(s, { keyPath: 'id' }); };
    rq.onsuccess = () => { rq.result.onversionchange = () => { rq.result.close(); dbp = null; }; res(rq.result); }; rq.onerror = () => rej(rq.error); rq.onblocked = () => rej(new Error('library is open in another tab'));
  }).catch((e) => { dbp = null; throw e; });
}
async function tx(stores, mode, fn) {
  const t = (await open()).transaction(stores, mode), out = fn(t), end = new Promise((res, rej) => { t.oncomplete = res; t.onabort = t.onerror = () => rej(t.error || new Error('could not save')); });
  const r = await out; await end; return r;
}

export async function listSongs() {
  let saved = []; try { saved = await tx(['songs'], 'readonly', t => done(t.objectStore('songs').getAll())); } catch (e) { console.warn('library unavailable', e); }
  return [...saved, ...[...memory.songs.values()].filter(s => !saved.some(x => x.id === s.id))];
}
/** Save a new song. Returns false if it could only be kept until the page closes. */
export async function addSong(meta, blob) {
  try { await tx(['songs', 'audio'], 'readwrite', t => { t.objectStore('songs').put(meta); t.objectStore('audio').put({ id: meta.id, blob }); }); navigator.storage?.persist?.().catch(() => {}); return true; }
  catch (e) { console.warn('song kept in memory only', e); memory.songs.set(meta.id, { ...meta, temp: true }); memory.audio.set(meta.id, blob); volatile = true; return false; }
}
export async function getAudio(id) {
  if (memory.audio.has(id)) return memory.audio.get(id).arrayBuffer();
  const r = await tx(['audio'], 'readonly', t => done(t.objectStore('audio').get(id))); if (!r) throw new Error('the saved file is missing; add the song again'); return r.blob.arrayBuffer();
}
export async function updateSong(id, patch) {
  if (memory.songs.has(id)) { Object.assign(memory.songs.get(id), patch); return; }
  await tx(['songs'], 'readwrite', async t => { const st = t.objectStore('songs'), s = await done(st.get(id)); if (s) st.put({ ...s, ...patch }); });
}
export async function removeSong(id) {
  memory.songs.delete(id); memory.audio.delete(id);
  await tx(['songs', 'audio'], 'readwrite', t => { t.objectStore('songs').delete(id); t.objectStore('audio').delete(id); }).catch((e) => { if (!volatile) throw e; });
}

// ---- challenges from friends: { id, text (the file as it came), added, songId, offset, result }
export async function listChallenges() {
  let saved = []; try { saved = await tx(['challenges'], 'readonly', t => done(t.objectStore('challenges').getAll())); } catch (e) { console.warn('challenges unavailable', e); } return [...saved, ...memory.challenges.values()].sort((a, b) => b.added - a.added);
}
export async function saveChallenge(c) { try { await tx(['challenges'], 'readwrite', t => { t.objectStore('challenges').put(c); }); return true; } catch (e) { console.warn('challenge kept in memory only', e); memory.challenges.set(c.id, c); return false; } }
export async function removeChallenge(id) { if (memory.challenges.delete(id)) return; await tx(['challenges'], 'readwrite', t => { t.objectStore('challenges').delete(id); }); }

// ---- title and artist from the file's own tags (ID3v2 for MP3, Vorbis comments for FLAC); otherwise the file name
const clean = (s) => s.replace(/\0+/g, ' / ').replace(/[\u0000-\u001f]/g, '').replace(/( \/ )+$/, '').trim().slice(0, 200);
function text(b) { const enc = ['latin1', 'utf-16', 'utf-16be', 'utf-8'][b[0]] || 'latin1'; return clean(new TextDecoder(enc).decode(b.subarray(1))); }
export function readTags(ab) {
  const b = new Uint8Array(ab), out = {};
  try {
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 && b[3] >= 3 && b[3] <= 4) { // 'ID3'
      const sync = (i) => (b[i] & 127) << 21 | (b[i + 1] & 127) << 14 | (b[i + 2] & 127) << 7 | (b[i + 3] & 127), plain = (i) => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0;
      const end = Math.min(b.length, 10 + sync(6)); let i = 10; if (b[5] & 64) i += b[3] === 4 ? sync(10) : plain(10) + 4;
      for (let n = 0; n < 200 && i + 10 < end && b[i]; n++) { const id = String.fromCharCode(...b.subarray(i, i + 4)), size = b[3] === 4 ? sync(i + 4) : plain(i + 4); if (size <= 0 || i + 10 + size > end) break;
        if (id === 'TIT2') out.title = text(b.subarray(i + 10, i + 10 + size)); else if (id === 'TPE1') out.artist = text(b.subarray(i + 10, i + 10 + size)); i += 10 + size; }
    } else if (b[0] === 0x66 && b[1] === 0x4c && b[2] === 0x61 && b[3] === 0x43) { // 'fLaC'
      const v = new DataView(ab); let i = 4;
      for (let n = 0; n < 60 && i + 4 < b.length; n++) { const type = b[i] & 127, last = b[i] & 128, size = b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3];
        if (type === 4) { let p = i + 4; p += 4 + v.getUint32(p, true); let c = Math.min(500, v.getUint32(p, true)); p += 4; while (c-- > 0) { const l = v.getUint32(p, true), m = /^(title|artist)=(.*)$/is.exec(new TextDecoder().decode(b.subarray(p + 4, p + 4 + Math.min(l, 1000)))); if (m) out[m[1].toLowerCase()] ||= clean(m[2]); p += 4 + l; } break; }
        i += 4 + size; if (last) break; }
    }
  } catch { /* odd tags are not worth failing an import over */ }
  return out;
}
/** "03 - Artist - Song.mp3" -> { artist, title } */
export function fromFileName(name) {
  const s = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\d{1,3}\s*[-.)]\s*/, '').trim(), m = /^(.+?) [-–] (.+)$/.exec(s);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { title: s || 'Untitled' };
}
