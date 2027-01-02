'use strict';

// Modules create their own tables, indexes and columns on first use after each
// boot. Postgres takes a table lock for CREATE INDEX IF NOT EXISTS and
// ALTER TABLE ... ADD COLUMN IF NOT EXISTS *before* it notices the object
// already exists, so every deploy briefly blocked writes (and for ALTER TABLE,
// reads) on busy tables such as PetCurrencyLedger. This guard drops those
// statements when the catalog already has the object, using one lock-free
// catalog read, and runs everything else exactly as written.

const SCHEMA_HINT = /\b(?:CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?IF\s+NOT\s+EXISTS|ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS)\b/i;

// Split a script on top-level semicolons, keeping strings, quoted identifiers,
// dollar-quoted bodies (DO blocks, functions) and comments intact.
function splitStatements(sql) {
  const statements = [];
  let start = 0, i = 0;
  while (i < sql.length) {
    const ch = sql[i], next = sql[i + 1];
    if (ch === "'" || ch === '"') {
      i++;
      while (i < sql.length) {
        if (sql[i] === ch) { if (sql[i + 1] === ch) { i += 2; continue; } break; }
        i++;
      }
      i++;
    } else if (ch === '-' && next === '-') {
      const end = sql.indexOf('\n', i);
      i = end === -1 ? sql.length : end + 1;
    } else if (ch === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? sql.length : end + 2;
    } else if (ch === '$') {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i));
      if (tag) {
        const end = sql.indexOf(tag[0], i + tag[0].length);
        i = end === -1 ? sql.length : end + tag[0].length;
      } else i++;
    } else if (ch === ';') {
      statements.push(sql.slice(start, i + 1));
      start = ++i;
    } else i++;
  }
  if (sql.slice(start).trim()) statements.push(sql.slice(start));
  return statements;
}

// Strip leading comments so the statement's own keywords can be matched.
function body(statement) {
  let text = statement.trimStart();
  for (;;) {
    if (text.startsWith('--')) { const end = text.indexOf('\n'); text = end === -1 ? '' : text.slice(end + 1).trimStart(); }
    else if (text.startsWith('/*')) { const end = text.indexOf('*/'); text = end === -1 ? '' : text.slice(end + 2).trimStart(); }
    else return text;
  }
}

const IDENT = String.raw`(?:"(?:[^"]|"")+"|[A-Za-z_][A-Za-z0-9_$]*)`;
const QUALIFIED = String.raw`${IDENT}(?:\s*\.\s*${IDENT})?`;
const INDEX_RE = new RegExp(String.raw`^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?IF\s+NOT\s+EXISTS\s+(${IDENT})\s+ON\s+(?:ONLY\s+)?(${QUALIFIED})`, 'i');
const ALTER_RE = new RegExp(String.raw`^ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(${QUALIFIED})\s+([\s\S]*?);?\s*$`, 'i');
const ADD_COLUMN_RE = new RegExp(String.raw`^ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS\s+(${IDENT})(?=\s|$)`, 'i');

// Column names as Postgres stores them: unquoted folds to lower case.
const columnName = ident => ident.startsWith('"') ? ident.slice(1, -1).replace(/""/g, '"') : ident.toLowerCase();
// to_regclass() parses identifier text itself, quoting included.
const schemaOf = qualified => { const parts = qualified.split(/\s*\.\s*/); return parts.length === 2 ? parts[0] : null; };

// Split ALTER TABLE subcommands on top-level commas only; column definitions
// carry commas inside NUMERIC(5,2), CHECK (...) and DEFAULT f(a, b).
function subcommands(text) {
  const parts = [];
  let depth = 0, start = 0, quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) { parts.push(text.slice(start, i).trim()); start = i + 1; }
  }
  parts.push(text.slice(start).trim());
  return parts.filter(Boolean);
}

// Returns the catalog facts a statement depends on, or null when the statement
// is not one this guard may skip (it then always runs).
function analyse(statement) {
  const text = body(statement);
  const index = INDEX_RE.exec(text);
  if (index) {
    const schema = schemaOf(index[2]);
    return { indexes: [schema ? `${schema}.${index[1]}` : index[1]], columns: [] };
  }
  const alter = ALTER_RE.exec(text);
  if (!alter) return null;
  const columns = [];
  for (const part of subcommands(alter[2])) {
    const add = ADD_COLUMN_RE.exec(part);
    if (!add) return null; // any other subcommand (constraint, type change...) must still run
    columns.push([alter[1], columnName(add[1])]);
  }
  return columns.length ? { indexes: [], columns } : null;
}

const CATALOG_SQL = `
  SELECT
    COALESCE((SELECT array_agg(to_regclass(n) IS NOT NULL ORDER BY o)
              FROM unnest($1::text[]) WITH ORDINALITY AS i(n, o)), '{}') AS indexes,
    COALESCE((SELECT array_agg(EXISTS (
                SELECT 1 FROM pg_attribute a
                WHERE a.attrelid = to_regclass(c.r) AND a.attname = c.n AND a.attnum > 0 AND NOT a.attisdropped
              ) ORDER BY c.o)
              FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS c(r, n, o)), '{}') AS columns`;

/**
 * Run a schema script, leaving out index/column statements whose object the
 * catalog already has. Any catalog failure falls back to the original script.
 */
async function runSchema(query, sql) {
  const statements = splitStatements(sql);
  const facts = statements.map(analyse);
  const indexes = facts.flatMap(fact => fact?.indexes || []);
  const columns = facts.flatMap(fact => fact?.columns || []);
  if (!indexes.length && !columns.length) return query(sql);
  let existing;
  try {
    const { rows: [row] } = await query(CATALOG_SQL, [indexes, columns.map(([table]) => table), columns.map(([, name]) => name)]);
    existing = { indexes: row.indexes, columns: row.columns };
  } catch {
    return query(sql);
  }
  let indexAt = 0, columnAt = 0;
  const remaining = statements.filter((statement, n) => {
    const fact = facts[n];
    if (!fact) return true;
    // map, not every: each fact must advance the cursor even after a miss.
    const indexDone = fact.indexes.map(() => existing.indexes[indexAt++] === true).every(Boolean);
    const columnsDone = fact.columns.map(() => existing.columns[columnAt++] === true).every(Boolean);
    return !(indexDone && columnsDone);
  });
  if (remaining.length === statements.length) return query(sql);
  const script = remaining.map(statement => statement.trim()).filter(statement => statement && statement !== ';').join('\n');
  if (!body(script).replace(/;/g, '').trim()) return { command: 'SKIP', rowCount: 0, rows: [], fields: [] };
  return query(script);
}

/** Route parameterless schema scripts sent through pool.query via runSchema. */
function guardPool(pool) {
  const query = pool.query.bind(pool);
  pool.query = function (text, params, callback) {
    if (typeof text === 'string' && params === undefined && callback === undefined && SCHEMA_HINT.test(text)) {
      return runSchema(query, text);
    }
    return query(text, params, callback);
  };
  return pool;
}

module.exports = { guardPool, runSchema, splitStatements, analyse };
