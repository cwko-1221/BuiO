'use strict';
// What the App keeps for the time without a network (offline-app/), and what comes back from it.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const root = path.resolve(__dirname, '..'), at = file => path.join(root, file);

/** The modules as the server loads them, with a database of our own; restored afterwards. */
function load(t, { mode, db, data, secret = 'test-secret' }) {
  const files = ['offline-app/maths.js', 'offline-app/spelling.js', 'offline-app/routes.js', 'config.js', 'db/jsonStore.js', 'math-app/db/database.js', 'shared/operation-receipts.js', 'shared/module-access.js',
    'math-app/repositories/logs.repo.js', 'math-app/repositories/stats.repo.js', 'math-app/repositories/users.repo.js', 'math-app/engine/adaptiveEngine.js', 'math-app/engine/studentScope.js', 'chinese-app/lib/storage.js'].map(at);
  const before = files.map(file => [file, require.cache[file]]);
  for (const file of files) delete require.cache[file];
  t.after(() => { for (const [file, module] of before) if (module) require.cache[file] = module; else delete require.cache[file]; });
  const put = (file, exports) => { require.cache[at(file)] = { id: at(file), filename: at(file), loaded: true, exports }; };
  const query = (sql, values) => db.query(sql, values), pool = { query };
  put('config.js', { db: { mode }, env: 'test', session: { secret } });
  put('db/jsonStore.js', { load: () => data, save() {}, nextLogId: () => ++data._logId });
  put('math-app/db/database.js', { getPool: () => pool, queryWithRetry: query, withTransaction: async work => {
    await db.exec('BEGIN');
    try { const result = await work({ query }); await db.exec('COMMIT'); return result; } catch (error) { await db.exec('ROLLBACK'); throw error; }
  } });
  put('math-app/engine/studentScope.js', { scopeForStudent: async () => ({ classname: '5A', tags: ['add_2d_nc', 'frac_unlike_up_to_3_add', 'frac_convert', 'add_up_to_3n'] }) });
  const access = { closed: new Set(), ready: async () => {}, isHiddenFor: (req, id) => access.closed.has(id) };
  put('shared/module-access.js', access);
  put('chinese-app/lib/storage.js', { protectImageUrl: url => url });
  return { access, maths: require(at('offline-app/maths.js')), spelling: require(at('offline-app/spelling.js')), routes: require(at('offline-app/routes.js')) };
}
async function serve(t, routes) {
  const app = require('express')(); app.use(require('express').json());
  app.use((req, _res, next) => { const id = req.get('x-id'); req.session = id ? { studentId: id, role: req.get('x-role') || 'student' } : {}; next(); });
  app.use('/', routes);
  const server = app.listen(0, '127.0.0.1'); await new Promise(done => server.once('listening', done)); t.after(() => server.close());
  return async (id, body, role) => { const answer = await fetch(`http://127.0.0.1:${server.address().port}/`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(id && { 'x-id': id }), ...(role && { 'x-role': role }) }, body: body && JSON.stringify(body) }); return { status: answer.status, ...await answer.json() }; };
}
const store = () => ({ users: [{ studentid: 'S1', name: 'One', role: 'student' }, { studentid: 'S2', name: 'Two', role: 'student' }], questionLogs: [], studentStats: [], operationReceipts: [], _logId: 0 });
/** The right answer to a question, worked out from its text. */
function solve({ text, form }) {
  if (form === 'number') return { value: String(Math.round(Function(`return ${text}`)() * 1e6) / 1e6) };
  if (form === 'mixed') { const [, a, b] = text.match(/^(\d+)\/(\d+)/).map(Number); return { whole: String(Math.floor(a / b)), top: String(a % b), bottom: String(b) }; }
  const whole = text.match(/^(\d+) (\d+)\/(\d+) =/)?.slice(1).map(Number);
  if (whole) return { top: String(whole[0] * whole[2] + whole[1]), bottom: String(whole[2]) };
  let top = 0, bottom = 1;
  for (const [, a, b] of text.matchAll(/(\d+)\/(\d+)/g)) { top = top * b + a * bottom; bottom *= b; }
  return { top: String(top), bottom: String(bottom) };
}

test('maths: no answer leaves the server, a set counts once, for its pupil, on the day it was done', async t => {
  const data = store(), { access, routes, maths } = load(t, { mode: 'json', data }), call = await serve(t, routes);
  const given = await call('S1');
  assert.equal(given.owner.name, 'One'); assert.deepEqual(given.words, []); assert.equal(given.sets.length, 5);
  for (const set of given.sets) { assert.deepEqual(Object.keys(set).sort(), ['questions', 'sealed', 'set']); for (const question of set.questions) assert.deepEqual(Object.keys(question).sort(), ['form', 'text']); }
  assert.equal(Buffer.from(given.sets[0].sealed, 'base64url').includes('correctAnswer'), false);

  const [set, other, third] = given.sets, answers = set.questions.map((question, i) => ({ ...(i ? solve(question) : question.form === 'number' ? { value: '999999' } : { whole: '', top: '', bottom: '' }), seconds: 7 }));
  const body = { owner: 'S1', sets: [{ set: set.set, sealed: set.sealed, answers, finishedAt: Date.now() + 9e8 }] };
  const [one, two] = await Promise.all([call('S1', body), call('S1', body)]);
  assert.deepEqual(one.marked, two.marked); assert.deepEqual(one.marked[0].results.map(row => row.right), [false, true, true, true, true, true], JSON.stringify(one.marked[0].results));
  assert.equal(data.questionLogs.length, 6); assert.equal(data.studentStats.reduce((sum, row) => sum + row.totalattempted, 0), 6);
  assert.ok(new Date(data.questionLogs[0].timestamp) <= new Date(), 'a clock that runs ahead is not believed');
  // Other answers under the same number, another pupil's set, a changed seal, an old one: nothing is stored.
  assert.deepEqual((await call('S1', { owner: 'S1', sets: [{ ...body.sets[0], answers: answers.map(() => ({ value: '1' })) }] })).refused, [{ set: set.set, reason: 'before' }]);
  assert.deepEqual((await call('S2', { owner: 'S2', sets: body.sets })).refused, [{ set: set.set, reason: 'other' }]);
  assert.equal((await call('S2', { ...body, sets: [{ ...other, answers }] })).status, 409);
  const refused = await call('S1', { owner: 'S1', sets: [{ set: 'n', sealed: other.sealed.slice(0, -4) + 'AAAA', answers }, null, 5, { set: 'm', sealed: other.sealed, answers: answers.slice(1) }] });
  assert.deepEqual(refused.marked, []); assert.deepEqual(refused.refused, [{ set: 'n', reason: 'unreadable' }, { set: null, reason: 'unreadable' }, { set: null, reason: 'unreadable' }, { set: 'm', reason: 'answers' }]);
  assert.deepEqual(await maths.hand('S1', { sealed: other.sealed, answers }, Date.now() + 31 * 86400000), { refused: 'late' });
  assert.equal(data.questionLogs.length, 6);
  // Closed since then: nothing new is handed out, but work that was done still counts.
  access.closed.add('math'); assert.deepEqual((await call('S1')).sets, []);
  assert.equal((await call('S1', { owner: 'S1', sets: [{ sealed: third.sealed, answers: third.questions.map(solve) }] })).marked.length, 1);
  assert.equal((await call()).status, 401); assert.equal((await call('S1', null, 'teacher')).status, 403);
});

test('MAJOR 1: an answer nobody can read is wrong, and does not sink the set; a new secret is named as the reason', async t => {
  const data = store(), { routes, maths } = load(t, { mode: 'json', data }), call = await serve(t, routes), { sets: [set, other] } = await call('S1');
  const answers = set.questions.map(solve), odd = { value: '1234567890123', whole: 'x', top: {}, bottom: '1/2' }; answers[0] = { value: '777777777', whole: '7777', top: '7777', bottom: '7778' }; answers[1] = odd; answers[2] = null;
  const { marked, refused } = await call('S1', { owner: 'S1', sets: [{ set: set.set, sealed: set.sealed, answers }] });
  assert.deepEqual(refused, []); assert.deepEqual(marked[0].results.map(row => row.right), [false, false, false, true, true, true]); assert.equal(data.questionLogs.length, 6);
  if (set.questions[0].form === 'number') assert.equal(marked[0].results[0].given, '777777777');
  // The limit of the server is that of the keypad.
  const page = require('node:fs').readFileSync(at('mobile-app/web/offline-practice.js'), 'utf8'); assert.match(page, /most = active === 'value' \? 9 : 4/); assert.match(page, /text\.length > most - 2/);
  const next = load(t, { mode: 'json', data, secret: 'another-secret' }).maths;
  assert.deepEqual(await next.hand('S1', { sealed: other.sealed, answers }), { refused: 'unreadable' }); assert.equal(data.questionLogs.length, 6); void maths;
});

test('spelling: the rule of the online page; the first answer stays, whichever way it came', async t => {
  const db = new PGlite(); t.after(() => db.close());
  await db.exec(`CREATE TABLE users(studentid text PRIMARY KEY, name text, role text, classname text, chinesegroup text);
    INSERT INTO users VALUES('S1','One','student','4A','A'),('S2','Two','student','4B','A');
    CREATE TABLE eng_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text, target_classname text, target_group text, status text, created_at timestamptz DEFAULT now());
    CREATE TABLE eng_assignment_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid REFERENCES eng_assignments ON DELETE CASCADE, order_index int, word text, hint text, image_url text);
    CREATE TABLE eng_attempts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid, student_id text, status text NOT NULL DEFAULT 'in_progress', score int, completed_at timestamptz, UNIQUE(assignment_id, student_id));
    CREATE TABLE eng_attempt_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), attempt_id uuid, assignment_item_id uuid, correct boolean NOT NULL DEFAULT false, hearts_left int NOT NULL DEFAULT 3, attempts_used int NOT NULL DEFAULT 0, UNIQUE(attempt_id, assignment_item_id));
    INSERT INTO eng_assignments(title,target_classname,target_group,status) VALUES('Unit 1','4A','A','published'),('Draft','4A','A','draft');
    INSERT INTO eng_assignment_items(assignment_id,order_index,word,hint) SELECT id,n,w,'h' FROM eng_assignments, (VALUES(0,'cat'),(1,'banana')) v(n,w);`);
  const { spelling } = load(t, { mode: 'postgres', db });
  assert.deepEqual(spelling.mark('cat', 'cat'), { correct: true, hearts: 3 }); assert.deepEqual(spelling.mark('cat', 'xtyac'), { correct: true, hearts: 1 });
  assert.deepEqual(spelling.mark('cat', 'xyz'), { correct: false, hearts: 0 }); assert.equal(spelling.mark('cat', 'ca'), null);
  const [list, ...more] = await spelling.lists('S1'); assert.equal(more.length, 0); assert.deepEqual(list.items.map(item => [item.word, item.done]), [['cat', false], ['banana', false]]); assert.deepEqual(await spelling.lists('S2'), []);
  const [cat, banana] = list.items, save = (id, item, presses) => spelling.save(id, { list: list.list, item, presses });
  assert.equal(await save('S2', cat.item, 'cat'), 'gone', 'not a list of this class'); assert.equal(await save('S1', cat.item, 'ca'), 'gone', 'not finished');
  assert.equal(await save('S1', cat.item, 'xyz'), 'saved'); assert.equal(await save('S1', cat.item, 'cat'), 'kept', 'a late better answer changes nothing');
  const attempt = async () => (await db.query('SELECT status, score FROM eng_attempts')).rows; assert.deepEqual(await attempt(), [{ status: 'in_progress', score: null }]);
  assert.deepEqual((await spelling.lists('S1'))[0].items.map(item => item.done), [true, false]);
  assert.equal(await save('S1', banana.item, 'xbanana'), 'saved'); assert.deepEqual(await attempt(), [{ status: 'completed', score: 1 }]);
  assert.equal(await save('S1', banana.item, 'banana'), 'kept'); assert.equal(await save('S1', banana.item, 'xbanana'), 'saved', 'the same answer again is no news');
  assert.deepEqual((await db.query('SELECT correct, hearts_left FROM eng_attempt_items ORDER BY hearts_left')).rows, [{ correct: false, hearts_left: 0 }, { correct: true, hearts_left: 2 }]);
  await db.exec(`UPDATE eng_assignments SET status = 'withdrawn'`); assert.equal(await save('S1', cat.item, 'cat'), 'gone');
});
