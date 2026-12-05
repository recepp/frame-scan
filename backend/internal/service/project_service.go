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

func (s *ProjectService) ListProjects() ([]domain.Project, error) {
	var projects []domain.Project
	if err := s.store.DB.Preload("Windows").Order("created_at desc").Find(&projects).Error; err != nil {
		return nil, err
	}
	return projects, nil
}

type CreateProjectInput struct {
	Name       string `json:"name"`
	Customer   string `json:"customer"`
	Address    string `json:"address"`
	FloorCount int    `json:"floor_count"`
	Notes      string `json:"notes"`
}

func (s *ProjectService) CreateProject(in CreateProjectInput) (domain.Project, error) {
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

	p := domain.Project{
		Name:       name,
		Customer:   strings.TrimSpace(in.Customer),
		Address:    strings.TrimSpace(in.Address),
		FloorCount: floors,
		Notes:      strings.TrimSpace(in.Notes),
	}
	if err := s.store.DB.Create(&p).Error; err != nil {
		return domain.Project{}, err
	}
	return p, nil
}

func (s *ProjectService) DeleteProject(id uint) error {
	res := s.store.DB.Delete(&domain.Project{}, id)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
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
	HingeSide       string             `json:"hinge_side"`
	Quantity        int                `json:"quantity"`
}

func (s *ProjectService) AddWindow(projectID uint, in UpsertWindowInput) (domain.WindowWithCalc, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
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
	if in.HingeSide == "" {
		in.HingeSide = "left"
	}
	label := strings.TrimSpace(in.Label)
	if label == "" {
		var count int64
		s.store.DB.Model(&domain.Window{}).Where("project_id = ?", projectID).Count(&count)
		label = fmt.Sprintf("P-%02d", count+1)
	}

	// Validate calculation before saving
	calc, err := domain.CalculateWindowGlass(in.OpeningWidthMM, in.OpeningHeightMM, profile, in.OpeningType, in.Quantity)
	if err != nil {
		return domain.WindowWithCalc{}, fmt.Errorf("%w: %v", ErrBadRequest, err)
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
		HingeSide:       in.HingeSide,
		Quantity:        in.Quantity,
	}

	if err := s.store.DB.Create(&win).Error; err != nil {
		return domain.WindowWithCalc{}, err
	}
	win.Profile = &profile
	return domain.WindowWithCalc{Window: win, Calculation: calc}, nil
}

func (s *ProjectService) DeleteWindow(projectID, windowID uint) error {
	res := s.store.DB.Where("id = ? AND project_id = ?", windowID, projectID).Delete(&domain.Window{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *ProjectService) GetProjectSummary(projectID uint) (domain.ProjectSummary, error) {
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

func (s *ProjectService) GenerateShareToken(projectID uint) (string, error) {
	var project domain.Project
	if err := s.store.DB.First(&project, projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return "", ErrNotFound
		}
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
	for _, w := range project.Windows {
		if w.Profile == nil {
			continue
		}
		calc, err := domain.CalculateWindowGlass(w.OpeningWidthMM, w.OpeningHeightMM, *w.Profile, w.OpeningType, w.Quantity)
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

		pName := fmt.Sprintf("%s %s", w.Profile.Brand, w.Profile.Model)
		for _, pane := range calc.Panes {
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
	summary.Project.Windows = nil // avoid duplicating raw windows in JSON
	return summary, nil
}

