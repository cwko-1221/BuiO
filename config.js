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
// Falling back to the JSON store is right for local development and catastrophic in
// production: the server starts cleanly, every student is served an empty world, and each
// write goes to a container-local file that is discarded on the next deploy. A missing
// connection string is far easier to diagnose as a refusal to boot than as silent data loss.
if (isProd && !supabaseUrl) {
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

// Modules taken off the platform without deleting code or data. Hidden modules
// disappear from the portal and their pages/APIs are closed. Reopen by setting
// HIDDEN_MODULES on the service (an empty value reopens everything).
const KNOWN_HIDEABLE = new Set(['chinese', 'english', 'phonics']);
const hiddenModules = Object.freeze((process.env.HIDDEN_MODULES ?? 'chinese,english,phonics')
  .split(',').map(id => id.trim().toLowerCase()).filter(id => KNOWN_HIDEABLE.has(id)));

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
  mockAuth: !isProd && process.env.MOCK_AUTH === '1',
  adminPassword: process.env.ADMIN_PASSWORD || null,
});
