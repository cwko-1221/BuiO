// web/practice.js without a browser: what is sent, kept, shown and thrown away, and for whom.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../web/practice.js', import.meta.url), 'utf8');
const DAY = 86400000, REAL = Date.UTC(2026, 11, 30);
const S1 = { id: 'S1', role: 'student', language: 'zh-HK' }, S2 = { id: 'S2', role: 'student', language: 'zh-HK' };
const set = (name = 'a') => ({ set: name, sealed: 'x', answers: [{ value: '1', seconds: 1 }], finishedAt: REAL });
const mark = name => ({ set: name, results: [{ text: '1 + 1', right: false, given: '1', answer: '2' }] });
const listsOf = (id, more = {}) => ({ owner: { id, name: 'Name ' + id }, demo: false, at: REAL, sets: [], words: [], ...more });

/** One visit to the home page. `who` answers one call after another; the last answer stays. */
async function visit({ files, who = [S1], post, get, hub = true, device = REAL, server = REAL, full = false, during }) {
  const shown = [], sent = [], fetched = [], observers = [];
  const element = tag => ({ tag, children: [], textContent: '', setAttribute() {}, addEventListener() {}, showModal() { shown.push(this); }, close() {}, remove() {},
    append(...nodes) { this.children.push(...nodes); }, get firstChild() { return this.children[0]; } });
  const pages = []; // timers of the page run at once
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [device])); } static now() { return device; } }
  const finished = name => { for (const tell of observers) tell({ getEntries: () => [{ name: 'https://app.example' + name }] }); };
  const context = vm.createContext({ console, URL, Date: FakeDate, AbortSignal: { timeout: () => undefined }, location: { hostname: 'app.example', href: 'https://app.example/', origin: 'https://app.example' },
    setTimeout: work => { pages.push(work); }, PerformanceObserver: class { constructor(tell) { observers.push(tell); } observe() {} },
    document: { documentElement: { getAttribute: () => null }, createElement: element, querySelectorAll: () => shown, body: { append() {} } },
    fetch: async (address, options = {}) => {
      const reply = options.method === 'POST' ? (sent.push(JSON.parse(options.body)), post) : (fetched.push(address), get);
      during?.(options.method || 'GET', finished);
      const body = typeof reply === 'function' ? reply(sent.at(-1)) : reply;
      if (!body) throw Error('no network');
      return { ok: !body.status, status: body.status || 200, json: async () => { if (body.html) throw Error('not JSON'); return structuredClone(body); } };
    } });
  vm.runInContext(source, context);
  const store = { read: async name => structuredClone(files[name] || {}), write: async (name, value) => { if (full && value) return false; if (value) files[name] = structuredClone(value); else delete files[name]; return true; } };
  let asked = 0;
  context.buioPractice({ store, hub, clock: () => server, who: async () => who[Math.min(asked++, who.length - 1)] });
  while (pages.length) { await pages.shift()(); await new Promise(done => setTimeout(done, 5)); }
  const text = node => [node.textContent, ...node.children.map(text)].join(' ');
  return { shown: shown.map(text), sent, fetched };
}
const fresh = { owner: { id: 'S1', name: 'Name S1' }, sets: [], words: [] };

test('MAJOR 1: nothing leaves the device until the platform has named it; a refusal is told', async () => {
  const files = { lists: listsOf('S1'), results: { S1: { sets: [set('a'), set('b'), set('c'), set('d')], words: [] } } };
  const { shown } = await visit({ files, get: fresh, post: { marked: [mark('a')], refused: [{ set: 'b', reason: 'answers' }, { set: 'c', reason: 'unreadable' }], words: {} } });
  assert.deepEqual(files.results.S1.sets.map(one => one.set), ['d'], 'a set the platform did not name stays');
  assert.equal(shown.length, 1); assert.match(shown[0], /1 \+ 1/); assert.match(shown[0], /1 組數學.*資料不完整/); assert.match(shown[0], /1 組數學.*不能再批改/);
  const again = await visit({ files, get: fresh, post: null }); assert.deepEqual(again.shown, [], 'told once'); assert.equal(files.results.S1.sets.length, 1);
  // A login page of a Wi-Fi network, an error, a "no": all is kept.
  for (const post of [{ html: true }, { status: 400 }, { status: 409 }, { status: 500 }]) { await visit({ files, get: fresh, post }); assert.equal(files.results.S1.sets.length, 1); }
  // Spelling words that count no more are told too.
  files.results.S1 = { sets: [], words: [{ list: 'l', item: 'i', presses: 'cat' }] };
  const words = await visit({ files, get: fresh, post: { marked: [], refused: [], words: { saved: 0, kept: 0, gone: 1 } } }); assert.match(words.shown[0], /1 個英文生字/);
});

test('MAJOR 2: signing out or changing the pupil while a reply is on its way shows and writes nothing', async () => {
  const start = () => ({ lists: listsOf('S1', { sets: [{ set: 'a', questions: [] }, { set: 'b', questions: [] }] }), results: { S1: { sets: [set('a')], words: [] } } });
  for (const [name, next] of [['another pupil', S2], ['nobody', null], ['unknown', undefined]]) {
    const files = start();
    const { shown } = await visit({ files, who: [S1, next], get: fresh, post: { marked: [mark('a')], refused: [], words: {} }, during: method => { if (method === 'POST') delete files.lists; } });
    assert.deepEqual(shown, [], name); assert.equal(files.lists, undefined, name + ': lists are not written back');
    assert.equal(files.results.S1.sets.length, 0); assert.equal(files.results.S1.marked.length, 1, name + ': the marks wait for their pupil');
    const back = await visit({ files, get: fresh }); assert.equal(back.shown.length, 1); assert.equal(files.results?.S1?.marked?.length || 0, 0);
  }
  // The sign-out arrives after the last question "who is here" was answered.
  const files = start(), late = await visit({ files, get: fresh, post: { marked: [mark('a')], refused: [], words: {} }, during: (method, finished) => { if (method === 'POST') finished('/api/auth/logout'); } });
  assert.deepEqual(late.shown, []); assert.equal(files.lists, undefined); assert.equal(files.results.S1.marked.length, 1);
  // The same while the lists are fetched.
  for (const next of [S2, null]) { const one = { results: {} }; await visit({ files: one, who: [S1, next], get: fresh }); assert.equal(one.lists, undefined); }
  const two = { results: {} }; await visit({ files: two, get: fresh, during: (method, finished) => { if (method === 'GET') finished('/api/auth/logout'); } }); assert.equal(two.lists, undefined);
});

test('MAJOR 3: old work is sent, only the platform says it is too late, and a wrong clock loses nothing', async () => {
  for (const at of [REAL - 20 * DAY, REAL - 400 * DAY, REAL + 400 * DAY]) {
    const files = { lists: listsOf('S1'), results: { S1: { at, sets: [set('a')], words: [] } } };
    const { sent } = await visit({ files, get: fresh, post: { marked: [mark('a')], refused: [], words: {} } }); assert.equal(sent[0]?.sets.length, 1);
  }
  const late = { lists: listsOf('S1'), results: { S1: { sets: [set('a')], words: [] } } };
  assert.match((await visit({ files: late, get: fresh, post: { marked: [], refused: [{ set: 'a', reason: 'late' }], words: {} } })).shown[0], /1 組數學.*30 日/);
  // Another pupil's work: 30 days by the platform's clock, from the first connection after it was done.
  const files = { lists: listsOf('S2'), results: { S1: { at: REAL - 400 * DAY, sets: [set('a')], words: [] } } };
  for (const [day, kept] of [[0, true], [29, true], [31, false]]) {
    await visit({ files, who: [S2], get: { ...fresh, owner: { id: 'S2', name: '' } }, server: REAL + day * DAY, device: REAL + 900 * DAY }); assert.equal(Boolean(files.results?.S1), kept, 'day ' + day);
  }
  // Without the platform's clock, nothing; and its own pupil's visit starts the days again.
  const other = { results: { S1: { seen: REAL - 40 * DAY, sets: [set('a')], words: [] } } };
  await visit({ files: other, who: [S2], server: NaN }); assert.ok(other.results.S1);
  await visit({ files: other, who: [S1] }); await visit({ files: other, who: [S2] }); assert.ok(other.results.S1);
  await visit({ files: other, who: [null], server: REAL + 31 * DAY }); assert.equal(other.results, undefined, 'also when nobody is signed in');
});

test('lists are renewed when they are old or used up, not at every visit; half-done sets outlive them', async () => {
  const count = async (lists, device) => (await visit({ files: { lists, results: {} }, get: fresh, device })).fetched.length;
  assert.equal(await count(listsOf('S1')), 0, 'maths closed: no sets, and still not asked for at every visit');
  assert.equal(await count(listsOf('S1', { at: REAL - 13 * 3600000 })), 1); assert.equal(await count(listsOf('S1', { at: REAL + 30 * DAY })), 1, 'fetched while the clock was ahead');
  const draft = at => ({ S1: { sets: [], words: [], drafts: { h: { set: 'h', sealed: 'x', at, questions: [{ text: '1 + 1', form: 'number' }, { text: '1 + 2', form: 'number' }], answers: [{ value: '1' }] } } } });
  const files = { lists: listsOf('S1', { at: 0 }), results: draft(REAL - 20 * DAY) };
  assert.deepEqual((await visit({ files, get: fresh })).shown, []); assert.equal(files.results.S1.drafts.h.answers.length, 1);
  const old = { lists: listsOf('S1'), results: draft(REAL - 31 * DAY) };
  assert.match((await visit({ files: old, get: fresh })).shown[0], /未做完/); assert.equal(old.results?.S1?.drafts?.h, undefined);
});
