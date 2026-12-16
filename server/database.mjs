import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import * as seeds from './catalog.mjs';

const directory = resolve(process.env.DATA_DIR || 'data');
const originals = resolve(directory, 'originals');
const images = resolve(directory, 'images');
for (const path of [directory, originals, images]) mkdirSync(path, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(resolve(directory, 'marketplace.sqlite'));
db.exec(`
  PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS catalog (section TEXT, id TEXT, data TEXT, PRIMARY KEY(section,id));
  CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL, wallet INTEGER NOT NULL DEFAULT 0, disabled INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE CASCADE, expires INTEGER);
  CREATE TABLE IF NOT EXISTS lists (user TEXT REFERENCES users(id) ON DELETE CASCADE, kind TEXT, item TEXT, PRIMARY KEY(user,kind,item));
  CREATE TABLE IF NOT EXISTS purchases (id TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE CASCADE, item TEXT, title TEXT, image TEXT, format TEXT, source TEXT, amount INTEGER, created TEXT, downloaded INTEGER NOT NULL DEFAULT 0, UNIQUE(user,item));
  CREATE TABLE IF NOT EXISTS entitlements (id TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE CASCADE, name TEXT, remaining INTEGER, expires TEXT);
  CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE CASCADE, description TEXT, amount INTEGER, method TEXT, date TEXT);
  CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE SET NULL, data TEXT, amount INTEGER, provider TEXT UNIQUE, status TEXT NOT NULL, date TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS auth_attempts (key TEXT PRIMARY KEY, count INTEGER, expires INTEGER);
  CREATE TABLE IF NOT EXISTS password_resets (
    token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS password_resets_by_user ON password_resets(user,expires);
  CREATE TABLE IF NOT EXISTS newsletter_subscriptions (email TEXT PRIMARY KEY, created TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
    phone TEXT NOT NULL, comment TEXT NOT NULL, created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS profile_avatars (user TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, mime TEXT NOT NULL, image BLOB NOT NULL);
  CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY, user TEXT REFERENCES users(id) ON DELETE CASCADE,
    item TEXT NOT NULL, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    body TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(user,item)
  );
  CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user);
  CREATE INDEX IF NOT EXISTS pending_payments_by_user ON payments(user,date) WHERE status='pending';
  CREATE INDEX IF NOT EXISTS marketplace_lists_by_kind ON lists(kind,item);
  CREATE INDEX IF NOT EXISTS orders_by_user_date ON purchases(user,created);
  CREATE INDEX IF NOT EXISTS transactions_by_user_date ON transactions(user,date);
`);
const all = (sql,...params) => db.prepare(sql).all(...params);
const one = (sql,...params) => db.prepare(sql).get(...params);
const run = (sql,...params) => db.prepare(sql).run(...params);
const tx = fn => {
  db.exec('BEGIN IMMEDIATE');
  try { const value = fn(); db.exec('COMMIT'); return value; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
};
if (!all('PRAGMA table_info(entitlements)').some(column=>column.name==='source')) {
  db.exec("ALTER TABLE entitlements ADD COLUMN source TEXT NOT NULL DEFAULT 'demo'");
}
if (!all('PRAGMA table_info(purchases)').some(column=>column.name==='revoked')) {
  db.exec('ALTER TABLE purchases ADD COLUMN revoked INTEGER NOT NULL DEFAULT 0');
}
if (!all('PRAGMA table_info(transactions)').some(column=>column.name==='product_name')) {
  db.exec("ALTER TABLE transactions ADD COLUMN product_name TEXT NOT NULL DEFAULT ''");
}
const find = (section,key) => {
  const row = one('SELECT data FROM catalog WHERE section=? AND id=?',section,key);
  return row && JSON.parse(row.data);
};
const list = section => all('SELECT data FROM catalog WHERE section=? ORDER BY rowid',section).map(row=>JSON.parse(row.data));
const save = (section,key,value) => run('INSERT INTO catalog VALUES (?,?,?) ON CONFLICT(section,id) DO UPDATE SET data=excluded.data',section,key,JSON.stringify(value));
const seeded = () => one("SELECT key FROM metadata WHERE key='seed'");
if (!seeded()) tx(() => {
  if (seeded()) return;
  for (const [section,values] of Object.entries(seeds)) for (const value of values) save(section,value.id,value);
  run("INSERT INTO metadata VALUES ('seed')");
});
export { originals, images, all, one, run, tx, find, list, save };
