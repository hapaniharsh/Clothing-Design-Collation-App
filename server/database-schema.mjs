export const schema = `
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
`;
