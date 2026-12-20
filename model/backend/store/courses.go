package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// Term 是一個學期的資料狀態。
type Term struct {
	Term            string    `json:"term"`
	Name            string    `json:"name"`
	CurrentVersion  int64     `json:"currentVersion"`
	PreviousVersion int64     `json:"previousVersion"`
	Rev             int64     `json:"rev"`
	IsDefault       bool      `json:"isDefault"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

const termColumns = `term, name, COALESCE(current_version, 0), COALESCE(previous_version, 0), rev, is_default, updated_at`

func scanTerm(row interface{ Scan(...any) error }) (Term, error) {
	var t Term
	var def int
	var updated string
	err := row.Scan(&t.Term, &t.Name, &t.CurrentVersion, &t.PreviousVersion, &t.Rev, &def, &updated)
	if errors.Is(err, sql.ErrNoRows) {
		return t, ErrNotFound
	}
	t.IsDefault = def == 1
	t.UpdatedAt = mustTime(updated)
	return t, err
}

// Terms 所有學期，預設學期在前、其餘由新到舊。
func (s *DB) Terms(ctx context.Context) ([]Term, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+termColumns+` FROM terms ORDER BY is_default DESC, term DESC`)
	if err != nil {
		return nil, wrap("讀取學期", err)
	}
	defer rows.Close()
	out := []Term{}
	for rows.Next() {
		t, err := scanTerm(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

// Term 一個學期。
func (s *DB) Term(ctx context.Context, term string) (Term, error) {
	t, err := scanTerm(s.db.QueryRowContext(ctx, `SELECT `+termColumns+` FROM terms WHERE term = ?`, term))
	return t, wrap("讀取學期", err)
}

// EnsureTerm 建立學期（已存在就不動）。
func (s *DB) EnsureTerm(ctx context.Context, term, name string, isDefault bool, now time.Time) error {
	_, err := s.db.ExecContext(ctx, `INSERT INTO terms (term, name, is_default, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (term) DO NOTHING`,
		term, name, boolInt(isDefault), FormatTime(now))
	return wrap("建立學期", err)
}

// SetDefaultTerm 把某學期設為預設學期（一句 UPDATE，其他學期同時取消預設）。
func (s *DB) SetDefaultTerm(ctx context.Context, term string, now time.Time) error {
	res, err := s.db.ExecContext(ctx, `UPDATE terms SET is_default = CASE WHEN term = ? THEN 1 ELSE 0 END,
		updated_at = CASE WHEN term = ? THEN ? ELSE updated_at END
		WHERE EXISTS (SELECT 1 FROM terms WHERE term = ? AND current_version IS NOT NULL)`, term, term, FormatTime(now), term)
	if err != nil {
		return wrap("設定預設學期", err)
	}
	if n, err := res.RowsAffected(); err == nil && n == 0 {
		return ErrNotFound
	}
	return nil
}

// Version 是一版課程。
type Version struct {
	ID          int64           `json:"id"`
	Term        string          `json:"term"`
	Status      string          `json:"status"`
	Source      string          `json:"source"`
	RowCount    int             `json:"rowCount"`
	ContentHash string          `json:"contentHash"`
	Summary     json.RawMessage `json:"summary"`
	CreatedBy   int64           `json:"createdBy"`
	CreatedAt   time.Time       `json:"createdAt"`
	CommittedAt *time.Time      `json:"committedAt"`
}

const versionColumns = `id, term, status, source, row_count, content_hash, summary, COALESCE(created_by, 0), created_at, committed_at`

func scanVersion(row interface{ Scan(...any) error }) (Version, error) {
	var v Version
	var summary, created string
	var committed sql.NullString
	err := row.Scan(&v.ID, &v.Term, &v.Status, &v.Source, &v.RowCount, &v.ContentHash, &summary, &v.CreatedBy, &created, &committed)
	if errors.Is(err, sql.ErrNoRows) {
		return v, ErrNotFound
	}
	v.Summary = json.RawMessage(summary)
	v.CreatedAt = mustTime(created)
	v.CommittedAt = parseNull(committed)
	return v, err
}

// Version 一版課程的資訊。
func (s *DB) Version(ctx context.Context, id int64) (Version, error) {
	v, err := scanVersion(s.db.QueryRowContext(ctx, `SELECT `+versionColumns+` FROM course_versions WHERE id = ?`, id))
	return v, wrap("讀取版本", err)
}

// Versions 某學期的版本，新的在前。
func (s *DB) Versions(ctx context.Context, term string, limit int) ([]Version, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+versionColumns+` FROM course_versions WHERE term = ? ORDER BY id DESC LIMIT ?`, term, limit)
	if err != nil {
		return nil, wrap("讀取版本", err)
	}
	defer rows.Close()
	out := []Version{}
	for rows.Next() {
		v, err := scanVersion(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

// CreateVersion 建立一個 staged 版本並寫入課程。
// 課程用 json_each 一次寫一批（D1 每句最多 100 個參數，這樣每批只用 2 個參數）。
func (s *DB) CreateVersion(ctx context.Context, term, source string, actor int64, records []catalog.Record, summary any, now time.Time) (int64, error) {
	sum, err := json.Marshal(summary)
	if err != nil {
		return 0, err
	}
	var actorArg any
	if actor > 0 {
		actorArg = actor
	}
	var id int64
	err = s.db.QueryRowContext(ctx, `INSERT INTO course_versions (term, status, source, row_count, content_hash, summary, created_by, created_at)
		VALUES (?, 'staged', ?, ?, ?, ?, ?, ?) RETURNING id`,
		term, source, len(records), catalog.ContentHash(records), string(sum), actorArg, FormatTime(now)).Scan(&id)
	if err != nil {
		return 0, wrap("建立版本", err)
	}
	if err := s.insertCourses(ctx, id, records, now); err != nil {
		return 0, err
	}
	return id, nil
}

// 每批幾門課（每門約 1–2 KB，一批約 200 KB，在 D1 單句大小限制內）。
const insertBatch = 150

// 寫入課程時的欄位，以及從 json_each 的每一列（原系統的 16 欄陣列）取值的方式。
// 匯入（insertCourses）與部署用的種子 SQL（SeedSQL）共用，欄位順序只寫在這裡。
const (
	courseColumns = `version_id, id, grp, class_name, name, english_name, dept_code, grade, type,
		credits, enrolled, weeks, weekly_hours, teacher, meetings, note, abstract, updated_at`
	courseValues = `value->>'$[0]', value->>'$[1]', value->>'$[2]', value->>'$[3]', value->>'$[4]', value->>'$[5]', value->>'$[6]',
		value->>'$[7]', value->>'$[8]', value->>'$[9]', value->>'$[10]', value->>'$[11]', value->>'$[12]', value->'$[13]',
		value->>'$[14]', value->>'$[15]'`
)

func (s *DB) insertCourses(ctx context.Context, version int64, records []catalog.Record, now time.Time) error {
	for start := 0; start < len(records); start += insertBatch {
		end := min(start+insertBatch, len(records))
		rows := make([]any, 0, end-start)
		for _, r := range records[start:end] {
			rows = append(rows, r.Row())
		}
		body, err := json.Marshal(rows)
		if err != nil {
			return err
		}
		_, err = s.db.ExecContext(ctx, `INSERT INTO courses (`+courseColumns+`)
			SELECT ?, `+courseValues+`, ? FROM json_each(?) ORDER BY key`, version, FormatTime(now), string(body))
		if err != nil {
			return wrap("寫入課程", err)
		}
	}
	return nil
}

// SetVersionStatus 改版本狀態（committed 時記下時間）。
func (s *DB) SetVersionStatus(ctx context.Context, id int64, status string, now time.Time) error {
	var committed any
	if status == "committed" {
		committed = FormatTime(now)
	}
	return wrap("更新版本", affected(s.db.ExecContext(ctx, `UPDATE course_versions SET status = ?, committed_at = COALESCE(?, committed_at) WHERE id = ?`, status, committed, id)))
}

// DeleteVersionCourses 刪掉某版的課程（放棄的匯入、太舊的版本）。
func (s *DB) DeleteVersionCourses(ctx context.Context, id int64) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM courses WHERE version_id = ?`, id)
	return wrap("刪除課程", err)
}

// SwitchVersion 把學期指到新版本，原本的版本記為上一版。expect 是預期的目前版本（0 代表還沒有），
// 不符時回傳 ErrConflict（有人同時匯入）。
func (s *DB) SwitchVersion(ctx context.Context, term string, expect, next int64, now time.Time) error {
	var expectArg any
	if expect > 0 {
		expectArg = expect
	}
	return wrap("切換版本", affected(s.db.ExecContext(ctx, `UPDATE terms SET previous_version = current_version, current_version = ?, rev = rev + 1, updated_at = ?
		WHERE term = ? AND current_version IS ?`, next, FormatTime(now), term, expectArg)))
}

// Rollback 回到上一版（FR-IMP-04）。只能回一次：回復後上一版清空。
func (s *DB) Rollback(ctx context.Context, term string, expect int64, now time.Time) error {
	return wrap("回復上一版", affected(s.db.ExecContext(ctx, `UPDATE terms SET current_version = previous_version, previous_version = NULL, rev = rev + 1, updated_at = ?
		WHERE term = ? AND current_version = ? AND previous_version IS NOT NULL`, FormatTime(now), term, expect)))
}

// BumpTermRev 學期資料有逐筆修改時加一，讓快取失效。
func (s *DB) BumpTermRev(ctx context.Context, term string, now time.Time) error {
	return wrap("更新學期", affected(s.db.ExecContext(ctx, `UPDATE terms SET rev = rev + 1, updated_at = ? WHERE term = ?`, FormatTime(now), term)))
}

// CourseRow 是資料庫裡的一門課。
type CourseRow struct {
	Record    catalog.Record
	Withdrawn bool
	Rev       int
	UpdatedAt *time.Time
}

// CoursesJSON 讀出某一版的所有課程（依寫入順序），格式是每門課一個 19 欄的 JSON 陣列：
// 原系統的 16 欄、是否下架、rev、最後修改時間。withText 為否時摘要與備註留空（查課用的精簡版）。
// 用 json_group_array 一次拿回一個字串：D1 的每個欄位都要跨 JavaScript 轉換，一次拿一大塊快很多。
func (s *DB) CoursesJSON(ctx context.Context, version int64, withText bool) (string, error) {
	text := `'', ''`
	if withText {
		text = `note, abstract`
	}
	var body sql.NullString
	err := s.db.QueryRowContext(ctx, `SELECT json_group_array(json_array(id, grp, class_name, name, english_name, dept_code, grade, type,
		credits, enrolled, weeks, weekly_hours, teacher, json(meetings), `+text+`, withdrawn, rev, updated_at))
		FROM (SELECT * FROM courses WHERE version_id = ? ORDER BY rowid)`, version).Scan(&body)
	if err != nil {
		return "", wrap("讀取課程", err)
	}
	if !body.Valid {
		return "[]", nil
	}
	return body.String, nil
}

// Courses 讀出某一版的所有課程。
func (s *DB) Courses(ctx context.Context, version int64, withText bool) ([]CourseRow, error) {
	body, err := s.CoursesJSON(ctx, version, withText)
	if err != nil {
		return nil, err
	}
	return DecodeCourses(body)
}

// DecodeCourses 解析 CoursesJSON 的結果（快照也是這個格式）。
func DecodeCourses(body string) ([]CourseRow, error) {
	return decodeCourseRows([]byte(body))
}

// Course 讀出一門課的完整資料。
func (s *DB) Course(ctx context.Context, version int64, id string) (CourseRow, error) {
	var body sql.NullString
	err := s.db.QueryRowContext(ctx, `SELECT json_array(id, grp, class_name, name, english_name, dept_code, grade, type,
		credits, enrolled, weeks, weekly_hours, teacher, json(meetings), note, abstract, withdrawn, rev, updated_at)
		FROM courses WHERE version_id = ? AND id = ?`, version, id).Scan(&body)
	if errors.Is(err, sql.ErrNoRows) {
		return CourseRow{}, ErrNotFound
	}
	if err != nil {
		return CourseRow{}, wrap("讀取課程", err)
	}
	rows, err := decodeCourseRows([]byte("[" + body.String + "]"))
	if err != nil {
		return CourseRow{}, err
	}
	return rows[0], nil
}

// UpdateCourse 修改一門課（FR-CRS-03）。expectRev 不符時回傳 ErrConflict。
func (s *DB) UpdateCourse(ctx context.Context, version int64, expectRev int, r catalog.Record, actor int64, now time.Time) error {
	meetings, err := json.Marshal(r.Row()[13])
	if err != nil {
		return err
	}
	return wrap("修改課程", affected(s.db.ExecContext(ctx, `UPDATE courses SET grp = ?, class_name = ?, name = ?, english_name = ?, dept_code = ?,
		grade = ?, type = ?, credits = ?, enrolled = ?, weeks = ?, weekly_hours = ?, teacher = ?, meetings = ?, note = ?, abstract = ?,
		rev = rev + 1, updated_at = ?, updated_by = ? WHERE version_id = ? AND id = ? AND rev = ?`,
		r.Group, r.ClassName, r.Name, r.EnglishName, r.DeptCode, r.Grade, r.Type, r.Credits, r.Enrolled, r.Weeks, r.WeeklyHours,
		r.Teacher, string(meetings), r.Note, r.Abstract, FormatTime(now), actor, version, r.ID, expectRev)))
}

// InsertCourse 在目前版本新增一門課（FR-CRS-02）。同版本已有同一開課代碼時回傳 ErrConflict。
func (s *DB) InsertCourse(ctx context.Context, version int64, r catalog.Record, actor int64, now time.Time) error {
	if err := s.insertCourses(ctx, version, []catalog.Record{r}, now); err != nil {
		if isUniqueViolation(err) {
			return ErrConflict
		}
		return err
	}
	_, err := s.db.ExecContext(ctx, `UPDATE courses SET updated_by = ? WHERE version_id = ? AND id = ?`, actor, version, r.ID)
	return wrap("新增課程", err)
}

// SetWithdrawn 下架或恢復一門課（FR-CRS-04，軟刪除）。
func (s *DB) SetWithdrawn(ctx context.Context, version int64, id string, expectRev int, withdrawn bool, actor int64, now time.Time) error {
	return wrap("下架課程", affected(s.db.ExecContext(ctx, `UPDATE courses SET withdrawn = ?, rev = rev + 1, updated_at = ?, updated_by = ?
		WHERE version_id = ? AND id = ? AND rev = ?`, boolInt(withdrawn), FormatTime(now), actor, version, id, expectRev)))
}

// Snapshot 讀出查課用的精簡快照。
func (s *DB) Snapshot(ctx context.Context, term string, version, rev int64) (string, error) {
	var body string
	err := s.db.QueryRowContext(ctx, `SELECT body FROM catalog_snapshots WHERE term = ? AND version_id = ? AND rev = ?`, term, version, rev).Scan(&body)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return body, wrap("讀取快照", err)
}

// SaveSnapshot 存快照，並刪掉同學期較舊的快照。
func (s *DB) SaveSnapshot(ctx context.Context, term string, version, rev int64, body string, now time.Time) error {
	if _, err := s.db.ExecContext(ctx, `INSERT INTO catalog_snapshots (term, version_id, rev, body, created_at) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (term, version_id, rev) DO UPDATE SET body = excluded.body, created_at = excluded.created_at`,
		term, version, rev, body, FormatTime(now)); err != nil {
		return wrap("儲存快照", err)
	}
	_, err := s.db.ExecContext(ctx, `DELETE FROM catalog_snapshots WHERE term = ? AND NOT (version_id = ? AND rev = ?)`, term, version, rev)
	return wrap("清除舊快照", err)
}

func isUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "UNIQUE constraint failed") || strings.Contains(msg, "PRIMARY KEY")
}

// UnitCount 是一個開課單位代碼在某一版有幾門（沒下架的）課。
type UnitCount struct {
	Code    string
	Courses int
}

// UnitCounts 某一版各開課單位代碼（5 碼）的課數。
func (s *DB) UnitCounts(ctx context.Context, version int64) ([]UnitCount, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT dept_code, COUNT(*) FROM courses
		WHERE version_id = ? AND withdrawn = 0 AND length(dept_code) = 5 GROUP BY dept_code`, version)
	if err != nil {
		return nil, wrap("讀取開課單位", err)
	}
	defer rows.Close()
	out := []UnitCount{}
	for rows.Next() {
		var u UnitCount
		if err := rows.Scan(&u.Code, &u.Courses); err != nil {
			return nil, wrap("讀取開課單位", err)
		}
		out = append(out, u)
	}
	return out, wrap("讀取開課單位", rows.Err())
}
