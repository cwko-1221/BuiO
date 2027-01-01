'use strict';

const express = require('express');
const passwords = require('../../shared/passwords.cjs');
const crypto = require('crypto');
const router = express.Router();

const config = require('../../config');
const users = require('../repositories/users.repo');
const academicYears = require('../repositories/academic-years.repo');
const stats = require('../repositories/stats.repo');
const { withTransaction } = require('../db/database');
const { ALL_TAGS } = require('../engine/questionGenerator');
const { requireTeacher } = require('../middleware/auth');
const {
  normalizeStudentId, isValidStudentId,
  normalizeClassNo, isValidClassNo,
  isSupportedLanguage,
} = require('../validators');

const admin = require('../../shared/admin-auth');
const { uuid: attemptIdPattern } = require('../../shared/network-incidents.cjs');
const site = require('../../shared/site-route.cjs').createSiteRoute(config.siteDomain);
const { createSiteMove, issue, redeem, confirm, isConfirmed } = require('../../shared/site-move.cjs');
const siteMove = createSiteMove({ domain: config.siteDomain, from: config.moveFromHosts });
const adminFailures = new Map();
const SESSION_POLICY_VERSION = 2;

// The hub owns the language switch, but every other module is a separate page
// load that needs the answer before its first paint. A readable cookie is the
// only channel that is there synchronously, so login and every language change
// re-stamp it alongside the session.
function stampLanguage(req, res, language) {
  const value = isSupportedLanguage(language) ? language : 'zh-HK';
  if (req.session) req.session.language = value;
  res.cookie('buiLang', value, {
    httpOnly: false,
    sameSite: 'lax',
    secure: config.session.secure,
    maxAge: config.session.maxAge,
    path: '/',
    domain: site.cookieDomain(req),
  });
  return value;
}

function adminPasswordMatches(value) {
  return admin.matches(value);
}

function requireAdminUnlocked(req, res, next) {
  if (!admin.unlocked(req.session)) {
    return res.status(403).json({ success: false, message: '請先輸入 Admin 密碼' });
  }
  next();
}

// ----------------------------------------------------------------
// POST /login
// ----------------------------------------------------------------
router.post('/login', async (req, res, next) => {
  const controller = new AbortController();
  const disconnected = () => { if (!res.writableEnded) controller.abort(); };
  res.once('close', disconnected);
  try {
    const { studentId, password } = req.body;
    if (!studentId || !password) {
      return res.status(400).json({ success: false, message: '請輸入學號和密碼' });
    }
    const id = normalizeStudentId(studentId);
    // App Review signs in at a demonstration school with invented pupils. Nothing typed here is kept or passed on.
    if (config.review?.url && config.review.accounts.includes(id)) {
      return res.json({ success: false, code: 'REVIEW_SITE', url: config.review.url + '/', message: '這是示範帳戶，正在前往示範學校，可能需要一分鐘。請在那裏再登入一次。' });
    }
    const user = await users.findById(id);
    if (controller.signal.aborted || res.destroyed) return;
    if (!user) {
      return res.status(401).json({ success: false, message: '學號不存在' });
    }
    const valid = await passwords.compare(password, user.passwordhash, { signal: controller.signal });
    if (controller.signal.aborted || res.destroyed) return;
    if (!valid) {
      return res.status(401).json({ success: false, message: '密碼錯誤' });
    }
    if (req.session.studentId !== user.studentid) {
      delete req.session.currentQuiz;
      delete req.session.currentQuizId;
    }
    req.session.studentId = user.studentid;
    req.session.studentName = user.name;
    req.session.role = user.role || 'student';
    req.session.adminUnlocked = false;
    req.session.sessionPolicyVersion = SESSION_POLICY_VERSION;
    const attempt = req.get('X-BuiO-Login-Attempt');
    if (attempt && attemptIdPattern.test(attempt)) req.session.loginAttempt = attempt;
    else delete req.session.loginAttempt;
    stampLanguage(req, res, user.language);

    res.json({
      success: true,
      message: '登入成功',
      student: {
        id: user.studentid,
        name: user.name,
        role: req.session.role,
        className: user.classname || '',
        classNo: user.classno || null,
        language: user.language || 'zh-HK',
      },
    });
  } catch (error) {
    if (!controller.signal.aborted && !res.destroyed) next(error);
  } finally { res.off('close', disconnected); }
});

// ----------------------------------------------------------------
// Moving from a retired hostname to the new one (shared/site-move.cjs)
// ----------------------------------------------------------------
router.post('/handoff/target', (req, res) => {
  if (!siteMove.leaving(req) && !site.paired(req)) return res.status(404).json({ success: false });
  res.json({ success: true, origins: site.origins(req), studentId: req.session.studentId || null,
    received: siteMove.leaving(req) && isConfirmed(req.session.studentId, req.body?.device) });
});
router.post('/handoff/done', (req, res) => {
  if (!site.paired(req) || !confirm(req.session.studentId, req.body?.device)) return res.status(404).json({ success: false });
  res.json({ success: true });
});
router.post('/handoff', (req, res) => {
  // Also between app. and app2., whose stored data is separate (shared/loading.js).
  if (!siteMove.leaving(req) && !site.paired(req)) return res.status(404).json({ success: false });
  const { studentId, currentQuizId, currentQuiz } = req.session;
  const retired = siteMove.leaving(req);
  const quiz = retired && currentQuizId && currentQuiz?.length ? { currentQuizId, currentQuiz } : undefined;
  try {
    const ticket = issue({ studentId, data: req.body?.data, retired, quiz });
    res.json({ success: true, ticket, studentId: studentId || null });
  } catch (error) {
    if (![413, 503].includes(error.status)) throw error;
    res.status(error.status).json({ success: false, code: error.status === 413 ? 'PART_TOO_LARGE' : 'HANDOFF_BUSY' });
  }
});
router.post('/handoff/claim', async (req, res, next) => {
  try {
    const handed = site.paired(req) && redeem(req.body?.ticket || '');
    if (!handed) return res.status(410).json({ success: false });
    // A login already made here is the person's own choice and stays.
    if (handed.studentId && !req.session.studentId) {
      const user = await users.findByIdSummary(handed.studentId);
      if (user) {
        req.session.studentId = user.studentid || handed.studentId;
        req.session.studentName = user.name;
        req.session.role = user.role || 'student';
        req.session.adminUnlocked = false;
        req.session.sessionPolicyVersion = SESSION_POLICY_VERSION;
        stampLanguage(req, res, user.language);
      }
    }
    const same = Boolean(handed.studentId && handed.studentId === req.session.studentId);
    // Never replace a quiz already started (or submitted) on this device.
    if (same && handed.quiz && !req.session.currentQuizId && !req.session.currentQuiz) {
      req.session.currentQuizId = handed.quiz.currentQuizId;
      req.session.currentQuiz = handed.quiz.currentQuiz;
    }
    res.json({ success: true, studentId: req.session.studentId || null, retired: handed.retired,
      data: same ? handed.data : null, accountMismatch: !!handed.studentId && !same });
  } catch (error) { next(error); }
});

// ----------------------------------------------------------------
// POST /logout
// ----------------------------------------------------------------
router.post('/logout', (req, res) => {
  req.session = null;
  res.clearCookie('buiLang', { path: '/', domain: site.cookieDomain(req) });
  res.json({ success: true, message: '已登出' });
});

router.get('/admin-status', requireTeacher, (req, res) => {
  res.json({ success: true, unlocked: admin.unlocked(req.session), configured: Boolean(config.adminPassword) });
});

router.post('/unlock-admin', requireTeacher, (req, res) => {
  if (!config.adminPassword) return res.status(503).json({ success: false, message: 'Admin 密碼尚未設定，請聯絡管理員。' });
  const now = Date.now(), key = String(req.session.studentId);
  for (const [id, entry] of adminFailures) if (entry.expires <= now) adminFailures.delete(id);
  const entry = adminFailures.get(key) || { count: 0, expires: now + 15 * 60 * 1000 };
  if (entry.count >= 5) { res.set('Retry-After', String(Math.ceil((entry.expires - now) / 1000))); return res.status(429).json({ success: false, message: '嘗試次數過多，請稍後再試。' }); }
  if (!adminPasswordMatches(req.body?.password)) {
    entry.count++; if (adminFailures.size < 4096 || adminFailures.has(key)) adminFailures.set(key, entry);
    req.session.adminUnlocked = false;
    return res.status(401).json({ success: false, message: 'Admin 密碼不正確' });
  }
  req.session.adminUnlocked = true;
  req.session.adminRevision = admin.revision();
  adminFailures.delete(key);
  res.json({ success: true, message: 'Admin 已解鎖' });
});

// ----------------------------------------------------------------
// GET /me
// ----------------------------------------------------------------
router.get('/me', async (req, res, next) => {
  // Optional dev mock — only if explicitly enabled (MOCK_AUTH=1 + non-prod)
  if (config.mockAuth && !req.session.studentId) {
    req.session.studentId = 'S001';
    req.session.studentName = '測試學生';
    req.session.role = 'student';
  }
  if (!req.session.studentId) {
    return res.status(401).json({ success: false, message: '未登入' });
  }
  const attempt = req.get('X-BuiO-Login-Attempt');
  if (attempt && attempt !== req.session.loginAttempt) return res.json({ success: false });
  // Migrate existing sessions created with the former 24-hour cookie policy.
  // Touching the session makes cookie-session send a fresh cookie with the
  // current maxAge, so students do not need to log in again just for this
  // configuration change.
  if (!attempt && req.session.sessionPolicyVersion !== SESSION_POLICY_VERSION) {
    req.session.sessionPolicyVersion = SESSION_POLICY_VERSION;
  }
  try {
    const u = await users.findByIdSummary(req.session.studentId);
    if (attempt && !u) return res.json({ success: false });
    if (u && !attempt) {
      req.session.studentName = u.name;
      req.session.role = u.role || 'student';
    }
    if (!attempt) stampLanguage(req, res, u?.language);
    res.json({
      success: true,
      ...(attempt ? { loginConfirmed: true } : {}),
      student: {
        id: req.session.studentId,
        name: u?.name || req.session.studentName,
        role: u?.role || req.session.role || 'student',
        className: u?.classname || '',
        classNo: u?.classno || null,
        language: u?.language || 'zh-HK',
      },
    });
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// PUT /language
// ----------------------------------------------------------------
router.put('/language', async (req, res, next) => {
  if (!req.session.studentId) {
    return res.status(401).json({ success: false, message: '未登入' });
  }
  const { language } = req.body;
  if (!isSupportedLanguage(language)) {
    return res.status(400).json({ success: false, message: '不支援的語言' });
  }
  try {
    await users.updateLanguage(req.session.studentId, language);
    stampLanguage(req, res, language);
    res.json({ success: true, message: '語言設定已更新', language });
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// POST /register-student   (teachers only)
// ----------------------------------------------------------------
router.post('/register-student', requireTeacher, async (req, res, next) => {
  try {
    const { studentId, name, password, role, className, classNo, chineseGroup, englishGroup, mathGroup } = req.body;
    if (!studentId || !name || !password) {
      return res.status(400).json({ success: false, message: '請填寫完整資訊 (學號/教師編號、姓名、密碼)' });
    }
    const id = normalizeStudentId(studentId);
    if (!isValidStudentId(id)) {
      return res.status(400).json({ success: false, message: '學號格式不正確' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: '密碼最少需要 6 個字元' });
    }
    const classNoNum = normalizeClassNo(classNo);
    if (!isValidClassNo(classNoNum)) {
      return res.status(400).json({ success: false, message: '班號必須是 1 至 99 的整數' });
    }
    if (await users.exists(id)) {
      return res.status(400).json({ success: false, message: '此帳號已經存在' });
    }
    const targetRole = role === 'teacher' ? 'teacher' : 'student';
    if (targetRole === 'teacher' && !req.session.adminUnlocked) {
      return res.status(403).json({ success: false, message: '請先輸入 Admin 密碼' });
    }
    const passwordHash = await passwords.hash(password, 10);

    await users.insert({
      studentId: id, name, passwordHash, role: targetRole,
      className: className || '', classNo: classNoNum,
      chineseGroup: chineseGroup || '',
      englishGroup: englishGroup || '',
      mathGroup: mathGroup || '',
    });
    if (targetRole === 'student') {
      await academicYears.upsertCurrentStudent({
        studentId: id, name, className: className || '', classNo: classNoNum,
        chineseGroup: chineseGroup || '', englishGroup: englishGroup || '', mathGroup: mathGroup || '',
      });
      await stats.ensureTagsForStudent(id, ALL_TAGS);
    }
    res.json({ success: true, message: '帳號建立成功' });
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// POST /register-students-batch
// ----------------------------------------------------------------
router.post('/register-students-batch', requireTeacher, async (req, res, next) => {
  try {
    const { students } = req.body;
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ success: false, message: '請提供學生資料' });
    }
    if (students.length > 200) {
      return res.status(400).json({ success: false, message: '每次最多匯入 200 名學生' });
    }

    const valid = [];
    const skipped = [];
    const seen = new Set();

    students.forEach((row = {}, index) => {
      const rowNumber = Number(row.rowNumber) || index + 2;
      const id = normalizeStudentId(row.studentId);
      const name = String(row.name || '').trim();
      const password = String(row.password || '').trim();
      const passwordProvided = Boolean(row.passwordProvided || password);
      const classNo = normalizeClassNo(row.classNo);

      if (!id || !name) return skipped.push({ rowNumber, studentId: id, reason: '缺少學號或姓名' });
      if (!isValidStudentId(id)) return skipped.push({ rowNumber, studentId: id, reason: '學號格式不正確' });
      if (passwordProvided && password.length < 6) return skipped.push({ rowNumber, studentId: id, reason: '密碼最少需要 6 個字元' });
      if (!isValidClassNo(classNo)) return skipped.push({ rowNumber, studentId: id, reason: '班號必須是 1 至 99 的整數' });
      if (seen.has(id)) return skipped.push({ rowNumber, studentId: id, reason: 'Excel 內有重複學號' });

      seen.add(id);
      valid.push({
        rowNumber, studentId: id, name, password, passwordProvided,
        className: String(row.className || '').trim(),
        classNo,
        chineseGroup: String(row.chineseGroup || '').trim(),
        englishGroup: String(row.englishGroup || '').trim(),
        mathGroup: String(row.mathGroup || '').trim(),
      });
    });

    const toCreate = [];
    const toUpdate = [];
    for (const s of valid) {
      const existing = await users.findById(s.studentId);
      if (!existing) toCreate.push(s);
      else if ((existing.role || 'student') === 'teacher') {
        skipped.push({ rowNumber: s.rowNumber, studentId: s.studentId, reason: '學號屬於教師帳戶' });
      } else toUpdate.push(s);
    }

    if (toCreate.length > 0 || toUpdate.length > 0) {
      // Password work may queue behind classroom logins. Do it before taking a
      // database connection/transaction, so it cannot hold Supabase row locks.
      const hashes = new Map();
      for (const s of toCreate) hashes.set(s.studentId, await passwords.hash(s.password || '123456', 10));
      for (const s of toUpdate) if (s.passwordProvided) hashes.set(s.studentId, await passwords.hash(s.password, 10));
      await academicYears.ensureSchema();
      await withTransaction(async client => {
        for (const s of toCreate) {
          const passwordHash = hashes.get(s.studentId);
          await users.insert({ ...s, passwordHash, role: 'student' }, { client });
          await academicYears.upsertCurrentStudent({ ...s }, { client });
          await stats.ensureTagsForStudent(s.studentId, ALL_TAGS, { client });
        }
        for (const s of toUpdate) {
          const passwordHash = hashes.get(s.studentId) || null;
          await users.updateStudentProfile({ ...s, passwordHash }, { client });
          await academicYears.upsertCurrentStudent({ ...s }, { client });
        }
      });
      academicYears.notifyEnrollmentChanged();
    }

    res.json({
      success: true,
      message: `成功新增 ${toCreate.length} 名學生，更新 ${toUpdate.length} 名學生`,
      created: toCreate.map(s => ({ studentId: s.studentId, name: s.name })),
      updated: toUpdate.map(s => ({ studentId: s.studentId, name: s.name })),
      skipped,
    });
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// DELETE /delete-student/:studentId
// ----------------------------------------------------------------
router.delete('/delete-student/:studentId', requireTeacher, async (req, res, next) => {
  try {
    const { studentId } = req.params;
    if (!studentId) {
      return res.status(400).json({ success: false, message: '無效的學生 ID' });
    }
    if (req.session.studentId === studentId) {
      return res.status(403).json({ success: false, message: '無法刪除自己目前登入的帳號' });
    }
    if (!await users.exists(studentId)) {
      return res.status(404).json({ success: false, message: '找不到該帳號' });
    }
    const target = await users.findById(studentId);
    if ((target?.role || '').toLowerCase() === 'teacher' && !req.session.adminUnlocked) {
      return res.status(403).json({ success: false, message: '請先輸入 Admin 密碼' });
    }
    await users.deleteById(studentId);
    res.json({ success: true, message: '帳號已成功刪除' });
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// POST /change-teacher-password (unlocked Admin only)
// ----------------------------------------------------------------
router.post('/change-teacher-password', requireTeacher, requireAdminUnlocked, async (req, res, next) => {
  try {
    const { teacherId, password, confirmPassword } = req.body || {};
    if (typeof teacherId !== 'string' || !isValidStudentId(normalizeStudentId(teacherId))) {
      return res.status(400).json({ success: false, message: '請提供有效的教師編號' });
    }
    if (typeof password !== 'string' || password.length < 6 || !password.trim()) {
      return res.status(400).json({ success: false, message: '密碼最少需要 6 個字元' });
    }
    if (Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ success: false, message: '密碼過長，請使用不超過 72 位元組的密碼' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, message: '兩次輸入的新密碼不一致' });
    }
    const passwordHash = await passwords.hash(password, 10);
    if (!await users.updateTeacherPasswordHash(normalizeStudentId(teacherId), passwordHash)) {
      return res.status(404).json({ success: false, message: '找不到該教師帳戶' });
    }
    res.json({ success: true, message: '教師密碼已更新' });
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// POST /change-student-password (teachers only; student accounts only)
// ----------------------------------------------------------------
router.post('/change-student-password', requireTeacher, async (req, res, next) => {
  try {
    const { studentId, password, confirmPassword } = req.body || {};
    if (typeof studentId !== 'string' || !isValidStudentId(normalizeStudentId(studentId))) {
      return res.status(400).json({ success: false, message: '請提供有效的學號' });
    }
    if (typeof password !== 'string' || password.length < 6 || !password.trim()) {
      return res.status(400).json({ success: false, message: '密碼最少需要 6 個字元' });
    }
    if (Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ success: false, message: '密碼過長，請使用不超過 72 位元組的密碼' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, message: '兩次輸入的新密碼不一致' });
    }
    const passwordHash = await passwords.hash(password, 10);
    if (!await users.updateStudentPasswordHash(normalizeStudentId(studentId), passwordHash)) {
      return res.status(404).json({ success: false, message: '找不到該學生帳戶' });
    }
    res.json({ success: true, message: '學生密碼已更新' });
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// POST /update-student
// ----------------------------------------------------------------
router.post('/update-student', requireTeacher, async (req, res, next) => {
  try {
    const { studentId, field, value } = req.body;
    if (!studentId || !field) {
      return res.status(400).json({ success: false, message: '參數不完整' });
    }
    if (!users.ALLOWED_UPDATE_FIELDS[field]) {
      return res.status(400).json({ success: false, message: '不允許更新此欄位' });
    }
    let normalized = value || '';
    if (field === 'classNo') {
      normalized = normalizeClassNo(value);
      if (!isValidClassNo(normalized)) {
        return res.status(400).json({ success: false, message: '班號必須是 1 至 99 的整數' });
      }
    }
    await users.updateField(studentId, field, normalized);
    res.json({ success: true, message: '更新成功' });
  } catch (e) { next(e); }
});

// ----------------------------------------------------------------
// POST /upgrade-students
// ----------------------------------------------------------------
router.post('/upgrade-students', requireTeacher, requireAdminUnlocked, async (req, res, next) => {
  try {
    const result = await users.upgradeAllStudents();
    res.json({
      success: true,
      message: `所有學生已升級；現時學年為 ${result.currentAcademicYear}`,
      ...result,
    });
  } catch (e) { next(e); }
});

module.exports = router;
