import { readFileSync } from 'node:fs';
import pg from 'pg';
import { schema } from './database-schema.mjs';

const privateSchema = 'mtanish_private';

export function sqlForPostgres(sql) {
  let param = 0;
  return sql.replace(/json_extract\(data,'\$.method'\)|'(?:''|[^'])*'|\b(?:user|rowid)\b|\?/g, token => {
    if (token === '?') return '$' + ++param;
    if (token === 'user') return '"user"';
    if (token === 'rowid') return 'row_sequence';
    if (token.startsWith('json_extract')) return "(data::jsonb ->> 'method')";
    return token;
  });
}

export async function postgres() {
  const connection = process.env.SUPABASE_DATABASE_URL;
  if (!connection || !URL.canParse(connection)) {
    throw new Error('Set SUPABASE_DATABASE_URL to the server-only PostgreSQL connection string.');
  }
  const url = new URL(connection);
  if (!['postgres:','postgresql:'].includes(url.protocol) || !url.hostname || !url.username || !url.password) {
    throw new Error('SUPABASE_DATABASE_URL must be a PostgreSQL connection string with credentials.');
  }
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  const disableTls = local && url.searchParams.get('sslmode') === 'disable';
  url.search = '';
  const ca = process.env.SUPABASE_DB_CA_FILE;
  const pool = new pg.Pool({
    connectionString:url.toString(),
    ssl:disableTls ? false : {rejectUnauthorized:true,...(ca ? {ca:readFileSync(ca,'utf8')} : {})},
    max:10,
    connectionTimeoutMillis:10000,
    types:{getTypeParser(oid, format) {
      if (oid === 20) return value => {
        const number = Number(value);
        if (!Number.isSafeInteger(number)) throw new RangeError('Database number exceeds the supported integer range.');
        return number;
      };
      if (oid === 1700) return Number;
      return pg.types.getTypeParser(oid,format);
    }},
    onConnect:client => client.query('SET search_path TO ' + privateSchema)
  });
  pool.on('error',error=>console.error('PostgreSQL idle connection closed.',error.code));
  return pool;
}

export async function installSchema(client) {
  await client.query('CREATE SCHEMA IF NOT EXISTS ' + privateSchema);
  await client.query('REVOKE ALL ON SCHEMA ' + privateSchema + ' FROM PUBLIC');
  await client.query(sqlForPostgres(schema)
    .replace(/\bINTEGER\b/g,'BIGINT')
    .replace(/\bBLOB\b/g,'BYTEA'));
  await client.query(
    "ALTER TABLE entitlements ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'demo';" +
    'ALTER TABLE purchases ADD COLUMN IF NOT EXISTS revoked BIGINT NOT NULL DEFAULT 0;' +
    "ALTER TABLE transactions ADD COLUMN IF NOT EXISTS product_name TEXT NOT NULL DEFAULT '';"
  );
  for (const table of ['catalog','contact_messages','transactions']) {
    await client.query('ALTER TABLE ' + table + ' ADD COLUMN IF NOT EXISTS row_sequence BIGINT GENERATED ALWAYS AS IDENTITY');
  }
}
