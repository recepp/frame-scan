package domain

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

var ErrInvalidAccessory = errors.New("geçersiz aksesuar verisi")

// AccessoryItem represents a single accessory attached to a window/door or poz template.
// Quantity is per 1 window/door unit (multiplied by Window.Quantity when aggregated).
type AccessoryItem struct {
	Code      string  `json:"code"`
	Name      string  `json:"name"`
	Category  string  `json:"category"` // sineklik | panjur | denizlik | kilit_kol | esik | menfez | diger
	Unit      string  `json:"unit"`     // adet | mtul | m2
	Quantity  float64 `json:"quantity"`
	UnitPrice float64 `json:"unit_price"`
}

// AccessoryCatalogItem describes a ready-to-use accessory option in the built-in catalog.
type AccessoryCatalogItem struct {
	Code            string  `json:"code"`
	Name            string  `json:"name"`
	Category        string  `json:"category"`
	CategoryLabel   string  `json:"category_label"`
	Unit            string  `json:"unit"`
	DefaultPrice    float64 `json:"default_price"`
	AutoMeasure     string  `json:"auto_measure"` // "unit" | "width_mtul" | "area_m2"
	RecommendedFor  string  `json:"recommended_for"` // "all" | "window" | "door" | "wc_bath"
}

// ProjectAccessory stores a standalone / project-level accessory or extra item in fs_project_accessories.
type ProjectAccessory struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	ProjectID uint      `gorm:"index;not null" json:"project_id"`
	Code      string    `gorm:"size:64;not null;default:'custom'" json:"code"`
	Name      string    `gorm:"size:160;not null" json:"name"`
	Category  string    `gorm:"size:32;not null;default:'diger'" json:"category"`
	Unit      string    `gorm:"size:16;not null;default:'adet'" json:"unit"` // adet | mtul | m2
	Quantity  float64   `gorm:"not null;default:1" json:"quantity"`
	UnitPrice float64   `gorm:"not null;default:0" json:"unit_price"`
	Notes     string    `gorm:"size:255" json:"notes,omitempty"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (ProjectAccessory) TableName() string { return "fs_project_accessories" }

// ValidAccessoryUnit checks whether an accessory unit is supported.
func ValidAccessoryUnit(u string) bool {
	switch u {
	case "adet", "mtul", "m2":
		return true
	default:
		return false
	}
}

// ParseAccessoriesJSON parses and validates a JSON array of AccessoryItem.
func ParseAccessoriesJSON(raw string) ([]AccessoryItem, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	var items []AccessoryItem
	if err := json.Unmarshal([]byte(raw), &items); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalidAccessory, err)
	}
	cleaned := make([]AccessoryItem, 0, len(items))
	for _, it := range items {
		name := strings.TrimSpace(it.Name)
		if name == "" {
			continue
		}
		unit := strings.TrimSpace(it.Unit)
		if !ValidAccessoryUnit(unit) {
			unit = "adet"
		}
		if it.Quantity <= 0 {
			continue
		}
		if it.UnitPrice < 0 {
			return nil, fmt.Errorf("%w: birim fiyat negatif olamaz", ErrInvalidAccessory)
		}
		cat := strings.TrimSpace(it.Category)
		if cat == "" {
			cat = "diger"
		}
		code := strings.TrimSpace(it.Code)
		if code == "" {
			code = "custom"
		}
		cleaned = append(cleaned, AccessoryItem{
			Code:      code,
			Name:      name,
			Category:  cat,
			Unit:      unit,
			Quantity:  it.Quantity,
			UnitPrice: it.UnitPrice,
		})
	}
	return cleaned, nil
}

// DefaultAccessoryCatalog returns the curated Turkish PVC window & door accessory catalog.
func DefaultAccessoryCatalog() []AccessoryCatalogItem {
	return []AccessoryCatalogItem{
		// Sineklik
		{
			Code:           "menteseli_sineklik",
			Name:           "Menteşeli Sineklik",
			Category:       "sineklik",
			CategoryLabel:  "Sineklik",
			Unit:           "adet",
			DefaultPrice:   750,
			AutoMeasure:    "unit",
			RecommendedFor: "window",
		},
		{
			Code:           "plise_sineklik",
			Name:           "Plise (Akordiyon) Sineklik",
			Category:       "sineklik",
			CategoryLabel:  "Sineklik",
			Unit:           "m2",
			DefaultPrice:   1350,
			AutoMeasure:    "area_m2",
			RecommendedFor: "all",
		},
		{
			Code:           "surme_sineklik",
			Name:           "Sürme Sineklik",
			Category:       "sineklik",
			CategoryLabel:  "Sineklik",
			Unit:           "adet",
			DefaultPrice:   1600,
			AutoMeasure:    "unit",
			RecommendedFor: "all",
		},
		// Panjur
		{
			Code:           "panjur_manuel",
			Name:           "Monoblok Panjur (Manuel)",
			Category:       "panjur",
			CategoryLabel:  "Panjur",
			Unit:           "m2",
			DefaultPrice:   2600,
			AutoMeasure:    "area_m2",
			RecommendedFor: "window",
		},
		{
			Code:           "panjur_motorlu",
			Name:           "Monoblok Panjur (Motorlu)",
			Category:       "panjur",
			CategoryLabel:  "Panjur",
			Unit:           "m2",
			DefaultPrice:   3800,
			AutoMeasure:    "area_m2",
			RecommendedFor: "window",
		},
		// Denizlik & Pervaz
		{
			Code:           "denizlik_mermer",
			Name:           "Mermer Denizlik",
			Category:       "denizlik",
			CategoryLabel:  "Denizlik",
			Unit:           "mtul",
			DefaultPrice:   650,
			AutoMeasure:    "width_mtul",
			RecommendedFor: "window",
		},
		{
			Code:           "denizlik_aluminyum",
			Name:           "Alüminyum Dış Denizlik",
			Category:       "denizlik",
			CategoryLabel:  "Denizlik",
			Unit:           "mtul",
			DefaultPrice:   450,
			AutoMeasure:    "width_mtul",
			RecommendedFor: "window",
		},
		{
			Code:           "denizlik_pvc",
			Name:           "PVC İç Denizlik",
			Category:       "denizlik",
			CategoryLabel:  "Denizlik",
			Unit:           "mtul",
			DefaultPrice:   320,
			AutoMeasure:    "width_mtul",
			RecommendedFor: "window",
		},
		// Kapı Donanımı (WC / Banyo / Balkon / Dış Kapı)
		{
			Code:           "wc_kilit_kol",
			Name:           "WC / Banyo Mandallı Kilit + Kol Takımı",
			Category:       "kilit_kol",
			CategoryLabel:  "Kapı & Kilit",
			Unit:           "adet",
			DefaultPrice:   650,
			AutoMeasure:    "unit",
			RecommendedFor: "wc_bath",
		},
		{
			Code:           "barelli_kilit_kol",
			Name:           "Barelli Kapı Kilidi + Çift Kol Takımı",
			Category:       "kilit_kol",
			CategoryLabel:  "Kapı & Kilit",
			Unit:           "adet",
			DefaultPrice:   1150,
			AutoMeasure:    "unit",
			RecommendedFor: "door",
		},
		{
			Code:           "aluminyum_esik",
			Name:           "Alüminyum Alçak Kapı Eşiği",
			Category:       "esik",
			CategoryLabel:  "Eşik",
			Unit:           "mtul",
			DefaultPrice:   420,
			AutoMeasure:    "width_mtul",
			RecommendedFor: "door",
		},
		{
			Code:           "havalandirma_menfez",
			Name:           "Kapı Havalandırma Menfezi (WC / Banyo)",
			Category:       "menfez",
			CategoryLabel:  "Havalandırma",
			Unit:           "adet",
			DefaultPrice:   280,
			AutoMeasure:    "unit",
			RecommendedFor: "wc_bath",
		},
		{
			Code:           "agir_mentese_3d",
			Name:           "3D Ağır Tip Kapı Menteşesi (Takım)",
			Category:       "kilit_kol",
			CategoryLabel:  "Kapı & Kilit",
			Unit:           "adet",
			DefaultPrice:   550,
			AutoMeasure:    "unit",
			RecommendedFor: "door",
		},
		{
			Code:           "kapi_kapatıcı",
			Name:           "Hidrolik Kapı Kapatıcı",
			Category:       "kilit_kol",
			CategoryLabel:  "Kapı & Kilit",
			Unit:           "adet",
			DefaultPrice:   1450,
			AutoMeasure:    "unit",
			RecommendedFor: "door",
		},
		// Pencere Donanımı & Genel
		{
			Code:           "cocuk_kilidi",
			Name:           "Çocuk Emniyet Kilidi",
			Category:       "kilit_kol",
			CategoryLabel:  "Emniyet & Donanım",
			Unit:           "adet",
			DefaultPrice:   220,
			AutoMeasure:    "unit",
			RecommendedFor: "window",
		},
		{
			Code:           "cift_acilim_mekanizma",
			Name:           "Çift Açılım Mekanizma Farkı",
			Category:       "kilit_kol",
			CategoryLabel:  "Emniyet & Donanım",
			Unit:           "adet",
			DefaultPrice:   480,
			AutoMeasure:    "unit",
			RecommendedFor: "window",
		},
		{
			Code:           "montaj_sarf",
			Name:           "Montaj Köpük, Silikon & Vida Seti",
			Category:       "diger",
			CategoryLabel:  "Sarf & İşçilik",
			Unit:           "adet",
			DefaultPrice:   350,
			AutoMeasure:    "unit",
			RecommendedFor: "all",
		},
	}
}
