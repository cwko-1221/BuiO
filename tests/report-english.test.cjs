const test = require('node:test');
const assert = require('node:assert/strict');
const { middleware } = require('../shared/server-i18n');

const send = (path, body) => {
  let sent;
  const res = { json: value => { sent = value; } };
  middleware({ path, headers: { cookie: 'buiLang=en-US' } }, res, () => res.json(body));
  return sent;
};

test('in English the marks stay under the subject names they are stored by', () => {
  const body = { success: true, records: [{ subjects: [{ name: '常識' }, { name: '視藝' }], students: [{ marks: { 常識: 80, 視藝: 70 } }] }] };
  const sent = send('/api/report/data', body);
  for (const subject of sent.records[0].subjects) assert.ok(subject.name in sent.records[0].students[0].marks, subject.name);
  assert.equal(send('/api/other', { name: '常識' }).name, 'General Studies');
});

test('messages of the report are still in English', () => {
  assert.match(send('/api/report/imports', { success: false, message: '第 2 個工作表沒有有效學生資料' }).message, /^Sheet 2/);
});
