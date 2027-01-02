'use strict';

const { randomUUID } = require('crypto');
const config = require('../config');
const store = require('../db/jsonStore');
const { getPool, withTransaction } = require('../math-app/db/database');
const academicYears = require('../math-app/repositories/academic-years.repo');
const { normalizeRules, matchesRules, describeRules } = require('../shared/classroom-audience');
const core = require('./public/js/core.js');
const areas = require('./public/js/areas.js');
const mathBank = require('./lib/math-bank');

const SUBJECTS = ['chinese', 'english', 'math', 'science', 'humanities', 'general-studies', 'putonghua', 'computer', 'visual-arts', 'music', 'pe'];
const SUBJECT_GROUP = { chinese: 'chineseGroup', english: 'englishGroup', math: 'mathGroup' };
const GRADES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
const MAX_COINS = 500;
const postgres = () => config.db.mode === 'postgres';

function fail(message, status = 400, code) { throw Object.assign(new Error(message), { status, code, expected: true }); }

let schemaPromise;
async function ensureSchema() {
  if (!postgres()) return;
  if (!schemaPromise) schemaPromise = getPool().query(`
    CREATE TABLE IF NOT EXISTS OnlineHomeworks (
      ID UUID PRIMARY KEY,
      AcademicYear VARCHAR(10) NOT NULL,
      OwnerID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      OwnerName TEXT NOT NULL DEFAULT '',
      Status TEXT NOT NULL DEFAULT 'draft' CHECK (Status IN ('draft', 'published', 'closed')),
      Content JSONB NOT NULL,
      Audience JSONB NOT NULL DEFAULT '[]'::jsonb,
      DueDate VARCHAR(10),
      Coins INTEGER NOT NULL DEFAULT 0,
      Revision INTEGER NOT NULL DEFAULT 1,
      Speech JSONB NOT NULL DEFAULT '{}'::jsonb,
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PublishedAt TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS OnlineHomeworkSubmissions (
      HomeworkID UUID NOT NULL REFERENCES OnlineHomeworks(ID) ON DELETE CASCADE,
      StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      Status TEXT NOT NULL DEFAULT 'working' CHECK (Status IN ('working', 'submitted')),
      Answers JSONB NOT NULL DEFAULT '{}'::jsonb,
      TeacherMarks JSONB NOT NULL DEFAULT '{}'::jsonb,
      Result JSONB,
      Rewarded BOOLEAN NOT NULL DEFAULT FALSE,
      Late BOOLEAN NOT NULL DEFAULT FALSE,
      UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      SubmittedAt TIMESTAMPTZ,
      PRIMARY KEY (HomeworkID, StudentID)
    );
    CREATE TABLE IF NOT EXISTS OnlineHomeworkMedia (
      ID UUID PRIMARY KEY,
      OwnerID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
      Mime TEXT NOT NULL,
      Bytes BYTEA NOT NULL,
      -- A pupil's spoken answer has a question; a recorded reading has marks, the
      -- second at which each part begins. Both go when the homework goes.
      HomeworkID UUID REFERENCES OnlineHomeworks(ID) ON DELETE CASCADE,
      QuestionID TEXT,
      Marks JSONB,
      Score JSONB, -- how well a word was said
      CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_online_homeworks_year ON OnlineHomeworks(AcademicYear, Status, UpdatedAt DESC);
    CREATE INDEX IF NOT EXISTS idx_online_homework_submissions_student ON OnlineHomeworkSubmissions(StudentID);
    CREATE INDEX IF NOT EXISTS idx_online_homework_media_homework ON OnlineHomeworkMedia(HomeworkID, OwnerID) WHERE HomeworkID IS NOT NULL;
    DO $$
    DECLARE name TEXT;
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('onlinehomeworkmedia') AND attname = 'score' AND NOT attisdropped) THEN
        ALTER TABLE OnlineHomeworkMedia ADD COLUMN IF NOT EXISTS Score JSONB;
      END IF;
      -- Only this server reads these tables. ALTER TABLE takes a lock, so skip it once done.
      FOREACH name IN ARRAY ARRAY['onlinehomeworks', 'onlinehomeworksubmissions', 'onlinehomeworkmedia'] LOOP
        IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass(name)) THEN
          EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', name);
        END IF;
      END LOOP;
    END $$;
  `).catch(error => { schemaPromise = null; throw error; });
  await schemaPromise;
}

function local() {
  const data = store.load();
  for (const key of ['onlineHomeworks', 'onlineHomeworkSubmissions', 'onlineHomeworkMedia']) if (!Array.isArray(data[key])) data[key] = [];
  return data;
}

const HOMEWORK = `ID AS id, AcademicYear AS "academicYear", OwnerID AS "ownerId", OwnerName AS "ownerName", Status AS status,
  Content AS content, Audience AS audience, DueDate AS "dueDate", Coins AS coins, Revision AS revision, Speech AS speech,
  CreatedAt AS "createdAt", UpdatedAt AS "updatedAt", PublishedAt AS "publishedAt"`;
const SUBMISSION = `HomeworkID AS "homeworkId", StudentID AS "studentId", Status AS status, Answers AS answers,
  TeacherMarks AS "teacherMarks", Result AS result, Rewarded AS rewarded, Late AS late,
  UpdatedAt AS "updatedAt", SubmittedAt AS "submittedAt"`;
const isId = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value || '');
const query = (client, text, values = []) => (client || getPool()).query(text, values);

// ---------------------------------------------------------------- content
const clip = (value, max) => String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
function cleanContent(input = {}) {
  const ids = new Set();
  const questions = (Array.isArray(input.questions) ? input.questions : []).slice(0, core.MAX_QUESTIONS)
    .map(core.clean).filter(Boolean).map(question => {
      if (!question.id || ids.has(question.id)) question.id = randomUUID().slice(0, 8);
      ids.add(question.id);
      return question;
    });
  const passage = input.passage || {};
  const subject = SUBJECTS.includes(input.subject) ? input.subject : 'chinese';
  const content = {
    title: clip(input.title, 120),
    subject,
    grade: GRADES.includes(input.grade) ? input.grade : 'P3',
    group: SUBJECT_GROUP[subject] ? clip(input.group, 20) : '',
    instructions: clip(input.instructions, 500),
    readAloud: input.readAloud !== false,
    passage: { title: clip(passage.title, 120), text: clip(passage.text, 6000), images: (Array.isArray(passage.images) ? passage.images : []).filter(isId).slice(0, 3),
      // Pupils only hear it: made from the text, or the teacher's own sound.
      ...(passage.mode === 'listen' ? { mode: 'listen', plays: Math.min(5, Math.max(0, Number.parseInt(passage.plays, 10) || 0)), ...(isId(passage.audio) ? { audio: passage.audio } : {}) } : {}) },
    questions,
    // Who and what AI pictures of this homework show, so that they match.
    ...(clip(input.look?.text, 200) ? { look: { text: clip(input.look.text, 200), en: clip(input.look.en, 400), ...(isId(input.look.like) ? { like: input.look.like } : {}), ...(['cartoon', 'realistic'].includes(input.look.style) ? { style: input.look.style } : {}) } } : {}),
  };
  return { ...content, category: areas.areaOf({ ...content, category: input.category }) };
}
function checkReady(content) {
  if(content.subject==='math' && content.questions.some(q=>q.type==='short')) fail('數學功課不設短答題，請先更改題型。',400,'NOT_READY');
  if (!content.title) fail('請先輸入功課名稱。', 400, 'NOT_READY');
  if (!content.questions.length) fail('請先加入最少一題。', 400, 'NOT_READY');
  const at = content.questions.findIndex(question => core.problems(question).some(item => item.level === 'stop'));
  if (at >= 0) fail(`第 ${at + 1} 題未完成，請先修改。`, 400, 'NOT_READY');
}
const hongKongToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
function cleanSettings({ audience, dueDate, coins }) {
  if (dueDate && !(/^\d{4}-\d{2}-\d{2}$/.test(dueDate) && !Number.isNaN(Date.parse(dueDate)))) fail('截止日期不正確。');
  const amount = Number(coins ?? 0);
  if (!Number.isInteger(amount) || amount < 0 || amount > MAX_COINS) fail(`金幣必須是 0 至 ${MAX_COINS} 的整數。`);
  return { audience: normalizeRules(audience), dueDate: dueDate || null, coins: amount };
}

// ---------------------------------------------------------------- homework
async function find(id, { client, lock = '' } = {}) {
  if (!isId(id)) return null;
  await ensureSchema();
  if (!postgres()) return structuredClone(local().onlineHomeworks.find(row => row.id === id) || null);
  return (await query(client, `SELECT ${HOMEWORK} FROM OnlineHomeworks WHERE ID=$1 ${lock}`, [id])).rows[0] || null;
}
async function get(id, options) { return await find(id, options) || fail('找不到這份功課。', 404); }
function requireOwner(homework, teacherId) { if (homework.ownerId !== teacherId) fail('只有出題老師可以修改這份功課。', 403); }

async function insert(homework) {
  await ensureSchema();
  const now = new Date().toISOString();
  const row = { id: randomUUID(), academicYear: await academicYears.getCurrentAcademicYear(), status: 'draft', audience: [], dueDate: null, coins: 50,
    revision: 1, speech: {}, createdAt: now, updatedAt: now, publishedAt: null, ...homework };
  if (postgres()) await query(null, `INSERT INTO OnlineHomeworks (ID, AcademicYear, OwnerID, OwnerName, Content, Coins, CreatedAt, UpdatedAt, Speech)
    VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$7,$8::jsonb)`, [row.id, row.academicYear, row.ownerId, row.ownerName, JSON.stringify(row.content), row.coins, now, JSON.stringify(row.speech)]);
  else { local().onlineHomeworks.push(row); store.save(); }
  return structuredClone(row);
}
function hydrateBankPlans(content) {
  if (content.subject !== 'math') return content;
  for (const q of content.questions) {
    if (!q.bankId) continue;
    const plan = mathBank.hydrateRescuePlan(q);
    if (plan) q.rescuePlan = plan;
  }
  return content;
}
const create = (teacher, content) => insert({ ownerId: teacher.id, ownerName: teacher.name, content: hydrateBankPlans(cleanContent(content)) });
async function duplicate(id, teacher) {
  const source = await get(id);
  return insert({ ownerId: teacher.id, ownerName: teacher.name, coins: source.coins, speech: source.speech || {}, content: { ...source.content, title: clip(`${source.content.title}（副本）`, 120) } });
}

// Every change to a homework goes through here: one lock, one revision step.
async function change(id, teacherId, apply) {
  await ensureSchema();
  if (!postgres()) {
    const homework = await get(id);
    requireOwner(homework, teacherId);
    const submissions = local().onlineHomeworkSubmissions.filter(row => row.homeworkId === id);
    const next = apply(homework, structuredClone(submissions));
    Object.assign(next, { revision: homework.revision + 1, updatedAt: new Date().toISOString() });
    const data = local();
    data.onlineHomeworks[data.onlineHomeworks.findIndex(row => row.id === id)] = structuredClone(next);
    if (next.regrade) { regradeRows(next, submissions); delete data.onlineHomeworks.find(row => row.id === id).regrade; }
    store.save();
    delete next.regrade;
    return next;
  }
  return withTransaction(async client => {
    const homework = await get(id, { client, lock: 'FOR UPDATE' });
    requireOwner(homework, teacherId);
    const { rows: submissions } = await query(client, `SELECT ${SUBMISSION} FROM OnlineHomeworkSubmissions WHERE HomeworkID=$1`, [id]);
    const next = apply(homework, submissions);
    const { rows } = await query(client, `UPDATE OnlineHomeworks SET Status=$2, Content=$3::jsonb, Audience=$4::jsonb, DueDate=$5, Coins=$6,
      PublishedAt=$7, Revision=Revision+1, UpdatedAt=NOW() WHERE ID=$1 RETURNING ${HOMEWORK}`,
    [id, next.status, JSON.stringify(next.content), JSON.stringify(next.audience), next.dueDate, next.coins, next.publishedAt]);
    if (next.regrade) {
      regradeRows(next, submissions);
      const done = submissions.filter(row => row.status === 'submitted');
      if (done.length) await query(client, `UPDATE OnlineHomeworkSubmissions s SET Result=r.result
        FROM jsonb_to_recordset($2::jsonb) AS r(student text, result jsonb) WHERE s.HomeworkID=$1 AND s.StudentID=r.student`,
      [id, JSON.stringify(done.map(row => ({ student: row.studentId, result: row.result })))]);
    }
    return rows[0];
  });
}
function regradeRows(homework, submissions) {
  for (const row of submissions) if (row.status === 'submitted') row.result = core.markHomework(homework.content.questions, row.answers, row.teacherMarks);
}

// A server-only cache update. Do not accept client-supplied plans or change the editor revision.
async function cacheRescuePlans({id,ownerId,revision},plans){
  if(!plans.size)return false;
  const update=row=>{
    if(!row||row.ownerId!==ownerId||row.revision!==revision||!['draft','published'].includes(row.status))return false;
    for(const q of row.content.questions)if(plans.has(q.id))q.rescuePlan=plans.get(q.id);
    return true;
  };
  if(!postgres()){
    const row=local().onlineHomeworks.find(h=>h.id===id);
    if(!update(row))return false;
    store.save();
    return true;
  }
  return withTransaction(async client=>{
    const row=await find(id,{client,lock:'FOR UPDATE'});
    if(!update(row))return false;
    await query(client,'UPDATE OnlineHomeworks SET Content=$2::jsonb WHERE ID=$1 AND Revision=$3',[id,JSON.stringify(row.content),revision]);
    return true;
  });
}
const saveContent = (id, teacherId, content, revision) => change(id, teacherId, homework => {
  if (homework.status !== 'draft') fail('功課已派發，不能再改題目。請先收回，或複製一份再改。', 409, 'PUBLISHED');
  if (Number(revision) !== homework.revision) fail('這份功課已在另一個分頁或裝置更新，請重新載入。', 409, 'STALE');
  const clean=cleanContent(content);
  if(clean.subject==='math'){
    if(homework.content.subject==='math'){
      const {questionHash}=require('../shared/rescue/understand-ai.js');
      for(const q of clean.questions){
        const old=homework.content.questions.find(prev=>prev.id===q.id);
        if(old?.rescuePlan?.hash===questionHash(q))q.rescuePlan=old.rescuePlan;
      }
    }
    hydrateBankPlans(clean);
  }
  return { ...homework, content:clean };
});
function groupFromAudience(content, audience) {
  const field = SUBJECT_GROUP[content.subject];
  if (!field || audience.length !== 1) return '';
  const [rule] = audience;
  return rule.classNames.length === 1 && rule.classNames[0] === content.grade && rule.groupField === field && rule.groupNames.length === 1
    ? clip(rule.groupNames[0], 20) : '';
}
const publish = (id, teacherId, settings) => change(id, teacherId, homework => {
  checkReady(homework.content);
  const next = cleanSettings(settings);
  return { ...homework, ...next, content: { ...homework.content, group: groupFromAudience(homework.content, next.audience) }, status: 'published', publishedAt: homework.publishedAt || new Date().toISOString() };
});
const close = (id, teacherId) => change(id, teacherId, homework => {
  if (homework.status !== 'published') fail('這份功課未派發。', 409);
  return { ...homework, status: 'closed' };
});
// Taking a homework back to edit it is safe only while nobody has begun.
const withdraw = (id, teacherId) => change(id, teacherId, (homework, submissions) => {
  if (submissions.length) fail('已有學生開始作答，不能收回。你可以複製一份再改。', 409);
  return { ...homework, status: 'draft', publishedAt: null };
});
const acceptAnswer = (id, teacherId, { questionId, blank, answer }) => change(id, teacherId, homework => {
  const content = structuredClone(homework.content);
  const question = content.questions.find(item => item.id === questionId);
  if (question?.type === 'fill' && Number.isInteger(blank) && blank >= 0 && blank < core.blanksOf(question).length && clip(answer, 60)) {
    question.text = core.acceptBlank(question.text, blank, clip(answer, 60));
  } else if (question?.type === 'order' && Array.isArray(answer)
    && answer.length === question.items.length && new Set(answer).size === answer.length && answer.every(i => Number.isInteger(i) && question.items[i] !== undefined)) {
    question.alternatives = [...(question.alternatives || []), answer.map(i => question.items[i])].slice(-30);
  } else fail('未能接受這個答案。');
  return { ...homework, content, regrade: true };
});

async function remove(id, teacherId) {
  const homework = await get(id);
  requireOwner(homework, teacherId);
  if (postgres()) await query(null, 'DELETE FROM OnlineHomeworks WHERE ID=$1 AND OwnerID=$2', [id, teacherId]);
  else {
    const data = local();
    data.onlineHomeworks = data.onlineHomeworks.filter(row => row.id !== id);
    data.onlineHomeworkSubmissions = data.onlineHomeworkSubmissions.filter(row => row.homeworkId !== id);
    data.onlineHomeworkMedia = data.onlineHomeworkMedia.filter(row => row.homeworkId !== id);
    store.save();
  }
}

async function roster(academicYear) {
  return (await academicYears.listEnrollments(academicYear)).filter(row => row.role !== 'teacher')
    .sort((a, b) => String(a.className || '').localeCompare(String(b.className || '')) || (Number(a.classNo) || 999) - (Number(b.classNo) || 999));
}
async function listForTeacher(teacherId, scope) {
  await ensureSchema();
  const year = await academicYears.getCurrentAcademicYear();
  let homeworks, counts;
  if (postgres()) {
    ({ rows: homeworks } = await query(null, `SELECT ${HOMEWORK} FROM OnlineHomeworks
      WHERE ${scope === 'all' ? "OwnerID<>$1 AND Status<>'draft'" : 'OwnerID=$1'} ORDER BY UpdatedAt DESC LIMIT 200`, [teacherId]));
    ({ rows: counts } = await query(null, `SELECT HomeworkID AS id, COUNT(*) FILTER (WHERE Status='submitted')::int AS submitted,
      COUNT(*) FILTER (WHERE (Result->>'waiting')::int > 0)::int AS waiting
      FROM OnlineHomeworkSubmissions WHERE HomeworkID=ANY($1::uuid[]) GROUP BY HomeworkID`, [homeworks.map(row => row.id)]));
  } else {
    homeworks = structuredClone(local().onlineHomeworks).filter(row => scope === 'all' ? row.ownerId !== teacherId && row.status !== 'draft' : row.ownerId === teacherId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 200);
    counts = homeworks.map(({ id }) => {
      const rows = local().onlineHomeworkSubmissions.filter(row => row.homeworkId === id && row.status === 'submitted');
      return { id, submitted: rows.length, waiting: rows.filter(row => row.result?.waiting > 0).length };
    });
  }
  const byId = new Map(counts.map(row => [row.id, row]));
  const students = await roster(year);
  return homeworks.map(({ content, ...row }) => ({
    ...row, title: content.title, subject: content.subject, category: content.category, grade: content.grade, group: content.group || '', questionCount: content.questions.length,
    audienceText: row.status === 'draft' ? '' : describeRules(row.audience),
    submitted: byId.get(row.id)?.submitted || 0, waiting: byId.get(row.id)?.waiting || 0,
    expected: row.status === 'draft' ? 0 : students.filter(student => matchesRules(student, row.audience)).length,
  }));
}

// ---------------------------------------------------------------- pupils
async function submissionOf(homeworkId, studentId) {
  if (postgres()) return (await query(null, `SELECT ${SUBMISSION} FROM OnlineHomeworkSubmissions WHERE HomeworkID=$1 AND StudentID=$2`, [homeworkId, studentId])).rows[0] || null;
  return structuredClone(local().onlineHomeworkSubmissions.find(row => row.homeworkId === homeworkId && row.studentId === studentId) || null);
}
async function enrolment(studentId) { return academicYears.findEnrollment(await academicYears.getCurrentAcademicYear(), studentId); }
async function listForStudent(studentId) {
  await ensureSchema();
  const student = await enrolment(studentId);
  if (!student) return [];
  let homeworks, submissions;
  if (postgres()) {
    [{ rows: homeworks }, { rows: submissions }] = await Promise.all([
      query(null, `SELECT ID AS id, OwnerName AS "ownerName", Status AS status, Audience AS audience, DueDate AS "dueDate", Coins AS coins,
        PublishedAt AS "publishedAt", Content->>'title' AS title, Content->>'subject' AS subject, Content->>'category' AS category,
        jsonb_array_length(Content->'questions') AS "questionCount"
        FROM OnlineHomeworks WHERE AcademicYear=$1 AND Status<>'draft' ORDER BY PublishedAt DESC LIMIT 300`, [student.academicYear || await academicYears.getCurrentAcademicYear()]),
      query(null, `SELECT HomeworkID AS "homeworkId", Status AS status, Result AS result, Late AS late,
        (SELECT COUNT(*)::int FROM jsonb_object_keys(Answers)) AS "answeredCount" FROM OnlineHomeworkSubmissions WHERE StudentID=$1`, [studentId]),
    ]);
  } else {
    homeworks = structuredClone(local().onlineHomeworks).filter(row => row.status !== 'draft').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .map(({ content, ...row }) => ({ ...row, title: content.title, subject: content.subject, category: content.category, questionCount: content.questions.length }));
    submissions = structuredClone(local().onlineHomeworkSubmissions).filter(row => row.studentId === studentId)
      .map(row => ({ ...row, answeredCount: Object.keys(row.answers).length }));
  }
  const mine = new Map(submissions.map(row => [row.homeworkId, row]));
  const today = hongKongToday();
  return homeworks.filter(row => mine.has(row.id) || (row.status === 'published' && matchesRules(student, row.audience))).map(row => {
    const work = mine.get(row.id);
    return { id: row.id, title: row.title, subject: row.subject, category: row.category, teacher: row.ownerName, dueDate: row.dueDate, coins: row.coins, questionCount: row.questionCount,
      closed: row.status === 'closed', overdue: Boolean(row.dueDate && row.dueDate < today), state: work?.status || 'new', answeredCount: work?.answeredCount || 0,
      percent: work?.status === 'submitted' ? work.result?.percent ?? null : null, waiting: work?.result?.waiting || 0, late: Boolean(work?.late) };
  }).filter(row => row.state === 'submitted' || !row.closed);
}
async function openForStudent(id, studentId, { writing = false } = {}) {
  const homework = await get(id);
  const [student, submission] = await Promise.all([enrolment(studentId), submissionOf(id, studentId)]);
  const allowed = submission || (homework.status === 'published' && student && matchesRules(student, homework.audience));
  if (homework.status === 'draft' || !allowed) fail('找不到這份功課。', 404);
  if (writing && homework.status !== 'published' && submission?.status !== 'submitted') fail('老師已關閉這份功課。', 409, 'CLOSED');
  return { homework, submission };
}

// Only answers to this homework's questions, in the shapes the page sends.
function cleanAnswers(questions, input) {
  const out = {};
  const index = value => Number.isInteger(value) && value >= 0 && value < 100 ? value : null;
  for (const question of questions) {
    const tries = input && typeof input === 'object' && Array.isArray(input[question.id]) ? input[question.id].slice(0, core.maxTries(question)) : [];
    const kept = tries.map(value => {
      switch (question.type) {
        case 'choice': case 'listen': return index(value);
        case 'multi': return [...new Set((Array.isArray(value) ? value : []).slice(0, question.options.length).map(index))].filter(item => item !== null);
        case 'spot': return (Array.isArray(value) ? value : []).slice(0, core.pickCount(question)).map(point => Array.isArray(point) && point.length === 2 && point.every(item => Number.isFinite(item) && item >= 0 && item <= 100) ? point.map(item => Math.round(item * 10) / 10) : null);
        case 'label': return (Array.isArray(value) ? value : []).slice(0, question.labels.length).map(index);
        case 'fill': return (Array.isArray(value) ? value : []).slice(0, core.blanksOf(question).length).map(item => clip(item, 100));
        case 'sort': return (Array.isArray(value) ? value : []).slice(0, core.sortItems(question).length).map(index);
        case 'order': return (Array.isArray(value) ? value : []).slice(0, question.items.length).map(index);
        case 'match': return (Array.isArray(value) ? value : []).slice(0, question.pairs.length).map(index);
        case 'dictation': return Array.isArray(value?.strokes) ? { strokes: value.strokes.slice(0, 60).map(item => Math.min(99, Math.max(0, Number(item) || 0))) } : { text: clip(value?.text, 100) };
        // The score is never taken from the page; withSayings adds the one kept with the recording.
        case 'word': {
          const { audio } = core.shortAnswer(value);
          return { ...(question.write && Array.isArray(value?.strokes) ? { strokes: value.strokes.slice(0, 12).map(item => Math.min(99, Math.max(0, Number(item) || 0))) } : {}), ...(question.write && value?.skipped === true ? { skipped: true } : {}),
            ...(question.say && isId(audio) ? { audio } : {}), ...(question.say && value?.cannot === true ? { cannot: true } : {}) };
        }
        case 'short': case 'speak': case 'write': case 'photo': {
          const given = core.shortAnswer(value), words = clip(given.text, question.type === 'write' ? 6000 : 2000);
          const audio = isId(given.audio) && (question.type === 'speak' || (question.type === 'short' && question.voice !== false)) ? given.audio : '';
          const photos = [...new Set(given.photos.filter(isId))].slice(0, core.photosMost(question));
          return audio || photos.length ? { text: words, ...(audio ? { audio } : {}), ...(photos.length ? { photos } : {}) } : words;
        }
        case 'mark': case 'fix': {
          const pieces = core.textPieces(question), tapped = i => Number.isInteger(i) && Boolean(pieces[i]?.tap);
          const rows = (Array.isArray(value) ? value : []).slice(0, pieces.length);
          return question.type === 'mark' ? [...new Set(rows.filter(tapped))].sort((a, b) => a - b)
            : [...new Map(rows.filter(row => Array.isArray(row) && tapped(row[0])).map(row => [row[0], clip(row[1], 60)]))].sort((a, b) => a[0] - b[0]);
        }
        case 'punct': return (Array.isArray(value) ? value : []).slice(0, core.punctMarks(question).length).map(item => clip(item, 2));
        case 'tool':
          if (Array.isArray(value)) return question.tool === 'fraction' ? [...new Set(value.slice(0, 24).map(index))].filter(item => item !== null && item < question.parts)
            : question.tool === 'chart' ? value.slice(0, question.bars.length).map(item => Number.isInteger(item) && item >= 0 && item <= 20000 ? item : 0) : null;
          return Number.isInteger(value) && value >= 0 && value < 1000 ? value : clip(value, 40);
        default: return clip(value, 2000);
      }
    });
    if (kept.length) out[question.id] = kept;
  }
  return out;
}

// What the platform heard, put beside each word said.
async function withSayings(homework, studentId, answers) {
  const said = homework.content.questions.filter(question => question.type === 'word' && core.shortAnswer(answers[question.id]?.[0]).audio);
  if (!said.length) return answers;
  const ids = said.map(question => answers[question.id][0].audio);
  const rows = postgres() ? (await query(null, 'SELECT ID AS id, QuestionID AS "questionId", Score AS score FROM OnlineHomeworkMedia WHERE HomeworkID=$1 AND OwnerID=$2 AND ID=ANY($3::uuid[])', [homework.id, studentId, ids])).rows
    : local().onlineHomeworkMedia.filter(row => row.homeworkId === homework.id && row.ownerId === studentId && ids.includes(row.id));
  const byId = new Map(rows.map(row => [`${row.questionId}/${row.id}`, row.score]));
  for (const { id } of said) answers[id] = [{ ...answers[id][0], ...byId.get(`${id}/${answers[id][0].audio}`) }];
  return answers;
}

async function saveProgress(id, studentId, answers) {
  const { homework, submission } = await openForStudent(id, studentId, { writing: true });
  if (submission?.status === 'submitted') return;
  const kept = await withSayings(homework, studentId, cleanAnswers(homework.content.questions, answers));
  if (postgres()) await query(null, `INSERT INTO OnlineHomeworkSubmissions (HomeworkID, StudentID, Answers) VALUES ($1,$2,$3::jsonb)
    ON CONFLICT (HomeworkID, StudentID) DO UPDATE SET Answers=EXCLUDED.Answers, UpdatedAt=NOW()
    WHERE OnlineHomeworkSubmissions.Status='working'
      AND (SELECT COUNT(*) FROM jsonb_object_keys(EXCLUDED.Answers)) >= (SELECT COUNT(*) FROM jsonb_object_keys(OnlineHomeworkSubmissions.Answers))`,
  [id, studentId, JSON.stringify(kept)]);
  else {
    const rows = local().onlineHomeworkSubmissions;
    const row = rows.find(item => item.homeworkId === id && item.studentId === studentId);
    const now = new Date().toISOString();
    if (!row) rows.push({ homeworkId: id, studentId, status: 'working', answers: kept, teacherMarks: {}, result: null, rewarded: false, late: false, updatedAt: now, submittedAt: null });
    else if (row.status === 'working' && Object.keys(kept).length >= Object.keys(row.answers).length) Object.assign(row, { answers: kept, updatedAt: now });
    store.save();
  }
}

// Safe to send again: the first copy that arrives is the one that counts.
async function submit(id, studentId, input) {
  const opened = await openForStudent(id, studentId, { writing: true });
  if (opened.submission?.status !== 'submitted') {
    const answers = cleanAnswers(opened.homework.content.questions, input);
    if (core.unanswered(opened.homework.content.questions, answers).length) fail('還有題目未完成，請先做完。', 400, 'UNFINISHED');
    await checkRecordings(id, studentId, answers);
    await withSayings(opened.homework, studentId, answers);
    const late = Boolean(opened.homework.dueDate && hongKongToday() > opened.homework.dueDate);
    if (postgres()) await withTransaction(async client => {
      // The shared lock makes a mark and a teacher's "accept this answer" take turns.
      const homework = await get(id, { client, lock: 'FOR SHARE' });
      await query(client, `INSERT INTO OnlineHomeworkSubmissions (HomeworkID, StudentID, Status, Answers, Result, Late, SubmittedAt)
        VALUES ($1,$2,'submitted',$3::jsonb,$4::jsonb,$5,NOW())
        ON CONFLICT (HomeworkID, StudentID) DO UPDATE SET Status='submitted', Answers=EXCLUDED.Answers, Result=EXCLUDED.Result, Late=EXCLUDED.Late,
          UpdatedAt=NOW(), SubmittedAt=NOW() WHERE OnlineHomeworkSubmissions.Status='working'`,
      [id, studentId, JSON.stringify(answers), JSON.stringify(core.markHomework(homework.content.questions, answers)), late]);
    });
    else {
      const rows = local().onlineHomeworkSubmissions;
      const now = new Date().toISOString();
      let row = rows.find(item => item.homeworkId === id && item.studentId === studentId);
      if (!row) rows.push(row = { homeworkId: id, studentId, teacherMarks: {}, rewarded: false });
      if (row.status !== 'submitted') Object.assign(row, { status: 'submitted', answers, result: core.markHomework(opened.homework.content.questions, answers), late, updatedAt: now, submittedAt: now });
      store.save();
    }
  }
  const coins = await reward(opened.homework, studentId);
  const submission = await submissionOf(id, studentId);
  if (opened.submission?.status !== 'submitted' && opened.homework.content.questions.some(core.byTeacher)) {
    await dropUnused(id, studentId, submission.answers).catch(error => console.warn('[online-homework] unused files were not cleared', { code: error.code || 'FAILED' }));
  }
  return { submission, coins };
}

// The wallet keeps its own receipt, so a repeated call never pays twice. A
// failure leaves Rewarded unset and the next visit tries again.
async function reward(homework, studentId) {
  const submission = await submissionOf(homework.id, studentId);
  if (submission?.status !== 'submitted' || !homework.coins) return { amount: 0, paid: true };
  if (submission.rewarded) return { amount: homework.coins, paid: true };
  try {
    await require('../pet-app/repositories/pet.repo').grantCoins(homework.ownerId, [studentId], homework.coins,
      { note: `完成網上功課：${homework.content.title}`, idempotencyKey: `online-homework:${homework.id}:${studentId}` });
    if (postgres()) await query(null, 'UPDATE OnlineHomeworkSubmissions SET Rewarded=TRUE WHERE HomeworkID=$1 AND StudentID=$2', [homework.id, studentId]);
    else { local().onlineHomeworkSubmissions.find(row => row.homeworkId === homework.id && row.studentId === studentId).rewarded = true; store.save(); }
    return { amount: homework.coins, paid: true };
  } catch (error) {
    console.warn('[online-homework] coin delivery failed', { code: error.code || error.status || 'DELIVERY_FAILED' });
    return { amount: homework.coins, paid: false };
  }
}

// ---------------------------------------------------------------- results
async function results(id) {
  const homework = await get(id);
  const students = await roster(homework.academicYear);
  let submissions;
  if (postgres()) ({ rows: submissions } = await query(null, `SELECT ${SUBMISSION} FROM OnlineHomeworkSubmissions WHERE HomeworkID=$1`, [id]));
  else submissions = structuredClone(local().onlineHomeworkSubmissions).filter(row => row.homeworkId === id);
  const mine = new Map(submissions.map(row => [row.studentId, row]));
  const field = SUBJECT_GROUP[homework.content.subject] || '';
  return {
    homework,
    audienceText: describeRules(homework.audience),
    students: students.filter(student => mine.has(student.studentId) || matchesRules(student, homework.audience)).map(student => {
      const work = mine.get(student.studentId);
      return { id: student.studentId, name: student.name, className: student.className, classNo: student.classNo, group: field ? (student[field] || '') : '', state: work?.status || 'new',
        answeredCount: work ? Object.keys(work.answers).length : 0, late: Boolean(work?.late), submittedAt: work?.submittedAt || null,
        ...(work?.status === 'submitted' ? { answers: work.answers, teacherMarks: work.teacherMarks, result: work.result } : {}) };
    }),
  };
}
// Marks and comments for the work a teacher marks. Comments sit beside the marks
// under NOTES, a name no question can have, and are for the pupil to read.
const NOTES = '*';
async function setTeacherMarks(id, studentId, marks, notes) {
  const homework = await get(id);
  const allowed = {}, said = {};
  for (const question of homework.content.questions.filter(core.byTeacher)) {
    if (core.LEVELS.includes(marks?.[question.id])) allowed[question.id] = marks[question.id];
    if (typeof notes?.[question.id] === 'string') said[question.id] = clip(notes[question.id], 500);
  }
  if (!Object.keys(allowed).length && !Object.keys(said).length) fail('評分不正確。');
  const mark = row => {
    if (row?.status !== 'submitted') fail('這位學生未交功課。', 409);
    const comments = Object.fromEntries(Object.entries({ ...row.teacherMarks?.[NOTES], ...said }).filter(([, text]) => text));
    const teacherMarks = { ...row.teacherMarks, ...allowed, [NOTES]: comments };
    return { teacherMarks, result: core.markHomework(homework.content.questions, row.answers, teacherMarks) };
  };
  if (!postgres()) {
    const row = local().onlineHomeworkSubmissions.find(item => item.homeworkId === id && item.studentId === studentId);
    Object.assign(row || {}, mark(row));
    store.save();
    return { result: row.result, teacherMarks: row.teacherMarks };
  }
  return withTransaction(async client => {
    await get(id, { client, lock: 'FOR SHARE' });
    const { rows } = await query(client, `SELECT ${SUBMISSION} FROM OnlineHomeworkSubmissions WHERE HomeworkID=$1 AND StudentID=$2 FOR UPDATE`, [id, studentId]);
    const next = mark(rows[0]);
    await query(client, 'UPDATE OnlineHomeworkSubmissions SET TeacherMarks=$3::jsonb, Result=$4::jsonb WHERE HomeworkID=$1 AND StudentID=$2',
      [id, studentId, JSON.stringify(next.teacherMarks), JSON.stringify(next.result)]);
    return next;
  });
}

// ---------------------------------------------------------------- pictures and recordings
async function putMedia(ownerId, mime, bytes) {
  await ensureSchema();
  const id = randomUUID();
  if (postgres()) await query(null, 'INSERT INTO OnlineHomeworkMedia (ID, OwnerID, Mime, Bytes) VALUES ($1,$2,$3,$4)', [id, ownerId, mime, bytes]);
  else { local().onlineHomeworkMedia.push({ id, ownerId, mime, bytes: bytes.toString('base64') }); store.save(); }
  return id;
}
async function hasRecording(id, studentId, homeworkId) {
  if (!isId(id) || !isId(homeworkId)) return false;
  await ensureSchema();
  if (postgres()) return (await query(null, 'SELECT 1 FROM OnlineHomeworkMedia WHERE ID=$1 AND OwnerID=$2 AND HomeworkID=$3', [id, studentId, homeworkId])).rows.length > 0;
  return local().onlineHomeworkMedia.some(row => row.id === id && row.ownerId === studentId && row.homeworkId === homeworkId);
}
// How a stored word was scored, and how many goes a pupil has had at it.
async function sayingOf(id) {
  if (postgres()) return (await query(null, 'SELECT Score AS score FROM OnlineHomeworkMedia WHERE ID=$1', [id])).rows[0]?.score || null;
  return local().onlineHomeworkMedia.find(row => row.id === id)?.score || null;
}
async function countSayings(homeworkId, studentId, questionId) {
  await ensureSchema();
  if (postgres()) return (await query(null, `SELECT COUNT(*)::int AS n FROM OnlineHomeworkMedia WHERE HomeworkID=$1 AND OwnerID=$2 AND QuestionID=$3 AND jsonb_typeof(Score->'score')='number'`, [homeworkId, studentId, questionId])).rows[0].n;
  return local().onlineHomeworkMedia.filter(row => row.homeworkId === homeworkId && row.ownerId === studentId && row.questionId === questionId && typeof row.score?.score === 'number').length;
}
async function putRecording({ id, studentId, homeworkId, questionId, mime, bytes, most = 1, saying = null }) {
  if (!isId(id)) fail('不能讀取這個檔案，請再試。');
  await ensureSchema();
  // The id comes from the pupil's device, so sending it twice stores it once.
  // A newer recording replaces the last one until the homework is handed in. Photos
  // may be several, so a few are kept and handing in clears those not used.
  if (postgres()) await withTransaction(async client => {
    await query(client, `INSERT INTO OnlineHomeworkMedia (ID, OwnerID, Mime, Bytes, HomeworkID, QuestionID, Score) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (ID) DO NOTHING`, [id, studentId, mime, bytes, homeworkId, questionId, saying && JSON.stringify(saying)]);
    await query(client, `DELETE FROM OnlineHomeworkMedia WHERE HomeworkID=$1 AND OwnerID=$2 AND QuestionID=$3 AND ID<>$4
      AND ID NOT IN (SELECT ID FROM OnlineHomeworkMedia WHERE HomeworkID=$1 AND OwnerID=$2 AND QuestionID=$3 ORDER BY CreatedAt DESC, ID LIMIT $5)
      AND NOT EXISTS (SELECT 1 FROM OnlineHomeworkSubmissions WHERE HomeworkID=$1 AND StudentID=$2 AND Status='submitted')`, [homeworkId, studentId, questionId, id, most]);
  });
  else {
    const data = local();
    if (!data.onlineHomeworkMedia.some(row => row.id === id)) data.onlineHomeworkMedia.push({ id, ownerId: studentId, homeworkId, questionId, mime, ...(saying ? { score: saying } : {}), bytes: bytes.toString('base64') });
    if (!data.onlineHomeworkSubmissions.some(row => row.homeworkId === homeworkId && row.studentId === studentId && row.status === 'submitted')) {
      const mine = data.onlineHomeworkMedia.filter(row => row.homeworkId === homeworkId && row.ownerId === studentId && row.questionId === questionId).map(row => row.id);
      const keep = new Set([id, ...mine.slice(-most)]);
      data.onlineHomeworkMedia = data.onlineHomeworkMedia.filter(row => keep.has(row.id) || !mine.includes(row.id));
    }
    store.save();
  }
}
async function dropUnused(homeworkId, studentId, answers) {
  const used = Object.values(answers).flatMap(tries => { const { audio, photos } = core.shortAnswer(tries[0]); return [audio, ...photos]; }).filter(Boolean);
  if (postgres()) await query(null, 'DELETE FROM OnlineHomeworkMedia WHERE HomeworkID=$1 AND OwnerID=$2 AND QuestionID IS NOT NULL AND NOT (ID=ANY($3::uuid[]))', [homeworkId, studentId, used]);
  else { const data = local(); data.onlineHomeworkMedia = data.onlineHomeworkMedia.filter(row => row.homeworkId !== homeworkId || row.ownerId !== studentId || !row.questionId || used.includes(row.id)); store.save(); }
}
// Homework is never accepted with a spoken answer the teacher could not hear.
async function checkRecordings(homeworkId, studentId, answers) {
  for (const [question, tries] of Object.entries(answers)) {
    const { audio, photos } = core.shortAnswer(tries[0]);
    for (const id of [audio, ...photos].filter(Boolean)) {
      if (!await hasRecording(id, studentId, homeworkId)) throw Object.assign(new Error(id === audio ? '有一段錄音未能送出，請再錄一次。' : '有一張相片未能送出，請再拍一次。'), { status: 409, code: 'RECORDING_MISSING', expected: true, question });
    }
  }
}
// ---------------------------------------------------------------- recorded readings
// The voice and readings can change at any time, also after giving out, so they
// are kept apart from the questions and do not count as an edit.
async function setSpeech(id, teacherId, speech) {
  const homework = await get(id);
  requireOwner(homework, teacherId);
  if (postgres()) await query(null, 'UPDATE OnlineHomeworks SET Speech=$2::jsonb WHERE ID=$1', [id, JSON.stringify(speech)]);
  else { local().onlineHomeworks.find(row => row.id === id).speech = structuredClone(speech); store.save(); }
  return { ...homework, speech };
}
async function listClips(homeworkId) {
  await ensureSchema();
  const rows = postgres() ? (await query(null, 'SELECT ID AS id, Marks AS marks FROM OnlineHomeworkMedia WHERE HomeworkID=$1 AND Marks IS NOT NULL', [homeworkId])).rows
    : local().onlineHomeworkMedia.filter(row => row.homeworkId === homeworkId && row.marks);
  return new Map(rows.map(row => [row.id, row.marks]));
}
async function putClip({ id, ownerId, homeworkId, mime, bytes, marks }) {
  if (postgres()) await query(null, 'INSERT INTO OnlineHomeworkMedia (ID, OwnerID, Mime, Bytes, HomeworkID, Marks) VALUES ($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT (ID) DO NOTHING', [id, ownerId, mime, bytes, homeworkId, JSON.stringify(marks)]);
  else if (!local().onlineHomeworkMedia.some(row => row.id === id)) { local().onlineHomeworkMedia.push({ id, ownerId, homeworkId, mime, marks, bytes: bytes.toString('base64') }); store.save(); }
}
async function keepClips(homeworkId, ids) {
  if (postgres()) await query(null, 'DELETE FROM OnlineHomeworkMedia WHERE HomeworkID=$1 AND Marks IS NOT NULL AND NOT (ID=ANY($2::uuid[]))', [homeworkId, ids]);
  else { const data = local(); data.onlineHomeworkMedia = data.onlineHomeworkMedia.filter(row => row.homeworkId !== homeworkId || !row.marks || ids.includes(row.id)); store.save(); }
}
async function getMedia(id) {
  if (!isId(id)) return null;
  await ensureSchema();
  if (postgres()) return (await query(null, 'SELECT Mime AS mime, Bytes AS bytes, OwnerID AS "ownerId", QuestionID IS NOT NULL AS spoken FROM OnlineHomeworkMedia WHERE ID=$1', [id])).rows[0] || null;
  const row = local().onlineHomeworkMedia.find(item => item.id === id);
  return row ? { mime: row.mime, bytes: Buffer.from(row.bytes, 'base64'), ownerId: row.ownerId, spoken: Boolean(row.questionId) } : null;
}

// Recent math question bankIds and cues from this teacher's latest homeworks for the same grade,
// used for soft cross-homework deduplication so consecutive worksheets don't repeat static concept items.
async function recentMathHistory(teacherId, { grade, excludeHomeworkId = '', limit = 12 } = {}) {
  if (!teacherId || !GRADES.includes(grade)) return { recentBankIds: [], recentCues: [] };
  await ensureSchema();
  let rows = [];
  if (postgres()) {
    const res = await query(null, `SELECT ID AS id, Content->'questions' AS questions FROM OnlineHomeworks
      WHERE OwnerID=$1 AND Content->>'subject'='math' AND Content->>'grade'=$2
      ORDER BY UpdatedAt DESC LIMIT $3`, [teacherId, grade, Math.min(30, Math.max(1, limit))]);
    rows = res.rows;
  } else {
    rows = local().onlineHomeworks
      .filter(row => row.ownerId === teacherId && row.content?.subject === 'math' && row.content?.grade === grade)
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
      .slice(0, Math.min(30, Math.max(1, limit)))
      .map(row => ({ id: row.id, questions: row.content?.questions || [] }));
  }
  const bankIds = new Set();
  const cues = new Set();
  for (const row of rows) {
    if (excludeHomeworkId && row.id === excludeHomeworkId) continue;
    for (const q of (Array.isArray(row.questions) ? row.questions : [])) {
      if (q?.bankId) bankIds.add(q.bankId);
      const cue = core.questionCue(q);
      if (cue) cues.add(cue);
    }
  }
  return { recentBankIds: [...bankIds], recentCues: [...cues] };
}

module.exports = { cacheRescuePlans, recentMathHistory, SUBJECTS, SUBJECT_GROUP, GRADES, MAX_COINS, fail, ensureSchema, cleanContent, describeRules, get, requireOwner, create, duplicate, saveContent, publish, close, withdraw, remove,
  acceptAnswer, listForTeacher, listForStudent, openForStudent, saveProgress, submit, reward, results, setTeacherMarks, putMedia, getMedia, hasRecording, sayingOf, countSayings, putRecording, setSpeech, listClips, putClip, keepClips, hongKongToday };
