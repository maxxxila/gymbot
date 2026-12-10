CREATE TABLE IF NOT EXISTS accounts (
  user_id TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS account_backups (
  user_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  state TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, revision)
);
-- 0.5.4 usage statistics: numeric Telegram ID and timestamps only.
CREATE TABLE IF NOT EXISTS app_users (
  user_id TEXT PRIMARY KEY,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS bot_users (
  user_id TEXT PRIMARY KEY,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS app_users_last_seen ON app_users(last_seen);
CREATE INDEX IF NOT EXISTS bot_users_last_seen ON bot_users(last_seen);
