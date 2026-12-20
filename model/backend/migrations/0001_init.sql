-- 大表哥後端資料庫（Cloudflare D1／SQLite）。
-- 時間一律存 UTC 的 RFC 3339 字串（2026-12-18T10:00:00Z），可以直接比大小。
-- 使用者（學生、教職員）在這裡沒有任何資料：他們的課表、收藏、單一簽入帳密都只存在自己的裝置上。

-- 學期：目前用哪一版課程、上一版是哪一版（回復用）。
CREATE TABLE terms (
  term TEXT PRIMARY KEY,                      -- 學期代碼，如 1151
  name TEXT NOT NULL,                         -- 115 學年度第 1 學期
  current_version INTEGER,                    -- course_versions.id
  previous_version INTEGER,
  rev INTEGER NOT NULL DEFAULT 0,             -- 同一版內逐筆修改的次數（快取比對用）
  is_default INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

-- 課程版本：每次匯入產生一版。先寫成 staged，確認後才把學期指過去，所以匯入中途失敗不影響使用者。
CREATE TABLE course_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  term TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('staged', 'committed', 'discarded')),
  source TEXT NOT NULL,                       -- seed、匯入檔名
  row_count INTEGER NOT NULL DEFAULT 0,
  content_hash TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '{}',         -- 差異預覽的統計（JSON）
  created_by INTEGER,
  created_at TEXT NOT NULL,
  committed_at TEXT
);
CREATE INDEX course_versions_term ON course_versions (term, id);

-- 課程：屬於某一版。開課代碼在同一版內唯一。
CREATE TABLE courses (
  version_id INTEGER NOT NULL,
  id TEXT NOT NULL,                           -- 開課代碼
  grp TEXT NOT NULL DEFAULT '',
  class_name TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  english_name TEXT NOT NULL DEFAULT '',
  dept_code TEXT NOT NULL,
  grade INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL,
  credits INTEGER NOT NULL DEFAULT 0,
  enrolled INTEGER NOT NULL DEFAULT 0,
  weeks TEXT NOT NULL DEFAULT '',
  weekly_hours TEXT NOT NULL DEFAULT '',
  teacher TEXT NOT NULL DEFAULT '',
  meetings TEXT NOT NULL DEFAULT '[]',        -- [[星期, [節次…], 教室], …]
  note TEXT NOT NULL DEFAULT '',
  abstract TEXT NOT NULL DEFAULT '',
  withdrawn INTEGER NOT NULL DEFAULT 0,       -- 已下架（軟刪除）
  rev INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT,
  updated_by INTEGER,
  PRIMARY KEY (version_id, id)
);

-- 查課用的精簡快照（不含摘要與備註），每次課程變動後重建；Worker 每個請求只讀這一列。
CREATE TABLE catalog_snapshots (
  term TEXT NOT NULL,
  version_id INTEGER NOT NULL,
  rev INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (term, version_id, rev)
);

-- 帳號：只有 yggdrasil（管理者）與 poster（校方部門）。
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('yggdrasil', 'poster')),
  dept TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  must_change_password INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  status_reason TEXT NOT NULL DEFAULT '',
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT,
  password_changed_at TEXT
);

-- 登入狀態：只存權杖的雜湊。
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_account ON sessions (account_id);

-- 公告。
CREATE TABLE announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poster_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 0,
  audience TEXT NOT NULL DEFAULT '{}',        -- {"depts":[],"grades":[],"systems":[],"roles":[]}
  publish_at TEXT NOT NULL,
  expires_at TEXT,
  deadline_at TEXT,
  pinned_until TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'hidden', 'archived')),
  moderation_reason TEXT NOT NULL DEFAULT '',
  rev INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX announcements_feed ON announcements (status, publish_at);
CREATE INDEX announcements_poster ON announcements (poster_id, updated_at);

-- 異動紀錄（NFR-R-06：保留至少一年）。
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor_id INTEGER,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX audit_log_at ON audit_log (at);
