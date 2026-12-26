// Spoken answers and photos wait on this device until the server has them, so a lost
// connection never loses a recording. Each has its final id from the start.
import { core, api, media } from './common.js';

const held = new Map();
let opening;
function database() {
  opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('buio-online-homework', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('recordings', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => { opening = null; throw error; });
  return opening;
}
async function within(mode, run) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const work = db.transaction('recordings', mode);
    const request = run(work.objectStore('recordings'));
    work.oncomplete = () => resolve(request?.result);
    work.onerror = work.onabort = () => reject(work.error);
  });
}
async function find(id) {
  if (held.has(id)) return held.get(id);
  try { return await within('readonly', box => box.get(id)) || null; } catch { return null; }
}
async function drop(id) { held.delete(id); try { await within('readwrite', box => box.delete(id)); } catch { /* It was only in memory. */ } }

export async function keep(id, question, blob) {
  // Older iPads cannot store a Blob, so its bytes are stored instead.
  const record = { id, question, type: blob.type, at: Date.now() };
  held.set(id, { ...record, blob });
  try { const bytes = await blob.arrayBuffer(); await within('readwrite', box => box.put({ ...record, bytes })); } catch { /* It stays in memory until the page closes. */ }
}
const blobOf = record => record.blob || new Blob([record.bytes], { type: record.type });
export async function url(id) { const record = await find(id); return record ? URL.createObjectURL(blobOf(record)) : media(id); }
const dataUrl = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });

async function sendOne(homework, id) {
  const record = await find(id);
  if (!record) return null;
  let sent;
  try { sent = await api(`/mine/${homework}/recordings`, { method: 'POST', timeout: 60000, body: { id, question: record.question, data: await dataUrl(blobOf(record)) } }); }
  catch (error) { if (error.status === 400) error.question = record.question; throw error; }
  await drop(id);
  return sent;
}
let queue = Promise.resolve();
// Sends one word just said and gives back how it was scored. In the same queue as the
// rest, so nothing is ever sent twice.
export function say(homework, id) {
  const sent = queue.catch(() => {}).then(() => sendOne(homework, id));
  queue = sent;
  return sent.then(data => data?.saying || null);
}
// Sends the recordings these answers use and the server does not have yet.
export function flush(homework, answers) {
  queue = queue.catch(() => {}).then(async () => {
    for (const tries of Object.values(answers)) {
      const { audio, photos } = core.shortAnswer(tries[0]);
      for (const id of [audio, ...photos].filter(Boolean)) await sendOne(homework, id);
    }
  });
  return queue;
}
// Anything this old belongs to homework that was never handed in.
within('readwrite', box => {
  const request = box.openCursor();
  request.onsuccess = () => { const cursor = request.result; if (!cursor) return; if (Date.now() - cursor.value.at > 90 * 86400000) cursor.delete(); cursor.continue(); };
}).catch(() => {});
