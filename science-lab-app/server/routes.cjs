'use strict';

const express = require('express');
const { requireAuth, requireTeacher } = require('../../math-app/middleware/auth');
const repo = require('./repository.cjs');
const router = express.Router();

router.use(requireAuth);
router.get('/progress', async (req, res) => {
  const entries = await repo.progress(req.session.studentId);
  res.json({ success: true, studentId: req.session.studentId, serverTime: Date.now(), entries });
});
// Always the signed-in account's own progress; the body cannot name a student.
const save = async (req, res) => {
  // A beacon sent while leaving cannot carry the X-BuiO-Account header.
  if (req.body?.accountId && req.body.accountId !== req.session.studentId) {
    return res.status(403).json({ success: false, code: 'ACCOUNT_CHANGED', message: '登入帳戶已變更，請重新載入。' });
  }
  res.json({ success: true, saved: await repo.save(req.session.studentId, req.body?.entries) });
};
router.route('/progress').put(save).post(save);
router.get('/teacher/summary', requireTeacher, async (req, res) => {
  res.json({ success: true, ...await repo.classSummary(String(req.query.className || '')) });
});
router.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status || 500;
  if (status >= 500) console.error('[science-lab]', error.code || error.message);
  res.status(status).json({ success: false, message: status >= 500 ? '科學實驗進度暫時未能讀寫，請稍後再試。' : error.message });
});
module.exports = router;
