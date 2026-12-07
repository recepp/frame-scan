package domain

// ProfileColor is a selectable frame/sash finish (PVC foil or aluminium powder coat).
type ProfileColor struct {
	Code  string `json:"code"`
	Label string `json:"label"`
	RAL   string `json:"ral,omitempty"`
	Hex   string `json:"hex"`
}

// DefaultColorCode is used when a window has no colour set.
const DefaultColorCode = "beyaz"

// ProfileColors is the colour catalogue. Keep in sync with PROFILE_COLORS in frontend/src/types/index.ts.
var ProfileColors = []ProfileColor{
	{Code: "beyaz", Label: "Beyaz", RAL: "9016", Hex: "#F4F4F1"},
	{Code: "krem", Label: "Krem", RAL: "9001", Hex: "#E9E0D2"},
	{Code: "gri", Label: "Gri", RAL: "7040", Hex: "#9AA0A5"},
	{Code: "antrasit", Label: "Antrasit", RAL: "7016", Hex: "#383E42"},
	{Code: "siyah", Label: "Siyah", RAL: "9005", Hex: "#1C1C1C"},
	{Code: "eloksal", Label: "Eloksal (Gümüş)", RAL: "9006", Hex: "#A5A8A6"},
	{Code: "altin_mese", Label: "Altın Meşe", Hex: "#B07A3A"},
	{Code: "ceviz", Label: "Ceviz", Hex: "#5C3A21"},
}

// FindProfileColor returns the colour for code, falling back to the default colour.
func FindProfileColor(code string) ProfileColor {
	for _, c := range ProfileColors {
		if c.Code == code {
			return c
		}
	}
	return ProfileColors[0]
}

// ValidColor reports whether code is a known colour.
func ValidColor(code string) bool {
	for _, c := range ProfileColors {
		if c.Code == code {
			return true
		}
	}
	return false
}
