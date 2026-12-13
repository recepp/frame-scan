package http

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"frame-scan/backend/internal/domain"
	"frame-scan/backend/internal/service"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

type ctxKey string

const ctxKeyClaims ctxKey = "auth_claims"

type Handler struct {
	auth      *service.AuthService
	projects  *service.ProjectService
	pdf       *service.PDFService
	staticDir string

	authLimiter *rateLimiter
}

func NewHandler(auth *service.AuthService, projects *service.ProjectService, pdf *service.PDFService, staticDir string) *Handler {
	return &Handler{
		auth:      auth,
		projects:  projects,
		pdf:       pdf,
		staticDir: staticDir,

		// 10 login/register attempts per IP per minute.
		authLimiter: newRateLimiter(10, time.Minute),
	}
}

func (h *Handler) Router() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"*"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		ExposedHeaders:   []string{"Content-Disposition"},
		AllowCredentials: false,
		MaxAge:           300,
	}))

	// Health check for Railway
	r.Get("/api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Auth endpoints (public)
	r.Route("/api/auth", func(r chi.Router) {
		limited := r.With(h.authLimiter.Middleware)
		limited.Post("/register", h.register)
		limited.Post("/login", h.login)
		r.With(h.requireAuth).Get("/me", h.me)
	})

	// Protected API routes
	r.Group(func(r chi.Router) {
		r.Use(h.requireAuth)

		// PVC Profile & Accessory catalogs
		r.Get("/api/profiles", h.listProfiles)
		r.Get("/api/accessories/catalog", h.listAccessoryCatalog)
		r.Get("/api/settings/pricing", h.getPricingDefaults)
		r.Put("/api/settings/pricing", h.updatePricingDefaults)

		// Projects & Windows
		r.Route("/api/projects", func(r chi.Router) {
			r.Get("/", h.listProjects)
			r.Post("/", h.createProject)
			r.Route("/{id}", func(r chi.Router) {
				r.Get("/", h.getProject)
				r.Put("/", h.updateProject)
				r.Put("/pricing", h.updateProjectPricing)
				r.Put("/defaults", h.updateProjectDefaults)
				r.Put("/status", h.updateProjectStatus)
				r.Delete("/", h.deleteProject)
				r.Post("/windows", h.addWindow)
				r.Post("/windows/bulk-delete", h.bulkDeleteWindows)
				r.Put("/windows/{windowId}", h.updateWindow)
				r.Delete("/windows/{windowId}", h.deleteWindow)
				r.Post("/poz-templates", h.createPozTemplate)
				r.Put("/poz-templates/{templateId}", h.updatePozTemplate)
				r.Delete("/poz-templates/{templateId}", h.deletePozTemplate)
				r.Post("/accessories", h.addProjectAccessory)
				r.Put("/accessories/{accId}", h.updateProjectAccessory)
				r.Delete("/accessories/{accId}", h.deleteProjectAccessory)
				r.Get("/pdf", h.getProjectPDF)
				r.Post("/share", h.shareProject)
			})
		})

		// Admin Dashboard & User Management (admin role only)
		r.Route("/api/admin", func(r chi.Router) {
			r.Use(h.requireAdmin)
			r.Get("/overview", h.adminOverview)
			r.Post("/users", h.adminCreateUser)
			r.Put("/users/{id}", h.adminUpdateUser)
			r.Delete("/users/{id}", h.adminDeleteUser)
		})
	})

	// Public read-only share API & short redirect route
	r.Get("/api/share/{token}", h.getSharedReportJSON)
	r.Get("/api/share/{token}/pdf", h.getSharedReportPDF)
	r.Get("/r/{token}", h.handlePublicReportRoute)

	// Serve built React SPA when staticDir exists (Railway single-service deployment)
	if h.staticDir != "" {
		if info, err := os.Stat(h.staticDir); err == nil && info.IsDir() {
			r.NotFound(h.serveSPA)
		}
	}

	return r
}

func (h *Handler) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := ""
		authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
		if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
			token = strings.TrimSpace(authHeader[7:])
		} else if q := strings.TrimSpace(r.URL.Query().Get("token")); q != "" {
			token = q
		}
		if token == "" {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "giriş yapmanız gerekiyor"})
			return
		}
		claims, err := h.auth.VerifyToken(token)
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
			return
		}
		// Role and identity come from the database, not the token, so that demoted
		// or deleted users lose access immediately instead of when the token expires.
		user, err := h.auth.GetUserByID(claims.UserID)
		if err != nil {
			if errors.Is(err, service.ErrUnauthorized) {
				writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
				return
			}
			writeErr(w, err)
			return
		}
		claims.Email = user.Email
		claims.Name = user.Name
		claims.Role = user.Role
		if claims.Role == "" {
			claims.Role = "user"
		}
		ctx := context.WithValue(r.Context(), ctxKeyClaims, claims)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (h *Handler) register(w http.ResponseWriter, r *http.Request) {
	var in service.RegisterInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	res, err := h.auth.Register(in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, res)
}

func (h *Handler) login(w http.ResponseWriter, r *http.Request) {
	var in service.LoginInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	res, err := h.auth.Login(in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (h *Handler) me(w http.ResponseWriter, r *http.Request) {
	claims, ok := r.Context().Value(ctxKeyClaims).(service.AuthClaims)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "oturum bulunamadı"})
		return
	}
	user, err := h.auth.GetUserByID(claims.UserID)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (h *Handler) listProfiles(w http.ResponseWriter, r *http.Request) {
	profiles, err := h.projects.ListProfiles()
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, profiles)
}

func (h *Handler) callerClaims(r *http.Request) (service.AuthClaims, bool) {
	claims, ok := r.Context().Value(ctxKeyClaims).(service.AuthClaims)
	return claims, ok
}

func (h *Handler) requireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		claims, ok := h.callerClaims(r)
		if !ok || claims.Role != "admin" {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "yalnızca admin kullanıcılar erişebilir"})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (h *Handler) adminOverview(w http.ResponseWriter, r *http.Request) {
	overview, err := h.projects.GetAdminOverview()
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, overview)
}

func (h *Handler) adminCreateUser(w http.ResponseWriter, r *http.Request) {
	var in service.AdminCreateUserInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	user, err := h.auth.CreateUserByAdmin(in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, user)
}

func (h *Handler) adminUpdateUser(w http.ResponseWriter, r *http.Request) {
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz kullanıcı ID"})
		return
	}
	var in service.AdminUpdateUserInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	user, err := h.auth.UpdateUserByAdmin(id, in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (h *Handler) adminDeleteUser(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz kullanıcı ID"})
		return
	}
	if err := h.auth.DeleteUserByAdmin(claims.UserID, id); err != nil {
		writeErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) listProjects(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	var filterUID *uint
	if raw := strings.TrimSpace(r.URL.Query().Get("user_id")); raw != "" {
		if parsed, err := strconv.ParseUint(raw, 10, 64); err == nil {
			v := uint(parsed)
			filterUID = &v
		}
	}
	projects, err := h.projects.ListProjects(claims.UserID, claims.Role == "admin", filterUID)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, projects)
}

func (h *Handler) createProject(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	var in service.CreateProjectInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	project, err := h.projects.CreateProject(claims.UserID, in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, project)
}

func (h *Handler) getProject(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	summary, err := h.projects.GetProjectSummary(id, claims.UserID, claims.Role == "admin")
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, summary)
}

func (h *Handler) updateProject(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	var in service.UpdateProjectInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	project, err := h.projects.UpdateProject(id, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, project)
}

func (h *Handler) updateProjectPricing(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	var in service.UpdateProjectPricingInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	project, err := h.projects.UpdateProjectPricing(id, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, project)
}

func (h *Handler) updateProjectDefaults(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	var in service.UpdateProjectDefaultsInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	project, err := h.projects.UpdateProjectDefaults(id, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, project)
}

func (h *Handler) updateProjectStatus(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	var in service.UpdateProjectStatusInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	project, err := h.projects.UpdateProjectStatus(id, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, project)
}

func (h *Handler) deleteProject(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	if err := h.projects.DeleteProject(id, claims.UserID, claims.Role == "admin"); err != nil {
		writeErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) addWindow(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	var in service.UpsertWindowInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	win, err := h.projects.AddWindow(projectID, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, win)
}

func (h *Handler) updateWindow(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	windowID, err := parseUintParam(r, "windowId")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz pencere ID"})
		return
	}
	var in service.UpsertWindowInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	win, err := h.projects.UpdateWindow(projectID, windowID, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, win)
}

func (h *Handler) createPozTemplate(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	var in service.UpsertPozTemplateInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	tpl, err := h.projects.CreatePozTemplate(projectID, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, tpl)
}

func (h *Handler) updatePozTemplate(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	templateID, err := parseUintParam(r, "templateId")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz poz şablonu ID"})
		return
	}
	var in service.UpsertPozTemplateInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	tpl, err := h.projects.UpdatePozTemplate(projectID, templateID, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, tpl)
}

func (h *Handler) deletePozTemplate(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	templateID, err := parseUintParam(r, "templateId")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz poz şablonu ID"})
		return
	}
	if err := h.projects.DeletePozTemplate(projectID, templateID, claims.UserID, claims.Role == "admin"); err != nil {
		writeErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) deleteWindow(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	windowID, err := parseUintParam(r, "windowId")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz pencere ID"})
		return
	}
	if err := h.projects.DeleteWindow(projectID, windowID, claims.UserID, claims.Role == "admin"); err != nil {
		writeErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) bulkDeleteWindows(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	var body struct {
		WindowIDs []uint `json:"window_ids"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	deleted, err := h.projects.BulkDeleteWindows(projectID, body.WindowIDs, claims.UserID, claims.Role == "admin")
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"deleted": deleted})
}

func (h *Handler) getProjectPDF(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	summary, err := h.projects.GetProjectSummary(id, claims.UserID, claims.Role == "admin")
	if err != nil {
		writeErr(w, err)
		return
	}
	pdfBytes, err := h.pdf.GenerateProjectPDF(summary)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`inline; filename="framescan-proje-%d.pdf"`, id))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(pdfBytes)
}

func (h *Handler) listAccessoryCatalog(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	catalog, err := h.projects.ListAccessoryCatalogForUser(claims.UserID)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, catalog)
}

func (h *Handler) getPricingDefaults(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	defaults, err := h.projects.GetUserPricingDefaults(claims.UserID)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, defaults)
}

func (h *Handler) updatePricingDefaults(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	var in domain.PricingDefaults
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON gövdesi"})
		return
	}
	updated, err := h.projects.UpdateUserPricingDefaults(claims.UserID, in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, updated)
}

func (h *Handler) addProjectAccessory(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	var in service.UpsertProjectAccessoryInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON verisi"})
		return
	}
	acc, err := h.projects.AddProjectAccessory(projectID, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, acc)
}

func (h *Handler) updateProjectAccessory(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	accID, err := parseUintParam(r, "accId")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz aksesuar ID"})
		return
	}
	var in service.UpsertProjectAccessoryInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz JSON verisi"})
		return
	}
	acc, err := h.projects.UpdateProjectAccessory(projectID, accID, claims.UserID, claims.Role == "admin", in)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, acc)
}

func (h *Handler) deleteProjectAccessory(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	projectID, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	accID, err := parseUintParam(r, "accId")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz aksesuar ID"})
		return
	}
	if err := h.projects.DeleteProjectAccessory(projectID, accID, claims.UserID, claims.Role == "admin"); err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

func (h *Handler) shareProject(w http.ResponseWriter, r *http.Request) {
	claims, _ := h.callerClaims(r)
	id, err := parseUintParam(r, "id")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "geçersiz proje ID"})
		return
	}
	token, err := h.projects.GenerateShareToken(id, claims.UserID, claims.Role == "admin")
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{
		"token":     token,
		"share_url": fmt.Sprintf("/share/%s", token),
		"short_url": fmt.Sprintf("/r/%s", token),
	})
}

func (h *Handler) getSharedReportJSON(w http.ResponseWriter, r *http.Request) {
	token := chi.URLParam(r, "token")
	summary, err := h.projects.GetProjectSummaryByToken(token)
	if err != nil {
		writeErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, summary)
}

func (h *Handler) getSharedReportPDF(w http.ResponseWriter, r *http.Request) {
	token := strings.TrimSpace(chi.URLParam(r, "token"))
	summary, err := h.projects.GetProjectSummaryByToken(token)
	if err != nil {
		writeErr(w, err)
		return
	}
	pdfBytes, err := h.pdf.GenerateProjectPDF(summary)
	if err != nil {
		writeErr(w, err)
		return
	}
	shortTok := token
	if len(shortTok) > 8 {
		shortTok = shortTok[:8]
	}
	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`inline; filename="framescan-rapor-%s.pdf"`, shortTok))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(pdfBytes)
}

// handlePublicReportRoute serves JSON if requested via Accept: application/json,
// otherwise redirects cleanly to the React /share/{token} view.
func (h *Handler) handlePublicReportRoute(w http.ResponseWriter, r *http.Request) {
	token := chi.URLParam(r, "token")
	if strings.Contains(r.Header.Get("Accept"), "application/json") {
		h.getSharedReportJSON(w, r)
		return
	}
	http.Redirect(w, r, fmt.Sprintf("/share/%s", token), http.StatusFound)
}

func (h *Handler) serveSPA(w http.ResponseWriter, r *http.Request) {
	if strings.HasPrefix(r.URL.Path, "/api/") {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "endpoint bulunamadı"})
		return
	}
	cleanPath := filepath.Clean(r.URL.Path)
	fullPath := filepath.Join(h.staticDir, cleanPath)
	if info, err := os.Stat(fullPath); err == nil && !info.IsDir() {
		switch filepath.Base(cleanPath) {
		case "manifest.json":
			w.Header().Set("Content-Type", "application/manifest+json; charset=utf-8")
		case "sw.js":
			w.Header().Set("Cache-Control", "no-cache")
		}
		http.ServeFile(w, r, fullPath)
		return
	}
	http.ServeFile(w, r, filepath.Join(h.staticDir, "index.html"))
}

func parseUintParam(r *http.Request, name string) (uint, error) {
	raw := chi.URLParam(r, name)
	v, err := strconv.ParseUint(raw, 10, 64)
	if err != nil {
		return 0, err
	}
	return uint(v), nil
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeErr(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrUnauthorized), errors.Is(err, service.ErrInvalidCreds):
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
	case errors.Is(err, service.ErrForbidden):
		writeJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
	case errors.Is(err, service.ErrEmailTaken):
		writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
	case errors.Is(err, service.ErrNotFound):
		writeJSON(w, http.StatusNotFound, map[string]string{"error": err.Error()})
	case errors.Is(err, service.ErrBadRequest):
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
	default:
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Sunucu hatası oluştu"})
	}
}

