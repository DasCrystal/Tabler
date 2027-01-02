// 資料表。Worker 第一次收到請求時會自己建立（見 src/setup.js），不用另外跑 migration。
// 欄位說明見各表的註解：posts.aud 是對象 {"g":["生","職","外"],"dept","grade","tr"}，ev 是活動日期，
// att 是附件，perms 的值是 ''、own、cls、unit、all（見 src/lib.js）。
// 附件存在 media（檔案資訊）與 media_chunks（內容，每塊 1 MB），不用 R2。
export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS roles (\n  k TEXT PRIMARY KEY,\n  name TEXT NOT NULL,\n  descr TEXT NOT NULL DEFAULT '',\n  perms TEXT NOT NULL DEFAULT '{}'\n)",
  "CREATE TABLE IF NOT EXISTS accounts (\n  id TEXT PRIMARY KEY,\n  name TEXT NOT NULL,\n  ini TEXT NOT NULL,\n  color TEXT NOT NULL DEFAULT '--cT',\n  role TEXT NOT NULL REFERENCES roles(k),\n  unit TEXT,\n  kind TEXT,\n  dept TEXT, grade INTEGER, track TEXT,\n  meta TEXT NOT NULL DEFAULT '[]',\n  perms TEXT NOT NULL DEFAULT '{}',\n  classes TEXT NOT NULL DEFAULT '[]',\n  prefs TEXT NOT NULL DEFAULT '{}',\n  pw_hash TEXT, pw_salt TEXT,\n  active INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL\n)",
  'CREATE TABLE IF NOT EXISTS sessions (\n  token_hash TEXT PRIMARY KEY,\n  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,\n  expires_at TEXT NOT NULL\n)',
  'CREATE TABLE IF NOT EXISTS media (\n  id TEXT PRIMARY KEY,\n  owner TEXT NOT NULL,\n  name TEXT NOT NULL,\n  type TEXT NOT NULL,\n  size INTEGER NOT NULL,\n  created_at TEXT NOT NULL\n)',
  "CREATE TABLE IF NOT EXISTS posts (\n  id TEXT PRIMARY KEY,\n  author TEXT NOT NULL REFERENCES accounts(id),\n  at TEXT NOT NULL,\n  md TEXT NOT NULL,\n  aud TEXT,\n  ev TEXT,\n  dl TEXT,\n  pin TEXT, pin_end TEXT,\n  link TEXT,\n  form_id TEXT,\n  att TEXT NOT NULL DEFAULT '[]',\n  likes0 INTEGER NOT NULL DEFAULT 0,\n  fixed_at TEXT,\n  pulled INTEGER NOT NULL DEFAULT 0\n)",
  'CREATE INDEX IF NOT EXISTS posts_at ON posts(at)',
  'CREATE TABLE IF NOT EXISTS likes (post_id TEXT, account_id TEXT, PRIMARY KEY(post_id, account_id))',
  'CREATE TABLE IF NOT EXISTS saves (post_id TEXT, account_id TEXT, PRIMARY KEY(post_id, account_id))',
  'CREATE TABLE IF NOT EXISTS marks (post_id TEXT, account_id TEXT, PRIMARY KEY(post_id, account_id))',
  'CREATE TABLE IF NOT EXISTS views (post_id TEXT, account_id TEXT, PRIMARY KEY(post_id, account_id))',
  'CREATE TABLE IF NOT EXISTS follows (account_id TEXT, source TEXT, PRIMARY KEY(account_id, source))',
  'CREATE TABLE IF NOT EXISTS comments (\n  id TEXT PRIMARY KEY,\n  post_id TEXT NOT NULL REFERENCES posts(id),\n  author TEXT NOT NULL,\n  body TEXT NOT NULL,\n  at TEXT NOT NULL\n)',
  'CREATE TABLE IF NOT EXISTS threads (\n  id TEXT PRIMARY KEY,\n  a TEXT NOT NULL, b TEXT NOT NULL,\n  post_id TEXT,\n  last_at TEXT NOT NULL,\n  UNIQUE(a, b)\n)',
  "CREATE TABLE IF NOT EXISTS messages (\n  id TEXT PRIMARY KEY,\n  thread_id TEXT NOT NULL REFERENCES threads(id),\n  sender TEXT NOT NULL,\n  body TEXT NOT NULL DEFAULT '',\n  att TEXT NOT NULL DEFAULT '[]',\n  form_id TEXT,\n  at TEXT NOT NULL\n)",
  'CREATE INDEX IF NOT EXISTS messages_thread ON messages(thread_id, at)',
  'CREATE TABLE IF NOT EXISTS reads (thread_id TEXT, account_id TEXT, last_read TEXT, PRIMARY KEY(thread_id, account_id))',
  "CREATE TABLE IF NOT EXISTS timetables (\n  id TEXT PRIMARY KEY,\n  owner TEXT NOT NULL,\n  name TEXT NOT NULL,\n  ids TEXT NOT NULL DEFAULT '[]',\n  main INTEGER NOT NULL DEFAULT 0,\n  share_token TEXT UNIQUE,\n  updated_at TEXT NOT NULL\n)",
  'CREATE TABLE IF NOT EXISTS events (\n  id TEXT PRIMARY KEY,\n  owner TEXT NOT NULL,\n  title TEXT NOT NULL,\n  date TEXT NOT NULL,\n  start TEXT, "end" TEXT,\n  note TEXT NOT NULL DEFAULT \'\'\n)',
  "CREATE TABLE IF NOT EXISTS materials (\n  id TEXT PRIMARY KEY,\n  cls TEXT NOT NULL,\n  owner TEXT NOT NULL,\n  private INTEGER NOT NULL DEFAULT 0,\n  title TEXT NOT NULL,\n  md TEXT NOT NULL DEFAULT '',\n  att TEXT NOT NULL DEFAULT '[]',\n  at TEXT NOT NULL\n)",
  'CREATE INDEX IF NOT EXISTS materials_cls ON materials(cls)',
  "CREATE TABLE IF NOT EXISTS forms (\n  id TEXT PRIMARY KEY,\n  owner TEXT NOT NULL,\n  title TEXT NOT NULL,\n  spec TEXT NOT NULL,\n  aud TEXT,\n  open_from TEXT, open_to TEXT,\n  status TEXT NOT NULL DEFAULT 'open',\n  limit_one INTEGER NOT NULL DEFAULT 1,\n  created_at TEXT NOT NULL,\n  updated_at TEXT NOT NULL\n)",
  'CREATE TABLE IF NOT EXISTS responses (\n  id TEXT PRIMARY KEY,\n  form_id TEXT NOT NULL REFERENCES forms(id),\n  account_id TEXT NOT NULL,\n  data TEXT NOT NULL,\n  at TEXT NOT NULL,\n  updated_at TEXT NOT NULL\n)',
  'CREATE INDEX IF NOT EXISTS responses_form ON responses(form_id)',
  "CREATE TABLE IF NOT EXISTS requests (\n  id TEXT PRIMARY KEY,\n  title TEXT NOT NULL,\n  by TEXT NOT NULL,\n  at TEXT NOT NULL,\n  kind TEXT NOT NULL,\n  data TEXT NOT NULL DEFAULT '{}',\n  status TEXT NOT NULL DEFAULT 'pending'\n)",
  "CREATE TABLE IF NOT EXISTS audit (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  at TEXT NOT NULL,\n  actor TEXT NOT NULL,\n  action TEXT NOT NULL,\n  detail TEXT NOT NULL DEFAULT ''\n)",
  'CREATE TABLE IF NOT EXISTS media_chunks (media_id TEXT NOT NULL, n INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(media_id, n))',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
];

// 之後的改版：已經有資料的網站會依序補跑還沒跑過的版本，現有的資料會保留。只能往後加，不要改舊的版本。
export const MIGRATIONS = [
  [
    2,
    [
      "ALTER TABLE timetables ADD COLUMN blk TEXT NOT NULL DEFAULT '[]'", // 自己留的時間 [{id,d,a,b,t}]
      'CREATE TABLE IF NOT EXISTS favs (account_id TEXT, course_id TEXT, PRIMARY KEY(account_id, course_id))',
      'CREATE TABLE IF NOT EXISTS shared_in (account_id TEXT, token TEXT, at TEXT NOT NULL, PRIMARY KEY(account_id, token))', // 別人分享給我的課表
      'ALTER TABLE accounts ADD COLUMN until TEXT', // 帳號有效期限
      "ALTER TABLE accounts ADD COLUMN acts TEXT NOT NULL DEFAULT '[]'", // 可以代表的單位或社團
      'ALTER TABLE sessions ADD COLUMN as_id TEXT', // 目前代表哪個單位
      'CREATE TABLE IF NOT EXISTS units (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL, by TEXT NOT NULL)', // 單位自己改過的介紹、服務與常用回覆
      'ALTER TABLE materials ADD COLUMN open_on TEXT', // 公開日期，還沒到之前學生看不到
      'ALTER TABLE materials ADD COLUMN week INTEGER NOT NULL DEFAULT 0', // 週次，0 是整學期
      "ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT ''", // sys 系統說明、auto 自動回覆
      "ALTER TABLE messages ADD COLUMN note TEXT NOT NULL DEFAULT ''", // 轉給其他單位時給承辦人的說明
      'ALTER TABLE threads ADD COLUMN moved_to TEXT',
      "ALTER TABLE forms ADD COLUMN opts TEXT NOT NULL DEFAULT '{}'",
      "ALTER TABLE responses ADD COLUMN st TEXT NOT NULL DEFAULT ''", // 審核狀態
      "ALTER TABLE responses ADD COLUMN note TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE responses ADD COLUMN who TEXT NOT NULL DEFAULT ''", // 訪客填的姓名與聯絡方式
      'CREATE TABLE IF NOT EXISTS course_edits (id TEXT PRIMARY KEY, data TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL)', // 單獨修改過的課程
      'CREATE TABLE IF NOT EXISTS course_versions (n INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, by TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL)', // 每次匯入後的差異
    ],
  ],
  [
    3,
    [
      // 表單改成一列題目，加上審核、承辦人、單位自己的欄位與回覆
      'ALTER TABLE responses ADD COLUMN no INTEGER NOT NULL DEFAULT 0',
      "ALTER TABLE responses ADD COLUMN own TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE responses ADD COLUMN reply TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE responses ADD COLUMN x TEXT NOT NULL DEFAULT '{}'",
      'ALTER TABLE responses ADD COLUMN was TEXT', // 取消前的狀態
      'ALTER TABLE responses ADD COLUMN gone INTEGER NOT NULL DEFAULT 0', // 刪掉的先收起來，七天後清掉
      'CREATE TABLE IF NOT EXISTS form_done (form_id TEXT, account_id TEXT, PRIMARY KEY(form_id, account_id))', // 不記名表單只記誰填過，和答案分開
      'CREATE INDEX IF NOT EXISTS responses_who ON responses(account_id)',
    ],
  ],
  [
    4,
    [
      // 登入鎖定、教材可以復原
      'ALTER TABLE accounts ADD COLUMN fails INTEGER NOT NULL DEFAULT 0', // 連續打錯密碼的次數
      'ALTER TABLE accounts ADD COLUMN locked TEXT', // 鎖到什麼時候
      'ALTER TABLE materials ADD COLUMN gone TEXT', // 刪除的時間，七天後清掉
    ],
  ],
  [
    5,
    [
      // 學期、行事曆、系所代碼等學校設定，由管理者在網站上維護
      'CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, data TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL)',
    ],
  ],
  [
    6,
    [
      // 註冊、忘記密碼與申請的處理結果
      'ALTER TABLE accounts ADD COLUMN email TEXT', // 收驗證碼的信箱
      'CREATE TABLE IF NOT EXISTS codes (id TEXT, kind TEXT, hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, expires_at TEXT NOT NULL, PRIMARY KEY(id, kind))', // 驗證碼，kind 是 reg 註冊、pw 重設密碼
      'CREATE TABLE IF NOT EXISTS mails (at TEXT NOT NULL, who TEXT NOT NULL, ip TEXT NOT NULL)', // 寄信次數，用來限制太頻繁的要求，一天後清掉
      'CREATE INDEX IF NOT EXISTS mails_at ON mails(at)',
      "ALTER TABLE requests ADD COLUMN reply TEXT NOT NULL DEFAULT ''", // 退回的原因
      'ALTER TABLE requests ADD COLUMN done_at TEXT',
    ],
  ],
  [
    7,
    [
      // 更新通知要查剛剛有新訊息的對話
      'CREATE INDEX IF NOT EXISTS threads_last ON threads(last_at)',
    ],
  ],
];
