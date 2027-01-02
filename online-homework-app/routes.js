'use strict';

const express = require('express');
const { randomUUID } = require('crypto');
const { requireAuth, requireTeacher } = require('../math-app/middleware/auth');
const { ALL_TAGS, TAG_INFO, generateQuestion } = require('../math-app/engine/questionGenerator');
const questionBank = require('../game-app/repositories/questionSets.repo');
const repo = require('./repository');
const core = require('./public/js/core.js');
const areas = require('./public/js/areas.js');
const ai = require('./lib/ai');
const mathBank = require('./lib/math-bank');
const { illustrate } = require('./lib/illustrate');
const workersAi = require('../shared/workers-ai');
const aiUsage = require('../shared/ai-usage');
const openrouter = require('../shared/openrouter');
const google = require('../shared/google-ai');
const media = require('./lib/media');
const speech = require('./lib/speech');
const { scheduleHomeworkPrep } = require('./lib/rescue-prep');
const pronounce = require('./lib/pronounce');

const router = express.Router();
// Sent as text so the English message translation never rewrites a teacher's questions.
const run = fn => async (req, res, next) => { try { res.type('json').send(JSON.stringify({ success: true, ...await fn(req, res) })); } catch (error) { next(error); } };
const me = req => ({ id: req.session.studentId, name: req.session.studentName || '' });
const text = (value, max) => String(value ?? '').trim().slice(0, max);

router.use(requireAuth);

// These question forms can be answered by copying the question back.
const COPYABLE = new Set(['frac_convert', 'frac_expand', 'frac_reduce', 'convert_decimal_fraction', 'convert_percent_fraction']);
const mathTags = ALL_TAGS.filter(tag => !COPYABLE.has(tag));
function mathQuestion(tag) {
  const made = generateQuestion(tag);
  const answer = made.answerType === 'fraction' || made.answerType === 'mixed'
    ? `${made.answerWhole ? `${made.answerWhole} ` : ''}${made.answerNumerator}/${made.answerDenominator}` : String(made.answer);
  return core.clean({ id: randomUUID().slice(0, 8), type: 'calc', prompt: made.questionText, answer });
}

router.get('/meta', run(async req => ({
  account: me(req).id, role: req.session.role, today: repo.hongKongToday(),
  ...(req.session.role === 'teacher' ? { ai: ai.configured(), speech: speech.configured(), scoring: pronounce.configured(), voices: speech.VOICES, maxCoins: repo.MAX_COINS,
    writers: ai.writerChoices().map(({ id, name, provider }) => ({ id, name, provider })),
    mathTopics: mathTags.map(tag => ({ id: tag, name: TAG_INFO[tag].name || tag })),
    mathBank: mathBank.stats(),
    mathUnits: mathBank.unitsCatalog() } : {}),
})));

router.get('/media/:id', async (req, res, next) => {
  try {
    const file = await repo.getMedia(req.params.id);
    // A pupil's voice is for that pupil and the teachers only.
    if (!file || (file.spoken && file.ownerId !== me(req).id && req.session.role !== 'teacher')) return res.status(404).json({ success: false, message: '找不到檔案' });
    // A file never changes once stored, so a device needs to fetch it only once.
    res.set({ 'Content-Type': file.mime, 'Cache-Control': file.spoken ? 'private, max-age=600' : 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' });
    // Safari plays a sound only from a server that answers byte ranges.
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (!range || (!range[1] && !range[2])) return res.end(file.bytes);
    const size = file.bytes.length;
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end) return res.status(416).set('Content-Range', `bytes */${size}`).end();
    return res.status(206).set('Content-Range', `bytes ${start}-${end}/${size}`).end(file.bytes.subarray(start, end + 1));
  } catch (error) { return next(error); }
});

// ---------------------------------------------------------------- pupils
router.get('/mine', run(async req => ({ homeworks: await repo.listForStudent(me(req).id) })));
router.get('/mine/:id', run(async req => {
  const { homework, submission } = await repo.openForStudent(req.params.id, me(req).id);
  if (submission?.status === 'submitted' && !submission.rewarded) await repo.reward(homework, me(req).id);
  return { homework: { id: homework.id, content: homework.content, dueDate: homework.dueDate, coins: homework.coins, teacher: homework.ownerName, closed: homework.status === 'closed', speech: await speech.current(homework) },
    submission: submission && { status: submission.status, answers: submission.answers, teacherMarks: submission.teacherMarks, result: submission.result, late: submission.late } };
}));
router.put('/mine/:id', run(async req => { await repo.saveProgress(req.params.id, me(req).id, req.body?.answers); return {}; }));
const soundOf = (data, most = 10_000_000) => {
  const file = /^data:(?:audio|video)\/[^,]{1,80};base64,([\s\S]+)$/.exec(data || '');
  if (!file) repo.fail('不能讀取這段錄音，請再錄一次。');
  const bytes = Buffer.from(file[1], 'base64');
  if (bytes.length > most) repo.fail('錄音太長，請再錄一次。');
  return bytes;
};
router.post('/mine/:id/recordings', run(async req => {
  const { id, question: questionId } = req.body || {};
  const student = me(req).id;
  // Sent again after a lost reply: it is already here.
  if (await repo.hasRecording(id, student, req.params.id)) return { saying: await repo.sayingOf(id) };
  const { homework, submission } = await repo.openForStudent(req.params.id, student, { writing: true });
  if (submission?.status === 'submitted') repo.fail('這份功課已經交了。', 409, 'SUBMITTED');
  const question = homework.content.questions.find(item => item.id === questionId);
  if (question && core.photosMost(question)) {
    const photo = /^data:image\/[\w.+-]{1,40};base64,([\s\S]+)$/.exec(req.body.data || '');
    const bytes = photo && Buffer.from(photo[1], 'base64');
    if (!bytes || bytes.length > 10_000_000) repo.fail('不能讀取這張相片，請再拍一次。');
    await repo.putRecording({ id, studentId: student, homeworkId: homework.id, questionId, most: core.MAX_PHOTOS * 3, ...await media.image(bytes, { side: 1400, quality: 70 }) });
    return {};
  }
  if (question?.type === 'word' && question.say) {
    const bytes = soundOf(req.body.data, 2_000_000);
    const file = await media.audio(bytes, { seconds: core.SAYING_SECONDS + 2, rate: '32k' });
    // Each scoring uses some of the school's allowance, so a word has a few goes.
    const saying = await repo.countSayings(homework.id, student, questionId) >= core.MAX_SAYINGS ? { score: null, why: 'enough' } : await pronounce.score(bytes, question);
    await repo.putRecording({ id, studentId: student, homeworkId: homework.id, questionId, most: core.MAX_SAYINGS * 2, saying, ...file });
    return { saying };
  }
  if (question?.type !== 'speak' && !(question?.type === 'short' && question.voice !== false)) repo.fail('這一題不可以錄音作答。', 409);
  const bytes = soundOf(req.body.data);
  await repo.putRecording({ id, studentId: student, homeworkId: homework.id, questionId, ...await media.audio(bytes, { seconds: core.MAX_RECORDING + 2, rate: '32k' }) });
  return {};
}));
router.post('/mine/:id/submit', run(async req => {
  const { submission, coins } = await repo.submit(req.params.id, me(req).id, req.body?.answers);
  return { submission: { status: submission.status, answers: submission.answers, teacherMarks: submission.teacherMarks, result: submission.result, late: submission.late }, coins };
}));

// ---------------------------------------------------------------- teachers
router.use(requireTeacher);

router.get('/', run(async req => ({ homeworks: await repo.listForTeacher(me(req).id, req.query.scope === 'all' ? 'all' : 'mine') })));
router.get('/ai-usage', run(async () => {
  const [usage, free, googles] = await Promise.all([
    workersAi.configured() ? aiUsage.today({ fresh: true }) : null,
    openrouter.configured() ? openrouter.today({ fresh: true }) : null,
    google.configured() ? google.today({ fresh: true }) : null,
  ]);
  return { usage, openrouter: openrouter.configured() ? free || {} : null, google: googles };
}));
router.put('/ai-account', run(async req => {
  const chosen = await workersAi.selectAccount(req.body?.account);
  console.log('[online-homework] account switched', JSON.stringify({ by: me(req).id, account: chosen.id }));
  return { account: chosen.id, usage: await aiUsage.today() };
}));
router.put('/openrouter-account', run(async req => {
  const chosen = await openrouter.selectAccount(req.body?.account);
  console.log('[online-homework] openrouter account switched', JSON.stringify({ by: me(req).id, account: chosen.id }));
  return { account: chosen.id, openrouter: await openrouter.today() };
}));
router.put('/google-account', run(async req => {
  const chosen = await google.selectAccount(req.body?.account);
  console.log('[online-homework] google account switched', JSON.stringify({ by: me(req).id, account: chosen.id }));
  return { account: chosen.id, google: await google.today() };
}));
router.post('/', run(async req => ({ homework: await repo.create(me(req), req.body?.content) })));
router.get('/bank', run(async req => ({ sets: questionBank.pgAvailable() ? await questionBank.listSets(me(req).id) : [] })));
router.get('/bank/:id', run(async req => {
  const set = /^[\w-]{1,40}$/.test(req.params.id) && questionBank.pgAvailable() ? await questionBank.getSetWithQuestions(req.params.id) : null;
  if (!set || set.createdBy !== me(req).id) repo.fail('找不到題庫。', 404);
  const questions = [];
  for (const item of set.questions.slice(0, core.MAX_QUESTIONS)) {
    const picture = /^data:image\/[\w.+-]+;base64,(.+)$/s.exec(item.image || '');
    let image;
    if (picture) { const file = await media.image(Buffer.from(picture[1], 'base64')); image = await repo.putMedia(me(req).id, file.mime, file.bytes); }
    questions.push(core.clean({ id: randomUUID().slice(0, 8), type: 'choice', prompt: item.question, options: item.choices, answer: item.correctIndex, image }));
  }
  return { questions };
}));
router.post('/math', run(async req => {
  const topic = req.body?.topic;
  if (typeof topic==='string' && Object.hasOwn(core.UNIT_TASKS,topic)) {
    const spec = core.UNIT_TASKS[topic];
    const pool = core.shuffled(20,randomUUID()).map(i=>core.unitTask(topic,i+1,spec.mixed ? 1+Math.floor(Math.random()*(spec.factor-1)) : 0));
    return {questions:pool.slice(0,Math.min(20,Math.max(1,parseInt(req.body.count,10)||5))).map(task=>core.clean({id:randomUUID().slice(0,8),...core.unitCalculation(task)}))};
  }
  const [tool,unit] = typeof topic==='string' && Object.hasOwn(core.CONVERSIONS,topic) ? topic.split(':') : [topic];
  if (typeof tool === 'string' && Object.hasOwn(core.DIAGRAMS,tool)) {
    const spec = core.DIAGRAMS[tool];
    const pool = spec.steps.flatMap(step=>Array.from({length:spec.ticks},(_,i)=>core.reading(tool,step,i+1,
      tool==='ruler' ? Math.floor(Math.random()*Math.min(i+1,6)) : 0,unit)));
    const picks = core.shuffled(pool.length,randomUUID()).slice(0,Math.min(20,Math.max(1,parseInt(req.body.count,10)||5)));
    return {questions:picks.map(i=>core.clean({id:randomUUID().slice(0,8),type:'tool',prompt:core.readingPrompt(tool,unit),...pool[i]}))};
  }
  if (!mathTags.includes(req.body?.topic)) repo.fail('請選擇計算課題。');
  const count = Math.min(20, Math.max(1, Number(req.body.count) || 5));
  const questions = new Map();
  for (let tries = 0; questions.size < count && tries < count * 10; tries++) { const made = mathQuestion(req.body.topic); questions.set(made.prompt, made); }
  return { questions: [...questions.values()] };
}));
router.post('/media', run(async req => {
  const file = /^data:(image|audio)\/[^,]{1,80};base64,([\s\S]+)$/.exec(req.body?.data || '');
  if (!file) repo.fail('請選擇圖片或錄音。');
  const bytes = Buffer.from(file[2], 'base64');
  if (bytes.length > 10_000_000) repo.fail('檔案太大，請選擇 10 MB 以下的檔案。', 413);
  // Something to listen to may be a whole track; anything else is one word.
  const made = await media[file[1]](bytes, req.body.long ? { seconds: core.MAX_TRACK } : undefined);
  return { id: await repo.putMedia(me(req).id, made.mime, made.bytes) };
}));

// AI work can take a minute, longer than some connections stay open, so the
// page starts it here and then asks for the result.
const jobs = new Map();
const JOB_LIFE = 15 * 60000;
function aiRequest(kind, body = {}) {
  const common = { subject: repo.SUBJECTS.includes(body.subject) ? body.subject : 'chinese', grade: repo.GRADES.includes(body.grade) ? body.grade : 'P3',
    level: ['easy', 'normal', 'hard', 'ncs'].includes(body.level) ? body.level : 'normal', topic: text(body.topic, 500) };
  common.category = areas.get(common.subject, body.category) ? body.category : '';
  const isMathBankRequest = kind === 'questions' && common.subject === 'math';
  const roles = !isMathBankRequest && kind === 'questions' ? ['model', 'reviewModel', 'blindModel'] : ['passage', 'distractors'].includes(kind) ? ['model'] : [];
  for (const role of roles) {
    if (!body[role] || body[role] === 'auto') continue;
    if (!ai.writerChoices().some(item => item.id === body[role])) repo.fail('所選的 AI 模型未能使用，請選擇其他模型。', 400, 'AI_MODEL');
    common[role] = body[role];
  }
  if (kind === 'passage') {
    if (!common.topic) repo.fail('請先輸入主題。');
    return ai.passage.bind(null, { ...common, listening: Boolean(body.listening), genre: text(body.genre, 40), length: Math.min(800, Math.max(40, Number(body.length) || 200)),
      words: (Array.isArray(body.words) ? body.words : []).map(word => text(word, 30)).filter(Boolean).slice(0, 15) });
  }
  if (kind === 'questions') {
    const counts = {};
    for (const type of core.AI_TYPES) { const count = Math.min(10, Math.max(0, Number.parseInt(body.counts?.[type], 10) || 0)); if (count) counts[type] = count; }
    if(common.subject==='math'){
      const area=areas.get('math',common.category||'mixed');
      const allowed=areas.mathTools(common.grade,common.category||'mixed');
      const tool=String(body.task?.instrument||'').split(':')[0];
      if(!areas.mathAreas(common.grade).includes(common.category||'mixed') ||
        (counts.tool && (!allowed.length||tool&&!allowed.includes(tool))))repo.fail('請選擇這個年級已學習的範疇和工具。');
      if(Object.keys(counts).some(k=>!area.types.includes(k)))repo.fail('請選擇適合這個數學範疇的題型。');
    }
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (!total) repo.fail('請選擇題型和題數。');
    if (total > 15) repo.fail('每次最多生成 15 題。');
    const passage = text(body.passage, 6000);
    const task = { instrument:typeof body.task?.instrument==='string' && (core.TOOLS.includes(body.task.instrument) || Object.hasOwn(core.CONVERSIONS,body.task.instrument)) ? body.task.instrument : '', genre: text(body.task?.genre, 40), min: Math.min(1000, Math.max(0, Number.parseInt(body.task?.min, 10) || 0)), give: body.task?.give !== false, kind: ['talk', 'answer'].includes(body.task?.kind) ? body.task.kind : 'read', length: Math.min(300, Math.max(0, Number.parseInt(body.task?.length, 10) || 0)) };
    const avoid = (Array.isArray(body.avoid) ? body.avoid : []).map(item => text(item, 120)).filter(Boolean);
    if (isMathBankRequest) {
      const focus = (Array.isArray(body.focus) ? body.focus : []).map(item => text(item, 40)).filter(Boolean).slice(0, 20);
      const units = (Array.isArray(body.units) ? body.units : []).map(item => text(item, 10).toUpperCase()).filter(u => /^[1-6][NAMSD]\d$/.test(u)).slice(0, 20);
      const excludeHomeworkId = /^[0-9a-f-]{36}$/.test(body.homeworkId || '') ? body.homeworkId : '';
      return async (report, owner) => {
        const recent = await repo.recentMathHistory(owner, { grade: common.grade, excludeHomeworkId, limit: 12 }).catch(() => ({ recentBankIds: [], recentCues: [] }));
        return mathBank.generate({ ...common, focus, units, counts, task, avoid, ...recent }, report);
      };
    }
    if (!passage && !common.topic) repo.fail('請先輸入主題或課文。');
    return ai.questions.bind(null, { ...common, passage, listening: Boolean(passage && body.listening), counts, task, avoid });
  }
  const assessment = Array.isArray(body.assessment) ? body.assessment.slice(0, core.MAX_QUESTIONS).map(q => ({
    prompt: text(q?.prompt, 600), script: text(q?.script, 1500), options: Array.isArray(q?.options) ? q.options.slice(0, 6).map(o => text(o, 300)) : []
  })) : undefined;
  if (kind === 'picture') {
    const description = text(body.description, 500), passage = text(body.passage, 6000);
    if (!description) repo.fail('請先描述圖片。');
    return async (report, owner) => {
      const file = await media.image(await ai.picture({ description, style: body.style, passage, assessment, look: text(body.look, 200) }, report));
      if (assessment?.length && !await ai.reviewPictures({ passage, assessment, images: [file.bytes] })) repo.fail('圖片可能透露答案或與課文不符，請修改描述再試。');
      return { image: await repo.putMedia(owner, file.mime, file.bytes) };
    };
  }
  if (kind === 'pictures') {
    const list = value => (Array.isArray(value) ? value : []).slice(0, 6);
    const options = list(body.options).map(option => text(option, 300)), scenes = list(body.scenes).map(scene => text(scene, 120));
    const wanted = [...new Set(list(body.wanted))].filter(i => Number.isInteger(i) && options[i]);
    if (!wanted.length) repo.fail('請先輸入選項。');
    return async (report, owner) => {
      // The teacher's own earlier picture, so that the character stays the same.
      const earlier = body.like && await repo.getMedia(body.like);
      const like = earlier && earlier.ownerId === owner && /^image/.test(earlier.mime) ? (await media.image(earlier.bytes, { side: 500 })).bytes : null;
      const { images, ...made } = await ai.pictureSet({ like, assessment, passage: text(body.passage, 6000), prompt: text(body.prompt, 1000), options, scenes, wanted, style: body.style, force: body.force === true,
        look: { text: text(body.look?.text, 200), en: text(body.look?.en, 400) } }, report);
      if (images) {
        const files = await Promise.all(images.map(async bytes => (await media.image(bytes, { side: 640 })).bytes));
        const question = { prompt: text(body.prompt, 1000), options: wanted.map(i => options[i]) };
        if (!await ai.reviewPictures({ passage: text(body.passage, 6000), assessment, question, sample: made.who ? like : null, images: files })) repo.fail('圖片未能清楚表達選項，請修改描述再試。');
        for (const [n, bytes] of files.entries()) made.items[n].image = await repo.putMedia(owner, 'image/jpeg', bytes);
      }
      return made;
    };
  }
  if (kind === 'illustrate') {
    const questions = (Array.isArray(body.questions) ? body.questions : []).slice(0, core.MAX_QUESTIONS).map(item => ({ id: text(item?.id, 40), prompt: text(item?.prompt, 600), script: text(item?.script, 1500),
      options: (Array.isArray(item?.options) ? item.options : []).slice(0, 6).map(option => text(option, 300)) })).filter(item => item.id && item.options.length > 1 && item.options.every(Boolean));
    const passage = text(body.passage, 6000), cover = Boolean(passage && body.cover);
    if (!cover && !questions.length) repo.fail('沒有地方需要配圖。');
    return illustrate.bind(null, { passage, assessment, existingCover: text(body.existingCover, 100), title: text(body.title, 120), cover, questions, style: body.style, look: { text: text(body.look?.text, 200), en: text(body.look?.en, 400), like: typeof body.look?.like === 'string' ? body.look.like : '' } });
  }
  if (kind === 'distractors') {
    const question = core.clean({ id: 'fill', type: 'fill', prompt: body.question?.prompt, text: body.question?.text });
    if (!core.blanksOf(question).length) repo.fail('請先輸入句子，並用 [ ] 括着答案。');
    return ai.distractors.bind(null, { ...common, passage: text(body.passage, 6000), question, avoid: (Array.isArray(body.avoid) ? body.avoid : []).map(item => text(item, 60)).filter(Boolean).slice(0, 20) });
  }
  return repo.fail('不支援這個 AI 功能。');
}
function startJob(owner, line, busy, work) {
  for (const [id, job] of jobs) if (Date.now() - job.at > JOB_LIFE) jobs.delete(id);
  if ([...jobs.values()].some(job => job.line === line && !job.done)) repo.fail(busy, 429, 'AI_RUNNING');
  const id = randomUUID();
  const job = { owner, line, at: Date.now(), done: false };
  jobs.set(id, job);
  work(job).then(result => { job.result = result; }, error => {
    if (!error.expected) console.error('[online-homework] job failed:', error.message);
    job.error = { message: error.expected ? error.message : '未能完成，請再試。', code: error.code || 'AI_FAILED' };
    if (error.incomplete) job.error.incomplete = error.incomplete;
  }).finally(() => { job.done = true; });
  return { job: id };
}
router.post('/ai/:kind', run(async req => {
  const mathBankMode = req.params.kind === 'questions' && req.body?.subject === 'math';
  if (!mathBankMode && !ai.configured()) repo.fail('AI 未設定。請管理員加入 Cloudflare 帳戶編號和 Workers AI 金鑰。', 503, 'AI_NOT_SET');
  const owner = me(req).id;
  const work = aiRequest(req.params.kind, req.body);
  return startJob(owner, `ai:${owner}`, '上一個 AI 要求仍在處理，請稍等。', job => {
    job.progress = { step: 'start', percent: 1 };
    // It never goes back, even when the AI has to begin again.
    return work((step, percent, details) => { job.progress = { ...details, step, percent: Math.max(job.progress.percent, Math.min(99, Math.round(percent))) }; }, owner);
  });
}));
router.get('/ai/:id', run(async req => {
  const job = jobs.get(req.params.id);
  if (!job || job.owner !== me(req).id) repo.fail('找不到這個 AI 要求，請重新生成。', 404, 'AI_LOST');
  return { done: job.done, progress: job.progress, ...(job.done ? { result: job.result, error: job.error } : {}) };
}));

const needSpeech = () => { if (!speech.configured()) repo.fail('朗讀錄音未設定。請管理員加入 Azure 語音金鑰。', 503, 'SPEECH_NOT_SET'); };
router.get('/speech/readings', run(async req => req.query.words ? { words: await speech.usual(req.query.words) } : { characters: await speech.readings(req.query.word) }));
router.post('/speech/sample', run(async req => { needSpeech(); return { sound: await speech.sample(req.body || {}) }; }));
// A teacher trying a homework hears how a word is scored. Nothing is kept.
router.post('/say', run(async req => {
  const question = core.clean({ type: 'word', word: req.body?.word, jyutping: req.body?.jyutping });
  if (core.problems(question).some(item => item.level === 'stop')) repo.fail('字詞或粵拼不正確。');
  return { saying: await pronounce.score(soundOf(req.body.data, 2_000_000), question) };
}));
router.post('/:id/speech', run(async req => {
  needSpeech();
  const homework = await repo.get(req.params.id);
  repo.requireOwner(homework, me(req).id);
  return startJob(me(req).id, `speech:${homework.id}`, '這份功課的朗讀錄音正在製作，請稍等。', job => speech.make(homework, speech.cleanSettings(req.body), (done, total) => { job.progress = { done, total }; }));
}));
router.put('/:id/speech', run(async req => {
  const { doubts } = (await repo.get(req.params.id)).speech || {};
  const homework = await repo.setSpeech(req.params.id, me(req).id, { ...speech.cleanSettings(req.body), ...(doubts ? { doubts } : {}) });
  return { speech: speech.cleanSettings(homework.speech), clips: await speech.current(homework), readings: speech.checked(homework) };
}));

router.get('/:id', run(async req => {
  const homework = await repo.get(req.params.id);
  // Another teacher's draft is private until it is given out.
  if (homework.ownerId !== me(req).id && homework.status === 'draft') repo.fail('找不到這份功課。', 404);
  return { homework: { ...homework, speech: speech.cleanSettings(homework.speech) }, audienceText: homework.status === 'draft' ? '' : repo.describeRules(homework.audience), clips: await speech.current(homework), readings: speech.checked(homework), mine: homework.ownerId === me(req).id };
}));
router.put('/:id', run(async req => { const homework = await repo.saveContent(req.params.id, me(req).id, req.body?.content, req.body?.revision); scheduleHomeworkPrep(homework, req.body?.prepareMathHints === true); return { homework, clips: await speech.current(homework), readings: speech.checked(homework) }; }));
router.delete('/:id', run(async req => { await repo.remove(req.params.id, me(req).id); return {}; }));
router.post('/:id/copy', run(async req => {
  const source = await repo.get(req.params.id);
  if (source.ownerId !== me(req).id && source.status === 'draft') repo.fail('找不到這份功課。', 404);
  return { homework: await repo.duplicate(req.params.id, me(req)) };
}));
router.post('/:id/publish', run(async req => { const homework = await repo.publish(req.params.id, me(req).id, req.body || {}); scheduleHomeworkPrep(homework, req.body?.prepareMathHints === true); return { homework }; }));
router.post('/:id/close', run(async req => ({ homework: await repo.close(req.params.id, me(req).id) })));
router.post('/:id/withdraw', run(async req => ({ homework: await repo.withdraw(req.params.id, me(req).id) })));
router.post('/:id/accept', run(async req => { await repo.acceptAnswer(req.params.id, me(req).id, req.body || {}); return repo.results(req.params.id); }));
router.get('/:id/results', run(async req => {
  const results = await repo.results(req.params.id);
  if (results.homework.ownerId !== me(req).id && results.homework.status === 'draft') repo.fail('找不到這份功課。', 404);
  return { ...results, mine: results.homework.ownerId === me(req).id };
}));
// What the AI would give one piece of work. Nothing is stored: the teacher takes it or not.
router.post('/:id/suggest/:studentId', run(async req => {
  if (!ai.configured()) repo.fail('AI 未設定。請管理員加入 Cloudflare 帳戶編號和 Workers AI 金鑰。', 503, 'AI_NOT_SET');
  const owner = me(req).id;
  const { homework, students } = await repo.results(req.params.id);
  repo.requireOwner(homework, owner);
  const question = homework.content.questions.find(item => item.id === req.body?.questionId), student = students.find(item => item.id === req.params.studentId);
  if (!['write', 'short', 'photo'].includes(question?.type) || student?.state !== 'submitted') repo.fail('找不到這份作品。', 404);
  const given = core.shortAnswer(student.answers[question.id]?.[0]);
  if (!given.text.trim() && !given.photos.length) repo.fail('這份作品沒有文字或相片。');
  if ([...jobs.values()].filter(job => job.owner === owner && job.line.startsWith('mark:') && !job.done).length >= 3) repo.fail('AI 正在看其他作品，請稍等。', 429, 'AI_RUNNING');
  const turn = [90, 180, 270].includes(req.body.turn) ? req.body.turn : undefined;
  return startJob(owner, `mark:${owner}:${question.id}:${student.id}`, '上一個 AI 要求仍在處理，請稍等。', async job => {
    const files = (await Promise.all(given.photos.map(repo.getMedia))).filter(file => file?.ownerId === student.id);
    const images = await Promise.all(files.map(async file => (await media.image(file.bytes, { side: 2100, turn, enlarge: true })).bytes));
    if (!images.length && !given.text.trim()) repo.fail('找不到這份作品的相片。', 404);
    return ai.suggestMark({ question, subject: homework.content.subject, grade: homework.content.grade, images, typed: given.text }, (step, percent) => { job.progress = { step, percent: Math.round(percent) }; });
  });
}));
router.put('/:id/marks/:studentId', run(async req => {
  const homework = await repo.get(req.params.id);
  if (homework.ownerId !== me(req).id) repo.fail('只有出題老師可以修改這份功課。', 403);
  return repo.setTeacherMarks(req.params.id, req.params.studentId, req.body?.marks, req.body?.notes);
}));

router.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (!error.expected && !(error.status >= 400 && error.status < 500)) return next(error);
  return res.status(error.status || 500).json({ success: false, message: error.message, code: error.code, question: error.question });
});

module.exports = router;
