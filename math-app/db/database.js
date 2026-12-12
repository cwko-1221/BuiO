'use strict';

const { Pool } = require('pg');
const config = require('../../config');
const { instrumentPool, measurePhase } = require('../../shared/request-metrics');
const { guardPool } = require('../../shared/schema-guard');

let pool = null;

const TRANSIENT_NODE_CODES = new Set([
  'ECONNABORTED',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'ETIMEDOUT',
]);

const TRANSIENT_POSTGRES_CODES = new Set([
  '08000', // connection exception
  '08001', // unable to connect
  '08003', // connection does not exist
  '08004', // connection rejected
  '08006', // connection failure
  '08007', // transaction resolution unknown
  '08P01', // protocol violation
  '57P01', // admin shutdown
  '57P02', // crash shutdown
  '57P03', // cannot connect now
]);

function boundedInteger(name, fallback, min, max) {
  const value = Number.parseInt(process.env[name] || String(fallback), 10);
  return Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

// Retries are deliberately limited to read-only/idempotent operations. Retrying an
// arbitrary write after a broken connection could duplicate a side effect whose commit
// already reached Postgres but whose response was lost.
const dbRetryAttempts = boundedInteger('DB_RETRY_ATTEMPTS', 2, 0, 5);
const dbRetryBackoffMs = boundedInteger('DB_RETRY_BACKOFF_MS', 250, 0, 2000);
const dbSlowQueryMs = boundedInteger('DB_SLOW_QUERY_MS', 1000, 0, 60000);
const clientMs = boundedInteger('DB_QUERY_TIMEOUT_MS', 25000, 1000, 300000);
const readMs = Math.min(clientMs, boundedInteger('DB_READ_TIMEOUT_MS', 8000, 1000, 300000));
const writeMs = Math.min(clientMs - 250, boundedInteger('DB_STATEMENT_TIMEOUT_MS', 15000, 500, 300000));
const reportMs = boundedInteger('DB_REPORT_TIMEOUT_MS', 30000, 1000, 300000);
const lockMs = boundedInteger('DB_LOCK_TIMEOUT_MS', 3000, 100, 30000);

function errorText(error) {
  return String(error?.message || error || 'Unknown database error')
    .split('\n')[0]
    .slice(0, 240);
}

function isTransientDatabaseError(error) {
  const nodeCode = String(error?.code || '');
  const postgresCode = String(error?.code || '');
  if (TRANSIENT_NODE_CODES.has(nodeCode) || TRANSIENT_POSTGRES_CODES.has(postgresCode)) return true;
  return /connection terminated unexpectedly|server closed the connection|socket hang up|connection timeout|timeout expired|query read timeout|timed out|could not connect/i.test(errorText(error));
}

function dbLog(level, event, details) {
  const line = JSON.stringify({ event, ...details });
  if (level === 'error') console.error(`[db] ${line}`);
  else console.warn(`[db] ${line}`);
}

function elapsedMs(started) {
  return Number(process.hrtime.bigint() - started) / 1e6;
}

function getPool() {
  if (config.db.mode !== 'postgres') return null;
  if (!pool) {
    // Render and Supabase are both in Singapore. Keep the pool bounded and
    // measure acquisition separately from SQL before changing its capacity.
    pool = instrumentPool(new Pool({
      connectionString: config.db.supabaseUrl,
      ssl: { rejectUnauthorized: false },
      max: 10,
      keepAlive: true,
      idleTimeoutMillis: 60000,
      connectionTimeoutMillis: 15000,
      // Client-side deadline: works through Supavisor, which can reject server
      // startup parameters such as statement_timeout. A timed-out query errors
      // instead of holding the request and a pool slot indefinitely.
      query_timeout: clientMs,
    }));
    // Runtime CREATE INDEX / ADD COLUMN IF NOT EXISTS lock their table even when
    // the object exists; skip those once the catalog confirms it.
    guardPool(pool);
    pool.on('error', err => {
      dbLog('error', 'pool_error', {
        code: err?.code || null,
        message: errorText(err),
        retryable: isTransientDatabaseError(err),
      });
    });
  }
  return pool;
}

/**
 * Run a read-only/idempotent query with bounded retries for transient network or
 * Postgres availability failures. Query text and parameters are intentionally not
 * logged because parameters can contain student identifiers or other private data.
 */
async function queryWithRetry(text, params = [], { label = 'query' } = {}) {
  if (config.db.mode !== 'postgres') {
    throw new Error('queryWithRetry is only available in postgres mode');
  }

  const totalAttempts = dbRetryAttempts + 1;
  let lastError;
  for (let attempt = 1; attempt <= totalAttempts; attempt++) {
    const started = process.hrtime.bigint();
    try {
      const result = await getPool().query({ text, values: params, query_timeout: readMs });
      const durationMs = Math.round(elapsedMs(started));
      if (durationMs >= dbSlowQueryMs) {
        dbLog('warn', 'slow_query', { label, attempt, durationMs });
      }
      return result;
    } catch (error) {
      const durationMs = Math.round(elapsedMs(started));
      const retryable = isTransientDatabaseError(error);
      lastError = error;
      dbLog('error', 'query_error', {
        label,
        attempt,
        totalAttempts,
        durationMs,
        code: error?.code || null,
        retryable,
        message: errorText(error),
      });
      if (!retryable || attempt >= totalAttempts) break;
      const delayMs = dbRetryBackoffMs * (2 ** (attempt - 1));
      if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  if (lastError && isTransientDatabaseError(lastError)) {
    lastError.retryable = true;
  }
  throw lastError;
}

async function withTransaction(fn, { report = false } = {}) {
  if (config.db.mode !== 'postgres') {
    return fn({ query: async () => ({ rows: [] }) });
  }
  return measurePhase('transaction', async () => {
    const client = await getPool().connect();
    let broken = false;
    try {
      // One round trip. LOCAL settings disappear on commit or rollback, even
      // when a transaction pooler reuses this connection for another request.
      const statementMs = report ? reportMs : writeMs;
      await client.query(`BEGIN; SET LOCAL statement_timeout = ${statementMs}; SET LOCAL lock_timeout = ${Math.min(statementMs, lockMs)}`);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      // A timed-out or dropped connection must not return to the pool, where
      // the next request would inherit its stale state.
      broken = isTransientDatabaseError(e);
      // A transport timeout can leave a running statement ahead of ROLLBACK.
      // Discard the socket immediately. Server cancellations can roll back normally.
      if (!broken) {
        try { await client.query('ROLLBACK'); } catch { broken = true; }
      }
      if (e?.code === '55P03' || (e?.code === '57014' && /statement timeout/i.test(e.message))) e.retryable = true;
      throw e;
    } finally {
      client.release(broken);
    }
  });
}

// Report SQL gets its own budget. Do not hold a connection during Excel work.
function reportQuery(text, values) {
  return withTransaction(client => client.query({ text, values, query_timeout: reportMs + 2000 }), { report: true });
}

// A diagnostic must not wait through the normal retry budget. Destroy an
// acquired connection on timeout, and return a late acquisition to the pool.
async function queryWithDeadline(text, params = [], timeoutMs = 3000) {
  let client, expired = false, released = false, timer;
  const release = destroy => { if (client && !released) { released = true; client.release(destroy); } };
  const work = (async () => {
    client = await getPool().connect();
    if (expired) { release(false); return; }
    try { return await client.query(text, params); }
    finally { release(expired); }
  })();
  try {
    return await Promise.race([work, new Promise((_, reject) => {
      timer = setTimeout(() => {
        expired = true;
        release(true);
        reject(Object.assign(new Error('Database diagnostic timed out'), { retryable: true, code: 'ETIMEDOUT' }));
      }, timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}

async function close() {
  if (pool) { await pool.end(); pool = null; }
}

module.exports = {
  getPool,
  queryWithRetry,
  queryWithDeadline,
  withTransaction,
  reportQuery,
  close,
  isTransientDatabaseError,
};
