import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { postgres, installSchema } from './postgres.mjs';

const tables = [
  'catalog','metadata','users','sessions','lists','purchases','entitlements',
  'transactions','payments','auth_attempts','password_resets','newsletter_subscriptions',
  'contact_messages','profile_avatars','reviews'
];

async function importSqlite(client, source) {
  for (const table of tables) {
    if ((await client.query('SELECT 1 FROM ' + table + ' LIMIT 1')).rowCount) {
      throw new Error('SQLite import requires an empty destination. No existing rows were changed.');
    }
  }
  const existing = new Set(source.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row=>row.name));
  for (const table of ['catalog','metadata','users','purchases','payments','transactions']) {
    if (!existing.has(table)) throw new Error('The source file is missing the M Tanish table ' + table + '.');
  }
  for (const table of tables) {
    if (!existing.has(table)) continue;
    const columns = source.prepare('PRAGMA table_info(' + table + ')').all().map(column=>column.name);
    const fieldList = columns.map(column=>'"' + column.replaceAll('"','""') + '"').join(',');
    const values = columns.map((_,index)=>'$' + (index+1)).join(',');
    const insert = 'INSERT INTO ' + table + ' (' + fieldList + ') VALUES (' + values + ')';
    for (const row of source.prepare('SELECT * FROM ' + table + ' ORDER BY rowid').iterate()) {
      await client.query(insert,columns.map(column=>{
        const value = row[column];
        return value instanceof Uint8Array ? Buffer.from(value) : value;
      }));
    }
  }
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--from-sqlite' || !existsSync(args[1]))) {
  throw new Error('Usage: npm run db:setup [-- --from-sqlite path/to/marketplace.sqlite]');
}
const source = args.length ? new DatabaseSync(args[1],{readOnly:true}) : null;
const pool = await postgres();
try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(1314146643, 1)');
    await installSchema(client);
    if (source) {
      source.exec('BEGIN');
      await importSqlite(client,source);
    }
    await client.query('COMMIT');
    console.log(source ? 'PostgreSQL schema created and SQLite data imported.' : 'PostgreSQL schema is ready.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} finally {
  source?.close();
  await pool.end();
}
