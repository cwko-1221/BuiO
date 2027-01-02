'use strict';

// Makes the data of the demonstration school that App Review signs in to (docs/app-store-submission.md).
// Everybody in it is invented. It writes one new JSON file and one folder of media and never opens
// the school's database: it refuses to run when a database address is set.
//
//   REVIEW_SITE=1 BUIO_JSON_DB_FILE=<file> SCIENCE_INQUIRY_MEDIA_DIR=<folder> REVIEW_PASSWORD=<word>
//   REVIEW_ACCOUNTS=<teacher>,<pupil> node scripts/make-review-data.cjs
//
// The review service runs it before every start, so each restart begins with the same clean data.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const stop = message => { console.error(message); process.exit(1); };
const file = process.env.BUIO_JSON_DB_FILE && path.resolve(process.env.BUIO_JSON_DB_FILE);
const password = process.env.REVIEW_PASSWORD || '';
const [teacherId, pupilId] = String(process.env.REVIEW_ACCOUNTS || '').split(',').map(name => name.trim().toUpperCase());
if (process.env.REVIEW_SITE !== '1') stop('REVIEW_SITE=1 is needed: this is for the review site only.');
if (['SUPABASE_DB_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].some(name => process.env[name])) stop('A database address or key is set. The review site must not have one.');
if (!file || file === path.resolve(__dirname, '../data/db.json')) stop('Set BUIO_JSON_DB_FILE to a file of its own.');
if (!process.env.SCIENCE_INQUIRY_MEDIA_DIR) stop('Set SCIENCE_INQUIRY_MEDIA_DIR to a folder of its own.');
if (password.length < 10) stop('Set REVIEW_PASSWORD (10 characters or more).');
const NAME = /^[A-Z0-9_-]{4,20}$/;
if (!NAME.test(teacherId || '') || !NAME.test(pupilId || '') || teacherId === pupilId) stop('Set REVIEW_ACCOUNTS to a teacher name and a pupil name.');

const day = back => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong' }).format(new Date(Date.now() - back * 86400000));
const month = Number(day(0).slice(5, 7)), first = Number(day(0).slice(0, 4)) - (month < 9 ? 1 : 0), YEAR = `${first}-${String(first + 1).slice(2)}`;

async function main() {
  const passwordhash = require('bcryptjs').hashSync(password, 10), created = new Date().toISOString();
  // Colours and trees, so that nobody can take them for real children.
  const pupils = ['示範學生・紅', '示範學生・橙', '示範學生・黃', '示範學生・綠', '示範學生・青', '示範學生・藍', '示範學生・紫', '示範學生・白']
    .map((name, i) => ({ studentid: i ? 'DEMO-' + (i + 1) : pupilId, name, role: 'student', classname: 'P4', classno: i + 1, mathgroup: 'A', chinesegroup: 'A', englishgroup: 'A', passwordhash, language: 'zh-HK', createdat: created }));
  const teacher = { studentid: teacherId, name: '示範老師', role: 'teacher', classname: '', passwordhash, language: 'en-US', createdat: created };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ users: [teacher, ...pupils], studentStats: [], questionLogs: [], _logId: 0,
    platformSettings: { currentAcademicYear: YEAR },
    studentAcademicYears: pupils.map(row => ({ academicYear: YEAR, studentId: row.studentid, name: row.name, className: 'P4', classNo: row.classno, chineseGroup: 'A', englishGroup: 'A', mathGroup: 'A' })) }));

  const ids = pupils.map(row => row.studentid), user = { studentId: teacherId, studentName: teacher.name, role: 'teacher' };

  // Maths: some practice in three topics.
  const stats = require('../math-app/repositories/stats.repo');
  for (const [i, id] of ids.entries()) for (const [t, tag] of ['mul_2d_1d_c', 'div_table_r', 'frac_2_add'].entries()) {
    await stats.recordAttempts(id, Array.from({ length: 10 }, (_, n) => ({ tag, isCorrect: (n * 7 + i * 3 + t) % 10 < 6 + (i + t) % 4 })));
  }
  const tables = require('../multiplication-app/repositories/multiplication.repo');
  for (const [i, id] of ids.entries()) for (let table = 2; table <= 4 + i % 4; table++) await tables.recordAttempt({ studentId: id, tableNumber: table, isSuccess: (i + table) % 5 !== 0, teacherId });

  // Missing homework: three days.
  const homework = require('../homework-app/repositories/homework.repo');
  // The demo teacher teaches this class, so the page opens on it.
  await homework.replaceSubjectTeachers({ academicYear: YEAR, className: 'P4', updatedBy: teacherId, assignments: ['chinese-a', 'english-a', 'math-a'].map(subject => ({ subject, teacherId })) });
  for (const [back, subject, title, missing] of [[1, 'math-a', '作業 第12頁', [2, 5]], [2, 'english-a', 'Workbook p. 8', [0]], [3, 'math-a', '工作紙（三）', [3]]]) {
    await homework.createRecord({ academicYear: YEAR, className: 'P4', subject, date: day(back), createdBy: teacherId,
      homeworks: [{ id: randomUUID(), title, statuses: missing.map(i => ({ studentId: ids[i], status: 'missing', madeUp: i === 5 })) }] });
  }

  // Online homework: one to do, one handed in.
  const online = require('../online-homework-app/repository'), author = { id: teacherId, name: teacher.name };
  const give = async (content, coins) => online.publish((await online.create(author, { grade: 'P4', ...content })).id, teacherId, { audience: [], dueDate: day(-7), coins });
  await give({ title: '分數練習', subject: 'math', instructions: '慢慢想，可以先畫圖。', questions: [
    { id: 'm1', type: 'choice', prompt: '哪一個分數最大？', options: ['1/2', '1/3', '1/4', '1/8'], answer: 0, explain: '同一個蛋糕，分的份數越少，每份越大。' },
    { id: 'm2', type: 'fill', prompt: '填一填。', text: '1/5 + 2/5 = [3/5]' },
    { id: 'm3', type: 'choice', prompt: '一個薄餅平均分成 8 份，吃了 4 份，吃了多少？', options: ['一半', '四分之一', '全部', '八分之一'], answer: 0 }] }, 30);
  const reading = await give({ title: 'Reading: The Little Boat', subject: 'english',
    passage: { title: 'The Little Boat', text: 'Ming made a little boat from paper. He put it in the pond after school. The wind was strong, and the boat went across the water. A duck swam behind it. Ming laughed and ran to the other side to catch his boat.' },
    questions: [
      { id: 'e1', type: 'choice', prompt: 'What was the boat made from?', options: ['Wood', 'Paper', 'Stone', 'Glass'], answer: 1 },
      { id: 'e2', type: 'choice', prompt: 'What swam behind the boat?', options: ['A fish', 'A dog', 'A duck', 'A frog'], answer: 2 },
      { id: 'e3', type: 'fill', prompt: 'Complete the sentence.', text: 'The wind was [strong].' }] }, 30);
  for (const [i, id] of ids.slice(1, 5).entries()) await online.submit(reading.id, id, { e1: [1], e2: i === 2 ? [0, 2] : [2], e3: i === 1 ? [['weak'], ['strong']] : [['strong']] });

  // Assessment report: two terms, as if imported from the school's Excel file.
  const report = require('../report-app/repositories/assessment.repo');
  for (const [t, termLabel] of ['上學期 進展性評估一', '上學期 總結性評估一'].entries()) {
    const subjects = ['中文', '英文', '數學'].map(name => ({ name, maxScore: 100, isGrade: false, subItems: [] }));
    const marks = subjects.map((_, s) => pupils.map((_, i) => 62 + (i * 11 + s * 7 + t * 5) % 35)), sum = (pick, digits = 1) => Object.fromEntries(subjects.map((subject, s) => [subject.name, Number(pick(marks[s]).toFixed(digits))]));
    await report.replaceImport({ filename: `示範成績${t + 1}.xlsx`, uploadedBy: teacherId, records: [{ schoolYear: YEAR.replace('-', '/20'), grade: 'P4', gradeNum: 4, className: 'P4', termCode: 'T1A' + (t + 1), termLabel, subjects,
      students: pupils.map((row, i) => ({ classNo: i + 1, name: row.name, hasScores: true, scores: Object.fromEntries(subjects.map((subject, s) => [subject.name, { total: marks[s][i], items: {}, isGrade: false }])) })),
      classAverage: sum(list => list.reduce((a, b) => a + b, 0) / list.length), classMax: sum(list => Math.max(...list), 0), classMin: sum(list => Math.min(...list), 0) }] });
  }

  // Pets: everybody's first egg and some coins.
  const pet = require('../pet-app/repositories/pet.repo');
  for (const id of ids) await pet.hatchStarter(id, { idempotencyKey: 'review-' + id });
  await pet.grantCoins(teacherId, ids, 500, { note: '示範', idempotencyKey: 'review-coins' });

  // Science inquiry: two short films made of the platform's own drawings, without people or sound.
  const inquiry = require('../science-inquiry-app/repository'), media = require('../science-inquiry-app/storage'), video = require('../science-inquiry-app/video');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'buio-review-'));
  try {
    for (const [i, film] of [
      { picture: 'science-lab-hero.webp', kind: 'question', title: '為甚麼不同顏色的水會分層？', description: '示範影片：是不是和水裏的糖有多少有關？', shown: true },
      { picture: 'science-inquiry-hero.webp', kind: 'observation', title: '小芽長高了', description: '示範影片：等老師審批。', shown: false }].entries()) {
      const source = path.join(work, i + '.mp4');
      execFileSync(video.ffmpegPath(), ['-hide_banner', '-loglevel', 'error', '-y', '-loop', '1', '-i', path.join(__dirname, '../shared/art', film.picture), '-t', '6',
        '-vf', "scale=1600:-2,crop=960:540:x='(in_w-out_w)*t/6':y='(in_h-out_h)/2',format=yuv420p", '-r', '24', '-c:v', 'libx264', '-preset', 'veryfast', source], { windowsHide: true });
      const folder = fs.mkdtempSync(path.join(work, 'film-')), made = await video.processVideo(source, folder), id = randomUUID();
      const storageKey = id + '/video.mp4', posterKey = id + '/poster.jpg', owner = pupils[i + 1];
      await media.put(storageKey, made.output, 'video/mp4'); await media.put(posterKey, made.poster, 'image/jpeg');
      const { duration, width, height, originalBytes, videoBytes } = made;
      await inquiry.create({ studentId: owner.studentid, role: 'student' }, { kind: film.kind, title: film.title, description: film.description, duration, width, height, originalBytes, videoBytes, id, storageKey, posterKey, authorName: owner.name });
      if (film.shown) await inquiry.review(id, user, { status: 'published', revision: 0, publicComment: '很好的問題！試試在每一層放不同份量的糖。', commentId: randomUUID() });
    }
  } finally { fs.rmSync(work, { recursive: true, force: true }); }

  // Pupils of this class may use the AI chat, as in a class whose teacher has opened it.
  const rules = require('../ai-chat-app/rules');
  await rules.set({ ...rules.PRESET, classes: ['P4'] }, null);
  console.log(`Review data: 1 teacher and ${pupils.length} invented pupils in ${YEAR}.`);
}
main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
