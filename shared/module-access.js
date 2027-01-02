'use strict';

/**
 * Which modules are open. An administrator opens and closes them on the Admin
 * page; the choices are one JSON row in PlatformSettings ({ phonics: true }
 * means closed). A module nobody has set follows config.hiddenModules.
 *
 * Closing a module shuts its pages and its own API. Code and data stay. Some
 * addresses stay open because other parts of the platform use them:
 *  - pictures and scripts (anything with a file extension except .html), such
 *    as the pet pictures in the games and on the loading screen;
 *  - /api/stats, which also serves the student list and Missing Homework;
 *  - the Admin page's own settings under /api/homework;
 *  - `finish`: saving work already done, so answers waiting on a device are kept.
 */

const config = require('../config');
const store = require('../db/jsonStore');
const { getPool } = require('../math-app/db/database');
const { isApp, APP_EXCLUDED_MODULES } = require('./app-client.cjs');

const SETTING_KEY = 'moduleAccess';
const REFRESH_MS = 10000;

const MODULES = {
  buzzer: { pages: ['buzzer'], api: ['buzzer'] },
  'online-homework': { pages: ['online-homework'], api: ['online-homework'], finish: /^\/api\/online-homework\/mine\/./ },
  'ai-chat': { pages: ['ai-chat'], api: ['ai-chat'] },
  'class-games': { pages: ['class-games'], api: ['class-games'] },
  homework: { pages: ['homework'], api: ['homework'], keep: /^\/api\/homework\/(?:term-settings|subject-teachers)(?:\/|$)/, finish: /^\/api\/homework\/records\/?$/ },
  math: { pages: ['math', 'quiz.html', 'dashboard.html', 'teacher-topics.html', 'tag-picker.html'], api: ['quiz'], finish: /^\/api\/quiz\/(?:submit|answer)\/?$/ },
  'multiplication-checklist': { pages: ['multiplication-checklist'], api: ['multiplication-checklist'] },
  'science-lab': { pages: ['science-lab'], api: ['science-lab'] },
  'science-inquiry': { pages: ['science-inquiry'], api: ['science-inquiry'] },
  pet: { pages: ['pet'], api: ['pet'] },
  'pokemon-rpg': { pages: ['pokemon-rpg'], api: ['pokemon-rpg'] },
  whiteboard: { pages: ['whiteboard'], api: ['whiteboard'] },
  report: { pages: ['report.html', 'report-app'], api: ['report'] },
  chinese: { pages: ['chinese'], api: ['chinese'] },
  game: { pages: ['games', 'game', 'quiz-mode', 'tower-defense', 'arcade'], api: ['games', 'game', 'tower-defense', 'arcade'] },
  english: { pages: ['english'], api: ['english'] },
  phonics: { pages: ['phonics'], api: ['phonics'] },
};
const IDS = Object.keys(MODULES);

const byPage = new Map(), byApi = new Map();
for (const [id, module] of Object.entries(MODULES)) {
  for (const name of module.pages) byPage.set(name, id);
  for (const name of module.api) byApi.set(name, id);
}

/** The module an address belongs to, or null when it must stay open. */
function moduleFor(method, path) {
  // Express matches routes without regard to case, so this must as well.
  const lower = path.toLowerCase();
  const [, first, second] = lower.split('/');
  if (first === 'api') {
    const id = byApi.get(second);
    if (!id || MODULES[id].keep?.test(lower)) return null;
    if (!['GET', 'HEAD'].includes(method) && MODULES[id].finish?.test(lower)) return null;
    return id;
  }
  const extension = /\.([a-z0-9]+)$/.exec(lower)?.[1];
  if (extension && extension !== 'html') return null;
  return byPage.get(first) || null;
}

function clean(raw) {
  const out = {};
  if (raw && typeof raw === 'object') for (const id of IDS) if (typeof raw[id] === 'boolean') out[id] = raw[id];
  return out;
}
const parse = text => { try { return clean(JSON.parse(text)); } catch { return {}; } };

let choices = {}, readAt = 0, reading = null, writes = 0, loaded = false;

async function read() {
  if (config.db.mode !== 'postgres') return clean(store.load().platformSettings?.[SETTING_KEY]);
  try {
    const { rows } = await getPool().query('SELECT SettingValue AS value FROM PlatformSettings WHERE SettingKey = $1', [SETTING_KEY]);
    return rows[0] ? parse(rows[0].value) : {};
  } catch (error) {
    if (error?.code === '42P01') return {}; // a new database: no settings saved yet
    throw error;
  }
}

function refresh() {
  if (reading) return reading;
  const before = writes;
  reading = read().then(found => {
    // A choice saved while this read was under way is newer than what it found.
    if (before === writes) choices = found;
    loaded = true;
  }).catch(error => console.error('[modules]', JSON.stringify({ event: 'read-failed', code: error?.code || null })))
    .finally(() => { readAt = Date.now(); reading = null; });
  return reading;
}

const hidden = () => IDS.filter(id => choices[id] ?? config.hiddenModules.includes(id));
const isHidden = id => choices[id] ?? config.hiddenModules.includes(id);
/** The same for one visitor: the app and the review site never offer some modules, whatever the Admin page says. */
const excludesAppModules = req => isApp(req) || Boolean(config.review?.site);
const hiddenFor = req => excludesAppModules(req) ? [...new Set([...hidden(), ...APP_EXCLUDED_MODULES])] : hidden();
const isHiddenFor = (req, id) => isHidden(id) || (excludesAppModules(req) && APP_EXCLUDED_MODULES.includes(id));

/** Wait for the saved choices once after a start, but never hold up a visitor for a slow database. */
async function ready() {
  if (Date.now() - readAt < REFRESH_MS) return;
  const pending = refresh();
  if (!loaded) await Promise.race([pending, new Promise(resolve => setTimeout(resolve, 2500).unref())]);
}

async function setHidden(id, value) {
  const change = { [id]: Boolean(value) };
  if (config.db.mode === 'postgres') {
    const pool = getPool();
    await pool.query(`CREATE TABLE IF NOT EXISTS PlatformSettings (
      SettingKey VARCHAR(80) PRIMARY KEY, SettingValue TEXT NOT NULL, UpdatedAt TIMESTAMPTZ DEFAULT NOW())`);
    // Merged in the database, so two administrators cannot undo each other's change.
    const { rows } = await pool.query(`INSERT INTO PlatformSettings (SettingKey, SettingValue, UpdatedAt) VALUES ($1, $2, NOW())
      ON CONFLICT (SettingKey) DO UPDATE
      SET SettingValue = (PlatformSettings.SettingValue::jsonb || EXCLUDED.SettingValue::jsonb)::text, UpdatedAt = NOW()
      RETURNING SettingValue AS value`, [SETTING_KEY, JSON.stringify(change)]);
    choices = parse(rows[0].value);
  } else {
    const data = store.load();
    if (!data.platformSettings || typeof data.platformSettings !== 'object') data.platformSettings = {};
    choices = data.platformSettings[SETTING_KEY] = { ...clean(data.platformSettings[SETTING_KEY]), ...change };
    store.save();
  }
  writes++;
  loaded = true;
  readAt = Date.now();
  return hidden();
}

function middleware(req, res, next) {
  const id = moduleFor(req.method, req.path);
  if (!id) return next();
  ready().then(() => {
    if (!isHiddenFor(req, id)) return next();
    res.set('Cache-Control', 'no-store');
    if (req.path.toLowerCase().startsWith('/api/')) {
      return res.status(410).json({ success: false, code: 'MODULE_HIDDEN', message: '此功能暫時停用。' });
    }
    res.redirect(302, '/');
  }).catch(next);
}

module.exports = { IDS, hidden, hiddenFor, isHidden, isHiddenFor, middleware, moduleFor, ready, setHidden };
