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
-- 0.6.0 social: public profile card, friends, coach links and invite codes.
CREATE TABLE IF NOT EXISTS social_profiles (
  user_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  ring TEXT NOT NULL DEFAULT 'violet',
  badges INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS friends (
  user_id TEXT NOT NULL,
  friend_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, friend_id)
);
CREATE TABLE IF NOT EXISTS coach_links (
  coach_id TEXT NOT NULL,
  trainee_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (coach_id, trainee_id)
);
CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS invites_owner ON invites(user_id, kind);
CREATE INDEX IF NOT EXISTS coach_links_trainee ON coach_links(trainee_id);
