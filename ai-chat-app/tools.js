'use strict';

// What the AI assistant can look up. Every tool only reads, and shows a teacher no more
// than the module it belongs to does. Sums, averages and places are worked out here,
// never by the AI. Pupils appear as codes: see privacy.js.
const moduleAccess = require('../shared/module-access');
const { TAG_INFO } = require('../math-app/engine/questionGenerator');
const { scopeForStudent } = require('../math-app/engine/studentScope');
const academicYears = require('../math-app/repositories/academic-years.repo');
const multiplication = require('../multiplication-app/repositories/multiplication.repo');
const homework = require('../homework-app/repositories/homework.repo');
const { subjectById, isIsoDate, todayHongKong } = require('../homework-app/lib/domain');
const online = require('../online-homework-app/repository');
const science = require('../science-lab-app/server/repository.cjs');
const data = require('./school-data');

const EXPERIMENTS = { 'density-column': '密度彩虹塔', 'water-filter': '清澈不等於安全', 'electric-crane': '電磁起重機', 'light-reflection': '光的反射', 'heat-conduction': '熱傳導比賽',
  'force-coaster': '斜台與摩擦挑戰', 'air-expansion': '空氣的脹與縮', 'respiratory-system': '呼吸系統', 'material-changes': '可逆及不可逆變化' };
const ONLINE_SUBJECTS = { chinese: '中文', english: '英文', math: '數學', science: '科學', humanities: '人文', 'general-studies': '常識', putonghua: '普通話', computer: '電腦', 'visual-arts': '視藝', music: '音樂', pe: '體育' };
const percent = (part, whole) => whole ? Math.round(part / whole * 1000) / 10 : null;
const one = value => value == null ? null : Math.round(value * 10) / 10;
const sum = (list, read) => list.reduce((total, item) => total + read(item), 0);
const grouped = (list, read) => list.reduce((map, item) => { const key = read(item); if (map.has(key)) map.get(key).push(item); else map.set(key, [item]); return map; }, new Map());
const daysAgo = n => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() - n * 86400000));
const problem = message => { throw Object.assign(new Error(message), { expected: true }); };
const table = (columns, rows, most = 60) => ({ columns, rows: rows.slice(0, most), ...(rows.length > most ? { rows_not_shown: rows.length - most } : {}) });

// ---------------------------------------------------------------- who is meant
const gradeOf = value => { const found = /^\s*(?:P|小)?\s*([1-6一二三四五六])\s*[A-Z]?\s*(?:年級|班)?\s*$/i.exec(String(value ?? '')); return found ? `P${'一二三四五六'.indexOf(found[1]) + 1 || found[1]}` : ''; };
const groupOf = value => /^\s*([AB])/i.exec(String(value ?? ''))?.[1].toUpperCase() || '';
function classArg(ctx, args) {
  if (args.class === undefined || args.class === null || args.class === '' || /^(?:all|全校)$/i.test(args.class)) return '';
  const grade = gradeOf(args.class) || problem('class 必須是 P1 至 P6。');
  ctx.who = grade;
  return grade;
}
const inGroup = (pupil, field, group) => !group || groupOf(pupil[field]) === group;

/** The pupil a tool is asked about, or null when it is asked about a class. */
function pupilArg(ctx, args) {
  if (!args.pupil) return null;
  const keys = ctx.veil.keys(args.pupil) || problem('沒有這個代號。先用 find_pupils 找出學生。');
  const person = ctx.people.get(keys[0]) || problem('這位學生已不在平台。');
  ctx.who = ctx.veil.show(args.pupil);
  return person;
}
const enrolled = (ctx, person) => ctx.pupils.find(pupil => pupil.key === person.key) || problem('這位學生不在今個學年的名單，只有以往的考評成績。');
const describe = (ctx, person) => ({ pupil: ctx.veil.code(person), class: person.className, class_no: person.classNo });

// ---------------------------------------------------------------- the tools
async function findPupils(ctx, args) {
  const grade = classArg(ctx, args), group = groupOf(args.group);
  const field = { 中文: 'chineseGroup', 英文: 'englishGroup', 數學: 'mathGroup' }[args.group_subject];
  if (group && !field) problem('按組別找學生時，要寫明 group_subject（中文、英文或數學）。');
  const wanted = String(args.name || '').trim().toLowerCase();
  const list = ctx.pupils.filter(pupil => (!grade || pupil.className === grade) && inGroup(pupil, field, group) && (!args.class_no || Number(pupil.classNo) === Number(args.class_no)) && (!wanted || pupil.name.toLowerCase().includes(wanted)));
  if (!grade && !group && !wanted && !args.class_no) return { pupils_by_class: Object.fromEntries(['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].map(name => [name, ctx.pupils.filter(pupil => pupil.className === name).length])) };
  return { count: list.length, ...table(['pupil', 'class', 'class_no', 'chinese_group', 'english_group', 'math_group'], list.map(pupil => [ctx.veil.code(pupil), pupil.className, pupil.classNo, groupOf(pupil.chineseGroup), groupOf(pupil.englishGroup), groupOf(pupil.mathGroup)])) };
}

async function examResults(ctx, args) {
  const person = pupilArg(ctx, args), grade = person ? '' : classArg(ctx, args);
  const subject = String(args.subject || '').trim(), year = String(args.year || '').replace(/^(\d{4})-(\d{2})$/, (_, from) => `${from}/${Number(from) + 1}`).trim();
  const wanted = item => !subject || item.name.includes(subject) || subject.includes(item.name);
  const value = score => score && typeof score === 'object' ? score.grade ?? score.numeric : score ?? null;
  const number = score => typeof score === 'number' ? score : typeof score?.numeric === 'number' ? score.numeric : null;
  const label = record => `${record.schoolYear} ${record.grade} ${record.termCode}`;
  const byTime = (a, b) => a.schoolYear.localeCompare(b.schoolYear) || a.termCode.localeCompare(b.termCode) || a.grade.localeCompare(b.grade);
  const placeOf = (record, name, score) => { const all = record.students.map(item => number(item.scores?.[name]?.total)).filter(item => item !== null); return `${all.filter(item => item > score).length + 1}/${all.length}`; };
  const note = 'T1A1 是該學年第一次考績，T1A2 第二次，T1A3 第三次。place 是全級名次／有成績的人數。分數不是百分率，要用 percent（得分率）才可與練習答對率或其他科目比較。';
  if (person) {
    const twins = [...ctx.people.values()].filter(other => other.key !== person.key && data.hanOf(other.name) && data.hanOf(other.name) === data.hanOf(person.name)).length > 0;
    const found = (await data.examsOf(person, twins)).filter(({ record }) => !year || record.schoolYear === year).sort((a, b) => byTime(a.record, b.record));
    const rows = found.flatMap(({ record, student }) => record.subjects.filter(wanted).map(item => {
      const score = student.scores?.[item.name]?.total, plain = number(score);
      return [record.schoolYear, record.termCode, record.grade, item.name, value(score), item.maxScore, item.isGrade ? null : percent(plain, item.maxScore), one(number(record.classAverage[item.name])), plain === null ? null : placeOf(record, item.name, plain)];
    }));
    // Newest first when there are too many to give.
    return { ...describe(ctx, person), ...(rows.length ? table(['year', 'term', 'grade', 'subject', 'score', 'full_marks', 'percent', 'grade_average', 'place'], rows.length > 80 ? rows.reverse() : rows, 80) : { result: '沒有找到這位學生的考評成績。' }), ...(twins ? { warning: '有另一位學生的中文姓名相同，請提醒老師核對。' } : {}), note };
  }
  const records = (await data.examRecords()).filter(record => (!grade || record.grade === grade) && (!year || record.schoolYear === year) && (!args.term || record.termCode === String(args.term).toUpperCase())).sort(byTime);
  if (!records.length) return { result: '沒有找到考評成績。' };
  const averages = list => table(['year', 'term', 'grade', 'subject', 'average', 'full_marks', 'average_percent'], list.flatMap(record => record.subjects.filter(wanted).map(item => { const mean = number(record.classAverage[item.name]); return [record.schoolYear, record.termCode, record.grade, item.name, one(mean), item.maxScore, item.isGrade ? null : percent(mean, item.maxScore)]; })).filter(row => row[4] !== null).reverse(), 80);
  const latest = records.at(-1);
  if (!grade) return { averages: averages(args.term || year ? records : records.filter(record => record.schoolYear === latest.schoolYear)), note };
  const subjects = latest.subjects.filter(wanted);
  const people = latest.students.map(student => ({ student, person: ctx.byName(student.name, latest) })).filter(row => row.person);
  const main = subjects.length === 1 ? subjects[0].name : '';
  if (main) people.sort((a, b) => (number(b.student.scores?.[main]?.total) ?? -1) - (number(a.student.scores?.[main]?.total) ?? -1));
  return { shown: label(latest), subjects: subjects.map(item => { const all = latest.students.map(student => number(student.scores?.[item.name]?.total)).filter(score => score !== null); return { subject: item.name, full_marks: item.maxScore, average: one(number(latest.classAverage[item.name])), highest: all.length ? Math.max(...all) : null, lowest: all.length ? Math.min(...all) : null, pupils_with_marks: all.length, below_half_marks: item.maxScore ? all.filter(score => score < item.maxScore / 2).length : null }; }),
    pupils: table(['pupil', 'class_no', ...subjects.map(item => item.name), ...(main ? ['percent', 'place'] : [])], people.map(({ student, person }) => [ctx.veil.code(person), student.classNo, ...subjects.map(item => value(student.scores?.[item.name]?.total)), ...(main ? [subjects[0].isGrade ? null : percent(number(student.scores?.[main]?.total), subjects[0].maxScore), number(student.scores?.[main]?.total) === null ? null : placeOf(latest, main, number(student.scores[main].total))] : [])])),
    earlier_averages: averages(records.slice(0, -1).filter(record => record.schoolYear === latest.schoolYear)), note };
}

// The topics a pupil can be given, as on the maths dashboard. Pupils of one class and
// maths group always share them.
async function mathTopics(pupils) {
  const byGroup = new Map();
  for (const pupil of pupils) { const key = `${pupil.className} ${pupil.mathGroup}`; if (!byGroup.has(key)) byGroup.set(key, scopeForStudent(pupil.id).then(scope => new Set(scope.tags))); }
  await Promise.all(byGroup.values());
  const topics = new Map();
  for (const pupil of pupils) topics.set(pupil.id, await byGroup.get(`${pupil.className} ${pupil.mathGroup}`));
  return topics;
}
const topicName = tag => TAG_INFO[tag]?.name || tag;
async function mathPractice(ctx, args) {
  const person = pupilArg(ctx, args), grade = person ? '' : classArg(ctx, args), group = groupOf(args.group);
  const pupils = person ? [enrolled(ctx, person)] : ctx.pupils.filter(pupil => /^P[1-6]$/.test(pupil.className) && (!grade || pupil.className === grade) && inGroup(pupil, 'mathGroup', group));
  if (!pupils.length) return { result: '沒有找到學生。' };
  const ids = pupils.map(pupil => pupil.id);
  const [topics, stats, months] = await Promise.all([mathTopics(pupils), data.mathStats(ids), data.mathMonths(ids, person ? daysAgo(200) : daysAgo(30))]);
  const mine = stats.filter(row => topics.get(row.id).has(row.tag));
  const total = list => ({ questions: sum(list, row => row.done), correct: sum(list, row => row.correct), percent: percent(sum(list, row => row.correct), sum(list, row => row.done)) });
  const byTopic = [...grouped(mine, row => row.tag)].map(([tag, list]) => ({ tag, ...total(list) }));
  const weakest = byTopic.sort((a, b) => a.percent - b.percent || b.questions - a.questions);
  const note = '這是平台數學練習的累積答對率，不是考試成績。題數少的課題不足以下結論。';
  if (person) {
    const practised = months.map(row => [row.month, row.done, percent(row.correct, row.done)]);
    return { ...describe(ctx, pupils[0]), math_group: groupOf(pupils[0].mathGroup), overall: total(mine), last_practice: months.at(-1)?.last || null, months: table(['month', 'questions', 'percent'], practised),
      topics_weakest_first: table(['topic', 'questions', 'percent'], weakest.map(row => [topicName(row.tag), row.questions, row.percent]), 45), note };
  }
  if (!grade) return { classes: table(['class', 'pupils', 'pupils_practised', 'questions', 'percent', 'questions_last_30_days'], ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].map(name => {
    const members = new Set(pupils.filter(pupil => pupil.className === name).map(pupil => pupil.id)), list = mine.filter(row => members.has(row.id)), all = total(list);
    return [name, members.size, new Set(list.map(row => row.id)).size, all.questions, all.percent, sum(months.filter(row => members.has(row.id)), row => row.done)]; })), note };
  return { class: grade, math_group: group || 'A 和 B', overall: total(mine), topics_weakest_first: table(['topic', 'questions', 'percent'], weakest.map(row => [topicName(row.tag), row.questions, row.percent]), 15),
    pupils: table(['pupil', 'class_no', 'math_group', 'questions', 'percent', 'questions_last_30_days', 'percent_last_30_days'], pupils.map(pupil => {
      const all = total(mine.filter(row => row.id === pupil.id)), recent = months.filter(row => row.id === pupil.id), done = sum(recent, row => row.done);
      return [ctx.veil.code(pupil), pupil.classNo, groupOf(pupil.mathGroup), all.questions, all.percent, done, percent(sum(recent, row => row.correct), done)]; })), note };
}
async function mathMistakes(ctx, args) {
  const pupil = enrolled(ctx, pupilArg(ctx, args) || problem('請寫明是哪一位學生。'));
  const wanted = String(args.topic || '').trim(), tags = Object.keys(TAG_INFO).filter(tag => !wanted || topicName(tag).includes(wanted) || TAG_INFO[tag].category === wanted);
  if (!tags.length) problem('沒有這個課題。topic 可以寫加法、減法、乘法、除法、混合、代數，或練習紀錄中的課題名稱。');
  const rows = await data.mathMistakes(pupil.id, tags, Math.min(30, Math.max(1, Number(args.limit) || 15)));
  return { ...describe(ctx, pupil), ...table(['date', 'topic', 'question', 'pupil_answer', 'correct_answer'], rows.map(row => [row.date, topicName(row.tag), row.question, row.given, row.correct])) };
}

async function multiplicationTables(ctx, args) {
  const person = pupilArg(ctx, args), grade = person ? enrolled(ctx, person).className : classArg(ctx, args) || problem('請寫明班別或學生。');
  const { students, tableNumbers } = await multiplication.listOverview('', grade);
  const shown = students.filter(row => person ? row.id === person.id : inGroup(row, 'mathGroup', groupOf(args.group)));
  return { ...table(['pupil', 'class_no', ...tableNumbers.map(n => `table_${n}`), 'total'], shown.map(row => [ctx.veil.code(ctx.people.get(row.id) || { key: row.id, name: row.name }), row.classNo, ...tableNumbers.map(n => row.counts[n]), row.totalScore])), note: '每格是背誦成功次數減失敗次數；0 可能是未曾背誦。' };
}

async function missingHomework(ctx, args) {
  const person = pupilArg(ctx, args), pupil = person && enrolled(ctx, person), grade = pupil?.className || classArg(ctx, args);
  const academicYear = await academicYears.getCurrentAcademicYear(), today = todayHongKong();
  for (const key of ['from', 'to']) if (args[key] && !isIsoDate(args[key])) problem('日期必須是 YYYY-MM-DD。');
  const from = args.from || `${academicYear.slice(0, 4)}-09-01`, to = args.to || today, subject = String(args.subject || '').trim();
  const records = (await homework.listRecords({ academicYear, className: grade, dateFrom: from, dateTo: to }, { report: true })).filter(record => !subject || (subjectById(record.subject)?.name || record.subject).includes(subject));
  const items = [];
  for (const record of records) for (const work of record.homeworks) for (const item of work.statuses) if (item.status === 'missing' && (!pupil || item.studentId === pupil.id)) items.push({ id: item.studentId, class: record.className, date: record.date, subject: subjectById(record.subject)?.name || record.subject, title: work.title, madeUp: item.madeUp });
  const count = list => [list.length, list.filter(item => item.madeUp).length, list.filter(item => !item.madeUp).length];
  const head = { from, to, records_in_period: records.length, total_missing: items.length, made_up: count(items)[1], still_missing: count(items)[2] };
  if (!records.length) return { ...head, result: '這段時間沒有欠交功課紀錄，不等於全部已交。' };
  const subjects = table(['subject', 'missing', 'made_up', 'still_missing'], [...grouped(items, item => item.subject)].map(([name, list]) => [name, ...count(list)]).sort((a, b) => b[1] - a[1]));
  if (pupil) return { ...describe(ctx, pupil), ...head, by_subject: subjects, items: table(['date', 'subject', 'homework', 'made_up'], items.map(item => [item.date, item.subject, item.title, item.madeUp]), 40) };
  const coded = id => { const known = ctx.pupils.find(row => row.id === id); return known ? ctx.veil.code(known) : null; };
  const byPupil = [...grouped(items, item => item.id)].filter(([id]) => coded(id)).sort((a, b) => b[1].length - a[1].length);
  return { ...(grade ? { class: grade } : { by_class: table(['class', 'missing', 'made_up', 'still_missing'], ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].map(name => [name, ...count(items.filter(item => item.class === name))])) }), ...head,
    number_of_pupils_with_any: byPupil.length, number_of_pupils_still_owing: byPupil.filter(([, list]) => list.some(item => !item.madeUp)).length, note: 'total_missing、made_up、still_missing 是功課份數，不是學生人數。', by_subject: subjects,
    pupils_most_first: table(['pupil', 'class', 'missing', 'made_up', 'still_missing'], byPupil.map(([id, list]) => [coded(id), list[0].class, ...count(list)]), grade ? 40 : 20),
    ...(items.length <= 60 ? { items: table(['date', 'pupil', 'subject', 'homework', 'made_up'], items.filter(item => coded(item.id)).map(item => [item.date, coded(item.id), item.subject, item.title, item.madeUp])) } : {}) };
}

async function onlineHomework(ctx, args) {
  const person = pupilArg(ctx, args);
  if (person) {
    const list = await online.listForStudent(enrolled(ctx, person).id);
    return { ...describe(ctx, person), ...table(['title', 'subject', 'due', 'state', 'percent', 'late'], list.map(row => [row.title, ONLINE_SUBJECTS[row.subject] || row.subject, row.dueDate, { submitted: '已交', working: '做緊', new: row.overdue ? '過期未交' : '未開始' }[row.state], row.percent, row.late]), 40) };
  }
  const lists = await Promise.all(['mine', 'all'].map(scope => online.listForTeacher(ctx.teacherId, scope)));
  const all = lists.flatMap((list, i) => list.map(row => ({ ...row, mine: !i }))).filter(row => row.status !== 'draft');
  if (!args.homework) {
    const grade = classArg(ctx, args);
    return table(['homework', 'title', 'subject', 'given_to', 'due', 'submitted', 'expected', 'set_by_this_teacher'], all.filter(row => !grade || row.audienceText.includes(grade) || row.grade === grade).map(row => [row.id.slice(0, 8), row.title, ONLINE_SUBJECTS[row.subject] || row.subject, row.audienceText, row.dueDate, row.submitted, row.expected, row.mine]), 30);
  }
  const chosen = all.find(row => row.id.startsWith(String(args.homework))) || all.find(row => row.title.includes(String(args.homework))) || problem('沒有這份功課。先不寫 homework，取得功課清單。');
  ctx.who = chosen.title;
  const { students, homework: work } = await online.results(chosen.id), marked = students.filter(row => typeof row.result?.percent === 'number');
  return { title: chosen.title, due: chosen.dueDate, submitted: students.filter(row => row.state === 'submitted').length, expected: students.length, average_percent: marked.length ? one(sum(marked, row => row.result.percent) / marked.length) : null,
    questions_hardest_first: table(['question', 'average_percent'], work.content.questions.map((question, i) => { const marks = marked.map(row => row.result.marks?.[question.id]).filter(mark => typeof mark === 'number'); return [`${i + 1}. ${String(question.prompt || '').slice(0, 60)}`, marks.length ? one(sum(marks, mark => mark) / marks.length * 100) : null]; }).filter(row => row[1] !== null).sort((a, b) => a[1] - b[1]), 12),
    pupils: table(['pupil', 'class', 'state', 'percent', 'late'], students.map(row => [ctx.veil.code(ctx.people.get(row.id) || { key: row.id, name: row.name }), row.className, { submitted: '已交', working: '做緊', new: '未開始' }[row.state], row.result?.percent ?? null, row.late])) };
}

async function scienceLab(ctx, args) {
  const person = pupilArg(ctx, args), grade = person ? enrolled(ctx, person).className : classArg(ctx, args) || problem('請寫明班別或學生。');
  const { students } = await science.classSummary(grade);
  if (person) {
    const { progress = [] } = students.find(row => row.id === person.id) || {};
    return { ...describe(ctx, person), experiments: science.EXPERIMENT_IDS.length, ...table(['experiment', 'completed', 'stars_of_3', 'steps'], progress.map(row => [EXPERIMENTS[row.experimentId] || row.experimentId, row.completed, row.bestScore, `${row.stepsDone}/${row.stepsTotal}`])) };
  }
  return { class: grade, experiments: science.EXPERIMENT_IDS.length, by_experiment: table(['experiment', 'pupils_completed'], science.EXPERIMENT_IDS.map(id => [EXPERIMENTS[id] || id, students.filter(row => row.progress.some(item => item.experimentId === id && item.completed)).length])),
    pupils: table(['pupil', 'class_no', 'completed', 'started'], students.map(row => [ctx.veil.code(ctx.people.get(row.id) || { key: row.id, name: row.name }), row.classNo, row.progress.filter(item => item.completed).length, row.progress.length])) };
}

async function wordPractice(ctx, args) {
  const english = /英|english/i.test(args.subject || '');
  if (moduleAccess.isHidden(english ? 'english' : 'chinese')) problem('管理員已關閉這個模組。');
  const person = pupilArg(ctx, args), rows = await data.wordWork(english ? 'eng' : 'ncs', ctx.teacherId);
  const note = '只包括這位老師自己派發的練習。score 是答對的字詞數目。';
  if (person) return { ...describe(ctx, person), ...table(['title', 'date', 'state', 'score', 'words'], rows.filter(row => row.studentId === person.id).map(row => [row.title, row.date, row.status === 'completed' ? '完成' : '未完成', row.score, row.words]), 30), note };
  const grade = classArg(ctx, args);
  return { assignments: [...grouped(rows.filter(row => !grade || row.className === grade), row => row.id).values()].slice(0, 8).map(list => ({ title: list[0].title, class: list[0].className, group: groupOf(list[0].group), date: list[0].date, words: list[0].words,
    ...table(['pupil', 'state', 'score'], list.filter(row => ctx.people.has(row.studentId)).map(row => [ctx.veil.code(ctx.people.get(row.studentId)), row.status === 'completed' ? '完成' : '未完成', row.score])) })), note };
}

// ---------------------------------------------------------------- how the AI is told of them
const PUPIL = { pupil: { type: 'string', description: '學生代號，例如 X001' } };
const CLASS = { class: { type: 'string', enum: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'], description: '查全班時使用' } };
const GROUP = { group: { type: 'string', enum: ['A', 'B'], description: '數學組別。只有老師指明 A 組或 B 組，或問自己任教的學生時才填；問全班時不要填' } };
const TOOLS = [
  { name: 'find_pupils', run: findPupils, about: '找今個學年的學生：按姓名的一部分、班別、班號或中英數分組。不寫任何條件時給出各班人數。',
    input: { name: { type: 'string' }, ...CLASS, class_no: { type: 'integer' }, group_subject: { type: 'string', enum: ['中文', '英文', '數學'] }, group: { type: 'string', enum: ['A', 'B'] } } },
  { name: 'exam_results', module: 'report', run: examResults, about: '學校考績（考試、測驗）的正式分數、全級平均和名次。查一位學生的歷次成績，或一級某次考績的全部成績。不寫 pupil 和 class 時給出各級平均。',
    input: { ...PUPIL, ...CLASS, subject: { type: 'string', description: '例如 中文、英文、數學、常識、小學科學、小學人文；不寫即全部' }, year: { type: 'string', description: '學年，例如 2026/2027；不寫時，全班只給最近一次' }, term: { type: 'string', enum: ['T1A1', 'T1A2', 'T1A3'] } } },
  { name: 'math_practice', module: 'math', run: mathPractice, about: '平台數學練習的題數、答對率、每月情況和最弱課題。查一位學生或全班；兩樣都不寫即比較各班。', input: { ...PUPIL, ...CLASS, ...GROUP } },
  { name: 'math_mistakes', module: 'math', run: mathMistakes, about: '一位學生最近在數學練習答錯的題目、他的答案和正確答案，用來分析錯誤原因。', input: { ...PUPIL, topic: { type: 'string', description: '課題，例如 除法' }, limit: { type: 'integer' } }, required: ['pupil'] },
  { name: 'multiplication_tables', module: 'multiplication-checklist', run: multiplicationTables, about: '乘數表（2 至 9）背誦紀錄，查一位學生或全班。', input: { ...PUPIL, ...CLASS, ...GROUP } },
  { name: 'missing_homework', module: 'homework', run: missingHomework, about: '欠交功課紀錄：次數、已補交、未補交、科目和日期。查一位學生、一班，或不寫即全校。', input: { ...PUPIL, ...CLASS, subject: { type: 'string', description: '科目，例如 數學' }, from: { type: 'string', description: 'YYYY-MM-DD，不寫即學年開始' }, to: { type: 'string', description: 'YYYY-MM-DD，不寫即今天' } } },
  { name: 'online_homework', module: 'online-homework', run: onlineHomework, about: '網上功課：不寫 homework 時列出已派發的功課；寫 homework 時給出該份功課誰已交、分數和最難的題目；寫 pupil 時給出該學生的功課。', input: { ...PUPIL, ...CLASS, homework: { type: 'string', description: '清單中的 homework 編號' } } },
  { name: 'science_lab', module: 'science-lab', run: scienceLab, about: '科學實驗室的實驗完成情況，查一位學生或全班。', input: { ...PUPIL, ...CLASS } },
  { name: 'word_practice', module: ['chinese', 'english'], database: true, run: wordPractice, about: '中文識字或英文字詞練習的完成情況和分數，只限這位老師自己派發的。', input: { subject: { type: 'string', enum: ['中文', '英文'] }, ...PUPIL, ...CLASS }, required: ['subject'] },
];
const byName = new Map(TOOLS.map(tool => [tool.name, tool]));
// A module an administrator has closed is closed to the assistant as well.
const open = tool => (!tool.database || data.postgres()) && (!tool.module || [tool.module].flat().some(id => !moduleAccess.isHidden(id)));
const list = () => TOOLS.filter(open).map(({ name, about, input, required = [] }) => ({ type: 'function', function: { name, description: about, parameters: { type: 'object', properties: input, required } } }));

/** Everything the tools need to know about who is asking and who can be asked about. */
async function context(teacherId, veil, people) {
  const [pupils, year] = await Promise.all([data.pupils(), academicYears.getCurrentAcademicYear()]);
  const named = grouped(people, person => data.hanOf(person.name) || person.name);
  // The results give only a Chinese name. When two pupils share it, the class each was in decides.
  const byName = (name, record) => {
    const same = named.get(data.hanOf(name) || name) || [], now = Number(record.grade.slice(1)) + Number(year.slice(0, 4)) - Number(record.schoolYear.slice(0, 4));
    return (same.length > 1 && same.find(person => person.className === `P${now}`)) || same[0] || null;
  };
  return { teacherId, veil, people: new Map(people.map(person => [person.key, person])), pupils, byName };
}
/** One look-up: { text for the AI, who it was about (for the teacher), bad: it gave nothing, broken: the platform could not read it }. Never throws. */
async function run(shared, name, raw) {
  const ctx = { ...shared, who: '' }, tool = byName.get(name);
  let result, bad = false, broken = false, groupUsed = '';
  try {
    if (!tool || !open(tool)) problem('沒有這個工具，或管理員已關閉這個模組。');
    let args;
    try { args = JSON.parse(raw || '{}'); } catch { problem('參數格式不正確。'); }
    args = args && typeof args === 'object' ? args : {};
    // Knowing which group a teacher takes, the AI was seen to narrow 「P3」 to it.
    if (ctx.whole) delete args.group;
    groupUsed = args.group;
    const same = (args.pupil && ctx.veil.keys(args.pupil)) || [];
    if (same.length < 2) result = await tool.run(ctx, args);
    else {
      // Two pupils go by what the teacher typed: give both, told apart by class.
      const people = same.map(key => ctx.people.get(key)).filter(Boolean).slice(0, 4), matches = [];
      for (const person of people) matches.push(await tool.run({ ...ctx }, { ...args, pupil: ctx.veil.code(person) }).catch(error => { if (!error.expected) throw error; return { pupil: ctx.veil.code(person), class: person.className, error: error.message }; }));
      result = { warning: `有 ${people.length} 位學生的名字相同。老師說明了班別就只用該班的一位；否則 matches 內每一位都要列出，並說明各人的班別。`, matches };
      ctx.who = ctx.veil.show(args.pupil);
    }
  } catch (error) {
    bad = true;
    broken = !error.expected;
    if (!error.expected) console.error('[ai-chat] look-up failed', { tool: name, code: error.code || null, message: error.message });
    result = { error: error.expected ? error.message : '暫時未能讀取這項資料。請告訴老師未能查到，不要估計。' };
  }
  if (!bad && /^P[1-6]$/.test(ctx.who) && groupOf(groupUsed)) ctx.who += ` ${groupOf(groupUsed)}組`;
  // Names inside titles or questions become codes as well.
  return { text: ctx.veil.hide(JSON.stringify(result), { sure: true }), who: ctx.who, bad, broken };
}
/** What this teacher teaches, for 「我教的班」. */
async function teaches(teacherId) {
  const rows = await homework.listSubjectTeachers({ teacherId, academicYear: await academicYears.getCurrentAcademicYear() });
  return rows.map(row => `${row.className} ${subjectById(row.subject)?.name || row.subject}`);
}

module.exports = { list, run, context, teaches, names: TOOLS.map(tool => tool.name), EXPERIMENTS };
