// Database access. Uses Postgres (Neon, Vercel Postgres, any Postgres) when
// DATABASE_URL / POSTGRES_URL is set; otherwise an embedded PGlite database
// in ./.data so the app runs locally with zero setup.
//
// q(sql, params)      -> rows          ("?" placeholders, converted to $1..$n)
// one(sql, params)    -> first row | null
// tx(async (q, one) => …)              runs inside a transaction
'use strict';

const fs = require('fs');
const path = require('path');

const NUMERIC = 1700;
const INT8 = 20;
const TIMESTAMP = 1114;
const TIMESTAMPTZ = 1184;
const DATE = 1082;

let ready = null;
let impl = null;

function databaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || '';
}

// "?" -> "$1, $2, …"  (SQL in this app never contains a literal "?")
function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + ++i);
}

async function createPg(url) {
  const { Pool, types } = require('pg');
  types.setTypeParser(NUMERIC, (v) => (v === null ? null : Number(v)));
  types.setTypeParser(INT8, (v) => (v === null ? null : Number(v)));
  types.setTypeParser(TIMESTAMP, (v) => v);
  types.setTypeParser(TIMESTAMPTZ, (v) => v);
  types.setTypeParser(DATE, (v) => v);

  // TLS is configured explicitly; drop libpq-only params pg doesn't need.
  const u = new URL(url);
  const local = ['localhost', '127.0.0.1'].includes(u.hostname);
  ['sslmode', 'channel_binding', 'sslrootcert'].forEach((p) => u.searchParams.delete(p));
  const pool = new Pool({
    connectionString: u.toString(),
    ssl: local ? false : { rejectUnauthorized: true },
    max: Number(process.env.DB_POOL_MAX || 3),
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
  });
  return {
    kind: 'postgres',
    async query(sql, params = []) {
      return (await pool.query(toPg(sql), params)).rows;
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const q = async (sql, params = []) => (await client.query(toPg(sql), params)).rows;
        const result = await fn(q, async (sql, params) => (await q(sql, params))[0] || null);
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

async function createPglite() {
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR || path.join(__dirname, '..', '..', '.data', 'pglite');
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const parsers = {
    [NUMERIC]: (v) => (v === null ? null : Number(v)),
    [INT8]: (v) => (v === null ? null : Number(v)),
    [TIMESTAMP]: (v) => v,
    [TIMESTAMPTZ]: (v) => v,
    [DATE]: (v) => v,
  };
  const db = new PGlite(dir, { parsers });
  await db.waitReady;
  // PGlite runs one statement at a time; serialise transactions.
  let chain = Promise.resolve();
  return {
    kind: 'pglite',
    async query(sql, params = []) {
      return (await db.query(toPg(sql), params)).rows;
    },
    async exec(sql) {
      await db.exec(sql);
    },
    tx(fn) {
      const run = chain.then(() =>
        db.transaction(async (t) => {
          const q = async (sql, params = []) => (await t.query(toPg(sql), params)).rows;
          return fn(q, async (sql, params) => (await q(sql, params))[0] || null);
        })
      );
      chain = run.catch(() => {});
      return run;
    },
  };
}

async function init() {
  if (impl) return impl;
  if (!ready) {
    ready = (async () => {
      const url = databaseUrl();
      if (!url && process.env.VERCEL) {
        const e = new Error('No database is connected. In Vercel, open this project → Storage → Create Database → Neon (Postgres), connect it, then redeploy.');
        e.code = 'NO_DATABASE';
        throw e;
      }
      const d = url ? await createPg(url) : await createPglite();
      await d.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
      impl = d;
      return d;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

async function q(sql, params) {
  return (await init()).query(sql, params);
}
async function one(sql, params) {
  return (await q(sql, params))[0] || null;
}
async function tx(fn) {
  return (await init()).tx(fn);
}
async function kind() {
  return (await init()).kind;
}

module.exports = { q, one, tx, init, kind, databaseUrl };
