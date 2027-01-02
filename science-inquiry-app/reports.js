'use strict';
// 「告訴老師」: pupils report a video, or a reply under it; teachers hide or keep that one thing.
// A reply is hidden while a report about it says 'hidden' (repository.js withComments).
// The table comes from db/migrations/20261229_science_inquiry_reports.sql, which is applied by hand.
const { randomUUID } = require('crypto');
const config = require('../config');
const store = require('../db/jsonStore');
const users = require('../math-app/repositories/users.repo');
const { getPool } = require('../math-app/db/database');
const repo = require('./repository');

const REASONS = ['person', 'unkind', 'unsafe', 'other'];
const HIDDEN_NOTE = '老師已先把這段影片收起。請問問老師可以怎樣改。';
const postgres = () => config.db.mode === 'postgres';
const missing = error => error?.code === '42P01';
function notReady(error) {
  if (!missing(error)) throw error;
  throw Object.assign(new Error('「告訴老師」暫時未能使用，請直接告訴老師。'), { status: 503, expose: true });
}

async function add(id, user, body) {
  if (user.role !== 'student') repo.fail('只有學生可以告訴老師。', 403);
  if (!REASONS.includes(body.reason)) repo.fail('請選擇原因。');
  const video = await repo.accessible(id, user);
  if (video.status !== 'published') repo.fail('找不到已發佈的影片。', 404);
  const commentId = body.commentId || null;
  if (commentId && !await repo.hasComment(id, commentId)) repo.fail('找不到這則回應。', 404);
  const reporter = await users.findByIdSummary(user.studentId);
  const row = { id: randomUUID(), videoId: id, commentId, reporterId: user.studentId, reporterName: String(reporter?.name || user.studentId).slice(0, 120),
    reason: body.reason, status: 'open', resolvedBy: null, resolvedAt: null, createdAt: new Date().toISOString() };
  // Said again, or said after the video was published once more: the newest time counts.
  if (postgres()) {
    await getPool().query(`INSERT INTO ScienceInquiryReports(ID,VideoID,CommentID,ReporterID,ReporterName,Reason,CreatedAt)
      VALUES($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (VideoID,ReporterID,COALESCE(CommentID,'00000000-0000-0000-0000-000000000000'::uuid)) WHERE Status='open'
      DO UPDATE SET Reason=EXCLUDED.Reason,CreatedAt=EXCLUDED.CreatedAt`,
    [row.id, id, commentId, row.reporterId, row.reporterName, row.reason, row.createdAt]).catch(notReady);
    return;
  }
  const list = store.load().scienceInquiryReports;
  const same = list.find(item => item.status === 'open' && item.videoId === id && item.commentId === commentId && item.reporterId === row.reporterId);
  if (same) Object.assign(same, { reason: row.reason, createdAt: row.createdAt }); else list.push(row);
  store.save();
}

/** What waits for a teacher: published videos only. ready is false until the table exists. */
async function open(user) {
  if (user.role !== 'teacher') repo.fail('只有老師可以查看。', 403);
  await repo.ensureSchema();
  const show = row => ({ videoId: row.videoId, commentId: row.commentId, reporterName: row.reporterName, reason: row.reason, createdAt: row.createdAt });
  if (postgres()) {
    try {
      const { rows } = await getPool().query(`SELECT r.VideoID AS "videoId",r.CommentID AS "commentId",r.ReporterName AS "reporterName",r.Reason AS reason,r.CreatedAt AS "createdAt"
        FROM ScienceInquiryReports r JOIN ScienceInquiryVideos v ON v.ID=r.VideoID
        WHERE r.Status='open' AND v.Status='published' AND r.CreatedAt>=v.PublishedAt ORDER BY r.CreatedAt DESC LIMIT 500`);
      return { ready: true, reports: rows.map(show) };
    } catch (error) { if (missing(error)) return { ready: false, reports: [] }; throw error; }
  }
  const data = store.load();
  return { ready: true, reports: data.scienceInquiryReports.filter(row => row.status === 'open'
    && data.scienceInquiryVideos.some(video => video.id === row.videoId && video.status === 'published' && row.createdAt >= video.publishedAt))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(show) };
}

/** With a reply's number: that reply only. Without: the video itself. */
async function resolve(id, user, action, reply) {
  if (user.role !== 'teacher') repo.fail('只有老師可以處理。', 403);
  if (!['keep', 'hide'].includes(action)) repo.fail('請選擇保留或隱藏。');
  const commentId = reply || null;
  if (commentId && !await repo.hasComment(id, commentId)) repo.fail('找不到這則回應。', 404);
  const status = action === 'hide' ? 'hidden' : 'kept', now = new Date().toISOString();
  await repo.locked(id, async (video, client) => {
    if (!video) repo.fail('找不到這段影片。', 404);
    const hide = action === 'hide' && !commentId && video.status === 'published';
    // Another teacher was first. Hiding still hides, also after 'keep'; what is hidden already cannot be kept.
    const from = action === 'hide' ? ['open', 'kept'] : ['open'];
    const settled = changed => { if (!changed && !hide && !(action === 'hide' && !commentId)) repo.fail('另一位老師已經處理了。', 409); };
    if (action === 'keep' && !commentId && video.status !== 'published') settled(0);
    if (client) {
      const { rowCount } = await client.query('UPDATE ScienceInquiryReports SET Status=$2,ResolvedBy=$3,ResolvedAt=$4 WHERE VideoID=$1 AND Status=ANY($6::text[]) AND CommentID IS NOT DISTINCT FROM $5::uuid', [id, status, user.studentId, now, commentId, from]);
      settled(rowCount);
      if (hide) await client.query("UPDATE ScienceInquiryVideos SET Status='rejected',ReviewNote=$2,Revision=Revision+1,ReviewedBy=$3,ReviewedAt=$4,PublishedAt=NULL WHERE ID=$1", [id, HIDDEN_NOTE, user.studentId, now]);
      return;
    }
    const data = store.load();
    const rows = data.scienceInquiryReports.filter(row => row.videoId === id && (row.commentId || null) === commentId && from.includes(row.status));
    settled(rows.length);
    for (const row of rows) Object.assign(row, { status, resolvedBy: user.studentId, resolvedAt: now });
    if (hide) Object.assign(video, { status: 'rejected', reviewNote: HIDDEN_NOTE, revision: video.revision + 1, reviewedBy: user.studentId, reviewedAt: now, publishedAt: null });
    store.save();
  }).catch(notReady);
}

module.exports = { add, open, resolve, REASONS };
