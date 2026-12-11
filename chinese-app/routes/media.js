'use strict';

const express = require('express');
const multer = require('multer');
const router = express.Router();

const { requireAuth } = require('../../math-app/middleware/auth');
const google = require('../lib/google');
const pronunciation = require('../lib/pronunciation');
const { analyzeWavQuality } = require('../lib/audioQuality');
const storage = require('../lib/storage');
const assignments = require('../repositories/assignments.repo');

// Recordings auto-stop after 5 s (well under 1 MB as 16-bit WAV). Each upload
// is held in memory, so a class submitting at once must stay far below the
// instance's 512 MB; 4 MB still leaves several times the real size as headroom.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024, files: 1 } });

router.use(requireAuth);
router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });

function handle(res, err, fallbackStatus = 500) {
  const status = err.statusCode || fallbackStatus;
  if (status >= 500) console.error('[chinese/media]', err);
  res.status(status).json({ success: false, message: err.message || 'Server error' });
}

router.post('/tts', async (req, res) => {
  if (!google.isGoogleConfigured()) {
    return res.status(501).json({ success: false, message: 'Google TTS 尚未設定。' });
  }
  try {
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: '缺少 text' });
    const audio = await google.synthesizeCantonese(text);
    res.set('Content-Type', 'audio/mpeg').send(audio);
  } catch (e) { handle(res, e); }
});

async function assessPronunciation(req, res) {
  if (!pronunciation.isConfigured()) {
    return res.status(501).json({ success: false, message: 'Azure 粵語發音評估尚未設定。' });
  }
  try {
    if (!req.file) return res.status(400).json({ success: false, message: '缺少音檔' });
    const assignmentId = String(req.body?.assignmentId || '');
    const itemId = String(req.body?.itemId || '');
    if (!assignmentId || !itemId) return res.status(400).json({ success: false, message: '缺少作業或題目資料' });
    const item = await assignments.getAccessibleItem({
      assignmentId,
      itemId,
      studentId: req.session.studentId,
    });
    if (!item) return res.status(404).json({ success: false, message: '找不到題目' });
    const expected = String(item.traditionalText || '').trim();

    const quality = analyzeWavQuality(req.file.buffer);
    if (!quality.ok) {
      return res.json({
        success: true,
        status: 'inconclusive',
        correct: false,
        score: null,
        transcript: '',
        provider: 'audio-quality-gate',
        quality,
        message: quality.message,
      });
    }

    const out = await pronunciation.evaluatePronunciation(
      req.file.buffer,
      expected,
      String(item.jyutping || '').trim(),
      null,
      { assignmentId, itemId },
    );
    res.json({ success: true, ...out, quality });
  } catch (e) { handle(res, e, 400); }
}

router.post('/pronunciation', upload.single('audio'), assessPronunciation);

router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!storage.isStorageConfigured()) {
      return res.status(501).json({ success: false, message: 'Supabase Storage 尚未設定。' });
    }
    if (!req.file) return res.status(400).json({ success: false, message: '缺少 file' });
    const assignmentId = String(req.body?.assignmentId || '');
    const itemId = String(req.body?.itemId || '');
    const phase = String(req.body?.phase || 'practice');
    if (!assignmentId || !itemId) {
      return res.status(400).json({ success: false, message: '缺少 assignmentId 或 itemId' });
    }
    if (req.session.role !== 'student') return res.status(403).json({ success: false, message: '只有學生可以提交錄音。' });
    if (!['practice', 'assessment'].includes(phase)) return res.status(400).json({ success: false, message: '錄音階段不正確。' });
    const item = await assignments.getAccessibleItem({ assignmentId, itemId, studentId: req.session.studentId });
    if (!item) return res.status(404).json({ success: false, message: '找不到題目' });
    const out = await storage.uploadRecording({
      studentId: req.session.studentId,
      assignmentId, itemId, phase,
      buffer: req.file.buffer,
      contentType: req.file.mimetype,
    });
    res.json({ success: true, ...out });
  } catch (e) { handle(res, e, 400); }
});

router.get('/recordings', async (req, res) => {
  try {
    const path = String(req.query.path || '');
    const parts = storage.recordingParts(path);
    if (!parts || !await assignments.canReadRecording({ ...parts, viewerId: req.session.studentId, viewerRole: req.session.role })) {
      return res.status(404).json({ success: false, message: '找不到錄音' });
    }
    res.redirect(302, await storage.signedObjectUrl(path));
  } catch (error) { handle(res, error); }
});

router.get('/legacy-image', async (req, res) => {
  try {
    const path = String(req.query.path || '');
    if (!['teacher', 'student'].includes(req.session.role) || !storage.isLegacyImagePath(path)) {
      return res.status(404).json({ success: false, message: '找不到圖片' });
    }
    res.redirect(302, await storage.signedObjectUrl(path));
  } catch (error) { handle(res, error); }
});

module.exports = router;
