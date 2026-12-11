package service

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"

	"frame-scan/backend/internal/domain"
	"frame-scan/backend/internal/repository"

	"gorm.io/gorm"
)

var (
	ErrNotFound     = errors.New("kayıt bulunamadı")
	ErrBadRequest   = errors.New("geçersiz istek")
)

type ProjectService struct {
	store *repository.Store
}

func NewProjectService(store *repository.Store) *ProjectService {
	return &ProjectService{store: store}
}

func (s *ProjectService) ListProfiles() ([]domain.PVCProfile, error) {
	var profiles []domain.PVCProfile
	if err := s.store.DB.Order("id asc").Find(&profiles).Error; err != nil {
		return nil, err
	}
	return profiles, nil
}

func (s *ProjectService) ListProjects(userID uint, isAdmin bool, filterUserID *uint) ([]domain.Project, error) {
	var projects []domain.Project
	q := s.store.DB.Preload("Windows").Order("created_at desc")
	if !isAdmin {
		q = q.Where("user_id = ?", userID)
	} else if filterUserID != nil && *filterUserID > 0 {
		q = q.Where("user_id = ?", *filterUserID)
	}
	if err := q.Find(&projects).Error; err != nil {
		return nil, err
	}
	return projects, nil
}

func (s *ProjectService) checkAccess(project domain.Project, userID uint, isAdmin bool) error {
	if isAdmin {
		return nil
	}
	if project.UserID == nil || *project.UserID != userID {
		return ErrForbidden
	}
	return nil
}

type CreateProjectInput struct {
	Name                string   `json:"name"`
	Customer            string   `json:"customer"`
	Address             string   `json:"address"`
	FloorCount          int      `json:"floor_count"`
	GlassPricePerM2     *float64 `json:"glass_price_per_m2"`
	ProfilePricePerMtul *float64 `json:"profile_price_per_mtul"`
	VATRate             *float64 `json:"vat_rate"`
	Notes               string   `json:"notes"`
	DefaultProfileID    *uint    `json:"default_profile_id"`
	DefaultColor        string   `json:"default_color"`
	Status              string   `json:"status"`
}

// UpdateProjectStatusInput changes whether a project is active ("active") or completed ("completed").
type UpdateProjectStatusInput struct {
	Status string `json:"status"`
}

// UpdateProjectDefaultsInput sets the profile series and colour new windows of a project start with.
type UpdateProjectDefaultsInput struct {
	DefaultProfileID *uint  `json:"default_profile_id"`
	DefaultColor     string `json:"default_color"`
}

type UpdateProjectPricingInput struct {
	GlassPricePerM2     float64 `json:"glass_price_per_m2"`
	ProfilePricePerMtul float64 `json:"profile_price_per_mtul"`
	VATRate             float64 `json:"vat_rate"`
}

func (s *ProjectService) CreateProject(ownerID uint, in CreateProjectInput) (domain.Project, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return domain.Project{}, fmt.Errorf("%w: proje adı zorunludur", ErrBadRequest)
	}
	floors := in.FloorCount
	if floors <= 0 {
		floors = 3
	}
	if floors > 50 {
		floors = 50
	}

	glassPrice := 1200.0
	if in.GlassPricePerM2 != nil && *in.GlassPricePerM2 >= 0 {
		glassPrice = *in.GlassPricePerM2
	}
	profilePrice := 550.0
	if in.ProfilePricePerMtul != nil && *in.ProfilePricePerMtul >= 0 {
		profilePrice = *in.ProfilePricePerMtul
	}
	vatRate := 20.0
	if in.VATRate != nil && *in.VATRate >= 0 && *in.VATRate <= 100 {
		vatRate = *in.VATRate
	}

	defaultProfileID, defaultColor, err := s.validateDefaults(in.DefaultProfileID, in.DefaultColor)
	if err != nil {
		return domain.Project{}, err
	}

	status := strings.TrimSpace(in.Status)
	if status == "" {
		status = "active"
	}
	if status != "active" && status != "completed" {
		return domain.Project{}, fmt.Errorf("%w: geçersiz proje durumu", ErrBadRequest)
	}

	uid := ownerID
	p := domain.Project{
		UserID:              &uid,
		Name:                name,
		Customer:            strings.TrimSpace(in.Customer),
		Address:             strings.TrimSpace(in.Address),
		FloorCount:          floors,
		GlassPricePerM2:     glassPrice,
		ProfilePricePerMtul: profilePrice,
		VATRate:             vatRate,
		Notes:               strings.TrimSpace(in.Notes),
		DefaultProfileID:    defaultProfileID,
		DefaultColor:        defaultColor,
		Status:              status,
	}
	if err := s.store.DB.Create(&p).Error; err != nil {
		return domain.Project{}, err
	}
	return p, nil
}

func (s *ProjectService) UpdateProjectPricing(id, userID uint, isAdmin bool, in UpdateProjectPricingInput) (domain.Project, error) {
	if in.GlassPricePerM2 < 0 || in.ProfilePricePerMtul < 0 || in.VATRate < 0 || in.VATRate > 100 {
		return domain.Project{}, fmt.Errorf("%w: geçersiz fiyat veya KDV oranı", ErrBadRequest)
	}
	var project domain.Project
	if err := s.store.DB.First(&project, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.Project{}, ErrNotFound
		}
		return domain.Project{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.Project{}, err
	}
	if err := s.store.DB.Model(&project).Updates(map[string]any{
		"glass_price_per_m2":     in.GlassPricePerM2,
		"profile_price_per_mtul": in.ProfilePricePerMtul,
		"vat_rate":               in.VATRate,
	}).Error; err != nil {
		return domain.Project{}, err
	}
	project.GlassPricePerM2 = in.GlassPricePerM2
	project.ProfilePricePerMtul = in.ProfilePricePerMtul
	project.VATRate = in.VATRate
	return project, nil
}

// validateDefaults checks a project's default profile and colour; an empty colour means the default colour.
func (s *ProjectService) validateDefaults(profileID *uint, color string) (*uint, string, error) {
	color = strings.TrimSpace(color)
	if color == "" {
		color = domain.DefaultColorCode
	}
	if !domain.ValidColor(color) {
		return nil, "", fmt.Errorf("%w: geçersiz profil rengi", ErrBadRequest)
	}
	if profileID == nil || *profileID == 0 {
		return nil, color, nil
	}
	var count int64
	if err := s.store.DB.Model(&domain.PVCProfile{}).Where("id = ?", *profileID).Count(&count).Error; err != nil {
		return nil, "", err
	}
	if count == 0 {
		return nil, "", fmt.Errorf("%w: profil serisi bulunamadı", ErrBadRequest)
	}
	id := *profileID
	return &id, color, nil
}

func (s *ProjectService) UpdateProjectDefaults(id, userID uint, isAdmin bool, in UpdateProjectDefaultsInput) (domain.Project, error) {
	profileID, color, err := s.validateDefaults(in.DefaultProfileID, in.DefaultColor)
	if err != nil {
		return domain.Project{}, err
	}
	var project domain.Project
	if err := s.store.DB.First(&project, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.Project{}, ErrNotFound
		}
		return domain.Project{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.Project{}, err
	}
	if err := s.store.DB.Model(&project).Updates(map[string]any{
		"default_profile_id": profileID,
		"default_color":      color,
	}).Error; err != nil {
		return domain.Project{}, err
	}
	project.DefaultProfileID = profileID
	project.DefaultColor = color
	return project, nil
}

func (s *ProjectService) UpdateProjectStatus(id, userID uint, isAdmin bool, in UpdateProjectStatusInput) (domain.Project, error) {
	status := strings.TrimSpace(in.Status)
	if status != "active" && status != "completed" {
		return domain.Project{}, fmt.Errorf("%w: geçersiz proje durumu (active veya completed olmalı)", ErrBadRequest)
	}
	var project domain.Project
	if err := s.store.DB.First(&project, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.Project{}, ErrNotFound
		}
		return domain.Project{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.Project{}, err
	}
	if err := s.store.DB.Model(&project).Update("status", status).Error; err != nil {
		return domain.Project{}, err
	}
	project.Status = status
	return project, nil
}

func (s *ProjectService) DeleteProject(id, userID uint, isAdmin bool) error {
	var project domain.Project
	if err := s.store.DB.First(&project, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return err
	}
	return s.store.DB.Delete(&domain.Project{}, id).Error
}

type UpsertWindowInput struct {
	Label           string             `json:"label"`
	Floor           int                `json:"floor"`
	Facade          domain.Facade      `json:"facade"`
	AxisIndex       int                `json:"axis_index"`
	OpeningWidthMM  int                `json:"opening_width_mm"`
	OpeningHeightMM int                `json:"opening_height_mm"`
	ProfileID       uint               `json:"profile_id"`
	OpeningType     domain.OpeningType `json:"opening_type"`
	ColumnCount     int                `json:"column_count"`
	LowerTransomMM  int                `json:"lower_transom_mm"`
	BayConfig       string             `json:"bay_config"`
	HingeSide       string             `json:"hinge_side"`
	Color           string             `json:"color"`
	SashTypes       string             `json:"sash_types"`
	LayoutJSON      string             `json:"layout_json"`
	PozTemplateID   *uint              `json:"poz_template_id,omitempty"`
	Quantity        int                `json:"quantity"`
}

type UpsertPozTemplateInput struct {
	Label           string             `json:"label"`
	OpeningWidthMM  int                `json:"opening_width_mm"`
	OpeningHeightMM int                `json:"opening_height_mm"`
	ProfileID       uint               `json:"profile_id"`
	OpeningType     domain.OpeningType `json:"opening_type"`
	ColumnCount     int                `json:"column_count"`
	LowerTransomMM  int                `json:"lower_transom_mm"`
	BayConfig       string             `json:"bay_config"`
	HingeSide       string             `json:"hinge_side"`
	Color           string             `json:"color"`
	SashTypes       string             `json:"sash_types"`
	LayoutJSON      string             `json:"layout_json"`
	SyncWindows     bool               `json:"sync_windows"`
}

func (s *ProjectService) AddWindow(projectID, userID uint, isAdmin bool, in UpsertWindowInput) (domain.WindowWithCalc, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.WindowWithCalc{}, ErrNotFound
		}
		return domain.WindowWithCalc{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.WindowWithCalc{}, err
	}

	var profile domain.PVCProfile
	if err := s.store.DB.First(&profile, in.ProfileID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.WindowWithCalc{}, fmt.Errorf("%w: seçilen PVC profil bulunamadı", ErrBadRequest)
		}
		return domain.WindowWithCalc{}, err
	}

	if !domain.ValidFacade(in.Facade) {
		return domain.WindowWithCalc{}, fmt.Errorf("%w: geçersiz cephe (%s)", ErrBadRequest, in.Facade)
	}
	if in.Quantity <= 0 {
		in.Quantity = 1
	}
	if in.AxisIndex <= 0 {
		in.AxisIndex = 1
	}
	if err := validateWindowBounds(in, project.FloorCount); err != nil {
		return domain.WindowWithCalc{}, err
	}
	if in.HingeSide == "" {
		in.HingeSide = "left"
	}
	in.Color = strings.TrimSpace(in.Color)
	if in.Color == "" {
		in.Color = domain.DefaultColorCode
	}
	if !domain.ValidColor(in.Color) {
		return domain.WindowWithCalc{}, fmt.Errorf("%w: geçersiz profil rengi (%s)", ErrBadRequest, in.Color)
	}
	in.SashTypes = strings.TrimSpace(in.SashTypes)
	if in.SashTypes != "" {
		parts := strings.Split(in.SashTypes, ",")
		if len(parts) > domain.OperableSashCount(in.OpeningType) {
			return domain.WindowWithCalc{}, fmt.Errorf("%w: bu açılım tipi için en fazla %d kanat seçilebilir", ErrBadRequest, domain.OperableSashCount(in.OpeningType))
		}
		for _, t := range parts {
			if !domain.ValidSashType(strings.TrimSpace(t)) {
				return domain.WindowWithCalc{}, fmt.Errorf("%w: geçersiz kanat açılımı (%s)", ErrBadRequest, t)
			}
		}
	}
	label := strings.TrimSpace(in.Label)
	if label == "" {
		var count int64
		s.store.DB.Model(&domain.Window{}).Where("project_id = ?", projectID).Count(&count)
		label = fmt.Sprintf("P-%02d", count+1)
	}

	win := domain.Window{
		ProjectID:       projectID,
		Label:           label,
		Floor:           in.Floor,
		Facade:          in.Facade,
		AxisIndex:       in.AxisIndex,
		OpeningWidthMM:  in.OpeningWidthMM,
		OpeningHeightMM: in.OpeningHeightMM,
		ProfileID:       profile.ID,
		OpeningType:     in.OpeningType,
		ColumnCount:     in.ColumnCount,
		LowerTransomMM:  in.LowerTransomMM,
		BayConfig:       strings.TrimSpace(in.BayConfig),
		HingeSide:       in.HingeSide,
		Color:           in.Color,
		SashTypes:       in.SashTypes,
		LayoutJSON:      strings.TrimSpace(in.LayoutJSON),
		PozTemplateID:   in.PozTemplateID,
		Quantity:        in.Quantity,
	}

	// Validate calculation before saving
	calc, err := domain.CalculateWindowGlassWithConfig(win, profile)
	if err != nil {
		return domain.WindowWithCalc{}, fmt.Errorf("%w: %v", ErrBadRequest, err)
	}

	if err := s.store.DB.Create(&win).Error; err != nil {
		return domain.WindowWithCalc{}, err
	}
	win.Profile = &profile
	return domain.WindowWithCalc{Window: win, Calculation: calc}, nil
}

func (s *ProjectService) UpdateWindow(projectID, windowID, userID uint, isAdmin bool, in UpsertWindowInput) (domain.WindowWithCalc, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.WindowWithCalc{}, ErrNotFound
		}
		return domain.WindowWithCalc{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.WindowWithCalc{}, err
	}

	var existing domain.Window
	if err := s.store.DB.Where("id = ? AND project_id = ?", windowID, projectID).First(&existing).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.WindowWithCalc{}, ErrNotFound
		}
		return domain.WindowWithCalc{}, err
	}

	var profile domain.PVCProfile
	if err := s.store.DB.First(&profile, in.ProfileID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.WindowWithCalc{}, fmt.Errorf("%w: seçilen PVC profil bulunamadı", ErrBadRequest)
		}
		return domain.WindowWithCalc{}, err
	}
	if !domain.ValidFacade(in.Facade) {
		return domain.WindowWithCalc{}, fmt.Errorf("%w: geçersiz cephe (%s)", ErrBadRequest, in.Facade)
	}
	if in.Quantity <= 0 {
		in.Quantity = 1
	}
	if in.AxisIndex <= 0 {
		in.AxisIndex = 1
	}
	if err := validateWindowBounds(in, project.FloorCount); err != nil {
		return domain.WindowWithCalc{}, err
	}
	if in.HingeSide == "" {
		in.HingeSide = "left"
	}
	in.Color = strings.TrimSpace(in.Color)
	if in.Color == "" {
		in.Color = domain.DefaultColorCode
	}
	if !domain.ValidColor(in.Color) {
		return domain.WindowWithCalc{}, fmt.Errorf("%w: geçersiz profil rengi (%s)", ErrBadRequest, in.Color)
	}
	label := strings.TrimSpace(in.Label)
	if label == "" {
		label = existing.Label
	}

	existing.Label = label
	existing.Floor = in.Floor
	existing.Facade = in.Facade
	existing.AxisIndex = in.AxisIndex
	existing.OpeningWidthMM = in.OpeningWidthMM
	existing.OpeningHeightMM = in.OpeningHeightMM
	existing.ProfileID = profile.ID
	existing.OpeningType = in.OpeningType
	existing.ColumnCount = in.ColumnCount
	existing.LowerTransomMM = in.LowerTransomMM
	existing.BayConfig = strings.TrimSpace(in.BayConfig)
	existing.HingeSide = in.HingeSide
	existing.Color = in.Color
	existing.SashTypes = strings.TrimSpace(in.SashTypes)
	existing.LayoutJSON = strings.TrimSpace(in.LayoutJSON)
	if in.PozTemplateID != nil {
		existing.PozTemplateID = in.PozTemplateID
	}
	existing.Quantity = in.Quantity

	calc, err := domain.CalculateWindowGlassWithConfig(existing, profile)
	if err != nil {
		return domain.WindowWithCalc{}, fmt.Errorf("%w: %v", ErrBadRequest, err)
	}
	if err := s.store.DB.Save(&existing).Error; err != nil {
		return domain.WindowWithCalc{}, err
	}
	existing.Profile = &profile
	return domain.WindowWithCalc{Window: existing, Calculation: calc}, nil
}

func (s *ProjectService) CreatePozTemplate(projectID, userID uint, isAdmin bool, in UpsertPozTemplateInput) (domain.PozTemplateWithCalc, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.PozTemplateWithCalc{}, ErrNotFound
		}
		return domain.PozTemplateWithCalc{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.PozTemplateWithCalc{}, err
	}

	var profile domain.PVCProfile
	if err := s.store.DB.First(&profile, in.ProfileID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: seçilen PVC profil bulunamadı", ErrBadRequest)
		}
		return domain.PozTemplateWithCalc{}, err
	}
	if in.OpeningWidthMM < minOpeningMM || in.OpeningWidthMM > maxOpeningWidthMM {
		return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: boşluk eni %d ile %d mm arasında olmalıdır", ErrBadRequest, minOpeningMM, maxOpeningWidthMM)
	}
	if in.OpeningHeightMM < minOpeningMM || in.OpeningHeightMM > maxOpeningHeightMM {
		return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: boşluk boyu %d ile %d mm arasında olmalıdır", ErrBadRequest, minOpeningMM, maxOpeningHeightMM)
	}
	in.Color = strings.TrimSpace(in.Color)
	if in.Color == "" {
		in.Color = domain.DefaultColorCode
	}
	if !domain.ValidColor(in.Color) {
		return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: geçersiz profil rengi (%s)", ErrBadRequest, in.Color)
	}
	if in.HingeSide == "" {
		in.HingeSide = "left"
	}
	if in.OpeningType == "" {
		in.OpeningType = domain.OpeningCustomLayout
	}
	label := strings.TrimSpace(in.Label)
	if label == "" {
		var count int64
		s.store.DB.Model(&domain.PozTemplate{}).Where("project_id = ?", projectID).Count(&count)
		label = fmt.Sprintf("P-%02d", count+1)
	}

	tpl := domain.PozTemplate{
		ProjectID:       projectID,
		Label:           label,
		OpeningWidthMM:  in.OpeningWidthMM,
		OpeningHeightMM: in.OpeningHeightMM,
		ProfileID:       profile.ID,
		OpeningType:     in.OpeningType,
		ColumnCount:     in.ColumnCount,
		LowerTransomMM:  in.LowerTransomMM,
		BayConfig:       strings.TrimSpace(in.BayConfig),
		HingeSide:       in.HingeSide,
		SashTypes:       strings.TrimSpace(in.SashTypes),
		Color:           in.Color,
		LayoutJSON:      strings.TrimSpace(in.LayoutJSON),
	}

	calc, err := domain.CalculateWindowGlassWithConfig(windowFromPozTemplate(tpl), profile)
	if err != nil {
		return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: %v", ErrBadRequest, err)
	}
	if err := s.store.DB.Create(&tpl).Error; err != nil {
		return domain.PozTemplateWithCalc{}, err
	}
	tpl.Profile = &profile
	return domain.PozTemplateWithCalc{PozTemplate: tpl, Calculation: calc, PlacedCount: 0}, nil
}

func (s *ProjectService) UpdatePozTemplate(projectID, templateID, userID uint, isAdmin bool, in UpsertPozTemplateInput) (domain.PozTemplateWithCalc, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.PozTemplateWithCalc{}, ErrNotFound
		}
		return domain.PozTemplateWithCalc{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.PozTemplateWithCalc{}, err
	}

	var tpl domain.PozTemplate
	if err := s.store.DB.Where("id = ? AND project_id = ?", templateID, projectID).First(&tpl).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.PozTemplateWithCalc{}, ErrNotFound
		}
		return domain.PozTemplateWithCalc{}, err
	}
	oldLabel := tpl.Label

	var profile domain.PVCProfile
	if err := s.store.DB.First(&profile, in.ProfileID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: seçilen PVC profil bulunamadı", ErrBadRequest)
		}
		return domain.PozTemplateWithCalc{}, err
	}
	if in.OpeningWidthMM < minOpeningMM || in.OpeningWidthMM > maxOpeningWidthMM {
		return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: boşluk eni %d ile %d mm arasında olmalıdır", ErrBadRequest, minOpeningMM, maxOpeningWidthMM)
	}
	if in.OpeningHeightMM < minOpeningMM || in.OpeningHeightMM > maxOpeningHeightMM {
		return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: boşluk boyu %d ile %d mm arasında olmalıdır", ErrBadRequest, minOpeningMM, maxOpeningHeightMM)
	}
	in.Color = strings.TrimSpace(in.Color)
	if in.Color == "" {
		in.Color = domain.DefaultColorCode
	}
	if !domain.ValidColor(in.Color) {
		return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: geçersiz profil rengi (%s)", ErrBadRequest, in.Color)
	}
	if in.HingeSide == "" {
		in.HingeSide = "left"
	}
	label := strings.TrimSpace(in.Label)
	if label == "" {
		label = tpl.Label
	}

	tpl.Label = label
	tpl.OpeningWidthMM = in.OpeningWidthMM
	tpl.OpeningHeightMM = in.OpeningHeightMM
	tpl.ProfileID = profile.ID
	tpl.OpeningType = in.OpeningType
	tpl.ColumnCount = in.ColumnCount
	tpl.LowerTransomMM = in.LowerTransomMM
	tpl.BayConfig = strings.TrimSpace(in.BayConfig)
	tpl.HingeSide = in.HingeSide
	tpl.SashTypes = strings.TrimSpace(in.SashTypes)
	tpl.Color = in.Color
	tpl.LayoutJSON = strings.TrimSpace(in.LayoutJSON)

	calc, err := domain.CalculateWindowGlassWithConfig(windowFromPozTemplate(tpl), profile)
	if err != nil {
		return domain.PozTemplateWithCalc{}, fmt.Errorf("%w: %v", ErrBadRequest, err)
	}
	if err := s.store.DB.Save(&tpl).Error; err != nil {
		return domain.PozTemplateWithCalc{}, err
	}

	if in.SyncWindows {
		updates := map[string]any{
			"label":             tpl.Label,
			"opening_width_mm":  tpl.OpeningWidthMM,
			"opening_height_mm": tpl.OpeningHeightMM,
			"profile_id":        tpl.ProfileID,
			"opening_type":      tpl.OpeningType,
			"column_count":      tpl.ColumnCount,
			"lower_transom_mm":  tpl.LowerTransomMM,
			"bay_config":        tpl.BayConfig,
			"hinge_side":        tpl.HingeSide,
			"sash_types":        tpl.SashTypes,
			"color":             tpl.Color,
			"layout_json":       tpl.LayoutJSON,
			"poz_template_id":   tpl.ID,
		}
		if err := s.store.DB.Model(&domain.Window{}).
			Where("project_id = ? AND (poz_template_id = ? OR (poz_template_id IS NULL AND label = ?))", projectID, tpl.ID, oldLabel).
			Updates(updates).Error; err != nil {
			return domain.PozTemplateWithCalc{}, err
		}
	}

	var placed int64
	s.store.DB.Model(&domain.Window{}).
		Where("project_id = ? AND (poz_template_id = ? OR label = ?)", projectID, tpl.ID, tpl.Label).
		Count(&placed)

	tpl.Profile = &profile
	return domain.PozTemplateWithCalc{PozTemplate: tpl, Calculation: calc, PlacedCount: int(placed)}, nil
}

func (s *ProjectService) DeletePozTemplate(projectID, templateID, userID uint, isAdmin bool) error {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return err
	}
	res := s.store.DB.Where("id = ? AND project_id = ?", templateID, projectID).Delete(&domain.PozTemplate{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func windowFromPozTemplate(t domain.PozTemplate) domain.Window {
	return domain.Window{
		ProjectID:       t.ProjectID,
		Label:           t.Label,
		OpeningWidthMM:  t.OpeningWidthMM,
		OpeningHeightMM: t.OpeningHeightMM,
		ProfileID:       t.ProfileID,
		Profile:         t.Profile,
		OpeningType:     t.OpeningType,
		ColumnCount:     t.ColumnCount,
		LowerTransomMM:  t.LowerTransomMM,
		BayConfig:       t.BayConfig,
		HingeSide:       t.HingeSide,
		SashTypes:       t.SashTypes,
		Color:           t.Color,
		LayoutJSON:      t.LayoutJSON,
		Quantity:        1,
	}
}

// Bounds for window input. Keep in sync with WINDOW_LIMITS in frontend/src/components/WindowFormModal.tsx.
const (
	minOpeningMM       = 350
	maxOpeningWidthMM  = 6000
	maxOpeningHeightMM = 4000
	maxWindowQuantity  = 500
	maxAxisIndex       = 12
	maxLowerTransomMM  = 1500
	maxLabelLen        = 64
)

func validateWindowBounds(in UpsertWindowInput, floorCount int) error {
	if in.Floor < 0 || in.Floor >= floorCount {
		return fmt.Errorf("%w: kat 0 ile %d arasında olmalıdır", ErrBadRequest, floorCount-1)
	}
	if in.OpeningWidthMM < minOpeningMM || in.OpeningWidthMM > maxOpeningWidthMM {
		return fmt.Errorf("%w: boşluk eni %d ile %d mm arasında olmalıdır", ErrBadRequest, minOpeningMM, maxOpeningWidthMM)
	}
	if in.OpeningHeightMM < minOpeningMM || in.OpeningHeightMM > maxOpeningHeightMM {
		return fmt.Errorf("%w: boşluk boyu %d ile %d mm arasında olmalıdır", ErrBadRequest, minOpeningMM, maxOpeningHeightMM)
	}
	if in.LowerTransomMM < 0 || in.LowerTransomMM > maxLowerTransomMM {
		return fmt.Errorf("%w: alt sabit parapet 0 ile %d mm arasında olmalıdır", ErrBadRequest, maxLowerTransomMM)
	}
	if in.Quantity > maxWindowQuantity {
		return fmt.Errorf("%w: adet en fazla %d olabilir", ErrBadRequest, maxWindowQuantity)
	}
	if in.AxisIndex > maxAxisIndex {
		return fmt.Errorf("%w: aks numarası en fazla %d olabilir", ErrBadRequest, maxAxisIndex)
	}
	if len([]rune(strings.TrimSpace(in.Label))) > maxLabelLen {
		return fmt.Errorf("%w: etiket en fazla %d karakter olabilir", ErrBadRequest, maxLabelLen)
	}
	return nil
}

func (s *ProjectService) DeleteWindow(projectID, windowID, userID uint, isAdmin bool) error {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return err
	}
	res := s.store.DB.Where("id = ? AND project_id = ?", windowID, projectID).Delete(&domain.Window{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *ProjectService) BulkDeleteWindows(projectID uint, windowIDs []uint, userID uint, isAdmin bool) (int64, error) {
	if len(windowIDs) == 0 {
		return 0, fmt.Errorf("%w: silinecek pencere seçilmedi", ErrBadRequest)
	}
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return 0, ErrNotFound
		}
		return 0, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return 0, err
	}
	res := s.store.DB.Where("project_id = ? AND id IN ?", projectID, windowIDs).Delete(&domain.Window{})
	if res.Error != nil {
		return 0, res.Error
	}
	return res.RowsAffected, nil
}

func (s *ProjectService) GetProjectSummary(projectID, userID uint, isAdmin bool) (domain.ProjectSummary, error) {
	var project domain.Project
	if err := s.store.DB.
		Preload("Windows", func(db *gorm.DB) *gorm.DB {
			return db.Order("facade asc, floor asc, axis_index asc, id asc")
		}).
		Preload("Windows.Profile").
		First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.ProjectSummary{}, ErrNotFound
		}
		return domain.ProjectSummary{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.ProjectSummary{}, err
	}
	return s.buildSummary(project)
}

func (s *ProjectService) GetProjectSummaryByToken(token string) (domain.ProjectSummary, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return domain.ProjectSummary{}, ErrNotFound
	}
	var project domain.Project
	if err := s.store.DB.
		Preload("Windows", func(db *gorm.DB) *gorm.DB {
			return db.Order("facade asc, floor asc, axis_index asc, id asc")
		}).
		Preload("Windows.Profile").
		Where("share_token = ?", token).
		First(&project).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.ProjectSummary{}, ErrNotFound
		}
		return domain.ProjectSummary{}, err
	}
	return s.buildSummary(project)
}

func (s *ProjectService) GenerateShareToken(projectID, userID uint, isAdmin bool) (string, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return "", ErrNotFound
		}
		return "", err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return "", err
	}
	if project.ShareToken != "" {
		return project.ShareToken, nil
	}

	buf := make([]byte, 12)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	token := hex.EncodeToString(buf)
	if err := s.store.DB.Model(&project).Update("share_token", token).Error; err != nil {
		return "", err
	}
	return token, nil
}

// Admin Dashboard DTOs
type AdminUserRow struct {
	domain.User
	ProjectCount int `json:"project_count"`
}

type AdminProjectRow struct {
	ID               uint    `json:"id"`
	Name             string  `json:"name"`
	Customer         string  `json:"customer"`
	Address          string  `json:"address"`
	FloorCount       int     `json:"floor_count"`
	UserID           *uint   `json:"user_id,omitempty"`
	OwnerName        string  `json:"owner_name"`
	OwnerEmail       string  `json:"owner_email"`
	WindowCount      int     `json:"window_count"`
	TotalWindowUnits int     `json:"total_window_units"`
	TotalGlassM2     float64 `json:"total_glass_m2"`
	TotalProfileMtul float64 `json:"total_profile_mtul"`
	GrandTotalTL     float64 `json:"grand_total_tl"`
	CreatedAt        string  `json:"created_at"`
}

type AdminOverview struct {
	TotalUsers       int               `json:"total_users"`
	TotalProjects    int               `json:"total_projects"`
	TotalWindows     int               `json:"total_windows"`
	TotalGlassM2     float64           `json:"total_glass_m2"`
	TotalRevenueTL   float64           `json:"total_revenue_tl"`
	Users            []AdminUserRow    `json:"users"`
	Projects         []AdminProjectRow `json:"projects"`
}

func (s *ProjectService) GetAdminOverview() (AdminOverview, error) {
	var users []domain.User
	if err := s.store.DB.Order("created_at desc").Find(&users).Error; err != nil {
		return AdminOverview{}, err
	}

	var projects []domain.Project
	if err := s.store.DB.
		Preload("Windows").
		Preload("Windows.Profile").
		Order("created_at desc").
		Find(&projects).Error; err != nil {
		return AdminOverview{}, err
	}

	userMap := make(map[uint]domain.User, len(users))
	projCounts := make(map[uint]int, len(users))
	for _, u := range users {
		userMap[u.ID] = u
	}

	overview := AdminOverview{
		TotalUsers:    len(users),
		TotalProjects: len(projects),
		Projects:      make([]AdminProjectRow, 0, len(projects)),
	}

	var sumGlassM2, sumRevenue float64
	for _, p := range projects {
		if p.UserID != nil {
			projCounts[*p.UserID]++
		}
		sum, err := s.buildSummary(p)
		if err != nil {
			continue
		}
		ownerName := "Atanmamış"
		ownerEmail := "-"
		if p.UserID != nil {
			if u, ok := userMap[*p.UserID]; ok {
				ownerName = u.Name
				ownerEmail = u.Email
			}
		}

		overview.TotalWindows += sum.TotalWindowUnits
		sumGlassM2 += sum.TotalGlassAreaM2
		sumRevenue += sum.Pricing.GrandTotalTL

		overview.Projects = append(overview.Projects, AdminProjectRow{
			ID:               p.ID,
			Name:             p.Name,
			Customer:         p.Customer,
			Address:          p.Address,
			FloorCount:       p.FloorCount,
			UserID:           p.UserID,
			OwnerName:        ownerName,
			OwnerEmail:       ownerEmail,
			WindowCount:      len(sum.Windows),
			TotalWindowUnits: sum.TotalWindowUnits,
			TotalGlassM2:     sum.TotalGlassAreaM2,
			TotalProfileMtul: sum.Pricing.TotalProfileMtul,
			GrandTotalTL:     sum.Pricing.GrandTotalTL,
			CreatedAt:        p.CreatedAt.Format("02.01.2006"),
		})
	}

	overview.Users = make([]AdminUserRow, 0, len(users))
	for _, u := range users {
		overview.Users = append(overview.Users, AdminUserRow{
			User:         u,
			ProjectCount: projCounts[u.ID],
		})
	}
	overview.TotalGlassM2 = math.Round(sumGlassM2*100) / 100
	overview.TotalRevenueTL = math.Round(sumRevenue*100) / 100
	return overview, nil
}

func (s *ProjectService) buildSummary(project domain.Project) (domain.ProjectSummary, error) {
	summary := domain.ProjectSummary{
		Project: project,
		Windows: make([]domain.WindowWithCalc, 0, len(project.Windows)),
	}

	type cutKey struct {
		w           int
		h           int
		profileName string
	}
	cutMap := make(map[cutKey]*domain.GlassCuttingGroup)

	var totalGlassM2, totalOpeningM2 float64
	var totalFrameMtul, totalMullionMtul, totalSashMtul float64
	for _, w := range project.Windows {
		if w.Profile == nil {
			continue
		}
		calc, err := domain.CalculateWindowGlassWithConfig(w, *w.Profile)
		if err != nil {
			return domain.ProjectSummary{}, err
		}
		summary.Windows = append(summary.Windows, domain.WindowWithCalc{
			Window:      w,
			Calculation: calc,
		})
		summary.TotalWindowUnits += w.Quantity
		summary.TotalGlassPanes += calc.TotalPaneCount
		totalGlassM2 += calc.TotalGlassM2
		totalOpeningM2 += (float64(w.OpeningWidthMM) * float64(w.OpeningHeightMM) / 1_000_000.0) * float64(w.Quantity)
		totalFrameMtul += calc.FrameMtul
		totalMullionMtul += calc.MullionMtul
		totalSashMtul += calc.SashMtul

		pName := fmt.Sprintf("%s %s", w.Profile.Brand, w.Profile.Model)
		for _, pane := range calc.Panes {
			if pane.BayType == "panel" {
				continue
			}
			k := cutKey{w: pane.WidthMM, h: pane.HeightMM, profileName: pName}
			if g, ok := cutMap[k]; ok {
				g.Count += w.Quantity
				g.TotalAreaM2 = math.Round((g.UnitAreaM2*float64(g.Count))*1000) / 1000
			} else {
				cutMap[k] = &domain.GlassCuttingGroup{
					WidthMM:     pane.WidthMM,
					HeightMM:    pane.HeightMM,
					Count:       w.Quantity,
					UnitAreaM2:  pane.AreaM2,
					TotalAreaM2: math.Round((pane.AreaM2*float64(w.Quantity))*1000) / 1000,
					ProfileName: pName,
				}
			}
		}
	}

	cutting := make([]domain.GlassCuttingGroup, 0, len(cutMap))
	for _, g := range cutMap {
		cutting = append(cutting, *g)
	}
	sort.Slice(cutting, func(i, j int) bool {
		if cutting[i].WidthMM != cutting[j].WidthMM {
			return cutting[i].WidthMM > cutting[j].WidthMM
		}
		return cutting[i].HeightMM > cutting[j].HeightMM
	})

	summary.CuttingList = cutting
	summary.TotalGlassAreaM2 = math.Round(totalGlassM2*1000) / 1000
	summary.TotalOpeningAreaM2 = math.Round(totalOpeningM2*1000) / 1000

	// Build Pricing Summary (mtül + m² + KDV)
	r2 := func(v float64) float64 { return math.Round(v*100) / 100 }
	fMtul := r2(totalFrameMtul)
	mMtul := r2(totalMullionMtul)
	sMtul := r2(totalSashMtul)
	totMtul := r2(fMtul + mMtul + sMtul)

	pPrice := project.ProfilePricePerMtul
	gPrice := project.GlassPricePerM2
	vatRate := project.VATRate

	items := make([]domain.PricingLineItem, 0, 4)
	if fMtul > 0 {
		items = append(items, domain.PricingLineItem{
			Description: "PVC Kasa Profili",
			Quantity:    fMtul,
			Unit:        "mtül",
			UnitPrice:   pPrice,
			TotalPrice:  r2(fMtul * pPrice),
		})
	}
	if mMtul > 0 {
		items = append(items, domain.PricingLineItem{
			Description: "PVC Orta Kayıt Profili",
			Quantity:    mMtul,
			Unit:        "mtül",
			UnitPrice:   pPrice,
			TotalPrice:  r2(mMtul * pPrice),
		})
	}
	if sMtul > 0 {
		items = append(items, domain.PricingLineItem{
			Description: "PVC Kanat Profili",
			Quantity:    sMtul,
			Unit:        "mtül",
			UnitPrice:   pPrice,
			TotalPrice:  r2(sMtul * pPrice),
		})
	}
	if summary.TotalGlassAreaM2 > 0 {
		items = append(items, domain.PricingLineItem{
			Description: "Net Isıcam / Cam",
			Quantity:    r2(summary.TotalGlassAreaM2),
			Unit:        "m²",
			UnitPrice:   gPrice,
			TotalPrice:  r2(summary.TotalGlassAreaM2 * gPrice),
		})
	}

	profileTotal := r2(totMtul * pPrice)
	glassTotal := r2(summary.TotalGlassAreaM2 * gPrice)
	subtotal := r2(profileTotal + glassTotal)
	vatAmt := r2(subtotal * vatRate / 100.0)
	grandTotal := r2(subtotal + vatAmt)
	withoutGlass := r2(profileTotal * (1.0 + vatRate/100.0))

	summary.Pricing = domain.PricingSummary{
		Items:               items,
		TotalFrameMtul:      fMtul,
		TotalMullionMtul:    mMtul,
		TotalSashMtul:       sMtul,
		TotalProfileMtul:    totMtul,
		ProfileTotalTL:      profileTotal,
		GlassTotalTL:        glassTotal,
		SubtotalTL:          subtotal,
		VATRate:             vatRate,
		VATAmountTL:         vatAmt,
		GrandTotalTL:        grandTotal,
		WithoutGlassTotalTL: withoutGlass,
	}

	summary.Project.Windows = nil // avoid duplicating raw windows in JSON

	// Load project-scoped persistent poz templates
	var rawTemplates []domain.PozTemplate
	if err := s.store.DB.Preload("Profile").Where("project_id = ?", project.ID).Order("id asc").Find(&rawTemplates).Error; err == nil {
		placedByTpl := make(map[uint]int)
		placedByLabel := make(map[string]int)
		for _, w := range summary.Windows {
			if w.PozTemplateID != nil {
				placedByTpl[*w.PozTemplateID] += w.Quantity
			}
			placedByLabel[w.Label] += w.Quantity
		}
		summary.PozTemplates = make([]domain.PozTemplateWithCalc, 0, len(rawTemplates))
		for _, tpl := range rawTemplates {
			if tpl.Profile == nil {
				continue
			}
			calc, err := domain.CalculateWindowGlassWithConfig(windowFromPozTemplate(tpl), *tpl.Profile)
			if err != nil {
				continue
			}
			placed := placedByTpl[tpl.ID]
			if placed == 0 {
				placed = placedByLabel[tpl.Label]
			}
			summary.PozTemplates = append(summary.PozTemplates, domain.PozTemplateWithCalc{
				PozTemplate: tpl,
				Calculation: calc,
				PlacedCount: placed,
			})
		}
	}

	return summary, nil
}

