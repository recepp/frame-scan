package service

import (
	"errors"
	"path/filepath"
	"strings"
	"testing"

	"frame-scan/backend/internal/repository"
)

const strongSecret = "0123456789abcdef0123456789abcdef-test"

func newTestStore(t *testing.T, dbPath string) *repository.Store {
	t.Helper()
	t.Setenv("DATABASE_URL", "")
	t.Setenv("SQLITE_PATH", dbPath)
	store, err := repository.NewStore()
	if err != nil {
		t.Fatalf("store: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })
	return store
}

func clearAuthEnv(t *testing.T) {
	for _, k := range []string{"APP_ENV", "RAILWAY_ENVIRONMENT", "RAILWAY_ENVIRONMENT_NAME", "JWT_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"} {
		t.Setenv(k, "")
	}
}

func TestProductionRequiresStrongJWTSecret(t *testing.T) {
	clearAuthEnv(t)
	store := newTestStore(t, filepath.Join(t.TempDir(), "a.db"))
	t.Setenv("APP_ENV", "production")

	for _, secret := range []string{"", "change-me-in-production", "short"} {
		t.Setenv("JWT_SECRET", secret)
		if _, err := NewAuthService(store); err == nil {
			t.Fatalf("JWT_SECRET %q must be rejected in production", secret)
		}
	}
	t.Setenv("JWT_SECRET", strongSecret)
	if _, err := NewAuthService(store); err != nil {
		t.Fatalf("strong secret should be accepted: %v", err)
	}
}

func TestRailwayCountsAsProduction(t *testing.T) {
	clearAuthEnv(t)
	t.Setenv("RAILWAY_ENVIRONMENT_NAME", "production")
	if !IsProduction() {
		t.Fatal("Railway deployment must be treated as production")
	}
}

func TestProductionDoesNotCreateDemoAdmin(t *testing.T) {
	clearAuthEnv(t)
	store := newTestStore(t, filepath.Join(t.TempDir(), "b.db"))
	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", strongSecret)

	svc, err := NewAuthService(store)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Login(LoginInput{Email: legacyAdminEmail, Password: legacyAdminPassword}); !errors.Is(err, ErrInvalidCreds) {
		t.Fatalf("demo admin must not exist in production, got %v", err)
	}
}

func TestProductionRetiresLegacyDemoPassword(t *testing.T) {
	clearAuthEnv(t)
	dbPath := filepath.Join(t.TempDir(), "c.db")

	// A database that was created in dev mode (or by an older release) holds the demo admin.
	store := newTestStore(t, dbPath)
	if _, err := NewAuthService(store); err != nil {
		t.Fatal(err)
	}

	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", strongSecret)

	// Without ADMIN_PASSWORD the demo password is locked.
	svc, err := NewAuthService(store)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Login(LoginInput{Email: legacyAdminEmail, Password: legacyAdminPassword}); !errors.Is(err, ErrInvalidCreds) {
		t.Fatalf("demo password must be locked in production, got %v", err)
	}
}

func TestProductionAdminPasswordReplacesDemoPassword(t *testing.T) {
	clearAuthEnv(t)
	store := newTestStore(t, filepath.Join(t.TempDir(), "d.db"))
	if _, err := NewAuthService(store); err != nil {
		t.Fatal(err)
	}

	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", strongSecret)
	t.Setenv("ADMIN_PASSWORD", "short")
	if _, err := NewAuthService(store); err == nil || !strings.Contains(err.Error(), "ADMIN_PASSWORD") {
		t.Fatalf("short ADMIN_PASSWORD must be rejected, got %v", err)
	}

	t.Setenv("ADMIN_PASSWORD", "yeni-guclu-sifre-2026")
	svc, err := NewAuthService(store)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Login(LoginInput{Email: legacyAdminEmail, Password: legacyAdminPassword}); !errors.Is(err, ErrInvalidCreds) {
		t.Fatalf("demo password must stop working, got %v", err)
	}
	res, err := svc.Login(LoginInput{Email: legacyAdminEmail, Password: "yeni-guclu-sifre-2026"})
	if err != nil || res.User.Role != "admin" {
		t.Fatalf("ADMIN_PASSWORD should log in as admin: %v", err)
	}
}

func TestProductionCreatesConfiguredAdmin(t *testing.T) {
	clearAuthEnv(t)
	store := newTestStore(t, filepath.Join(t.TempDir(), "e.db"))
	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", strongSecret)
	t.Setenv("ADMIN_EMAIL", "Patron@Firma.test")
	t.Setenv("ADMIN_PASSWORD", "yeni-guclu-sifre-2026")

	svc, err := NewAuthService(store)
	if err != nil {
		t.Fatal(err)
	}
	res, err := svc.Login(LoginInput{Email: "patron@firma.test", Password: "yeni-guclu-sifre-2026"})
	if err != nil || res.User.Role != "admin" {
		t.Fatalf("configured admin should log in: %v", err)
	}
}
