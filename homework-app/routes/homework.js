'use strict';

const express = require('express');
const router = express.Router();
const multer = require('multer');
const repo = require('../repositories/homework.repo');
const termRepo = require('../repositories/terms.repo');
const rewards = require('../repositories/streak-rewards.repo');
const { TERMS, MAX_BASE_COINS, publicSettings, validateSettings } = require('../lib/terms');
const { measurePhase } = require('../../shared/request-metrics');
const { buildClassAnalysis } = require('../lib/class-analysis');
const { buildExport, reportPeriod, GRADES } = require('../lib/excel-export');
const weeklyReports = require('../lib/weekly-reports');
const academicYearsRepo = require('../../math-app/repositories/academic-years.repo');
const { requireAuth, requireTeacher, requireAdminUnlocked } = require('../../math-app/middleware/auth');
const {
  SUBJECTS, STUDENT_STATUSES, TEACHER_STATUSES, subjectById, subjectsForGrade,
  isAcademicYear, isIsoDate, todayHongKong,
} = require('../lib/domain');

router.use(requireAuth);

const fail = (res, status, message, code = `HOMEWORK_${status}`) => {
  res.locals.homeworkFailure = code;
  return res.status(status).json({ success: false, message, code });
};
const conflict = (res, record) => {
  res.locals.homeworkFailure = 'HOMEWORK_CHANGED';
  return res.status(409).json({ success: false, code: 'HOMEWORK_CHANGED', message: '功課記錄已被更新，請核對最新記錄後再儲存。', record });
};
const text = (value, max = 100) => String(value || '').trim().slice(0, max);

async function settlePastRecord(academicYear, date) {
  if (date < todayHongKong()) await rewards.reconcile(academicYear);
}

function pdfHex(value) {
  const bytes = [0xfe, 0xff];
  for (const character of String(value || '')) {
    const code = character.codePointAt(0);
    if (code <= 0xffff) bytes.push(code >> 8, code & 255);
    else {
      const adjusted = code - 0x10000;
      const high = 0xd800 + (adjusted >> 10);
      const low = 0xdc00 + (adjusted & 1023);
      bytes.push(high >> 8, high & 255, low >> 8, low & 255);
    }
  }
  return Buffer.from(bytes).toString('hex').toUpperCase();
}

function buildPdf(lines) {
  const pageLines = [];
  for (let index = 0; index < lines.length; index += 35) pageLines.push(lines.slice(index, index + 35));
  if (!pageLines.length) pageLines.push(['沒有記錄']);
  const objects = new Map();
  const pageIds = pageLines.map((_, index) => 4 + index * 2);
  objects.set(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objects.set(2, `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
  objects.set(3, '<< /Type /Font /Subtype /Type0 /BaseFont /MSung-Light /Encoding /UniCNS-UCS2-H /DescendantFonts [999 0 R] >>');
  pageLines.forEach((page, index) => {
    const pageId = pageIds[index];
    const streamId = pageId + 1;
    const commands = ['BT', '/F1 11 Tf', '48 800 Td'];
    for (const line of page) commands.push(`<${pdfHex(line)}> Tj`, '0 -20 Td');
    commands.push('ET');
    const stream = commands.join('\n');
    objects.set(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`);
    objects.set(streamId, `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`);
  });
  objects.set(999, '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /MSung-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (CNS1) /Supplement 7 >> >>');
  const maxId = 999;
  const chunks = ['%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'];
  const offsets = Array(maxId + 1).fill(0);
  for (const [id, body] of [...objects.entries()].sort((a, b) => a[0] - b[0])) {
    offsets[id] = Buffer.byteLength(chunks.join(''), 'binary');
    chunks.push(`${id} 0 obj\n${body}\nendobj\n`);
  }
  const xref = Buffer.byteLength(chunks.join(''), 'binary');
  chunks.push(`xref\n0 ${maxId + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= maxId; id++) chunks.push(`${String(offsets[id]).padStart(10, '0')} 00000 ${offsets[id] ? 'n' : 'f'} \n`);
  chunks.push(`trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return Buffer.from(chunks.join(''), 'binary');
}

async function isMonitor(studentId, academicYear, className, subject) {
  const rows = await repo.listMonitors({ studentId, academicYear, className, subject });
  return rows.length > 0;
}

async function requireAssignment(req, res) {
  const { academicYear, className, subject } = req.query;
  if (!isAcademicYear(academicYear) || !/^P[1-6]$/.test(className || '') || !subjectById(subject)) {
    fail(res, 400, '學年、班別或科目不正確');
    return null;
  }
  if (!subjectsForGrade(className).some(item => item.id === subject)) {
    fail(res, 400, '該年級沒有此科目');
    return null;
  }
  if (req.session.role !== 'teacher' && !(await isMonitor(req.session.studentId, academicYear, className, subject))) {
    fail(res, 403, '你未獲委任為此科科長');
    return null;
  }
  return { academicYear, className, subject };
}

router.get('/meta', async (req, res, next) => {
  try {
    const [currentAcademicYear, academicYears, termSettings] = await Promise.all([
      academicYearsRepo.getCurrentAcademicYear(),
      academicYearsRepo.listAcademicYears(),
      req.session.role === 'teacher' ? termRepo.listPublicSettings() : {},
    ]);
    const assignments = req.session.role === 'teacher' ? [] : await repo.listMonitors({
      studentId: req.session.studentId,
      academicYear: currentAcademicYear,
    });
    const teacherAssignments = req.session.role === 'teacher'
      ? await repo.listSubjectTeachers({ teacherId: req.session.studentId, academicYear: currentAcademicYear })
      : [];
    res.set('Cache-Control', 'no-store').json({
      success: true,
      role: req.session.role,
      canAccess: req.session.role === 'teacher' || assignments.length > 0,
      subjects: SUBJECTS,
      academicYears,
      currentAcademicYear,
      assignments,
      teacherAssignments,
      termSettings,
    });
  } catch (error) { next(error); }
});

router.get('/term-settings', requireTeacher, requireAdminUnlocked, async (req, res, next) => {
  try {
    const academicYear = await academicYearsRepo.getCurrentAcademicYear();
    const settings = await termRepo.getSettings(academicYear);
    res.set('Cache-Control', 'no-store').json({
      success: true, academicYear, ...publicSettings(settings),
      baseCoins: settings?.baseCoins ?? 10, maxBaseCoins: MAX_BASE_COINS,
    });
  } catch (error) { next(error); }
});

router.put('/term-settings', requireTeacher, requireAdminUnlocked, async (req, res, next) => {
  try {
    const academicYear = await academicYearsRepo.getCurrentAcademicYear();
    if (req.body?.academicYear !== academicYear) return fail(res, 409, '目前學年已變更，請重新載入設定。');
    let settings;
    try { settings = validateSettings(req.body, academicYear); }
    catch (error) { return fail(res, 400, error.message); }
    await termRepo.saveSettings(academicYear, settings);
    res.json({ success: true, academicYear, ...settings, maxBaseCoins: MAX_BASE_COINS });
  } catch (error) { next(error); }
});

function validateTeacherAssignmentScope(academicYear, className) {
  if (!isAcademicYear(academicYear) || !/^P[1-6]$/.test(className || '')) return '學年或班別不正確';
  return '';
}

router.get('/subject-teachers', requireTeacher, requireAdminUnlocked, async (req, res, next) => {
  try {
    const academicYear = text(req.query.academicYear, 10) || await academicYearsRepo.getCurrentAcademicYear();
    const className = text(req.query.className, 10) || 'P1';
    const scopeError = validateTeacherAssignmentScope(academicYear, className);
    if (scopeError) return fail(res, 400, scopeError);
    const [teachers, assignments] = await Promise.all([
      repo.listTeachers(),
      repo.listSubjectTeachers({ academicYear, className }),
    ]);
    res.json({
      success: true,
      academicYear,
      className,
      subjects: subjectsForGrade(className),
      teachers,
      assignments,
    });
  } catch (error) { next(error); }
});

router.patch('/subject-teachers', requireTeacher, requireAdminUnlocked, async (req, res, next) => {
  try {
    const academicYear = text(req.body.academicYear, 10);
    const className = text(req.body.className, 10);
    const subject = text(req.body.subject, 40);
    const teacherId = text(req.body.teacherId, 20);
    const scopeError = validateTeacherAssignmentScope(academicYear, className);
    if (scopeError) return fail(res, 400, scopeError);
    if (!subject || !subjectsForGrade(className).some(item => item.id === subject)) {
      return fail(res, 400, '科任老師設定資料不正確');
    }

    if (teacherId) {
      const teachers = await repo.listTeachers();
      if (!teachers.some(teacher => teacher.id === teacherId)) {
        return fail(res, 400, '任教老師必須是現有教師帳戶');
      }
    }

    const saved = await repo.replaceSubjectTeacher({
      academicYear, className, subject, teacherId, updatedBy: req.session.studentId,
    });
    res.json({ success: true, message: '科任老師設定已儲存', assignments: saved });
  } catch (error) { next(error); }
});

router.put('/subject-teachers', requireTeacher, requireAdminUnlocked, async (req, res, next) => {
  try {
    const academicYear = text(req.body.academicYear, 10);
    const className = text(req.body.className, 10);
    const scopeError = validateTeacherAssignmentScope(academicYear, className);
    if (scopeError) return fail(res, 400, scopeError);

    const rows = Array.isArray(req.body.assignments) ? req.body.assignments : [];
    const assignments = [];
    const seenSubjects = new Set();
    for (const row of rows) {
      const subject = text(row?.subject, 40);
      const teacherId = text(row?.teacherId, 20);
      if (!subject && !teacherId) continue;
      if (!subject || seenSubjects.has(subject)) return fail(res, 400, '科任老師設定資料不正確');
      if (!subjectsForGrade(className).some(item => item.id === subject)) return fail(res, 400, '該年級沒有此科目');
      seenSubjects.add(subject);
      if (!teacherId) continue;
      assignments.push({ subject, teacherId });
    }

    const teachers = await repo.listTeachers();
    const teacherIds = new Set(teachers.map(teacher => teacher.id));
    if (assignments.some(assignment => !teacherIds.has(assignment.teacherId))) {
      return fail(res, 400, '任教老師必須是現有教師帳戶');
    }
    const saved = await repo.replaceSubjectTeachers({
      academicYear, className, assignments, updatedBy: req.session.studentId,
    });
    res.json({ success: true, message: '科任老師設定已儲存', assignments: saved });
  } catch (error) { next(error); }
});

router.get('/teacher-classes', requireTeacher, async (req, res, next) => {
  try {
    const academicYear = text(req.query.academicYear, 10) || await academicYearsRepo.getCurrentAcademicYear();
    if (!isAcademicYear(academicYear)) return fail(res, 400, '學年不正確');
    if (req.query.term !== undefined && !TERMS.includes(req.query.term)) return fail(res, 400, '學段不正確');
    const settings = await termRepo.getSettings(academicYear);
    const term = req.query.term || publicSettings(settings).activeTerm;
    const period = settings?.terms?.[term];
    const assignments = await repo.listSubjectTeachers({ teacherId: req.session.studentId, academicYear });
    const hasRecords = period || (!settings && term === 'T1');
    const groups = await Promise.all(assignments.map(async assignment => {
      const [students, records] = await Promise.all([
        repo.listClassStudents(academicYear, assignment.className),
        hasRecords ? repo.listRecords({ academicYear, className: assignment.className, subject: assignment.subject, ...period }) : [],
      ]);
      const studentMap = new Map(students.map(student => [student.id, student]));
      const rows = [];
      for (const record of records) for (const homework of record.homeworks || []) {
        for (const item of homework.statuses || []) {
          if (item.status !== 'missing') continue;
          const student = studentMap.get(item.studentId);
          rows.push({
            date: record.date,
            className: assignment.className,
            subject: assignment.subject,
            subjectName: subjectById(assignment.subject)?.name || assignment.subject,
            homeworkId: homework.id,
            homework: homework.title,
            studentId: item.studentId,
            studentName: student?.name || item.studentId,
            classNo: student?.classNo ?? null,
            madeUp: Boolean(item.madeUp),
          });
        }
      }
      return {
        ...assignment,
        subjectName: subjectById(assignment.subject)?.name || assignment.subject,
        rows,
        missingCount: rows.length,
      };
    }));
    res.json({
      success: true,
      academicYear,
      term,
      assignments: groups,
      totalMissing: groups.reduce((total, group) => total + group.missingCount, 0),
    });
  } catch (error) { next(error); }
});

router.put('/teacher-classes/made-up', requireTeacher, async (req, res, next) => {
  try {
    const academicYear = text(req.body.academicYear, 10);
    const updates = Array.isArray(req.body.updates) ? req.body.updates : [];
    if (!isAcademicYear(academicYear) || !updates.length || updates.length > 1000) return fail(res, 400, '更新資料不正確');

    const grouped = new Map();
    for (const update of updates) {
      const className = text(update?.className, 10);
      const subject = text(update?.subject, 40);
      const date = text(update?.date, 10);
      const studentId = text(update?.studentId, 20);
      const homeworkId = text(update?.homeworkId, 50);
      if (!/^P[1-6]$/.test(className) || !subjectById(subject) || !subjectsForGrade(className).some(item => item.id === subject)
        || !isIsoDate(date) || !studentId || !homeworkId) return fail(res, 400, '更新資料不正確');
      const key = `${className}|${subject}|${date}`;
      if (!grouped.has(key)) grouped.set(key, { className, subject, date, items: [] });
      grouped.get(key).items.push({ studentId, homeworkId, madeUp: Boolean(update.madeUp) });
    }

    let changed = 0;
    for (const { className, subject, date, items } of grouped.values()) {
      const assigned = await repo.listSubjectTeachers({
        academicYear, className, subject, teacherId: req.session.studentId,
      });
      if (!assigned.length) return fail(res, 403, '你未獲委任教授此班別及科目');
      const record = await repo.findRecord({ academicYear, className, subject, date });
      if (!record) continue;
      let modified = false;
      for (const { studentId, homeworkId, madeUp } of items) {
        const homework = record.homeworks.find(item => item.id === homeworkId);
        const row = homework?.statuses.find(item => item.studentId === studentId);
        if (row && row.status === 'missing' && row.madeUp !== madeUp) {
          row.madeUp = madeUp;
          modified = true;
          changed++;
        }
      }
      if (modified) await repo.updateRecord({ academicYear, className, subject, date, homeworks: record.homeworks, updatedBy: req.session.studentId });
    }
    res.json({ success: true, message: `已更新 ${changed} 項狀態` });
  } catch (error) { next(error); }
});

router.get('/students', requireTeacher, async (req, res, next) => {
  try {
    const { academicYear, className, subject } = req.query;
    if (!isAcademicYear(academicYear) || !/^P[1-6]$/.test(className || '') || !subjectById(subject)) return fail(res, 400, '學年、班別或科目不正確');
    if (!subjectsForGrade(className).some(item => item.id === subject)) return fail(res, 400, '該年級沒有此科目');
    res.json({ success: true, students: await repo.listStudents(academicYear, className, subject) });
  } catch (error) { next(error); }
});

router.get('/monitors', requireTeacher, async (req, res, next) => {
  try { res.json({ success: true, monitors: await repo.listMonitors(req.query) }); }
  catch (error) { next(error); }
});

router.put('/monitors', requireTeacher, async (req, res, next) => {
  try {
    const academicYear = text(req.body.academicYear, 10);
    const className = text(req.body.className, 10);
    const subject = text(req.body.subject, 40);
    const studentIds = [...new Set((Array.isArray(req.body.studentIds) ? req.body.studentIds : []).map(id => text(id, 20)).filter(Boolean))];
    if (!isAcademicYear(academicYear) || !/^P[1-6]$/.test(className) || !subjectById(subject)) return fail(res, 400, '學年、班別或科目不正確');
    if (!subjectsForGrade(className).some(item => item.id === subject)) return fail(res, 400, '該年級沒有此科目');
    const eligible = await repo.listStudents(academicYear, className, subject);
    const allowed = new Set(eligible.map(student => student.id));
    if (studentIds.some(id => !allowed.has(id))) return fail(res, 400, '科長必須來自所選班別及科目組別');
    const monitors = await repo.replaceMonitors({ academicYear, className, subject, studentIds, createdBy: req.session.studentId });
    res.json({ success: true, message: '科長設定已儲存', monitors });
  } catch (error) { next(error); }
});

router.get('/assignments', async (req, res, next) => {
  try {
    if (req.session.role === 'teacher') return res.json({ success: true, assignments: [] });
    const academicYear = await academicYearsRepo.getCurrentAcademicYear();
    res.json({ success: true, assignments: await repo.listMonitors({ studentId: req.session.studentId, academicYear }) });
  } catch (error) { next(error); }
});

router.get('/roster', async (req, res, next) => {
  try {
    const assignment = await requireAssignment(req, res);
    if (!assignment) return;
    res.json({ success: true, students: await repo.listStudents(assignment.academicYear, assignment.className, assignment.subject) });
  } catch (error) { next(error); }
});

router.get('/records', async (req, res, next) => {
  try {
    const assignment = await requireAssignment(req, res);
    if (!assignment) return;
    const date = req.query.date;
    if (date && !isIsoDate(date)) return fail(res, 400, '日期不正確');
    if (date) return res.json({ success: true, record: await repo.findRecord({ ...assignment, date }) });
    if (req.session.role !== 'teacher') return fail(res, 400, '學生查閱記錄時必須指定日期');
    res.json({ success: true, records: await repo.listRecords({ ...assignment, dateFrom: req.query.dateFrom, dateTo: req.query.dateTo }) });
  } catch (error) { next(error); }
});

router.get('/records-pdf', requireTeacher, async (req, res, next) => {
  try {
    const assignment = await requireAssignment(req, res);
    if (!assignment) return;
    const date = text(req.query.date, 10);
    if (!isIsoDate(date)) return fail(res, 400, '日期不正確');
    const [record, roster] = await Promise.all([repo.findRecord({ ...assignment, date }), repo.listStudents(assignment.academicYear, assignment.className, assignment.subject)]);
    if (!record) return fail(res, 404, '找不到記錄');
    const names = new Map(roster.map(student => [student.id, `${student.name} (${student.id})`]));
    const labels = { complete: '完成', missing: '欠交', absent: 'Absent' };
    const subject = subjectById(assignment.subject);
    const lines = ['杯澳公立學校　欠交功課記錄', `${assignment.academicYear}　${assignment.className}　${subject.name}　${date}`, ''];
    record.homeworks.forEach((homework, index) => {
      lines.push(`${index + 1}. ${homework.title}`);
      const exceptions = homework.statuses.filter(item => item.status && item.status !== 'complete');
      if (!exceptions.length) lines.push('　全班完成');
      else exceptions.forEach(item => lines.push(`　${names.get(item.studentId) || item.studentId}：${labels[item.status] || item.status}${item.madeUp ? '（已補做）' : ''}`));
      lines.push('');
    });
    const filename = `homework-${date}-${assignment.className}-${assignment.subject}.pdf`;
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store' });
    res.send(buildPdf(lines));
  } catch (error) { next(error); }
});

function normalizeHomeworks(homeworks, rosterIds, statuses, { allowMadeUp = false, preservedHomeworks = [], requireAllStatuses = false } = {}) {
  if (!Array.isArray(homeworks) || homeworks.length < 1 || homeworks.length > 12) return { error: '請新增 1 至 12 份功課' };
  const allowedStatuses = new Set(statuses);
  const allowedStudents = new Set(rosterIds);
  const preservedMadeUp = new Map();
  for (const homework of preservedHomeworks) for (const row of homework.statuses || []) {
    preservedMadeUp.set(`${homework.id}:${row.studentId}`, Boolean(row.madeUp));
  }
  const normalized = [];
  for (let index = 0; index < homeworks.length; index++) {
    const id = text(homeworks[index]?.id, 50) || `hw-${Date.now()}-${index + 1}`;
    const title = text(homeworks[index]?.title, 150);
    if (!title) return { error: `請填寫第 ${index + 1} 份功課名稱`, code: 'HOMEWORK_TITLE_REQUIRED' };
    const incoming = Array.isArray(homeworks[index]?.statuses) ? homeworks[index].statuses : [];
    const statusMap = new Map();
    const seenStudents = new Set();
    for (const row of incoming) {
      const studentId = text(row?.studentId, 20);
      const status = text(row?.status, 20);
      if (!allowedStudents.has(studentId) || seenStudents.has(studentId)) return { error: '學生狀態資料不正確' };
      seenStudents.add(studentId);
      if (!status) continue;
      if (!allowedStatuses.has(status)) return { error: '學生狀態資料不正確' };
      statusMap.set(studentId, status);
    }
    if (requireAllStatuses && statusMap.size !== rosterIds.length) return { error: '請為所有學生選擇狀態', code: 'HOMEWORK_STATUS_REQUIRED' };
    normalized.push({
      id,
      title,
      statuses: rosterIds.map(studentId => {
        const incomingRow = incoming.find(row => text(row?.studentId, 20) === studentId);
        const status = statusMap.get(studentId) || '';
        const madeUp = status === 'missing' && (allowMadeUp
          ? Boolean(incomingRow?.madeUp)
          : Boolean(preservedMadeUp.get(`${id}:${studentId}`)));
        return { studentId, status, madeUp };
      }),
    });
  }
  return { homeworks: normalized };
}

router.post('/records', async (req, res, next) => {
  try {
    const assignment = {
      academicYear: text(req.body.academicYear, 10), className: text(req.body.className, 10), subject: text(req.body.subject, 40),
    };
    const date = text(req.body.date, 10);
    if (!isAcademicYear(assignment.academicYear) || !/^P[1-6]$/.test(assignment.className) || !subjectById(assignment.subject) || !isIsoDate(date)) return fail(res, 400, '學年、班別、科目或日期不正確');
    if (!subjectsForGrade(assignment.className).some(item => item.id === assignment.subject)) return fail(res, 400, '該年級沒有此科目');
    const isTeacher = req.session.role === 'teacher';
    if (!isTeacher) {
      if (date !== todayHongKong()) return fail(res, 400, '科長只可填報今天的記錄；過去日期只供查閱');
      if (!(await isMonitor(req.session.studentId, assignment.academicYear, assignment.className, assignment.subject))) return fail(res, 403, '你未獲委任為此科科長');
    }
    const receipts = require('../../shared/operation-receipts');
    const key = req.get('Idempotency-Key');
    const op = key ? receipts.operation(req.session.studentId, key, 'homework_create', req.body) : null;
    const cached = op ? await receipts.read(op) : null;
    if (cached) return res.status(201).json(cached);
    const existing = await repo.findRecord({ ...assignment, date });
    if (existing) return conflict(res, existing);
    const roster = await repo.listStudents(assignment.academicYear, assignment.className, assignment.subject);
    const result = normalizeHomeworks(
      req.body.homeworks,
      roster.map(student => student.id),
      isTeacher ? TEACHER_STATUSES : STUDENT_STATUSES,
      { allowMadeUp: isTeacher, requireAllStatuses: !isTeacher },
    );
    if (result.error) return fail(res, 400, result.error, result.code);
    const persist = async client => ({ success: true, message: isTeacher ? '老師記錄已新增' : '欠交功課記錄已儲存',
      record: await repo.createRecord({ ...assignment, date, homeworks: result.homeworks, createdBy: req.session.studentId }, { client }) });
    const saved = op ? await receipts.run(op, persist) : await persist(null);
    await settlePastRecord(assignment.academicYear, date);
    res.status(201).json(saved);
  } catch (error) {
    if (error.code === '23505' || error.code === 'RECORD_EXISTS') return fail(res, 409, '此日期的記錄已儲存');
    next(error);
  }
});

router.put('/records', async (req, res, next) => {
  try {
    const assignment = {
      academicYear: text(req.body.academicYear, 10), className: text(req.body.className, 10), subject: text(req.body.subject, 40),
    };
    const date = text(req.body.date, 10);
    if (!isAcademicYear(assignment.academicYear) || !/^P[1-6]$/.test(assignment.className) || !subjectById(assignment.subject) || !isIsoDate(date)) return fail(res, 400, '篩選資料不正確');
    if (!subjectsForGrade(assignment.className).some(item => item.id === assignment.subject)) return fail(res, 400, '該年級沒有此科目');
    const isTeacher = req.session.role === 'teacher';
    if (!isTeacher) {
      if (date !== todayHongKong()) return fail(res, 400, '科長只可修改今天的記錄；過往日期只供查看');
      if (!(await isMonitor(req.session.studentId, assignment.academicYear, assignment.className, assignment.subject))) return fail(res, 403, '你沒有此班別及科目的科長權限');
    }
    const receipts = require('../../shared/operation-receipts');
    const key = req.get('Idempotency-Key');
    const op = key ? receipts.operation(req.session.studentId, key, 'homework_update', req.body) : null;
    const cached = op ? await receipts.read(op) : null;
    if (cached) return res.json(cached);
    const existing = await repo.findRecord({ ...assignment, date });
    if (!existing) return fail(res, 404, '找不到記錄');
    const roster = await repo.listStudents(assignment.academicYear, assignment.className, assignment.subject);
    const result = normalizeHomeworks(
      req.body.homeworks,
      roster.map(student => student.id),
      isTeacher ? TEACHER_STATUSES : STUDENT_STATUSES,
      { allowMadeUp: isTeacher, preservedHomeworks: isTeacher ? [] : existing.homeworks, requireAllStatuses: !isTeacher },
    );
    if (result.error) return fail(res, 400, result.error, result.code);
    if (req.body.baseVersion != null && !/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(req.body.baseVersion)) return fail(res, 400, '記錄版本不正確');
    const persist = async client => {
      const record = await repo.updateRecord({ ...assignment, date, homeworks: result.homeworks, updatedBy: req.session.studentId }, { client, expectedVersion: req.body.baseVersion });
      if (!record) throw Object.assign(new Error('找不到記錄'), { code: 'HOMEWORK_MISSING' });
      return { success: true, message: '記錄已更新', record };
    };
    const saved = op ? await receipts.run(op, persist) : await persist(null);
    await settlePastRecord(assignment.academicYear, date);
    res.json(saved);
  } catch (error) {
    if (error.code === 'HOMEWORK_CHANGED') return conflict(res, error.record);
    if (error.code === 'HOMEWORK_MISSING') return fail(res, 404, error.message, error.code);
    next(error);
  }
});

/**
 * Remove a day's record entirely.
 *
 * Teachers only, and deliberately not offered to monitors: a monitor who filed the wrong thing can
 * correct it through the editor, whereas deleting takes the day's record away from everyone who
 * might still need to read it. The date is part of the address rather than an id, so this can only
 * remove the record the teacher is looking at.
 */
router.delete('/records', requireTeacher, async (req, res, next) => {
  try {
    const assignment = await requireAssignment(req, res);
    if (!assignment) return;
    const date = text(req.query.date, 10);
    if (!isIsoDate(date)) return fail(res, 400, '日期不正確');
    const removed = await repo.deleteRecord({ ...assignment, date });
    if (!removed) return fail(res, 404, '找不到記錄');
    await settlePastRecord(assignment.academicYear, date);
    res.json({ success: true, message: '記錄已刪除', record: removed });
  } catch (error) { next(error); }
});

router.get('/analysis', requireTeacher, async (req, res, next) => {
  try {
    const academicYear = text(req.query.academicYear, 10);
    const className = text(req.query.className, 10);
    const studentId = text(req.query.studentId, 20);
    if (!isAcademicYear(academicYear) || !/^P[1-6]$/.test(className) || !studentId) return fail(res, 400, '請選擇學年、年級及學生');
    const user = await repo.findUser(studentId, academicYear);
    if (!user || user.role === 'teacher' || user.classname !== className) return fail(res, 404, '找不到該學生');
    const records = await repo.listRecords({ academicYear, className });
    const rows = [];
    for (const record of records) for (const homework of record.homeworks) {
      const item = homework.statuses.find(entry => entry.studentId === studentId);
      if (item?.status === 'missing') rows.push({ date: record.date, subject: record.subject, homeworkId: homework.id, homework: homework.title, status: item.status, madeUp: Boolean(item.madeUp) });
    }
    res.json({ success: true, student: { id: studentId, name: user.name }, rows });
  } catch (error) { next(error); }
});

router.put('/analysis/made-up', requireTeacher, async (req, res, next) => {
  try {
    const academicYear = text(req.body.academicYear, 10);
    const className = text(req.body.className, 10);
    const studentId = text(req.body.studentId, 20);
    const updates = Array.isArray(req.body.updates) ? req.body.updates : [];
    if (!isAcademicYear(academicYear) || !/^P[1-6]$/.test(className) || !studentId) return fail(res, 400, '參數不正確');
    if (!updates.length) return fail(res, 400, '沒有需要更新的項目');
    const user = await repo.findUser(studentId, academicYear);
    if (!user || user.role === 'teacher' || user.classname !== className) return fail(res, 404, '找不到該學生');
    // Group updates by record key (date + subject)
    const grouped = new Map();
    for (const update of updates) {
      const date = text(update.date, 10);
      const subject = text(update.subject, 40);
      const key = `${date}|${subject}`;
      if (!grouped.has(key)) grouped.set(key, { date, subject, items: [] });
      grouped.get(key).items.push({ homeworkId: text(update.homeworkId, 50), madeUp: Boolean(update.madeUp) });
    }
    let changed = 0;
    for (const [, { date, subject, items }] of grouped) {
      const record = await repo.findRecord({ academicYear, className, subject, date });
      if (!record) continue;
      let modified = false;
      for (const { homeworkId, madeUp } of items) {
        const homework = record.homeworks.find(hw => hw.id === homeworkId);
        if (!homework) continue;
        const row = homework.statuses.find(entry => entry.studentId === studentId);
        if (row && row.status === 'missing' && row.madeUp !== madeUp) {
          row.madeUp = madeUp;
          modified = true;
          changed++;
        }
      }
      if (modified) {
        await repo.updateRecord({ academicYear, className, subject, date, homeworks: record.homeworks, updatedBy: req.session.studentId });
      }
    }
    res.json({ success: true, message: `已更新 ${changed} 項狀態` });
  } catch (error) { next(error); }
});

router.get('/pending', async (req, res, next) => {
  try {
    if (req.session.role === 'teacher') return res.json({ success: true, pending: [] });
    const academicYear = await academicYearsRepo.getCurrentAcademicYear();
    const user = await repo.findUser(req.session.studentId, academicYear);
    if (!user) return fail(res, 404, '找不到學生');
    const settings = await termRepo.getSettings(academicYear);
    const term = settings?.activeTerm || null;
    const [reminders, rewardProgress] = await Promise.all([
      repo.listStudentReminders({ academicYear, className: user.classname, studentId: req.session.studentId, ...settings?.terms?.[term] }),
      settings ? rewards.getProgress(academicYear, req.session.studentId) : null,
    ]);
    const pending = [];
    const history = [];
    for (const { date, subject, homework, madeUp } of reminders) {
      const reminder = {
        date,
        subject,
        subjectName: subjectById(subject)?.name || subject,
        homework,
      };
      if (madeUp) history.push({ ...reminder, madeUp: true });
      else pending.push(reminder);
    }
    res.set('Cache-Control', 'no-store').json({
      success: true, pending, history, term,
      reward: settings && /^P[1-6]$/.test(user.classname)
        ? { ...(rewardProgress || { date: null, streak: 0, coins: 0 }), baseCoins: settings.baseCoins }
        : null,
    });
  } catch (error) { next(error); }
});

router.get('/class-analysis', requireTeacher, async (req, res, next) => {
  try {
    const academicYear = text(req.query.academicYear, 10);
    const className = text(req.query.className, 10);
    let dateFrom = text(req.query.dateFrom, 10);
    let dateTo = text(req.query.dateTo, 10);
    if (!isAcademicYear(academicYear) || !/^P[1-6]$/.test(className)) {
      return fail(res, 400, '請選擇正確的學年、班級及日期範圍');
    }
    if (req.query.mode === 'week') {
      if (!isIsoDate(dateFrom) || !isIsoDate(dateTo) || dateFrom > dateTo) {
        return fail(res, 400, '請選擇正確的學年、班級及日期範圍');
      }
      const period = reportPeriod(req.query);
      return res.json({ success: true, ...await weeklyReports.preview(period, className) });
    }
    let period;
    if (req.query.term !== undefined || (!dateFrom && !dateTo)) {
      if (req.query.term !== undefined && !TERMS.includes(req.query.term)) return fail(res, 400, '學段不正確');
      const settings = await termRepo.getSettings(academicYear);
      const active = publicSettings(settings).activeTerm;
      const term = req.query.term || active;
      period = settings?.terms?.[term];
      if (!period && term !== 'T1') return fail(res, 400, '此學段尚未設定日期。');
      dateFrom ||= period?.dateFrom || `${academicYear.slice(0, 4)}-09-01`;
      const currentYear = await academicYearsRepo.getCurrentAcademicYear();
      dateTo ||= academicYear === currentYear && term === active ? todayHongKong() : period?.dateTo || todayHongKong();
    }
    if (!isIsoDate(dateFrom) || !isIsoDate(dateTo) || dateFrom > dateTo) {
      return fail(res, 400, '請選擇正確的學年、班級及日期範圍');
    }
    if (period) {
      dateFrom = dateFrom < period.dateFrom ? period.dateFrom : dateFrom;
      dateTo = dateTo > period.dateTo ? period.dateTo : dateTo;
    }
    const [students, records] = await Promise.all([
      measurePhase('classRoster', () => repo.listClassStudents(academicYear, className)),
      measurePhase('classRecords', () => dateFrom <= dateTo ? repo.listRecords({ academicYear, className, dateFrom, dateTo }, { report: true }) : []),
    ]);
    const analysis = await measurePhase('classCounts', () => buildClassAnalysis(students, records));
    res.json({ success: true, ...analysis });
  } catch (error) {
    if (error.status >= 400 && error.status < 500) return fail(res, error.status, error.message);
    next(error);
  }
});

router.post('/class-analysis/export', requireTeacher, async (req, res, next) => {
  try {
    const period = reportPeriod(req.body);
    const scope = String(req.body.scope || 'all');
    if (scope !== 'all' && !GRADES.includes(scope)) return fail(res, 400, '請選擇正確的匯出班別');
    let result;
    if (period.mode === 'week') result = await weeklyReports.generate(period, req.session.studentId);
    else {
      const classes = scope === 'all' ? GRADES : [scope];
      const [rosters, records] = await Promise.all([
        Promise.all(classes.map(className => repo.listClassStudents(period.academicYear, className))),
        repo.listRecords({ ...period, className: scope === 'all' ? '' : scope }),
      ]);
      const reports = classes.map((className, index) => ({
        className, ...buildClassAnalysis(rosters[index], records.filter(record => record.className === className)),
      }));
      result = await buildExport({ period, scope, reports });
    }
    const { buffer, filename } = result;
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="homework.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'private, no-store',
    });
    res.send(Buffer.from(buffer));
  } catch (error) {
    if (error.status >= 400 && error.status < 500) return fail(res, error.status, error.message);
    next(error);
  }
});

const reportUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 7 },
  fileFilter: (req, file, done) => done(/\.xlsx$/i.test(file.originalname) ? null : new Error('請上載 .xlsx 總表。'), /\.xlsx$/i.test(file.originalname)),
}).single('workbook');

router.post('/class-analysis/report-upload', requireTeacher, (req, res, next) => reportUpload(req, res, error => {
  if (error) return fail(res, 400, error.code === 'LIMIT_FILE_SIZE' ? 'Excel 不能超過 8 MB。' : error.message);
  next();
}), async (req, res, next) => {
  try {
    if (!req.file) return fail(res, 400, '請選擇最新的 Excel 總表。');
    if (!/^\d+$/.test(String(req.body.revision ?? ''))) return fail(res, 400, '請先載入本周總表再上載。');
    const period = reportPeriod({ ...req.body, mode: 'week' });
    const result = await weeklyReports.upload(period, req.file.buffer, req.session.studentId, req.body.revision);
    res.json({ success: true, ...result });
  } catch (error) {
    if (error.status >= 400 && error.status < 500) return fail(res, error.status, error.message);
    next(error);
  }
});

module.exports = router;
