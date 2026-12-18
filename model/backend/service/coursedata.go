package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/account"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/importer"
	"github.com/DasCrystal/Tabler/model/backend/planner"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

func versionTarget(term string, id int64) string { return fmt.Sprintf("term:%s/version:%d", term, id) }

// ImportInput 是上傳的匯入檔。
type ImportInput struct {
	Filename string `json:"filename"`
	Format   string `json:"format"` // json 或 csv
	Body     string `json:"body"`
}

// ImportPreview 是匯入的差異預覽：檔案已暫存成一個新版本，確認後才會生效。
type ImportPreview struct {
	importer.Preview
	VersionID int64  `json:"versionId"`
	Term      string `json:"term"`
	Total     int    `json:"total"` // 確認後新版本的課程數（含將下架而保留的）
}

// StageImport 上傳匯入檔：解析、驗證、比對差異，並把有效的列暫存成新版本（UC-03 步驟 1–4）。
// 檔案裡沒有、目前還在開的課，會以「已下架」留在新版本，讓學生的課表能顯示下架而不是找不到。
func (s *Service) StageImport(ctx context.Context, p *Principal, term string, in ImportInput) (ImportPreview, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return ImportPreview{}, err
	}
	if len(term) != 4 || strings.Trim(term, "0123456789") != "" {
		return ImportPreview{}, fail(Invalid, "學期代碼要是 4 碼數字，例如 1152")
	}
	format := strings.ToLower(strings.TrimSpace(in.Format))
	if format == "" {
		if strings.HasSuffix(strings.ToLower(in.Filename), ".csv") {
			format = "csv"
		} else {
			format = "json"
		}
	}
	incoming, rowErrs, err := importer.Parse(format, []byte(in.Body))
	if err != nil {
		return ImportPreview{}, fail(Invalid, "%s", err.Error())
	}
	if len(incoming) == 0 {
		return ImportPreview{}, fail(Invalid, "檔案裡沒有可以匯入的課程（%d 列有錯誤）", len(rowErrs))
	}
	now := s.now()
	if err := s.db.EnsureTerm(ctx, term, catalog.TermName(term), false, now); err != nil {
		return ImportPreview{}, err
	}
	t, err := s.db.Term(ctx, term)
	if err != nil {
		return ImportPreview{}, err
	}
	var current []catalog.Record
	withdrawn := map[string]bool{}
	if t.CurrentVersion > 0 {
		rows, err := s.db.Courses(ctx, t.CurrentVersion, true)
		if err != nil {
			return ImportPreview{}, err
		}
		for _, r := range rows {
			current = append(current, r.Record)
			if r.Withdrawn {
				withdrawn[r.Record.ID] = true
			}
		}
	}
	preview := importer.Diff(current, withdrawn, incoming, rowErrs)
	// 暫存的新版本：檔案裡的課，加上將下架（保留但標示下架）的課。
	keep := map[string]bool{}
	for _, r := range incoming {
		keep[r.ID] = true
	}
	records := incoming
	var removed []string
	for _, r := range current {
		if !keep[r.ID] {
			records = append(records, r)
			removed = append(removed, r.ID)
		}
	}
	// 同一學期之前沒確認的暫存版本一律放棄，避免堆積。
	if vs, err := s.db.Versions(ctx, term, 20); err == nil {
		for _, v := range vs {
			if v.Status == "staged" {
				_ = s.db.SetVersionStatus(ctx, v.ID, "discarded", now)
				_ = s.db.DeleteVersionCourses(ctx, v.ID)
			}
		}
	}
	summary := map[string]any{"counts": preview.Counts, "filename": in.Filename, "format": format}
	id, err := s.db.CreateVersion(ctx, term, sourceName(in.Filename), p.Account.ID, records, summary, now)
	if err != nil {
		return ImportPreview{}, err
	}
	for _, rid := range removed {
		if err := s.db.SetWithdrawn(ctx, id, rid, 1, true, p.Account.ID, now); err != nil {
			return ImportPreview{}, err
		}
	}
	s.log(ctx, p, "courses.import_staged", versionTarget(term, id), summary)
	return ImportPreview{Preview: preview, VersionID: id, Term: term, Total: len(records)}, nil
}

func sourceName(filename string) string {
	name := strings.TrimSpace(filename)
	if name == "" {
		return "upload"
	}
	if len(name) > 120 {
		name = name[:120]
	}
	return name
}

// CommitImport 確認匯入：把學期指到暫存的新版本（UC-03 步驟 5）。有錯誤列時要 skipErrors 才能確認（FR-IMP-03）。
func (s *Service) CommitImport(ctx context.Context, p *Principal, versionID int64, skipErrors bool) (TermInfo, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return TermInfo{}, err
	}
	v, err := s.db.Version(ctx, versionID)
	if err != nil {
		return TermInfo{}, fromStore(err, "匯入版本")
	}
	if v.Status != "staged" {
		return TermInfo{}, fail(Conflict, "這次匯入已經處理過了（%s）", v.Status)
	}
	var summary struct {
		Counts importer.Counts `json:"counts"`
	}
	_ = json.Unmarshal(v.Summary, &summary)
	if summary.Counts.Errors > 0 && !skipErrors {
		return TermInfo{}, fail(Conflict, "檔案有 %d 列錯誤；確定要略過這些列再匯入，請勾選「略過錯誤列」", summary.Counts.Errors)
	}
	t, err := s.db.Term(ctx, v.Term)
	if err != nil {
		return TermInfo{}, err
	}
	now := s.now()
	if err := s.db.SwitchVersion(ctx, v.Term, t.CurrentVersion, v.ID, now); err != nil {
		if errors.Is(err, store.ErrConflict) {
			return TermInfo{}, fail(Conflict, "有人同時匯入了這個學期，請重新上傳")
		}
		return TermInfo{}, err
	}
	if err := s.db.SetVersionStatus(ctx, v.ID, "committed", now); err != nil {
		return TermInfo{}, err
	}
	// 只留目前與上一版的課程，更早的版本刪掉課程資料（版本紀錄保留）。
	if vs, err := s.db.Versions(ctx, v.Term, 50); err == nil {
		for _, old := range vs {
			if old.ID != v.ID && old.ID != t.CurrentVersion && old.Status == "committed" {
				_ = s.db.DeleteVersionCourses(ctx, old.ID)
			}
		}
	}
	s.log(ctx, p, "courses.import_committed", versionTarget(v.Term, v.ID), map[string]any{"previous": t.CurrentVersion, "counts": summary.Counts})
	return s.termInfo(ctx, v.Term)
}

// DiscardImport 放棄暫存的匯入。
func (s *Service) DiscardImport(ctx context.Context, p *Principal, versionID int64) error {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return err
	}
	v, err := s.db.Version(ctx, versionID)
	if err != nil {
		return fromStore(err, "匯入版本")
	}
	if v.Status != "staged" {
		return fail(Conflict, "這次匯入已經處理過了（%s）", v.Status)
	}
	if err := s.db.SetVersionStatus(ctx, v.ID, "discarded", s.now()); err != nil {
		return err
	}
	if err := s.db.DeleteVersionCourses(ctx, v.ID); err != nil {
		return err
	}
	s.log(ctx, p, "courses.import_discarded", versionTarget(v.Term, v.ID), nil)
	return nil
}

// Rollback 把學期回復到上一次匯入前（FR-IMP-04）。
func (s *Service) Rollback(ctx context.Context, p *Principal, term string) (TermInfo, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return TermInfo{}, err
	}
	t, err := s.db.Term(ctx, term)
	if err != nil {
		return TermInfo{}, fromStore(err, "學期")
	}
	if t.PreviousVersion == 0 {
		return TermInfo{}, fail(Conflict, "%s 沒有上一版可以回復", t.Name)
	}
	if err := s.db.Rollback(ctx, term, t.CurrentVersion, s.now()); err != nil {
		return TermInfo{}, fromStore(err, "學期")
	}
	s.log(ctx, p, "courses.rollback", versionTarget(term, t.PreviousVersion), map[string]any{"from": t.CurrentVersion})
	return s.termInfo(ctx, term)
}

// SetDefaultTerm 設定預設學期：學生打開大表哥時看到的學期。
func (s *Service) SetDefaultTerm(ctx context.Context, p *Principal, term string) (TermInfo, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return TermInfo{}, err
	}
	if len(term) != 4 {
		return TermInfo{}, fail(Invalid, "學期代碼要是 4 碼，例如 1152")
	}
	if err := s.db.SetDefaultTerm(ctx, term, s.now()); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return TermInfo{}, fail(NotFound, "%s 還沒有課程資料，匯入後才能設為預設學期", catalog.TermName(term))
		}
		return TermInfo{}, err
	}
	s.log(ctx, p, "courses.default_term", "term:"+term, nil)
	return s.termInfo(ctx, term)
}

func (s *Service) termInfo(ctx context.Context, term string) (TermInfo, error) {
	t, err := s.db.Term(ctx, term)
	if err != nil {
		return TermInfo{}, err
	}
	return TermInfo{Term: t.Term, Name: t.Name, IsDefault: t.IsDefault, UpdatedAt: t.UpdatedAt,
		ETag: catalog.NewCatalog(t.Term, t.CurrentVersion, t.Rev, nil).ETag()}, nil
}

// TermVersions 是管理頁的學期資料狀態。
type TermVersions struct {
	Term     store.Term      `json:"term"`
	Versions []store.Version `json:"versions"`
}

// Versions 某學期的匯入紀錄（yggdrasil）。
func (s *Service) Versions(ctx context.Context, p *Principal, term string) (TermVersions, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return TermVersions{}, err
	}
	t, err := s.db.Term(ctx, term)
	if err != nil {
		return TermVersions{}, fromStore(err, "學期")
	}
	vs, err := s.db.Versions(ctx, term, 20)
	return TermVersions{Term: t, Versions: vs}, err
}

// CourseEdit 是修改一門課的請求。
type CourseEdit struct {
	Rev    int            `json:"rev"`
	Record catalog.Record `json:"record"`
}

// CourseSaved 是修改後的課程與提醒（例如同教室同時段已有別的課）。
type CourseSaved struct {
	Course   *catalog.Course `json:"course"`
	Warnings []string        `json:"warnings"`
}

// roomClashes 同一學期同一教室同一時段的其他課（FR-CRS-03 只提示、不阻擋：有些課本來就共用教室）。
func roomClashes(cat *catalog.Catalog, c *catalog.Course) []string {
	var out []string
	for _, o := range cat.All() {
		if o.ID == c.ID || o.Withdrawn {
			continue
		}
		for _, m := range c.Meetings {
			if m.Room == "" {
				continue
			}
			for _, om := range o.Meetings {
				if om.Day != m.Day || om.Room != m.Room {
					continue
				}
				var shared []string
				for _, p := range m.Periods {
					for _, q := range om.Periods {
						if p == q {
							shared = append(shared, catalog.SlotKey(m.Day, p))
						}
					}
				}
				if len(shared) > 0 {
					out = append(out, fmt.Sprintf("%s 在%s和「%s」（%s）共用教室", m.Room, planner.SlotText(shared), o.Name, o.ClassName))
				}
			}
		}
	}
	return out
}

func (s *Service) adminCatalog(ctx context.Context, term string) (*catalog.Catalog, error) {
	cat, err := s.Catalog(ctx, term)
	if err != nil {
		return nil, err
	}
	return cat, nil
}

// AdminCourse 一門課的完整資料（含 rev，修改時要帶回來）。
func (s *Service) AdminCourse(ctx context.Context, p *Principal, term, id string) (*catalog.Course, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return nil, err
	}
	t, err := s.term(ctx, term)
	if err != nil {
		return nil, err
	}
	row, err := s.db.Course(ctx, t.CurrentVersion, id)
	if err != nil {
		return nil, fromStore(err, "課程")
	}
	return catalog.New(t.Term, row.Record, row.Withdrawn, row.Rev), nil
}

// UpdateCourse 修改一門課（FR-CRS-03）：同時有人改過時回傳衝突；異動前後的值寫進紀錄。
func (s *Service) UpdateCourse(ctx context.Context, p *Principal, term, id string, in CourseEdit) (CourseSaved, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return CourseSaved{}, err
	}
	in.Record.ID = id
	if problems := in.Record.Validate(); len(problems) > 0 {
		return CourseSaved{}, fail(Invalid, "%s", strings.Join(problems, "；"))
	}
	t, err := s.term(ctx, term)
	if err != nil {
		return CourseSaved{}, err
	}
	old, err := s.db.Course(ctx, t.CurrentVersion, id)
	if err != nil {
		return CourseSaved{}, fromStore(err, "課程")
	}
	now := s.now()
	if err := s.db.UpdateCourse(ctx, t.CurrentVersion, in.Rev, in.Record, p.Account.ID, now); err != nil {
		return CourseSaved{}, fromStore(err, "課程")
	}
	if err := s.db.BumpTermRev(ctx, t.Term, now); err != nil {
		return CourseSaved{}, err
	}
	s.log(ctx, p, "courses.update", "term:"+t.Term+"/course:"+id, old.Record.Diff(in.Record))
	return s.savedCourse(ctx, t.Term, id)
}

func (s *Service) savedCourse(ctx context.Context, term, id string) (CourseSaved, error) {
	cat, err := s.adminCatalog(ctx, term)
	if err != nil {
		return CourseSaved{}, err
	}
	row, err := s.db.Course(ctx, cat.Version, id)
	if err != nil {
		return CourseSaved{}, fromStore(err, "課程")
	}
	c := catalog.New(term, row.Record, row.Withdrawn, row.Rev)
	warnings := roomClashes(cat, c)
	if warnings == nil {
		warnings = []string{}
	}
	return CourseSaved{Course: c, Warnings: warnings}, nil
}

// CreateCourse 在目前版本新增一門課（FR-CRS-02）。
func (s *Service) CreateCourse(ctx context.Context, p *Principal, term string, r catalog.Record) (CourseSaved, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return CourseSaved{}, err
	}
	if problems := r.Validate(); len(problems) > 0 {
		return CourseSaved{}, fail(Invalid, "%s", strings.Join(problems, "；"))
	}
	t, err := s.term(ctx, term)
	if err != nil {
		return CourseSaved{}, err
	}
	now := s.now()
	if err := s.db.InsertCourse(ctx, t.CurrentVersion, r, p.Account.ID, now); err != nil {
		if errors.Is(err, store.ErrConflict) {
			return CourseSaved{}, fail(Conflict, "這學期已經有開課代碼 %s 的課", r.ID)
		}
		return CourseSaved{}, err
	}
	if err := s.db.BumpTermRev(ctx, t.Term, now); err != nil {
		return CourseSaved{}, err
	}
	s.log(ctx, p, "courses.create", "term:"+t.Term+"/course:"+r.ID, map[string]any{"name": r.Name})
	return s.savedCourse(ctx, t.Term, r.ID)
}

// SetCourseWithdrawn 下架或恢復一門課（FR-CRS-04，軟刪除）。
// 學生的預選課表只存在他們的裝置上，伺服器不知道誰選了這門課；他們下次打開課表時會看到「已下架」。
func (s *Service) SetCourseWithdrawn(ctx context.Context, p *Principal, term, id string, rev int, withdrawn bool) (CourseSaved, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return CourseSaved{}, err
	}
	t, err := s.term(ctx, term)
	if err != nil {
		return CourseSaved{}, err
	}
	now := s.now()
	if err := s.db.SetWithdrawn(ctx, t.CurrentVersion, id, rev, withdrawn, p.Account.ID, now); err != nil {
		return CourseSaved{}, fromStore(err, "課程")
	}
	if err := s.db.BumpTermRev(ctx, t.Term, now); err != nil {
		return CourseSaved{}, err
	}
	action := "courses.withdraw"
	if !withdrawn {
		action = "courses.restore"
	}
	s.log(ctx, p, action, "term:"+t.Term+"/course:"+id, nil)
	return s.savedCourse(ctx, t.Term, id)
}

// SeedTerm 本機開發與測試用：學期還沒有資料時，直接寫入並啟用一版課程。
func (s *Service) SeedTerm(ctx context.Context, term string, records []catalog.Record, isDefault bool) error {
	now := s.now()
	if err := s.db.EnsureTerm(ctx, term, catalog.TermName(term), isDefault, now); err != nil {
		return err
	}
	t, err := s.db.Term(ctx, term)
	if err != nil {
		return err
	}
	if t.CurrentVersion > 0 {
		return nil
	}
	id, err := s.db.CreateVersion(ctx, term, "seed", 0, records, map[string]any{"counts": importer.Counts{Added: len(records)}}, now)
	if err != nil {
		return err
	}
	if err := s.db.SwitchVersion(ctx, term, 0, id, now); err != nil {
		return err
	}
	return s.db.SetVersionStatus(ctx, id, "committed", now)
}

// AuditRetention 異動紀錄保存多久。
const AuditRetention = 400 * 24 * time.Hour

// StaleImport 暫存的匯入放多久沒確認就自動放棄。
const StaleImport = 24 * time.Hour

// Housekeep 定期清理（正式環境由 Workers 的排程每天執行一次）：
// 過期的登入狀態、超過保存期限的異動紀錄、放太久沒確認的匯入暫存。
func (s *Service) Housekeep(ctx context.Context) error {
	now := s.now()
	if err := s.db.DeleteStaleSessions(ctx, now, account.IdleTimeout); err != nil {
		return err
	}
	if err := s.db.PurgeAuditLog(ctx, now.Add(-AuditRetention)); err != nil {
		return err
	}
	terms, err := s.db.Terms(ctx)
	if err != nil {
		return err
	}
	for _, t := range terms {
		vs, err := s.db.Versions(ctx, t.Term, 50)
		if err != nil {
			return err
		}
		for _, v := range vs {
			if v.Status != "staged" || now.Sub(v.CreatedAt) < StaleImport {
				continue
			}
			if err := s.db.SetVersionStatus(ctx, v.ID, "discarded", now); err != nil {
				return err
			}
			if err := s.db.DeleteVersionCourses(ctx, v.ID); err != nil {
				return err
			}
			s.log(ctx, nil, "courses.import_expired", versionTarget(v.Term, v.ID), nil)
		}
	}
	return nil
}
