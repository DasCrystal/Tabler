-- 北護 NOW 的資料表。後端只負責提供資料與驗證，排序、篩選、衝堂這些計算都在瀏覽器做。

CREATE TABLE roles (
  k TEXT PRIMARY KEY,          -- root、unit、club、coop、teacher、ta、staff、student
  name TEXT NOT NULL,
  descr TEXT NOT NULL DEFAULT '',
  perms TEXT NOT NULL DEFAULT '{}' -- {"post":"all","form":"cls",...}，值見 src/perms.js
);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,         -- 登入用的帳號，例如 an.lin、registrar
  name TEXT NOT NULL,
  ini TEXT NOT NULL,           -- 頭像上的字
  color TEXT NOT NULL DEFAULT '--cT',
  role TEXT NOT NULL REFERENCES roles(k),
  unit TEXT,                   -- 所屬單位（職員、各組）或上層單位
  kind TEXT,                   -- 消息來源的類別：校內、社團、合作單位；使用者是 NULL
  dept TEXT, grade INTEGER, track TEXT, -- 學生的系所、年級、學制（用來判斷公告對象）
  meta TEXT NOT NULL DEFAULT '[]',      -- 名片上的欄位 [["系所","護理系"],...]
  perms TEXT NOT NULL DEFAULT '{}',     -- 這個帳號自己的授權，蓋過身分組
  classes TEXT NOT NULL DEFAULT '[]',   -- 老師、助教負責的班級（課號）
  prefs TEXT NOT NULL DEFAULT '{}',     -- 外觀設定
  pw_hash TEXT, pw_salt TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE media (
  id TEXT PRIMARY KEY,         -- 也是 R2 的 key
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  author TEXT NOT NULL REFERENCES accounts(id),
  at TEXT NOT NULL,
  md TEXT NOT NULL,
  aud TEXT,                    -- 對象 {"g":["生","職","外"],"dept":"11","grade":2,"tr":"大學部"}；NULL 是所有人
  ev TEXT,                     -- 這則說的是哪一天 {"at":"2027-01-07T18:30","end":"20:30","t":"成果展"}
  dl TEXT,                     -- 報名或申請截止日
  pin TEXT, pin_end TEXT,      -- 跑馬燈文字與下架日
  link TEXT,
  form_id TEXT,
  att TEXT NOT NULL DEFAULT '[]',  -- 附件（media id 或示範用的插圖描述）
  likes0 INTEGER NOT NULL DEFAULT 0, -- 示範資料原本的讚數
  fixed_at TEXT,               -- 最後一次更正的時間
  pulled INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX posts_at ON posts(at);

CREATE TABLE likes (post_id TEXT, account_id TEXT, PRIMARY KEY(post_id, account_id));
CREATE TABLE saves (post_id TEXT, account_id TEXT, PRIMARY KEY(post_id, account_id));
CREATE TABLE marks (post_id TEXT, account_id TEXT, PRIMARY KEY(post_id, account_id)); -- 加入行程
CREATE TABLE views (post_id TEXT, account_id TEXT, PRIMARY KEY(post_id, account_id));
CREATE TABLE follows (account_id TEXT, source TEXT, PRIMARY KEY(account_id, source));

CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id),
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  at TEXT NOT NULL
);

CREATE TABLE threads (
  id TEXT PRIMARY KEY,
  a TEXT NOT NULL, b TEXT NOT NULL,  -- 兩個帳號，a < b
  post_id TEXT,                      -- 從哪則公告開始問的
  last_at TEXT NOT NULL,
  UNIQUE(a, b)
);
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES threads(id),
  sender TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  att TEXT NOT NULL DEFAULT '[]',
  form_id TEXT,
  at TEXT NOT NULL
);
CREATE INDEX messages_thread ON messages(thread_id, at);
CREATE TABLE reads (thread_id TEXT, account_id TEXT, last_read TEXT, PRIMARY KEY(thread_id, account_id));

CREATE TABLE timetables (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  ids TEXT NOT NULL DEFAULT '[]',    -- 課號
  main INTEGER NOT NULL DEFAULT 0,
  share_token TEXT UNIQUE,
  updated_at TEXT NOT NULL
);

CREATE TABLE events (                 -- 自己加的行程
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  start TEXT, "end" TEXT,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE materials (              -- 教材（老師、助教放）與我的筆記（只有自己看得到）
  id TEXT PRIMARY KEY,
  cls TEXT NOT NULL,                  -- 課號
  owner TEXT NOT NULL,
  private INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  md TEXT NOT NULL DEFAULT '',
  att TEXT NOT NULL DEFAULT '[]',
  at TEXT NOT NULL
);
CREATE INDEX materials_cls ON materials(cls);

CREATE TABLE forms (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  title TEXT NOT NULL,
  spec TEXT NOT NULL,                 -- {"desc":"","secs":[{"t":"","qs":[{"id":"q1","k":"short","t":"","req":true,"opts":[]}]}]}
  aud TEXT,
  open_from TEXT, open_to TEXT,
  status TEXT NOT NULL DEFAULT 'open', -- draft、open、closed
  limit_one INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE responses (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL REFERENCES forms(id),
  account_id TEXT NOT NULL,
  data TEXT NOT NULL,
  at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX responses_form ON responses(form_id);

CREATE TABLE requests (               -- 等 root 核准的申請
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  by TEXT NOT NULL,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,                 -- account、role
  data TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' -- pending、approved、rejected
);

CREATE TABLE audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
