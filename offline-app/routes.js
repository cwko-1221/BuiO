'use strict';

// What the App keeps for the time without a network, and what pupils did with it. Design: mobile-app/README.md.
const express = require('express');
const { requireAuth } = require('../math-app/middleware/auth');
const users = require('../math-app/repositories/users.repo');
const access = require('../shared/module-access');
const maths = require('./maths'), spelling = require('./spelling');

const router = express.Router();
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, LETTERS = /^[a-z']{1,40}$/;

router.use(requireAuth, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (req.session.role !== 'student') return res.status(403).json({ success: false, message: '只供學生使用' });
  next();
});

router.get('/', async (req, res, next) => {
  try {
    await access.ready();
    const id = req.session.studentId, open = module => !access.isHiddenFor(req, module);
    const [user, sets, words] = await Promise.all([users.findById(id), open('math') ? maths.issue(id) : [], open('english') ? spelling.lists(id) : []]);
    res.json({ success: true, owner: { id, name: user?.name || '' }, sets, words });
  } catch (error) { next(error); }
});

// `owner` must be the pupil signed in now: iPads are shared. Work done before a module was closed still counts.
router.post('/', async (req, res, next) => {
  try {
    const { owner, sets = [], words = [] } = req.body || {}, id = req.session.studentId;
    if (owner !== id) return res.status(409).json({ success: false, message: '這些練習屬於另一位同學' });
    if (!Array.isArray(sets) || !Array.isArray(words) || sets.length > 12 || words.length > 60) return res.status(400).json({ success: false, message: '資料不正確' });
    // Every set comes back by name, marked or refused with the reason: the App keeps what is not named.
    const marked = [], refused = [];
    for (const one of sets) {
      const name = typeof one?.set === 'string' ? one.set.slice(0, 64) : null, result = await maths.hand(id, one || {});
      if (result.refused) refused.push({ set: name, reason: result.refused }); else marked.push({ ...result, set: name });
    }
    const spelt = { saved: 0, kept: 0, gone: 0 };
    for (const row of words) spelt[row && ID.test(row.list) && ID.test(row.item) && LETTERS.test(row.presses) ? await spelling.save(id, row) : 'gone']++;
    res.json({ success: true, marked, refused, words: spelt });
  } catch (error) { next(error); }
});

module.exports = router;
