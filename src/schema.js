// 資料庫結構。Worker 第一次被呼叫時自動建立，不需要另外執行 migration。
export const SCHEMA_VERSION = '3';

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    reply_count INTEGER NOT NULL DEFAULT 0,
    like_count INTEGER NOT NULL DEFAULT 0,
    bug_type TEXT,
    bug_status TEXT,
    ref_question TEXT,
    ref_answer TEXT)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_game ON posts(game, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_posts_cat ON posts(game, category, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS replies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_replies_post ON replies(post_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS likes (
    post_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    PRIMARY KEY (post_id, user_id))`,
  `CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    game TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    sources TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_fav_user ON favorites(user_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS progress (
    user_id INTEGER NOT NULL,
    game TEXT NOT NULL,
    stage TEXT NOT NULL,
    PRIMARY KEY (user_id, game, stage))`,
  `CREATE TABLE IF NOT EXISTS usage (
    day TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    ai_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, user_id))`,
  `CREATE TABLE IF NOT EXISTS rate (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    window_start INTEGER NOT NULL)`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS kb USING fts5(
    game UNINDEXED, page, heading, body,
    url UNINDEXED, revid UNINDEXED, fetched UNINDEXED,
    tokenize = 'porter unicode61')`,
  `CREATE TABLE IF NOT EXISTS kb_pages (
    game TEXT NOT NULL,
    page TEXT NOT NULL,
    revid INTEGER,
    fetched TEXT,
    chunks INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (game, page))`,
  `CREATE TABLE IF NOT EXISTS flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target_type TEXT NOT NULL,
    target_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    resolved INTEGER NOT NULL DEFAULT 0,
    UNIQUE (target_type, target_id, user_id))`,
  `CREATE INDEX IF NOT EXISTS idx_flags_open ON flags(resolved, id DESC)`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    link TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, id DESC)`,
  `CREATE TABLE IF NOT EXISTS answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT,
    user_id INTEGER NOT NULL,
    game TEXT NOT NULL,
    lang TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    found INTEGER NOT NULL DEFAULT 0,
    shared INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_answers_key ON answers(key, id DESC)`,
  `CREATE TABLE IF NOT EXISTS images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    mime TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL)`,
];

// 舊資料庫要補的欄位（已經有了會出錯，忽略就好）
const ALTERS = [
  `ALTER TABLE posts ADD COLUMN bounty INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE posts ADD COLUMN best_reply_id INTEGER`,
  `ALTER TABLE posts ADD COLUMN ref_keywords TEXT`,
  `ALTER TABLE posts ADD COLUMN kb_status TEXT`,
  `ALTER TABLE posts ADD COLUMN image_id INTEGER`,
  `ALTER TABLE replies ADD COLUMN image_id INTEGER`,
  `ALTER TABLE likes ADD COLUMN created_at INTEGER`,
];

let ready = null;

export function ensureSchema(db) {
  if (!ready) {
    ready = (async () => {
      try {
        const row = await db.prepare(`SELECT value FROM meta WHERE key='schema'`).first();
        if (row && row.value === SCHEMA_VERSION) return;
      } catch (e) { /* meta 還不存在 */ }
      await db.batch(SCHEMA.map((s) => db.prepare(s)));
      for (const a of ALTERS) {
        try { await db.prepare(a).run(); } catch (e) { if (!/duplicate column/i.test(String(e && e.message))) throw e; }
      }
      await db.prepare(`INSERT OR REPLACE INTO meta(key,value) VALUES('schema',?)`).bind(SCHEMA_VERSION).run();
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}
