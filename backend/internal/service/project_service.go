package service

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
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

func mergePricingDefaults(raw string) domain.PricingDefaults {
	defaults := domain.SystemPricingDefaults()
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return defaults
	}
	var saved struct {
		ProfilePricePerMtul *float64           `json:"profile_price_per_mtul"`
		GlassPricePerM2     *float64           `json:"glass_price_per_m2"`
		PanelPricePerM2     *float64           `json:"panel_price_per_m2"`
		VATRate             *float64           `json:"vat_rate"`
		AccessoryPrices     map[string]float64 `json:"accessory_prices"`
	}
	if err := json.Unmarshal([]byte(raw), &saved); err != nil {
		return defaults
	}
	if saved.ProfilePricePerMtul != nil && *saved.ProfilePricePerMtul >= 0 {
		defaults.ProfilePricePerMtul = *saved.ProfilePricePerMtul
	}
	if saved.GlassPricePerM2 != nil && *saved.GlassPricePerM2 >= 0 {
		defaults.GlassPricePerM2 = *saved.GlassPricePerM2
	}
	if saved.PanelPricePerM2 != nil && *saved.PanelPricePerM2 >= 0 {
		defaults.PanelPricePerM2 = *saved.PanelPricePerM2
	}
	if saved.VATRate != nil && *saved.VATRate >= 0 && *saved.VATRate <= 100 {
		defaults.VATRate = *saved.VATRate
	}
	for code, price := range saved.AccessoryPrices {
		if _, ok := defaults.AccessoryPrices[code]; ok && price >= 0 {
			defaults.AccessoryPrices[code] = price
		}
	}
	return defaults
}

func (s *ProjectService) GetUserPricingDefaults(userID uint) (domain.PricingDefaults, error) {
	var u domain.User
	if err := s.store.DB.Select("id, default_pricing_json").First(&u, userID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.SystemPricingDefaults(), nil
		}
		return domain.PricingDefaults{}, err
	}
	return mergePricingDefaults(u.DefaultPricingJSON), nil
}

func (s *ProjectService) UpdateUserPricingDefaults(userID uint, in domain.PricingDefaults) (domain.PricingDefaults, error) {
	if in.ProfilePricePerMtul < 0 || in.GlassPricePerM2 < 0 || in.PanelPricePerM2 < 0 || in.VATRate < 0 || in.VATRate > 100 {
		return domain.PricingDefaults{}, fmt.Errorf("%w: geçersiz varsayılan fiyat veya KDV oranı", ErrBadRequest)
	}
	cleaned := domain.SystemPricingDefaults()
	cleaned.ProfilePricePerMtul = in.ProfilePricePerMtul
	cleaned.GlassPricePerM2 = in.GlassPricePerM2
	cleaned.PanelPricePerM2 = in.PanelPricePerM2
	cleaned.VATRate = in.VATRate
	for code, price := range in.AccessoryPrices {
		if _, ok := cleaned.AccessoryPrices[code]; ok {
			if price < 0 {
				return domain.PricingDefaults{}, fmt.Errorf("%w: aksesuar fiyatı negatif olamaz", ErrBadRequest)
			}
			cleaned.AccessoryPrices[code] = price
		}
	}
	raw, err := json.Marshal(cleaned)
	if err != nil {
		return domain.PricingDefaults{}, err
	}
	if err := s.store.DB.Model(&domain.User{}).Where("id = ?", userID).Update("default_pricing_json", string(raw)).Error; err != nil {
		return domain.PricingDefaults{}, err
	}
	return cleaned, nil
}

func (s *ProjectService) ListAccessoryCatalogForUser(userID uint) ([]domain.AccessoryCatalogItem, error) {
	catalog := domain.DefaultAccessoryCatalog()
	defaults, err := s.GetUserPricingDefaults(userID)
	if err != nil {
		return catalog, nil
	}
	for i := range catalog {
		if customPrice, ok := defaults.AccessoryPrices[catalog[i].Code]; ok && customPrice >= 0 {
			catalog[i].DefaultPrice = customPrice
		}
	}
	return catalog, nil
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
	PanelPricePerM2     *float64 `json:"panel_price_per_m2"`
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

type AccessoryPriceUpdate struct {
	Name      string  `json:"name"`
	Unit      string  `json:"unit"`
	UnitPrice float64 `json:"unit_price"`
}

type UpdateProjectPricingInput struct {
	GlassPricePerM2     float64                `json:"glass_price_per_m2"`
	PanelPricePerM2     *float64               `json:"panel_price_per_m2,omitempty"`
	ProfilePricePerMtul float64                `json:"profile_price_per_mtul"`
	VATRate             float64                `json:"vat_rate"`
	AccessoryPrices     []AccessoryPriceUpdate `json:"accessory_prices,omitempty"`
}

// UpdateProjectInput updates a project's general metadata, defaults, and unit pricing.
type UpdateProjectInput struct {
	Name                string   `json:"name"`
	Customer            string   `json:"customer"`
	Address             string   `json:"address"`
	GlassPricePerM2     *float64 `json:"glass_price_per_m2"`
	PanelPricePerM2     *float64 `json:"panel_price_per_m2"`
	ProfilePricePerMtul *float64 `json:"profile_price_per_mtul"`
	VATRate             *float64 `json:"vat_rate"`
	DefaultProfileID    *uint    `json:"default_profile_id"`
	DefaultColor        string   `json:"default_color"`
}

func (s *ProjectService) CreateProject(ownerID uint, in CreateProjectInput) (domain.Project, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return domain.Project{}, fmt.Errorf("%w: proje adı zorunludur", ErrBadRequest)
	}
	floors := in.FloorCount
	if floors <= 0 {
		floors = 1
	}
	if floors > 50 {
		floors = 50
	}

	userDefaults, err := s.GetUserPricingDefaults(ownerID)
	if err != nil {
		userDefaults = domain.SystemPricingDefaults()
	}

	glassPrice := userDefaults.GlassPricePerM2
	if in.GlassPricePerM2 != nil {
		if *in.GlassPricePerM2 < 0 {
			return domain.Project{}, fmt.Errorf("%w: geçersiz cam birim fiyatı", ErrBadRequest)
		}
		glassPrice = *in.GlassPricePerM2
	}
	panelPrice := userDefaults.PanelPricePerM2
	if in.PanelPricePerM2 != nil {
		if *in.PanelPricePerM2 < 0 {
			return domain.Project{}, fmt.Errorf("%w: geçersiz panel birim fiyatı", ErrBadRequest)
		}
		panelPrice = *in.PanelPricePerM2
	}
	profilePrice := userDefaults.ProfilePricePerMtul
	if in.ProfilePricePerMtul != nil {
		if *in.ProfilePricePerMtul < 0 {
			return domain.Project{}, fmt.Errorf("%w: geçersiz profil birim fiyatı", ErrBadRequest)
		}
		profilePrice = *in.ProfilePricePerMtul
	}
	vatRate := userDefaults.VATRate
	if in.VATRate != nil {
		if *in.VATRate < 0 || *in.VATRate > 100 {
			return domain.Project{}, fmt.Errorf("%w: geçersiz KDV oranı", ErrBadRequest)
		}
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
		PanelPricePerM2:     panelPrice,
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

func (s *ProjectService) UpdateProject(id, userID uint, isAdmin bool, in UpdateProjectInput) (domain.Project, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return domain.Project{}, fmt.Errorf("%w: proje adı zorunludur", ErrBadRequest)
	}
	if in.GlassPricePerM2 != nil && *in.GlassPricePerM2 < 0 {
		return domain.Project{}, fmt.Errorf("%w: geçersiz cam birim fiyatı", ErrBadRequest)
	}
	if in.PanelPricePerM2 != nil && *in.PanelPricePerM2 < 0 {
		return domain.Project{}, fmt.Errorf("%w: geçersiz panel birim fiyatı", ErrBadRequest)
	}
	if in.ProfilePricePerMtul != nil && *in.ProfilePricePerMtul < 0 {
		return domain.Project{}, fmt.Errorf("%w: geçersiz profil birim fiyatı", ErrBadRequest)
	}
	if in.VATRate != nil && (*in.VATRate < 0 || *in.VATRate > 100) {
		return domain.Project{}, fmt.Errorf("%w: geçersiz KDV oranı", ErrBadRequest)
	}

	defaultProfileID, defaultColor, err := s.validateDefaults(in.DefaultProfileID, in.DefaultColor)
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

	customer := strings.TrimSpace(in.Customer)
	address := strings.TrimSpace(in.Address)
	updates := map[string]any{
		"name":               name,
		"customer":           customer,
		"address":            address,
		"default_profile_id": defaultProfileID,
		"default_color":      defaultColor,
	}
	project.Name = name
	project.Customer = customer
	project.Address = address
	project.DefaultProfileID = defaultProfileID
	project.DefaultColor = defaultColor

	if in.GlassPricePerM2 != nil {
		updates["glass_price_per_m2"] = *in.GlassPricePerM2
		project.GlassPricePerM2 = *in.GlassPricePerM2
	}
	if in.PanelPricePerM2 != nil {
		updates["panel_price_per_m2"] = *in.PanelPricePerM2
		project.PanelPricePerM2 = *in.PanelPricePerM2
	}
	if in.ProfilePricePerMtul != nil {
		updates["profile_price_per_mtul"] = *in.ProfilePricePerMtul
		project.ProfilePricePerMtul = *in.ProfilePricePerMtul
	}
	if in.VATRate != nil {
		updates["vat_rate"] = *in.VATRate
		project.VATRate = *in.VATRate
	}

	if err := s.store.DB.Model(&project).Updates(updates).Error; err != nil {
		return domain.Project{}, err
	}
	return project, nil
}

func (s *ProjectService) UpdateProjectPricing(id, userID uint, isAdmin bool, in UpdateProjectPricingInput) (domain.Project, error) {
	if in.GlassPricePerM2 < 0 || in.ProfilePricePerMtul < 0 || in.VATRate < 0 || in.VATRate > 100 {
		return domain.Project{}, fmt.Errorf("%w: geçersiz fiyat veya KDV oranı", ErrBadRequest)
	}
	if in.PanelPricePerM2 != nil && *in.PanelPricePerM2 < 0 {
		return domain.Project{}, fmt.Errorf("%w: geçersiz panel birim fiyatı", ErrBadRequest)
	}

	type accKey struct {
		name string
		unit string
	}
	overrideMap := make(map[accKey]float64, len(in.AccessoryPrices))
	for _, ap := range in.AccessoryPrices {
		if ap.UnitPrice < 0 {
			return domain.Project{}, fmt.Errorf("%w: aksesuar birim fiyatı negatif olamaz", ErrBadRequest)
		}
		n := strings.TrimSpace(ap.Name)
		u := strings.TrimSpace(ap.Unit)
		if n == "" || u == "" {
			continue
		}
		overrideMap[accKey{name: n, unit: u}] = ap.UnitPrice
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

	updates := map[string]any{
		"glass_price_per_m2":     in.GlassPricePerM2,
		"profile_price_per_mtul": in.ProfilePricePerMtul,
		"vat_rate":               in.VATRate,
	}
	if in.PanelPricePerM2 != nil {
		updates["panel_price_per_m2"] = *in.PanelPricePerM2
	}

	err := s.store.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&project).Updates(updates).Error; err != nil {
			return err
		}
		if len(overrideMap) == 0 {
			return nil
		}
		// Update standalone project accessories
		var projAccs []domain.ProjectAccessory
		if err := tx.Where("project_id = ?", project.ID).Find(&projAccs).Error; err != nil {
			return err
		}
		for _, pa := range projAccs {
			if newPrice, ok := overrideMap[accKey{name: strings.TrimSpace(pa.Name), unit: strings.TrimSpace(pa.Unit)}]; ok && pa.UnitPrice != newPrice {
				if err := tx.Model(&domain.ProjectAccessory{}).Where("id = ?", pa.ID).Update("unit_price", newPrice).Error; err != nil {
					return err
				}
			}
		}
		// Update per-window / per-door attached accessories
		var wins []domain.Window
		if err := tx.Where("project_id = ? AND accessories_json <> ''", project.ID).Find(&wins).Error; err != nil {
			return err
		}
		for _, w := range wins {
			accs, err := domain.ParseAccessoriesJSON(w.AccessoriesJSON)
			if err != nil || len(accs) == 0 {
				continue
			}
			changed := false
			for i := range accs {
				if newPrice, ok := overrideMap[accKey{name: strings.TrimSpace(accs[i].Name), unit: strings.TrimSpace(accs[i].Unit)}]; ok && accs[i].UnitPrice != newPrice {
					accs[i].UnitPrice = newPrice
					changed = true
				}
			}
			if changed {
				raw, err := json.Marshal(accs)
				if err != nil {
					return err
				}
				if err := tx.Model(&domain.Window{}).Where("id = ?", w.ID).Update("accessories_json", string(raw)).Error; err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return domain.Project{}, err
	}

	project.GlassPricePerM2 = in.GlassPricePerM2
	project.ProfilePricePerMtul = in.ProfilePricePerMtul
	project.VATRate = in.VATRate
	if in.PanelPricePerM2 != nil {
		project.PanelPricePerM2 = *in.PanelPricePerM2
	}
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
	return s.store.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("project_id = ?", id).Delete(&domain.Window{}).Error; err != nil {
			return err
		}
		if err := tx.Where("project_id = ?", id).Delete(&domain.ProjectAccessory{}).Error; err != nil {
			return err
		}
		if err := tx.Where("project_id = ?", id).Delete(&domain.PozTemplate{}).Error; err != nil {
			return err
		}
		return tx.Delete(&domain.Project{}, id).Error
	})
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
	UnitType        string             `json:"unit_type"`
	DoorSubtype     string             `json:"door_subtype"`
	ThresholdType   string             `json:"threshold_type"`
	SashTypes       string             `json:"sash_types"`
	LayoutJSON      string             `json:"layout_json"`
	AccessoriesJSON string             `json:"accessories_json"`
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
	UnitType        string             `json:"unit_type"`
	DoorSubtype     string             `json:"door_subtype"`
	ThresholdType   string             `json:"threshold_type"`
	SashTypes       string             `json:"sash_types"`
	LayoutJSON      string             `json:"layout_json"`
	AccessoriesJSON string             `json:"accessories_json"`
	SyncWindows     bool               `json:"sync_windows"`
}

type UpsertProjectAccessoryInput struct {
	Code      string  `json:"code"`
	Name      string  `json:"name"`
	Category  string  `json:"category"`
	Unit      string  `json:"unit"`
	Quantity  float64 `json:"quantity"`
	UnitPrice float64 `json:"unit_price"`
	Notes     string  `json:"notes"`
}

func normalizeUnitFields(unitType, doorSubtype, thresholdType, accessoriesJSON string) (string, string, string, string, error) {
	ut := strings.TrimSpace(unitType)
	if ut == "" {
		ut = domain.UnitTypeWindow
	}
	if !domain.ValidUnitType(ut) {
		return "", "", "", "", fmt.Errorf("%w: geçersiz ürün türü (%s)", ErrBadRequest, ut)
	}
	ds := strings.TrimSpace(doorSubtype)
	if !domain.ValidDoorSubtype(ds) {
		return "", "", "", "", fmt.Errorf("%w: geçersiz kapı tipi (%s)", ErrBadRequest, ds)
	}
	if ut != domain.UnitTypeDoor {
		ds = ""
	}
	tt := strings.TrimSpace(thresholdType)
	if tt == "" {
		tt = domain.ThresholdFrame
	}
	if !domain.ValidThresholdType(tt) {
		return "", "", "", "", fmt.Errorf("%w: geçersiz eşik tipi (%s)", ErrBadRequest, tt)
	}
	accRaw := strings.TrimSpace(accessoriesJSON)
	if accRaw != "" {
		if _, err := domain.ParseAccessoriesJSON(accRaw); err != nil {
			return "", "", "", "", fmt.Errorf("%w: %v", ErrBadRequest, err)
		}
	}
	return ut, ds, tt, accRaw, nil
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

	if project.DefaultProfileID != nil && *project.DefaultProfileID > 0 {
		in.ProfileID = *project.DefaultProfileID
	}
	var profile domain.PVCProfile
	if err := s.store.DB.First(&profile, in.ProfileID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.WindowWithCalc{}, fmt.Errorf("%w: seçilen PVC profil bulunamadı", ErrBadRequest)
		}
		return domain.WindowWithCalc{}, err
	}

	if in.Quantity <= 0 {
		in.Quantity = 1
	}
	if in.Floor < 0 {
		in.Floor = 0
	}
	if in.AxisIndex <= 0 {
		in.AxisIndex = 1
	}
	if err := validateWindowBounds(in); err != nil {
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
	unitType, doorSubtype, thresholdType, accessoriesJSON, err := normalizeUnitFields(in.UnitType, in.DoorSubtype, in.ThresholdType, in.AccessoriesJSON)
	if err != nil {
		return domain.WindowWithCalc{}, err
	}
	label := strings.TrimSpace(in.Label)
	if label == "" {
		var count int64
		s.store.DB.Model(&domain.Window{}).Where("project_id = ?", projectID).Count(&count)
		prefix := "P"
		if unitType == domain.UnitTypeDoor {
			prefix = "K"
		}
		label = fmt.Sprintf("%s-%02d", prefix, count+1)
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
		UnitType:        unitType,
		DoorSubtype:     doorSubtype,
		ThresholdType:   thresholdType,
		SashTypes:       in.SashTypes,
		LayoutJSON:      strings.TrimSpace(in.LayoutJSON),
		AccessoriesJSON: accessoriesJSON,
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

	if project.DefaultProfileID != nil && *project.DefaultProfileID > 0 {
		in.ProfileID = *project.DefaultProfileID
	}
	var profile domain.PVCProfile
	if err := s.store.DB.First(&profile, in.ProfileID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.WindowWithCalc{}, fmt.Errorf("%w: seçilen PVC profil bulunamadı", ErrBadRequest)
		}
		return domain.WindowWithCalc{}, err
	}
	if in.Quantity <= 0 {
		in.Quantity = 1
	}
	if in.Floor < 0 {
		in.Floor = 0
	}
	if in.AxisIndex <= 0 {
		in.AxisIndex = 1
	}
	if err := validateWindowBounds(in); err != nil {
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
	unitType, doorSubtype, thresholdType, accessoriesJSON, err := normalizeUnitFields(in.UnitType, in.DoorSubtype, in.ThresholdType, in.AccessoriesJSON)
	if err != nil {
		return domain.WindowWithCalc{}, err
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
	existing.UnitType = unitType
	existing.DoorSubtype = doorSubtype
	existing.ThresholdType = thresholdType
	existing.SashTypes = strings.TrimSpace(in.SashTypes)
	existing.LayoutJSON = strings.TrimSpace(in.LayoutJSON)
	existing.AccessoriesJSON = accessoriesJSON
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

	if project.DefaultProfileID != nil && *project.DefaultProfileID > 0 {
		in.ProfileID = *project.DefaultProfileID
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
	unitType, doorSubtype, thresholdType, accessoriesJSON, err := normalizeUnitFields(in.UnitType, in.DoorSubtype, in.ThresholdType, in.AccessoriesJSON)
	if err != nil {
		return domain.PozTemplateWithCalc{}, err
	}
	label := strings.TrimSpace(in.Label)
	if label == "" {
		var count int64
		s.store.DB.Model(&domain.PozTemplate{}).Where("project_id = ?", projectID).Count(&count)
		prefix := "P"
		if unitType == domain.UnitTypeDoor {
			prefix = "K"
		}
		label = fmt.Sprintf("%s-%02d", prefix, count+1)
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
		UnitType:        unitType,
		DoorSubtype:     doorSubtype,
		ThresholdType:   thresholdType,
		LayoutJSON:      strings.TrimSpace(in.LayoutJSON),
		AccessoriesJSON: accessoriesJSON,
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

	if project.DefaultProfileID != nil && *project.DefaultProfileID > 0 {
		in.ProfileID = *project.DefaultProfileID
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
	unitType, doorSubtype, thresholdType, accessoriesJSON, err := normalizeUnitFields(in.UnitType, in.DoorSubtype, in.ThresholdType, in.AccessoriesJSON)
	if err != nil {
		return domain.PozTemplateWithCalc{}, err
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
	tpl.UnitType = unitType
	tpl.DoorSubtype = doorSubtype
	tpl.ThresholdType = thresholdType
	tpl.LayoutJSON = strings.TrimSpace(in.LayoutJSON)
	tpl.AccessoriesJSON = accessoriesJSON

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
			"unit_type":         tpl.UnitType,
			"door_subtype":      tpl.DoorSubtype,
			"threshold_type":    tpl.ThresholdType,
			"layout_json":       tpl.LayoutJSON,
			"accessories_json":  tpl.AccessoriesJSON,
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
		Select("COALESCE(SUM(quantity), 0)").
		Where("project_id = ? AND (poz_template_id = ? OR (poz_template_id IS NULL AND label = ?))", projectID, tpl.ID, tpl.Label).
		Scan(&placed)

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
	return s.store.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&domain.Window{}).
			Where("project_id = ? AND poz_template_id = ?", projectID, templateID).
			Update("poz_template_id", nil).Error; err != nil {
			return err
		}
		res := tx.Where("id = ? AND project_id = ?", templateID, projectID).Delete(&domain.PozTemplate{})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrNotFound
		}
		return nil
	})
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
		UnitType:        t.UnitType,
		DoorSubtype:     t.DoorSubtype,
		ThresholdType:   t.ThresholdType,
		LayoutJSON:      t.LayoutJSON,
		AccessoriesJSON: t.AccessoriesJSON,
		Quantity:        1,
	}
}

func (s *ProjectService) AddProjectAccessory(projectID, userID uint, isAdmin bool, in UpsertProjectAccessoryInput) (domain.ProjectAccessory, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.ProjectAccessory{}, ErrNotFound
		}
		return domain.ProjectAccessory{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.ProjectAccessory{}, err
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return domain.ProjectAccessory{}, fmt.Errorf("%w: aksesuar adı zorunludur", ErrBadRequest)
	}
	unit := strings.TrimSpace(in.Unit)
	if !domain.ValidAccessoryUnit(unit) {
		unit = "adet"
	}
	qty := in.Quantity
	if qty <= 0 {
		qty = 1
	}
	if in.UnitPrice < 0 {
		return domain.ProjectAccessory{}, fmt.Errorf("%w: birim fiyat negatif olamaz", ErrBadRequest)
	}
	cat := strings.TrimSpace(in.Category)
	if cat == "" {
		cat = "diger"
	}
	code := strings.TrimSpace(in.Code)
	if code == "" {
		code = "custom"
	}
	acc := domain.ProjectAccessory{
		ProjectID: projectID,
		Code:      code,
		Name:      name,
		Category:  cat,
		Unit:      unit,
		Quantity:  qty,
		UnitPrice: in.UnitPrice,
		Notes:     strings.TrimSpace(in.Notes),
	}
	if err := s.store.DB.Create(&acc).Error; err != nil {
		return domain.ProjectAccessory{}, err
	}
	return acc, nil
}

func (s *ProjectService) UpdateProjectAccessory(projectID, accID, userID uint, isAdmin bool, in UpsertProjectAccessoryInput) (domain.ProjectAccessory, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.ProjectAccessory{}, ErrNotFound
		}
		return domain.ProjectAccessory{}, err
	}
	if err := s.checkAccess(project, userID, isAdmin); err != nil {
		return domain.ProjectAccessory{}, err
	}
	var acc domain.ProjectAccessory
	if err := s.store.DB.Where("id = ? AND project_id = ?", accID, projectID).First(&acc).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return domain.ProjectAccessory{}, ErrNotFound
		}
		return domain.ProjectAccessory{}, err
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return domain.ProjectAccessory{}, fmt.Errorf("%w: aksesuar adı zorunludur", ErrBadRequest)
	}
	unit := strings.TrimSpace(in.Unit)
	if !domain.ValidAccessoryUnit(unit) {
		unit = "adet"
	}
	if in.Quantity <= 0 {
		return domain.ProjectAccessory{}, fmt.Errorf("%w: miktar pozitif olmalıdır", ErrBadRequest)
	}
	if in.UnitPrice < 0 {
		return domain.ProjectAccessory{}, fmt.Errorf("%w: birim fiyat negatif olamaz", ErrBadRequest)
	}
	acc.Name = name
	if c := strings.TrimSpace(in.Category); c != "" {
		acc.Category = c
	}
	if c := strings.TrimSpace(in.Code); c != "" {
		acc.Code = c
	}
	acc.Unit = unit
	acc.Quantity = in.Quantity
	acc.UnitPrice = in.UnitPrice
	acc.Notes = strings.TrimSpace(in.Notes)
	if err := s.store.DB.Save(&acc).Error; err != nil {
		return domain.ProjectAccessory{}, err
	}
	return acc, nil
}

func (s *ProjectService) DeleteProjectAccessory(projectID, accID, userID uint, isAdmin bool) error {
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
	res := s.store.DB.Where("id = ? AND project_id = ?", accID, projectID).Delete(&domain.ProjectAccessory{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

// Bounds for window input. Keep in sync with WINDOW_LIMITS in frontend/src/components/WindowFormModal.tsx.
const (
	minOpeningMM       = 350
	maxOpeningWidthMM  = 6000
	maxOpeningHeightMM = 4000
	maxWindowQuantity  = 500
	maxLowerTransomMM  = 1500
	maxLabelLen        = 64
)

func validateWindowBounds(in UpsertWindowInput) error {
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
			return db.Order("id asc")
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
			return db.Order("id asc")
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
	panelCutMap := make(map[cutKey]*domain.GlassCuttingGroup)

	type accKey struct {
		name      string
		unit      string
		unitPrice float64
	}
	accOrder := make([]accKey, 0)
	accMap := make(map[accKey]*domain.PricingLineItem)
	addAccLine := func(name, unit string, qty, unitPrice float64) {
		if qty <= 0 || strings.TrimSpace(name) == "" {
			return
		}
		k := accKey{name: strings.TrimSpace(name), unit: unit, unitPrice: unitPrice}
		if existing, ok := accMap[k]; ok {
			existing.Quantity = math.Round((existing.Quantity+qty)*100) / 100
			existing.TotalPrice = math.Round(existing.Quantity*existing.UnitPrice*100) / 100
		} else {
			q := math.Round(qty*100) / 100
			accOrder = append(accOrder, k)
			accMap[k] = &domain.PricingLineItem{
				Description: k.name,
				Quantity:    q,
				Unit:        unit,
				UnitPrice:   unitPrice,
				TotalPrice:  math.Round(q*unitPrice*100) / 100,
			}
		}
	}

	var totalGlassM2, totalPanelM2, totalOpeningM2 float64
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
		if w.UnitType == domain.UnitTypeDoor {
			summary.TotalDoorUnits += w.Quantity
		}
		summary.TotalGlassPanes += calc.TotalPaneCount
		totalGlassM2 += calc.TotalGlassM2
		totalPanelM2 += calc.TotalPanelM2
		totalOpeningM2 += (float64(w.OpeningWidthMM) * float64(w.OpeningHeightMM) / 1_000_000.0) * float64(w.Quantity)
		totalFrameMtul += calc.FrameMtul
		totalMullionMtul += calc.MullionMtul
		totalSashMtul += calc.SashMtul

		pName := fmt.Sprintf("%s %s", w.Profile.Brand, w.Profile.Model)
		for _, pane := range calc.Panes {
			k := cutKey{w: pane.WidthMM, h: pane.HeightMM, profileName: pName}
			targetMap := cutMap
			if domain.IsPanelPane(pane) {
				targetMap = panelCutMap
			}
			if g, ok := targetMap[k]; ok {
				g.Count += w.Quantity
				g.TotalAreaM2 = math.Round((g.UnitAreaM2*float64(g.Count))*1000) / 1000
			} else {
				targetMap[k] = &domain.GlassCuttingGroup{
					WidthMM:     pane.WidthMM,
					HeightMM:    pane.HeightMM,
					Count:       w.Quantity,
					UnitAreaM2:  pane.AreaM2,
					TotalAreaM2: math.Round((pane.AreaM2*float64(w.Quantity))*1000) / 1000,
					ProfileName: pName,
				}
			}
		}

		// Aggregate per-window/door accessories
		if accs, err := domain.ParseAccessoriesJSON(w.AccessoriesJSON); err == nil {
			for _, a := range accs {
				addAccLine(a.Name, a.Unit, a.Quantity*float64(w.Quantity), a.UnitPrice)
			}
		}
	}

	sortCutList := func(m map[cutKey]*domain.GlassCuttingGroup) []domain.GlassCuttingGroup {
		list := make([]domain.GlassCuttingGroup, 0, len(m))
		for _, g := range m {
			list = append(list, *g)
		}
		sort.Slice(list, func(i, j int) bool {
			if list[i].WidthMM != list[j].WidthMM {
				return list[i].WidthMM > list[j].WidthMM
			}
			if list[i].HeightMM != list[j].HeightMM {
				return list[i].HeightMM > list[j].HeightMM
			}
			return list[i].ProfileName < list[j].ProfileName
		})
		return list
	}

	summary.CuttingList = sortCutList(cutMap)
	summary.PanelCuttingList = sortCutList(panelCutMap)
	summary.TotalGlassAreaM2 = math.Round(totalGlassM2*1000) / 1000
	summary.TotalPanelAreaM2 = math.Round(totalPanelM2*1000) / 1000
	summary.TotalOpeningAreaM2 = math.Round(totalOpeningM2*1000) / 1000

	// Load standalone project accessories
	var projAccessories []domain.ProjectAccessory
	if err := s.store.DB.Where("project_id = ?", project.ID).Order("id asc").Find(&projAccessories).Error; err == nil {
		summary.ProjectAccessories = projAccessories
		for _, pa := range projAccessories {
			addAccLine(pa.Name, pa.Unit, pa.Quantity, pa.UnitPrice)
		}
	} else {
		summary.ProjectAccessories = []domain.ProjectAccessory{}
	}

	// Build Pricing Summary (mtül + cam m² + panel m² + aksesuarlar + KDV)
	r2 := func(v float64) float64 { return math.Round(v*100) / 100 }
	fMtul := r2(totalFrameMtul)
	mMtul := r2(totalMullionMtul)
	sMtul := r2(totalSashMtul)
	totMtul := r2(fMtul + mMtul + sMtul)

	pPrice := project.ProfilePricePerMtul
	gPrice := project.GlassPricePerM2
	panelPrice := project.PanelPricePerM2
	if panelPrice < 0 {
		panelPrice = 0
	}
	vatRate := project.VATRate

	items := make([]domain.PricingLineItem, 0, 6)
	profileTotal := 0.0
	if fMtul > 0 {
		ft := r2(fMtul * pPrice)
		profileTotal += ft
		items = append(items, domain.PricingLineItem{
			Description: "PVC Kasa Profili",
			Quantity:    fMtul,
			Unit:        "mtül",
			UnitPrice:   pPrice,
			TotalPrice:  ft,
		})
	}
	if mMtul > 0 {
		mt := r2(mMtul * pPrice)
		profileTotal += mt
		items = append(items, domain.PricingLineItem{
			Description: "PVC Orta Kayıt Profili",
			Quantity:    mMtul,
			Unit:        "mtül",
			UnitPrice:   pPrice,
			TotalPrice:  mt,
		})
	}
	if sMtul > 0 {
		st := r2(sMtul * pPrice)
		profileTotal += st
		items = append(items, domain.PricingLineItem{
			Description: "PVC Kanat Profili",
			Quantity:    sMtul,
			Unit:        "mtül",
			UnitPrice:   pPrice,
			TotalPrice:  st,
		})
	}
	profileTotal = r2(profileTotal)

	glassQty := r2(summary.TotalGlassAreaM2)
	glassTotal := r2(glassQty * gPrice)
	if summary.TotalGlassAreaM2 > 0 {
		items = append(items, domain.PricingLineItem{
			Description: "Net Isıcam / Cam",
			Quantity:    glassQty,
			Unit:        "m²",
			UnitPrice:   gPrice,
			TotalPrice:  glassTotal,
		})
	}

	panelQty := r2(summary.TotalPanelAreaM2)
	panelTotal := r2(panelQty * panelPrice)
	if summary.TotalPanelAreaM2 > 0 {
		items = append(items, domain.PricingLineItem{
			Description: "Sandviç Panel / Lambri",
			Quantity:    panelQty,
			Unit:        "m²",
			UnitPrice:   panelPrice,
			TotalPrice:  panelTotal,
		})
	}

	accItems := make([]domain.PricingLineItem, 0, len(accOrder))
	accessoryTotal := 0.0
	for _, k := range accOrder {
		li := *accMap[k]
		accItems = append(accItems, li)
		accessoryTotal += li.TotalPrice
	}
	accessoryTotal = r2(accessoryTotal)

	subtotal := r2(profileTotal + glassTotal + panelTotal + accessoryTotal)
	vatAmt := r2(subtotal * vatRate / 100.0)
	grandTotal := r2(subtotal + vatAmt)
	withoutGlass := r2((profileTotal + panelTotal + accessoryTotal) * (1.0 + vatRate/100.0))

	summary.Pricing = domain.PricingSummary{
		Items:               items,
		AccessoryItems:      accItems,
		TotalFrameMtul:      fMtul,
		TotalMullionMtul:    mMtul,
		TotalSashMtul:       sMtul,
		TotalProfileMtul:    totMtul,
		TotalPanelAreaM2:    summary.TotalPanelAreaM2,
		ProfileTotalTL:      profileTotal,
		GlassTotalTL:        glassTotal,
		PanelTotalTL:        panelTotal,
		AccessoryTotalTL:    accessoryTotal,
		SubtotalTL:          subtotal,
		VATRate:             vatRate,
		VATAmountTL:         vatAmt,
		GrandTotalTL:        grandTotal,
		WithoutGlassTotalTL: withoutGlass,
	}

	summary.Project.Windows = nil // avoid duplicating raw windows in JSON
	summary.Project.Accessories = nil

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

