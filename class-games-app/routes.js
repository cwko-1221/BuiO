'use strict';

// 老師的遊戲: teachers publish games they made in AI 聊天助手, and pupils play them.
const express = require('express');
const { requireAuth, requireTeacher } = require('../math-app/middleware/auth');
const repo = require('./repository');

const router = express.Router();
// Sent as text so the English message translation never rewrites a game.
const run = fn => async (req, res, next) => { try { res.type('json').send(JSON.stringify({ success: true, ...await fn(req, res) })); } catch (error) { next(error); } };
const me = req => ({ id: req.session.studentId, name: req.session.studentName || '', role: req.session.role });

router.use(requireAuth);
router.get('/', run(async req => {
  const { id, role } = me(req), teacher = role === 'teacher';
  return { account: id, role: teacher ? 'teacher' : 'student', games: teacher ? await repo.listForTeacher(id, req.query.chat) : await repo.listForStudent(id) };
}));
router.get('/:id', run(async req => ({ game: await repo.open(req.params.id, me(req)) })));
router.post('/', requireTeacher, run(async req => {
  const game = await repo.publish(me(req), req.body);
  console.log('[class-games] published', JSON.stringify({ by: me(req).id, game: game.id, pupils: game.pupils, replaced: Boolean(req.body?.replaces) }));
  return { game };
}));
router.put('/:id', requireTeacher, run(async req => ({ game: await repo.change(req.params.id, me(req).id, req.body) })));
router.delete('/:id', requireTeacher, run(async req => { await repo.remove(req.params.id, me(req).id); return {}; }));
router.use((error, _req, res, next) => {
  if (!error.status || error.status >= 500) return next(error);
  return res.status(error.status).json({ success: false, code: error.code, message: error.message });
});

module.exports = router;
