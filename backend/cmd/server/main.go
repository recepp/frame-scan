package main

import (
	"bufio"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	apihttp "frame-scan/backend/internal/http"
	"frame-scan/backend/internal/repository"
	"frame-scan/backend/internal/service"
)

func main() {
	loadDotEnv()

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}

	store, err := repository.NewStore()
	if err != nil {
		log.Fatalf("[fatal] database initialization failed: %v", err)
	}
	defer func() { _ = store.Close() }()

	authSvc, err := service.NewAuthService(store)
	if err != nil {
		log.Fatalf("[fatal] auth configuration invalid: %v", err)
	}
	projectSvc := service.NewProjectService(store)
	pdfSvc := service.NewPDFService()

	staticDir := resolveStaticDir()
	if staticDir != "" {
		log.Printf("[http] serving frontend static files from %s", staticDir)
	}

	handler := apihttp.NewHandler(authSvc, projectSvc, pdfSvc, staticDir)
	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           handler.Router(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	log.Printf("[http] FrameScan server listening on http://localhost:%s", port)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("[fatal] server failed: %v", err)
	}
}

func resolveStaticDir() string {
	if env := strings.TrimSpace(os.Getenv("STATIC_DIR")); env != "" {
		return env
	}
	candidates := []string{
		"./frontend/dist",
		"../frontend/dist",
		"/app/frontend/dist",
	}
	for _, c := range candidates {
		abs, err := filepath.Abs(c)
		if err != nil {
			continue
		}
		if info, err := os.Stat(abs); err == nil && info.IsDir() {
			return abs
		}
	}
	return ""
}

// loadDotEnv reads .env (or ../.env) if present without overriding existing OS env vars.
func loadDotEnv() {
	for _, candidate := range []string{".env", "../.env"} {
		f, err := os.Open(candidate)
		if err != nil {
			continue
		}
		scanner := bufio.NewScanner(f)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			idx := strings.IndexByte(line, '=')
			if idx <= 0 {
				continue
			}
			key := strings.TrimSpace(line[:idx])
			val := strings.TrimSpace(line[idx+1:])
			val = strings.Trim(val, `"'`)
			if key != "" && os.Getenv(key) == "" {
				_ = os.Setenv(key, val)
			}
		}
		_ = f.Close()
		return
	}
}

