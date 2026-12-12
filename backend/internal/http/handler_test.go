package http

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"frame-scan/backend/internal/domain"
	"frame-scan/backend/internal/repository"
	"frame-scan/backend/internal/service"
)

func setupTestRouter(t *testing.T) http.Handler {
	t.Helper()
	tmpDir := t.TempDir()
	dbPath := filepath.Join(tmpDir, "test.db")
	t.Setenv("DATABASE_URL", "")
	t.Setenv("SQLITE_PATH", dbPath)

	store, err := repository.NewStore()
	if err != nil {
		t.Fatalf("failed to init test store: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })

	// Verify all migrated tables use the fs_ prefix (safe for shared databases)
	for _, tbl := range []string{"fs_users", "fs_pvc_profiles", "fs_projects", "fs_windows"} {
		if !store.DB.Migrator().HasTable(tbl) {
			t.Fatalf("expected prefixed table %s to exist", tbl)
		}
	}

	staticDir := filepath.Join(tmpDir, "dist")
	if err := os.MkdirAll(staticDir, 0o755); err != nil {
		t.Fatalf("failed to mkdir staticDir: %v", err)
	}
	if err := os.WriteFile(filepath.Join(staticDir, "index.html"), []byte("<!doctype html><html><body>FrameScan SPA</body></html>"), 0o644); err != nil {
		t.Fatalf("failed to write index.html: %v", err)
	}

	authSvc, err := service.NewAuthService(store)
	if err != nil {
		t.Fatalf("failed to init auth service: %v", err)
	}
	projSvc := service.NewProjectService(store)
	pdfSvc := service.NewPDFService()
	h := NewHandler(authSvc, projSvc, pdfSvc, staticDir)
	return h.Router()
}

func doReq(router http.Handler, method, target string, body io.Reader, bearer string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, target, body)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	return rec
}

func TestEndToEnd_AuthProjectWindowsPDFAndShare(t *testing.T) {
	router := setupTestRouter(t)

	// 0. Unauthenticated request to protected route must return 401
	unauthRec := doReq(router, http.MethodGet, "/api/projects", nil, "")
	if unauthRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without token, got %d", unauthRec.Code)
	}

	// 0b. Login with seeded admin account
	loginRec := doReq(router, http.MethodPost, "/api/auth/login", strings.NewReader(`{"email":"admin@framescan.local","password":"framescan123"}`), "")
	if loginRec.Code != http.StatusOK {
		t.Fatalf("login failed: expected 200, got %d (%s)", loginRec.Code, loginRec.Body.String())
	}
	var authRes service.AuthResponse
	if err := json.Unmarshal(loginRec.Body.Bytes(), &authRes); err != nil {
		t.Fatalf("decode login: %v", err)
	}
	token := authRes.Token
	if token == "" {
		t.Fatalf("expected non-empty JWT token")
	}

	// 0c. Verify /api/auth/me
	meRec := doReq(router, http.MethodGet, "/api/auth/me", nil, token)
	if meRec.Code != http.StatusOK {
		t.Fatalf("GET /api/auth/me: expected 200, got %d", meRec.Code)
	}

	// 1. Verify seeded profiles
	rec := doReq(router, http.MethodGet, "/api/profiles", nil, token)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /api/profiles: expected 200, got %d", rec.Code)
	}
	var profiles []domain.PVCProfile
	if err := json.Unmarshal(rec.Body.Bytes(), &profiles); err != nil {
		t.Fatalf("decode profiles: %v", err)
	}
	if len(profiles) < 4 {
		t.Fatalf("expected at least 4 seeded profiles, got %d", len(profiles))
	}

	// 2. Create 3-floor project
	projPayload := `{"name":"Yıldız Residence","customer":"Yılmaz İnşaat","address":"Kadıköy","floor_count":3}`
	rec = doReq(router, http.MethodPost, "/api/projects", strings.NewReader(projPayload), token)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /api/projects: expected 201, got %d (%s)", rec.Code, rec.Body.String())
	}
	var created domain.Project
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode project: %v", err)
	}

	// 3. Add 4 windows with different brands/models & opening types
	windows := []map[string]any{
		{"label": "P-01", "floor": 0, "facade": "Güney", "axis_index": 1, "opening_width_mm": 1200, "opening_height_mm": 1400, "profile_id": profiles[0].ID, "opening_type": "fixed", "quantity": 1},
		{"label": "P-02", "floor": 1, "facade": "Güney", "axis_index": 1, "opening_width_mm": 1800, "opening_height_mm": 1500, "profile_id": profiles[1].ID, "opening_type": "double_casement", "quantity": 2},
		{"label": "P-03", "floor": 1, "facade": "Doğu", "axis_index": 2, "opening_width_mm": 1000, "opening_height_mm": 1300, "profile_id": profiles[2].ID, "opening_type": "tilt_turn", "quantity": 1},
		{"label": "P-04", "floor": 2, "facade": "Kuzey", "axis_index": 1, "opening_width_mm": 1600, "opening_height_mm": 1400, "profile_id": profiles[3].ID, "opening_type": "fixed_plus_sash", "quantity": 1},
	}

	for _, w := range windows {
		body, _ := json.Marshal(w)
		r := doReq(router, http.MethodPost, fmt.Sprintf("/api/projects/%d/windows", created.ID), bytes.NewReader(body), token)
		if r.Code != http.StatusCreated {
			t.Fatalf("POST window %v: expected 201, got %d (%s)", w["label"], r.Code, r.Body.String())
		}
	}

	// 4. Verify Project Summary & Cutting List
	sumRec := doReq(router, http.MethodGet, fmt.Sprintf("/api/projects/%d", created.ID), nil, token)
	if sumRec.Code != http.StatusOK {
		t.Fatalf("GET project summary: expected 200, got %d", sumRec.Code)
	}
	var summary domain.ProjectSummary
	if err := json.Unmarshal(sumRec.Body.Bytes(), &summary); err != nil {
		t.Fatalf("decode summary: %v", err)
	}
	if len(summary.Windows) != 4 || summary.TotalWindowUnits != 5 || summary.TotalGlassPanes != 8 {
		t.Fatalf("unexpected summary counts: windows=%d units=%d panes=%d", len(summary.Windows), summary.TotalWindowUnits, summary.TotalGlassPanes)
	}

	// 5. Verify PDF generation via ?token= query param (200 OK, application/pdf)
	pdfRec := doReq(router, http.MethodGet, fmt.Sprintf("/api/projects/%d/pdf?token=%s", created.ID, token), nil, "")
	if pdfRec.Code != http.StatusOK || !strings.Contains(pdfRec.Header().Get("Content-Type"), "application/pdf") {
		t.Fatalf("GET pdf failed: status=%d ct=%s", pdfRec.Code, pdfRec.Header().Get("Content-Type"))
	}
	if pdfRec.Body.Len() < 1000 || !bytes.HasPrefix(pdfRec.Body.Bytes(), []byte("%PDF-")) {
		t.Fatalf("invalid PDF output: size=%d", pdfRec.Body.Len())
	}

	// 6. Verify Share Token generation & Public Report (NO AUTH REQUIRED)
	shareRec := doReq(router, http.MethodPost, fmt.Sprintf("/api/projects/%d/share", created.ID), nil, token)
	if shareRec.Code != http.StatusOK {
		t.Fatalf("POST share: expected 200 OK, got %d", shareRec.Code)
	}
	var shareData map[string]string
	_ = json.Unmarshal(shareRec.Body.Bytes(), &shareData)
	shareToken := shareData["token"]

	pubRec := doReq(router, http.MethodGet, fmt.Sprintf("/api/share/%s", shareToken), nil, "")
	if pubRec.Code != http.StatusOK {
		t.Fatalf("GET /api/share/{token} without auth: expected 200, got %d", pubRec.Code)
	}

	// 7. Add a parametric 4-bay French balcony window (custom_grid)
	customWin := `{"label":"FR-04","floor":1,"facade":"Güney","axis_index":3,"opening_width_mm":2800,"opening_height_mm":2200,"profile_id":1,"opening_type":"custom_grid","column_count":4,"lower_transom_mm":800,"bay_config":"fixed,tilt_turn,tilt_turn,fixed","quantity":1}`
	cRec := doReq(router, http.MethodPost, fmt.Sprintf("/api/projects/%d/windows", created.ID), strings.NewReader(customWin), token)
	if cRec.Code != http.StatusCreated {
		t.Fatalf("POST parametric 4-bay French window failed: %d (%s)", cRec.Code, cRec.Body.String())
	}

	// 8. Verify User Isolation & Admin Dashboard
	regRec := doReq(router, http.MethodPost, "/api/auth/register", strings.NewReader(`{"name":"Normal User","email":"user@test.local","password":"password123"}`), "")
	if regRec.Code != http.StatusCreated {
		t.Fatalf("register normal user failed: %d", regRec.Code)
	}
	var userAuth service.AuthResponse
	_ = json.Unmarshal(regRec.Body.Bytes(), &userAuth)

	// Normal user cannot view admin's project (403)
	forbidProj := doReq(router, http.MethodGet, fmt.Sprintf("/api/projects/%d", created.ID), nil, userAuth.Token)
	if forbidProj.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for other user's project, got %d", forbidProj.Code)
	}
	// Normal user cannot access /api/admin/overview (403)
	forbidAdmin := doReq(router, http.MethodGet, "/api/admin/overview", nil, userAuth.Token)
	if forbidAdmin.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-admin overview, got %d", forbidAdmin.Code)
	}
	// Admin CAN access /api/admin/overview (200)
	adminRec := doReq(router, http.MethodGet, "/api/admin/overview", nil, token)
	if adminRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for admin overview, got %d", adminRec.Code)
	}
}

func TestProjectDefaults_CreateAndUpdate(t *testing.T) {
	router := setupTestRouter(t)
	loginRec := doReq(router, http.MethodPost, "/api/auth/login", strings.NewReader(`{"email":"admin@framescan.local","password":"framescan123"}`), "")
	var authRes service.AuthResponse
	if err := json.Unmarshal(loginRec.Body.Bytes(), &authRes); err != nil {
		t.Fatalf("decode login: %v", err)
	}
	token := authRes.Token

	var profiles []domain.PVCProfile
	_ = json.Unmarshal(doReq(router, http.MethodGet, "/api/profiles", nil, token).Body.Bytes(), &profiles)
	if len(profiles) < 2 {
		t.Fatalf("expected seeded profiles")
	}

	body := fmt.Sprintf(`{"name":"Varsayılan Test","floor_count":2,"default_profile_id":%d,"default_color":"antrasit"}`, profiles[1].ID)
	rec := doReq(router, http.MethodPost, "/api/projects", strings.NewReader(body), token)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create project: expected 201, got %d (%s)", rec.Code, rec.Body.String())
	}
	var created domain.Project
	_ = json.Unmarshal(rec.Body.Bytes(), &created)
	if created.DefaultProfileID == nil || *created.DefaultProfileID != profiles[1].ID || created.DefaultColor != "antrasit" {
		t.Fatalf("defaults not stored on create: %+v", created)
	}

	// Without defaults the colour falls back to white and the profile stays unset.
	rec = doReq(router, http.MethodPost, "/api/projects", strings.NewReader(`{"name":"Boş"}`), token)
	var plain domain.Project
	_ = json.Unmarshal(rec.Body.Bytes(), &plain)
	if plain.DefaultProfileID != nil || plain.DefaultColor != domain.DefaultColorCode {
		t.Fatalf("unexpected defaults on plain project: %+v", plain)
	}

	url := fmt.Sprintf("/api/projects/%d/defaults", created.ID)
	rec = doReq(router, http.MethodPut, url, strings.NewReader(fmt.Sprintf(`{"default_profile_id":%d,"default_color":"siyah"}`, profiles[0].ID)), token)
	if rec.Code != http.StatusOK {
		t.Fatalf("update defaults: expected 200, got %d (%s)", rec.Code, rec.Body.String())
	}
	var sum domain.ProjectSummary
	_ = json.Unmarshal(doReq(router, http.MethodGet, fmt.Sprintf("/api/projects/%d", created.ID), nil, token).Body.Bytes(), &sum)
	if sum.Project.DefaultProfileID == nil || *sum.Project.DefaultProfileID != profiles[0].ID || sum.Project.DefaultColor != "siyah" {
		t.Fatalf("defaults not updated: %+v", sum.Project)
	}

	for _, bad := range []string{`{"default_color":"mor"}`, `{"default_profile_id":99999}`} {
		rec = doReq(router, http.MethodPut, url, strings.NewReader(bad), token)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("invalid defaults %s: expected 400, got %d", bad, rec.Code)
		}
	}
}
