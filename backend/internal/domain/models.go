package domain

import "time"

// Facade represents the cardinal direction of a building elevation.
type Facade string

const (
	FacadeNorth    Facade = "Kuzey"
	FacadeSouth    Facade = "Güney"
	FacadeEast     Facade = "Doğu"
	FacadeWest     Facade = "Batı"
	FacadeInterior Facade = "İç Mekan"
)

func ValidFacade(f Facade) bool {
	switch f {
	case FacadeNorth, FacadeSouth, FacadeEast, FacadeWest, FacadeInterior:
		return true
	default:
		return false
	}
}

// UnitType distinguishes standard windows from PVC doors.
const (
	UnitTypeWindow = "window"
	UnitTypeDoor   = "door"
)

// DoorSubtype identifies the room/usage of a PVC door.
const (
	DoorSubtypeWC       = "wc"
	DoorSubtypeBathroom = "bathroom"
	DoorSubtypeBalcony  = "balcony"
	DoorSubtypeExterior = "exterior"
)

// ThresholdType defines the bottom frame treatment for doors and windows.
const (
	ThresholdFrame    = "frame"    // 4 taraf PVC kasa
	ThresholdAluminum = "aluminum" // Alüminyum alçak eşik (~20mm)
	ThresholdNone     = "none"     // Eşiksiz (0mm)
)

func ValidUnitType(u string) bool {
	return u == "" || u == UnitTypeWindow || u == UnitTypeDoor
}

func ValidDoorSubtype(s string) bool {
	switch s {
	case "", DoorSubtypeWC, DoorSubtypeBathroom, DoorSubtypeBalcony, DoorSubtypeExterior:
		return true
	default:
		return false
	}
}

func ValidThresholdType(t string) bool {
	switch t {
	case "", ThresholdFrame, ThresholdAluminum, ThresholdNone:
		return true
	default:
		return false
	}
}

func UnitTypeLabelTR(unitType, doorSubtype string) string {
	if unitType != UnitTypeDoor {
		return "Pencere"
	}
	switch doorSubtype {
	case DoorSubtypeWC:
		return "Tuvalet (WC) Kapısı"
	case DoorSubtypeBathroom:
		return "Banyo Kapısı"
	case DoorSubtypeBalcony:
		return "Balkon Kapısı"
	case DoorSubtypeExterior:
		return "PVC Dış Kapı"
	default:
		return "PVC Kapı"
	}
}

func ThresholdTypeLabelTR(t string) string {
	switch t {
	case ThresholdAluminum:
		return "Alüminyum Eşik"
	case ThresholdNone:
		return "Eşiksiz"
	default:
		return "4 Taraf PVC Kasa"
	}
}

// OpeningType defines the window sash/frame configuration.
type OpeningType string

const (
	OpeningFixed            OpeningType = "fixed"              // Sabit
	OpeningSingleCasement   OpeningType = "single_casement"    // Tek Açılım
	OpeningTiltTurn         OpeningType = "tilt_turn"          // Çift Açılım (Tek Kanat)
	OpeningVasistas         OpeningType = "vasistas"           // Vasistas (Üstten Açılım)
	OpeningDoubleCasement   OpeningType = "double_casement"    // Çift Kanat + Orta Kayıt
	OpeningFixedPlusSash    OpeningType = "fixed_plus_sash"    // Sabit + Açılır Kanat (Orta Kayıtlı)
	OpeningFrenchSingle     OpeningType = "french_single"      // Fransız Balkon (Tek Kanat + Alt Sabit)
	OpeningFrenchDouble     OpeningType = "french_double"      // Fransız Balkon (Çift Kanat + Alt Sabit)
	OpeningFrenchTriple     OpeningType = "french_triple"      // Fransız Balkon (3 Göz + Alt Sabit)
	OpeningTripleCenterSash OpeningType = "triple_center_sash" // Üç Gözlü (Sabit + Açılır + Sabit)
	OpeningSlidingDouble    OpeningType = "sliding_double"     // Sürme Sistem (Çift Kanat)
	OpeningCustomGrid       OpeningType = "custom_grid"        // Özel Çok Bölmeli / Fransız Sistem
	OpeningCustomLayout     OpeningType = "custom_layout"      // Manuel Çizim (Poz Stüdyosu)
)

func ValidOpeningType(o OpeningType) bool {
	switch o {
	case OpeningFixed,
		OpeningSingleCasement,
		OpeningTiltTurn,
		OpeningVasistas,
		OpeningDoubleCasement,
		OpeningFixedPlusSash,
		OpeningFrenchSingle,
		OpeningFrenchDouble,
		OpeningFrenchTriple,
		OpeningTripleCenterSash,
		OpeningSlidingDouble,
		OpeningCustomGrid,
		OpeningCustomLayout:
		return true
	default:
		return false
	}
}

func OpeningTypeLabelTR(o OpeningType) string {
	switch o {
	case OpeningFixed:
		return "Sabit"
	case OpeningSingleCasement:
		return "Tek Açılım"
	case OpeningTiltTurn:
		return "Çift Açılım"
	case OpeningVasistas:
		return "Vasistas"
	case OpeningDoubleCasement:
		return "Çift Kanat + Orta Kayıt"
	case OpeningFixedPlusSash:
		return "Sabit + Açılır Kanat"
	case OpeningFrenchSingle:
		return "Fransız Balkon (Tek Kanat + Alt Sabit)"
	case OpeningFrenchDouble:
		return "Fransız Balkon (Çift Kanat + Alt Sabit)"
	case OpeningFrenchTriple:
		return "Fransız Balkon (3 Göz + Alt Sabit)"
	case OpeningTripleCenterSash:
		return "Üç Gözlü (Sabit + Açılır + Sabit)"
	case OpeningSlidingDouble:
		return "Sürme Sistem (Çift Kanat)"
	case OpeningCustomGrid:
		return "Özel Çok Bölmeli / Fransız"
	case OpeningCustomLayout:
		return "Özel Çizim"
	default:
		return string(o)
	}
}

// PVCProfile stores brand/model deduction parameters in millimeters (supports both PVC and Aluminum series).
type PVCProfile struct {
	ID               uint      `gorm:"primaryKey" json:"id"`
	Code             string    `gorm:"uniqueIndex;size:64;not null" json:"code"`
	Material         string    `gorm:"size:24;not null;default:'PVC'" json:"material"` // "PVC" | "Alüminyum"
	Brand            string    `gorm:"size:80;not null" json:"brand"`
	Model            string    `gorm:"size:100;not null" json:"model"`
	SystemDepthMM    int       `gorm:"not null" json:"system_depth_mm"`
	Chambers         int       `gorm:"not null" json:"chambers"`
	ColorHex         string    `gorm:"size:16;not null;default:'#e2e8f0'" json:"color_hex"`
	WallClearanceMM  int       `gorm:"not null" json:"wall_clearance_mm"`  // Duvar montaj boşluğu (her yandan)
	FrameWidthMM     int       `gorm:"not null" json:"frame_width_mm"`     // Kasa et kalınlığı
	SashWidthMM      int       `gorm:"not null" json:"sash_width_mm"`      // Kanat profil kalınlığı
	SashOverlapMM    int       `gorm:"not null" json:"sash_overlap_mm"`    // Kanat binme payı
	MullionWidthMM   int       `gorm:"not null" json:"mullion_width_mm"`   // Orta kayıt kalınlığı
	GlassClearanceMM int       `gorm:"not null" json:"glass_clearance_mm"` // Cam takoz/conta boşluğu (toplam)
	GlassRebateMM    int       `gorm:"not null;default:20" json:"glass_rebate_mm"` // Cam yuvası derinliği (görünen profil çizgisinden, her yandan)
	GlassThickness   string    `gorm:"size:32;not null;default:'4+16+4 Isıcam'" json:"glass_thickness"`
	CreatedAt        time.Time `json:"created_at"`
}

func (PVCProfile) TableName() string { return "fs_pvc_profiles" }

// User represents an authenticated FrameScan user stored in fs_users.
type User struct {
	ID                 uint      `gorm:"primaryKey" json:"id"`
	Name               string    `gorm:"size:120;not null" json:"name"`
	Email              string    `gorm:"uniqueIndex;size:160;not null" json:"email"`
	PasswordHash       string    `gorm:"size:255;not null" json:"-"`
	Role               string    `gorm:"size:32;not null;default:'user'" json:"role"`
	DefaultPricingJSON string    `gorm:"type:text" json:"-"`
	CreatedAt          time.Time `json:"created_at"`
}

func (User) TableName() string { return "fs_users" }

// PricingDefaults holds per-user default unit prices for new projects and accessories.
type PricingDefaults struct {
	ProfilePricePerMtul float64            `json:"profile_price_per_mtul"`
	GlassPricePerM2     float64            `json:"glass_price_per_m2"`
	PanelPricePerM2     float64            `json:"panel_price_per_m2"`
	VATRate             float64            `json:"vat_rate"`
	AccessoryPrices     map[string]float64 `json:"accessory_prices"`
}

// SystemPricingDefaults returns the built-in default prices for profiles, glass, panel, VAT, and accessories.
func SystemPricingDefaults() PricingDefaults {
	acc := make(map[string]float64)
	for _, it := range DefaultAccessoryCatalog() {
		acc[it.Code] = it.DefaultPrice
	}
	return PricingDefaults{
		ProfilePricePerMtul: 550,
		GlassPricePerM2:     1200,
		PanelPricePerM2:     650,
		VATRate:             20,
		AccessoryPrices:     acc,
	}
}

// Project represents a construction site / building project.
type Project struct {
	ID                  uint      `gorm:"primaryKey" json:"id"`
	UserID              *uint     `gorm:"index" json:"user_id,omitempty"`
	Name                string    `gorm:"size:160;not null" json:"name"`
	Customer            string    `gorm:"size:160" json:"customer"`
	Address             string    `gorm:"size:255" json:"address"`
	FloorCount          int                `gorm:"not null;default:3" json:"floor_count"`
	GlassPricePerM2     float64            `gorm:"not null;default:1200" json:"glass_price_per_m2"`
	PanelPricePerM2     float64            `gorm:"not null;default:650" json:"panel_price_per_m2"`
	ProfilePricePerMtul float64            `gorm:"not null;default:550" json:"profile_price_per_mtul"`
	VATRate             float64            `gorm:"not null;default:20" json:"vat_rate"`
	Notes               string             `gorm:"type:text" json:"notes"`
	DefaultProfileID    *uint              `json:"default_profile_id,omitempty"`                  // Yeni pencerelerde önceden seçili profil serisi
	DefaultColor        string             `gorm:"size:32;not null;default:'beyaz'" json:"default_color"` // Yeni pencerelerde önceden seçili renk
	Status              string             `gorm:"size:24;not null;default:'active'" json:"status"`       // "active" (Devam Eden) | "completed" (Tamamlanan)
	ShareToken          string             `gorm:"index;size:64" json:"share_token,omitempty"`
	Windows             []Window           `gorm:"foreignKey:ProjectID;constraint:OnDelete:CASCADE;" json:"windows,omitempty"`
	Accessories         []ProjectAccessory `gorm:"foreignKey:ProjectID;constraint:OnDelete:CASCADE;" json:"accessories,omitempty"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

func (Project) TableName() string { return "fs_projects" }

// Window represents a rough window opening on a specific floor and facade.
type Window struct {
	ID              uint        `gorm:"primaryKey" json:"id"`
	ProjectID       uint        `gorm:"index;not null" json:"project_id"`
	Label           string      `gorm:"size:64;not null" json:"label"` // e.g., P-01, Salon-1
	Floor           int         `gorm:"not null" json:"floor"`         // 0 = Zemin, 1 = 1. Kat, ...
	Facade          Facade      `gorm:"size:32;not null" json:"facade"`
	AxisIndex       int         `gorm:"not null;default:1" json:"axis_index"` // Column/axis position on the facade
	OpeningWidthMM  int         `gorm:"not null" json:"opening_width_mm"`
	OpeningHeightMM int         `gorm:"not null" json:"opening_height_mm"`
	ProfileID       uint        `gorm:"not null" json:"profile_id"`
	Profile         *PVCProfile `gorm:"foreignKey:ProfileID" json:"profile,omitempty"`
	OpeningType     OpeningType `gorm:"size:32;not null" json:"opening_type"`
	ColumnCount     int         `gorm:"not null;default:0" json:"column_count"`     // Custom 1..6 columns (0 = use preset)
	LowerTransomMM  int         `gorm:"not null;default:0" json:"lower_transom_mm"` // Custom bottom fixed parapet height mm
	BayConfig       string      `gorm:"size:255" json:"bay_config"`                 // CSV per-bay types, e.g. "fixed,tilt_turn,tilt_turn,fixed"
	HingeSide       string      `gorm:"size:16;not null;default:'left'" json:"hinge_side"` // left | right | bottom
	SashTypes       string      `gorm:"size:64" json:"sash_types"`                      // CSV opening per operable sash of a preset, e.g. "single_casement,tilt_turn"
	Color           string      `gorm:"size:32;not null;default:'beyaz'" json:"color"`       // Profil rengi kodu (bkz. ProfileColors)
	UnitType        string      `gorm:"size:16;not null;default:'window'" json:"unit_type"`  // "window" | "door"
	DoorSubtype     string      `gorm:"size:24;not null;default:''" json:"door_subtype,omitempty"` // "wc" | "bathroom" | "balcony" | "exterior"
	ThresholdType   string      `gorm:"size:24;not null;default:'frame'" json:"threshold_type,omitempty"` // "frame" | "aluminum" | "none"
	LayoutJSON      string      `gorm:"type:text" json:"layout_json,omitempty"`              // Manuel çizim ağaç yapısı (LayoutNode JSON)
	AccessoriesJSON string      `gorm:"type:text" json:"accessories_json,omitempty"`         // Poz/pencere bazlı aksesuar listesi (AccessoryItem[] JSON)
	PozTemplateID   *uint       `gorm:"index" json:"poz_template_id,omitempty"`              // Bağlı proje poz şablonu (opsiyonel)
	Quantity        int         `gorm:"not null;default:1" json:"quantity"`
	CreatedAt       time.Time   `json:"created_at"`
	UpdatedAt       time.Time   `json:"updated_at"`
}

func (Window) TableName() string { return "fs_windows" }

// PozTemplate stores a project-scoped reusable window/poz design in the database.
type PozTemplate struct {
	ID              uint        `gorm:"primaryKey" json:"id"`
	ProjectID       uint        `gorm:"index;not null" json:"project_id"`
	Label           string      `gorm:"size:64;not null" json:"label"`
	OpeningWidthMM  int         `gorm:"not null" json:"opening_width_mm"`
	OpeningHeightMM int         `gorm:"not null" json:"opening_height_mm"`
	ProfileID       uint        `gorm:"not null" json:"profile_id"`
	Profile         *PVCProfile `gorm:"foreignKey:ProfileID" json:"profile,omitempty"`
	OpeningType     OpeningType `gorm:"size:32;not null" json:"opening_type"`
	ColumnCount     int         `gorm:"not null;default:0" json:"column_count"`
	LowerTransomMM  int         `gorm:"not null;default:0" json:"lower_transom_mm"`
	BayConfig       string      `gorm:"size:255" json:"bay_config"`
	HingeSide       string      `gorm:"size:16;not null;default:'left'" json:"hinge_side"`
	SashTypes       string      `gorm:"size:64" json:"sash_types"`
	Color           string      `gorm:"size:32;not null;default:'beyaz'" json:"color"`
	UnitType        string      `gorm:"size:16;not null;default:'window'" json:"unit_type"`
	DoorSubtype     string      `gorm:"size:24;not null;default:''" json:"door_subtype,omitempty"`
	ThresholdType   string      `gorm:"size:24;not null;default:'frame'" json:"threshold_type,omitempty"`
	LayoutJSON      string      `gorm:"type:text" json:"layout_json,omitempty"`
	AccessoriesJSON string      `gorm:"type:text" json:"accessories_json,omitempty"`
	CreatedAt       time.Time   `json:"created_at"`
	UpdatedAt       time.Time   `json:"updated_at"`
}

func (PozTemplate) TableName() string { return "fs_poz_templates" }

// PozTemplateWithCalc combines a PozTemplate with its live calculation and placement count.
type PozTemplateWithCalc struct {
	PozTemplate
	Calculation CalculationResult `json:"calculation"`
	PlacedCount int               `json:"placed_count"`
}

// GlassPane represents a single calculated net glass cutting piece.
type GlassPane struct {
	Index     int     `json:"index"`
	NodeID    string  `json:"node_id,omitempty"`
	Role      string  `json:"role"`               // "Sabit", "Açılır Kanat", "Sol Kanat", "Sağ Kanat"
	BayType   string  `json:"bay_type,omitempty"` // "fixed" | "single_casement" | "tilt_turn" | "vasistas" | "sliding" | "panel"
	HingeSide string  `json:"hinge_side,omitempty"`
	GlassType string  `json:"glass_type,omitempty"`
	WidthMM   int     `json:"width_mm"`  // Net cam eni
	HeightMM  int     `json:"height_mm"` // Net cam boyu
	AreaM2    float64 `json:"area_m2"`   // Tek cam m²
	Operable  bool    `json:"operable"`
	RectX     float64 `json:"rect_x,omitempty"`
	RectY     float64 `json:"rect_y,omitempty"`
	RectW     float64 `json:"rect_w,omitempty"`
	RectH     float64 `json:"rect_h,omitempty"`
	BayXMM    int     `json:"bay_x_mm,omitempty"`
	BayYMM    int     `json:"bay_y_mm,omitempty"`
	BayWMM    int     `json:"bay_w_mm,omitempty"`
	BayHMM    int     `json:"bay_h_mm,omitempty"`
}

// FormulaStep explains a single engineering deduction step for transparency in UI.
type FormulaStep struct {
	Label      string `json:"label"`
	Expression string `json:"expression"`
	ResultMM   int    `json:"result_mm"`
}

// CalculationResult holds complete frame, sash, mtul, and net glass metrics for a window.
type CalculationResult struct {
	OpeningWidthMM   int           `json:"opening_width_mm"`
	OpeningHeightMM  int           `json:"opening_height_mm"`
	FrameOuterWMM    int           `json:"frame_outer_w_mm"`
	FrameOuterHMM    int           `json:"frame_outer_h_mm"`
	FrameInnerWMM    int           `json:"frame_inner_w_mm"`
	FrameInnerHMM    int           `json:"frame_inner_h_mm"`
	HasMullion       bool          `json:"has_mullion"`
	MullionCount     int           `json:"mullion_count"`      // Vertical mullions (0, 1, or 2)
	HasTransom       bool          `json:"has_transom"`        // Horizontal lower transom (Fransız balkon)
	LowerBayHeightMM int           `json:"lower_bay_height_mm"` // Bottom fixed glass bay height if HasTransom
	Columns          int           `json:"columns"`            // Upper bay columns (1, 2, or 3)
	MullionWidthMM   int           `json:"mullion_width_mm"`
	FrameMtul        float64       `json:"frame_mtul"`         // Kasa toplam mtül (adet dahil)
	MullionMtul      float64       `json:"mullion_mtul"`       // Orta kayıt toplam mtül (adet dahil)
	SashMtul         float64       `json:"sash_mtul"`          // Kanat toplam mtül (adet dahil)
	ThresholdMtul    float64       `json:"threshold_mtul,omitempty"` // Alüminyum eşik toplam mtül (adet dahil)
	TotalProfileMtul float64       `json:"total_profile_mtul"` // Toplam PVC profil mtül (adet dahil)
	Panes            []GlassPane   `json:"panes"`
	Mullions         []MullionBar  `json:"mullions,omitempty"`
	HasCustomLayout  bool          `json:"has_custom_layout,omitempty"`
	SingleWindowM2   float64       `json:"single_window_m2"`
	TotalGlassM2     float64       `json:"total_glass_m2"` // SingleWindowM2 * Quantity
	SinglePanelM2    float64       `json:"single_panel_m2,omitempty"`
	TotalPanelM2     float64       `json:"total_panel_m2,omitempty"` // Sandviç panel / lambri m²
	TotalPaneCount   int           `json:"total_pane_count"`
	FormulaSteps     []FormulaStep `json:"formula_steps"`
	OpeningTypeLabel string        `json:"opening_type_label"`
}

// PricingLineItem represents one row in the Fiyat Teklifi pricing table.
type PricingLineItem struct {
	Description string  `json:"description"`
	Quantity    float64 `json:"quantity"`
	Unit        string  `json:"unit"` // "mtül" | "m²"
	UnitPrice   float64 `json:"unit_price"`
	TotalPrice  float64 `json:"total_price"`
}

// PricingSummary aggregates PVC mtül, glass m², panel m², and accessory costs with VAT.
type PricingSummary struct {
	Items               []PricingLineItem `json:"items"`
	AccessoryItems      []PricingLineItem `json:"accessory_items,omitempty"`
	TotalFrameMtul      float64           `json:"total_frame_mtul"`
	TotalMullionMtul    float64           `json:"total_mullion_mtul"`
	TotalSashMtul       float64           `json:"total_sash_mtul"`
	TotalProfileMtul    float64           `json:"total_profile_mtul"`
	TotalPanelAreaM2    float64           `json:"total_panel_area_m2,omitempty"`
	ProfileTotalTL      float64           `json:"profile_total_tl"`
	GlassTotalTL        float64           `json:"glass_total_tl"`
	PanelTotalTL        float64           `json:"panel_total_tl,omitempty"`
	AccessoryTotalTL    float64           `json:"accessory_total_tl,omitempty"`
	SubtotalTL          float64           `json:"subtotal_tl"`
	VATRate             float64           `json:"vat_rate"`
	VATAmountTL         float64           `json:"vat_amount_tl"`
	GrandTotalTL        float64           `json:"grand_total_tl"`
	WithoutGlassTotalTL float64           `json:"without_glass_total_tl"`
}

// WindowWithCalc combines a Window with its live calculation.
type WindowWithCalc struct {
	Window
	Calculation CalculationResult `json:"calculation"`
}

// GlassCuttingGroup groups identical net glass sizes for factory cutting lists.
type GlassCuttingGroup struct {
	WidthMM     int     `json:"width_mm"`
	HeightMM    int     `json:"height_mm"`
	Count       int     `json:"count"`
	UnitAreaM2  float64 `json:"unit_area_m2"`
	TotalAreaM2 float64 `json:"total_area_m2"`
	ProfileName string  `json:"profile_name"`
}

// ProjectSummary aggregates the full project with calculated windows, cutting list, and pricing.
type ProjectSummary struct {
	Project            Project               `json:"project"`
	Windows            []WindowWithCalc      `json:"windows"`
	PozTemplates       []PozTemplateWithCalc `json:"poz_templates"`
	ProjectAccessories []ProjectAccessory    `json:"project_accessories"`
	CuttingList        []GlassCuttingGroup   `json:"cutting_list"`
	PanelCuttingList   []GlassCuttingGroup   `json:"panel_cutting_list,omitempty"`
	Pricing            PricingSummary        `json:"pricing"`
	TotalWindowUnits   int                   `json:"total_window_units"`
	TotalDoorUnits     int                   `json:"total_door_units"`
	TotalGlassPanes    int                   `json:"total_glass_panes"`
	TotalGlassAreaM2   float64               `json:"total_glass_area_m2"`
	TotalPanelAreaM2   float64               `json:"total_panel_area_m2"`
	TotalOpeningAreaM2 float64               `json:"total_opening_area_m2"`
}

