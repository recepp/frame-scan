package http

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
)

func loginToken(t *testing.T, router http.Handler, email, password string) string {
	t.Helper()
	rec := doReq(router, http.MethodPost, "/api/auth/login",
		strings.NewReader(fmt.Sprintf(`{"email":%q,"password":%q}`, email, password)), "")
	if rec.Code != http.StatusOK {
		t.Fatalf("login %s: expected 200, got %d (%s)", email, rec.Code, rec.Body.String())
	}
	var res struct {
		Token string `json:"token"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &res)
	return res.Token
}

func TestRoleChangesApplyToExistingTokens(t *testing.T) {
	router := setupTestRouter(t)
	adminTok := loginToken(t, router, "admin@framescan.local", "framescan123")

	reg := doReq(router, http.MethodPost, "/api/auth/register",
		strings.NewReader(`{"name":"Usta","email":"usta@test.local","password":"password123"}`), "")
	if reg.Code != http.StatusCreated {
		t.Fatalf("register: %d %s", reg.Code, reg.Body.String())
	}
	var regRes struct {
		Token string `json:"token"`
		User  struct {
			ID uint `json:"id"`
		} `json:"user"`
	}
	_ = json.Unmarshal(reg.Body.Bytes(), &regRes)
	userTok := regRes.Token
	userPath := fmt.Sprintf("/api/admin/users/%d", regRes.User.ID)

	// Promote: the token issued while the user was "user" must now act as admin.
	if rec := doReq(router, http.MethodPut, userPath, strings.NewReader(`{"role":"admin"}`), adminTok); rec.Code != http.StatusOK {
		t.Fatalf("promote: %d %s", rec.Code, rec.Body.String())
	}
	if rec := doReq(router, http.MethodGet, "/api/admin/overview", nil, userTok); rec.Code != http.StatusOK {
		t.Fatalf("promoted user should reach admin overview, got %d", rec.Code)
	}

	// Demote: the same token must lose admin access immediately.
	if rec := doReq(router, http.MethodPut, userPath, strings.NewReader(`{"role":"user"}`), adminTok); rec.Code != http.StatusOK {
		t.Fatalf("demote: %d %s", rec.Code, rec.Body.String())
	}
	if rec := doReq(router, http.MethodGet, "/api/admin/overview", nil, userTok); rec.Code != http.StatusForbidden {
		t.Fatalf("demoted user must get 403, got %d", rec.Code)
	}

	// Delete: the token must stop working altogether.
	if rec := doReq(router, http.MethodDelete, userPath, nil, adminTok); rec.Code != http.StatusNoContent {
		t.Fatalf("delete: %d %s", rec.Code, rec.Body.String())
	}
	if rec := doReq(router, http.MethodGet, "/api/projects", nil, userTok); rec.Code != http.StatusUnauthorized {
		t.Fatalf("deleted user's token must get 401, got %d", rec.Code)
	}
}

func TestLoginIsRateLimited(t *testing.T) {
	router := setupTestRouter(t)
	body := `{"email":"admin@framescan.local","password":"yanlis-sifre"}`
	for i := 0; i < 10; i++ {
		if rec := doReq(router, http.MethodPost, "/api/auth/login", strings.NewReader(body), ""); rec.Code != http.StatusUnauthorized {
			t.Fatalf("attempt %d: expected 401, got %d", i+1, rec.Code)
		}
	}
	rec := doReq(router, http.MethodPost, "/api/auth/login", strings.NewReader(body), "")
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("11th attempt: expected 429, got %d", rec.Code)
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatalf("429 response must carry Retry-After")
	}
}

func TestAddWindowRejectsOutOfRangeInput(t *testing.T) {
	router := setupTestRouter(t)
	tok := loginToken(t, router, "admin@framescan.local", "framescan123")

	rec := doReq(router, http.MethodPost, "/api/projects", strings.NewReader(`{"name":"Sınır","floor_count":3}`), tok)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create project: %d", rec.Code)
	}
	var proj struct {
		ID uint `json:"id"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &proj)
	path := fmt.Sprintf("/api/projects/%d/windows", proj.ID)

	win := func(floor, w, h, qty int) string {
		return fmt.Sprintf(`{"floor":%d,"facade":"Güney","opening_width_mm":%d,"opening_height_mm":%d,"profile_id":1,"opening_type":"fixed","quantity":%d}`, floor, w, h, qty)
	}
	cases := map[string]string{
		"floor above building": win(3, 1200, 1400, 1),
		"negative floor":       win(-1, 1200, 1400, 1),
		"width too large":      win(0, 50000, 1400, 1),
		"height too large":     win(0, 1200, 50000, 1),
		"quantity too large":   win(0, 1200, 1400, 100000),
		"width too small":      win(0, 100, 1400, 1),
		"width above form max": win(0, 6001, 1400, 1),
	}
	for name, body := range cases {
		if rec := doReq(router, http.MethodPost, path, strings.NewReader(body), tok); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: expected 400, got %d (%s)", name, rec.Code, rec.Body.String())
		}
	}
	if rec := doReq(router, http.MethodPost, path, strings.NewReader(win(2, 1200, 1400, 2)), tok); rec.Code != http.StatusCreated {
		t.Fatalf("top floor window should be accepted, got %d (%s)", rec.Code, rec.Body.String())
	}
}
