'use strict';

const express = require('express');
const config = require('../../config');
const setsRepo = require('../../game-app/repositories/questionSets.repo');
const demoSet = require('../../game-app/lib/demoSet');
const crystalSet = require('../../tower-defense-app/lib/defaultQuestions');

const { GAMES } = require('../../arcade-app/games');
// A bank with four choices to every question works with every game; the others only with the climb.
const ALL_GAMES = ['climb', 'tower-defense', 'quiz', ...GAMES.map(game => game.id)];

const router = express.Router();

function isPreview(req) {
  return !config.isProd && req.get('x-buio-preview') === '1';
}

function requireTeacherOrPreview(req, res, next) {
  if (req.session?.studentId && req.session.role === 'teacher') return next();
  if (isPreview(req)) return next();
  return res.status(403).json({ success: false, message: '只有老師可以選擇課堂題庫。' });
}

function publicBuiltin(set) {
  return {
    id: set.id,
    title: set.title,
    grade: null,
    subject: null,
    questionCount: set.questions.length,
    builtin: true,
    games: ALL_GAMES,
  };
}

router.get('/sets', requireTeacherOrPreview, async (req, res, next) => {
  try {
    const available = [publicBuiltin(demoSet), publicBuiltin(crystalSet)];
    if (req.session?.role === 'teacher' && setsRepo.pgAvailable()) {
      const rows = await setsRepo.listSets(req.session.studentId, { includeCompatibility: true });
      available.push(...rows.map(({ supportsFourChoiceGames, ...row }) => ({
        ...row,
        builtin: false,
        games: supportsFourChoiceGames ? ALL_GAMES : ['climb'],
      })));
    }
    res.json({ success: true, sets: available, dbAvailable: setsRepo.pgAvailable() });
  } catch (error) { next(error); }
});

// Each game owns its in-memory rooms. Read the same snapshots in one request
// so a classroom polling together does not open three connections per pupil.
router.registerRooms = (app, roomSources) => {
  app.get('/api/games/rooms', (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!req.session?.studentId && !(config.isExplicitDevelopment && isPreview(req))) {
      return res.status(401).json({ success: false, message: '請先登入平台。' });
    }
    const sessions = {};
    for (const [game, listSessions] of Object.entries(roomSources)) {
      try {
        sessions[game] = listSessions().map(({ code, hostName, phase, players, setTitle }) => ({
          code, hostName, phase, players, setTitle,
        }));
      } catch (error) {
        sessions[game] = null;
        console.error('[game-hub] Room snapshot failed', game, error);
      }
    }
    return res.json({ success: true, sessions });
  });
};

module.exports = router;
