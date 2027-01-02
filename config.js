'use strict';

require('dotenv').config({ quiet: true });

const rawEnv = String(process.env.NODE_ENV || '').trim().toLowerCase();
const env = rawEnv || 'development';
// A missing NODE_ENV is convenient for local startup, but it must not implicitly
// unlock developer-only mutation routes in a deployed process.
const isExplicitDevelopment = rawEnv === 'development';
const isProd = env === 'production';

function required(name) {
  const value = process.env[name];
  if (!value) {
    if (isProd) throw new Error(`Missing required env var: ${name}`);
    return null;
  }
  return value;
}

const supabaseUrl = process.env.SUPABASE_DB_URL || null;
// The demonstration school for App Review: invented pupils in a JSON file that is made anew at every
// start (scripts/make-review-data.cjs). It must never be able to reach the school's own database.
const reviewSite = process.env.REVIEW_SITE === '1';
if (reviewSite && ['SUPABASE_DB_URL', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].some(name => process.env[name])) throw new Error('REVIEW_SITE=1 must not be used with a database address or key');
if (reviewSite && !process.env.BUIO_JSON_DB_FILE) throw new Error('REVIEW_SITE=1 needs BUIO_JSON_DB_FILE');
// Falling back to the JSON store is right for local development and catastrophic in
// production: the server starts cleanly, every student is served an empty world, and each
// write goes to a container-local file that is discarded on the next deploy. A missing
// connection string is far easier to diagnose as a refusal to boot than as silent data loss.
if (isProd && !supabaseUrl && !reviewSite) {
  throw new Error('SUPABASE_DB_URL is required in production (without it the server would silently use the local JSON store and lose all writes)');
}
const mode = supabaseUrl ? 'postgres' : 'json';

const sessionSecret =
  process.env.SESSION_SECRET ||
  (isProd
    ? (() => { throw new Error('SESSION_SECRET is required in production'); })()
    : 'dev-only-do-not-use-in-prod');

const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

// Keep students signed in across the school year. This remains configurable for
// schools that want a shorter device-session lifetime.
const configuredSessionDays = Number.parseInt(process.env.SESSION_MAX_AGE_DAYS || '365', 10);
const sessionMaxAgeDays = Number.isFinite(configuredSessionDays) && configuredSessionDays >= 1 && configuredSessionDays <= 730
  ? configuredSessionDays
  : 365;

// Modules that start closed. The Admin page opens and closes modules from then
// on, and its choice wins over this list (shared/module-access.js).
const hiddenModules = Object.freeze((process.env.HIDDEN_MODULES ?? 'chinese,english,phonics,pokemon-rpg')
  .split(',').map(id => id.trim().toLowerCase()).filter(Boolean));

module.exports = Object.freeze({
  env,
  hiddenModules,
  isExplicitDevelopment,
  isProd,
  port: Number(process.env.PORT) || 3000,
  db: { mode, supabaseUrl },
  session: {
    secret: sessionSecret,
    secure: isProd,
    maxAge: sessionMaxAgeDays * 24 * 60 * 60 * 1000,
  },
  cors: {
    origins: corsOrigins,
  },
  // Domain whose app. and app2. hosts share one login (shared/site-route.cjs).
  // Retired hostnames whose visitors are moved to app.<siteDomain>. Empty: off.
  moveFromHosts: (process.env.MOVE_FROM_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
  siteDomain: (process.env.SITE_DOMAIN ?? 'buioplatform.com').trim().toLowerCase(),
  // On the school's own site: these account names are led to the review site. Empty: off.
  review: Object.freeze({
    site: reviewSite,
    accounts: Object.freeze(reviewSite ? [] : (process.env.REVIEW_ACCOUNTS || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean)),
    url: /^https:\/\/[a-z0-9.-]+$/.test(process.env.REVIEW_SITE_URL || '') ? process.env.REVIEW_SITE_URL : '',
  }),
  mockAuth: !isProd && process.env.MOCK_AUTH === '1',
  adminPassword: process.env.ADMIN_PASSWORD || null,
});
