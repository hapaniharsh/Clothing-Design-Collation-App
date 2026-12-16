import { AsyncLocalStorage } from 'node:async_hooks';
import { DatabaseSync } from 'node:sqlite';
import { schema } from './database-schema.mjs';
import { postgres, sqlForPostgres } from './postgres.mjs';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import * as seeds from './catalog.mjs';

const directory = resolve(process.env.DATA_DIR || 'data');
const originals = resolve(directory, 'originals');
const images = resolve(directory, 'images');
for (const path of [directory, originals, images]) mkdirSync(path, { recursive: true, mode: 0o700 });
const context = new AsyncLocalStorage();
const pool = process.env.SUPABASE_DATABASE_URL ? await postgres() : null;
const db = pool ? null : new DatabaseSync(resolve(directory, 'marketplace.sqlite'));
if (db) {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  db.exec(schema);
  if (!db.prepare('PRAGMA table_info(entitlements)').all().some(column=>column.name==='source')) {
    db.exec("ALTER TABLE entitlements ADD COLUMN source TEXT NOT NULL DEFAULT 'demo'");
  }
  if (!db.prepare('PRAGMA table_info(purchases)').all().some(column=>column.name==='revoked')) {
    db.exec('ALTER TABLE purchases ADD COLUMN revoked INTEGER NOT NULL DEFAULT 0');
  }
  if (!db.prepare('PRAGMA table_info(transactions)').all().some(column=>column.name==='product_name')) {
    db.exec("ALTER TABLE transactions ADD COLUMN product_name TEXT NOT NULL DEFAULT ''");
  }
}

// Prevent unrelated requests from using the SQLite connection while a transaction is open.
let sqliteTail = Promise.resolve();
function queueSqlite(operation) {
  const next = sqliteTail.then(operation);
  sqliteTail = next.catch(() => {});
  return next;
}

function query(operation, sql, params) {
  const client = context.getStore();
  if (!pool) {
    const execute = () => db.prepare(sql)[operation](...params);
    return client ? execute() : queueSqlite(execute);
  }
  if (operation === 'run' && !client) return tx(() => query(operation, sql, params));
  return (client || pool).query(sqlForPostgres(sql), params).then(result => {
    if (operation === 'run') return {changes: result.rowCount};
    return operation === 'all' ? result.rows : result.rows[0];
  });
}
const all = (sql,...params) => query('all',sql,params);
const one = (sql,...params) => query('get',sql,params);
const run = (sql,...params) => query('run',sql,params);

function tx(operation) {
  if (context.getStore()) throw new Error('Nested database transactions are unsupported.');
  if (!pool) return queueSqlite(async () => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const value = await context.run(db, operation);
      db.exec('COMMIT');
      return value;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
  return postgresTransaction(operation);
}

async function postgresTransaction(operation) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query('BEGIN');
    // Match SQLite's single-writer behavior across server processes.
    await client.query('SELECT pg_advisory_xact_lock(1314146643, 1)');
    const value = await context.run(client, operation);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}

const find = async (section,key) => {
  const row = await one('SELECT data FROM catalog WHERE section=? AND id=?',section,key);
  return row && JSON.parse(row.data);
};
const list = async section => (await all('SELECT data FROM catalog WHERE section=? ORDER BY rowid',section)).map(row=>JSON.parse(row.data));
const save = (section,key,value) => run('INSERT INTO catalog (section,id,data) VALUES (?,?,?) ON CONFLICT(section,id) DO UPDATE SET data=excluded.data',section,key,JSON.stringify(value));
const seeded = () => one("SELECT key FROM metadata WHERE key='seed'");
if (!await seeded()) await tx(async () => {
  if (await seeded()) return;
  for (const [section,values] of Object.entries(seeds)) for (const value of values) await save(section,value.id,value);
  await run("INSERT INTO metadata VALUES ('seed')");
});
export { originals, images, all, one, run, tx, find, list, save };
