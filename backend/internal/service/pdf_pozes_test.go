package service

import (
	"testing"

	"frame-scan/backend/internal/domain"
)

func win(label string, floor, axis, qty int, facade domain.Facade) domain.WindowWithCalc {
	return domain.WindowWithCalc{
		Window: domain.Window{
			Label: label, Floor: floor, AxisIndex: axis, Quantity: qty, Facade: facade,
			OpeningWidthMM: 1400, OpeningHeightMM: 1500, ProfileID: 1, Color: "beyaz",
			OpeningType: domain.OpeningType("double_casement"),
		},
		Calculation: domain.CalculationResult{TotalProfileMtul: 10 * float64(qty), TotalGlassM2: 1.5 * float64(qty)},
	}
}

func TestGroupPozes_OnePerPozWithLocations(t *testing.T) {
	ws := []domain.WindowWithCalc{
		win("P-10", 0, 4, 1, domain.FacadeSouth),
		win("P-2", 2, 1, 1, domain.FacadeSouth),
		win("P-2", 0, 1, 2, domain.FacadeSouth),
		win("P-2", 1, 3, 1, domain.FacadeNorth),
	}
	g := groupPozes(ws)
	if len(g) != 2 {
		t.Fatalf("want 2 pozes, got %d", len(g))
	}
	if g[0].Rep.Label != "P-2" || g[1].Rep.Label != "P-10" {
		t.Fatalf("want natural order P-2, P-10; got %s, %s", g[0].Rep.Label, g[1].Rep.Label)
	}
	if g[0].Units != 4 || g[0].ProfileMtul != 40 || g[0].GlassM2 != 6 {
		t.Fatalf("P-2 totals wrong: units %d, mtul %v, m2 %v", g[0].Units, g[0].ProfileMtul, g[0].GlassM2)
	}
	want := "Guney: Zemin A1 (2 ad.), 2.Kat A1  /  Kuzey: 1.Kat A3"
	if got := g[0].locationText(); got != want {
		t.Fatalf("location:\n got %q\nwant %q", got, want)
	}
	if got := g[1].shortLocation(); got != "Zemin / Guney A4" {
		t.Fatalf("short location: %q", got)
	}
}

func TestGroupPozes_SameLabelDifferentSizeStaysApart(t *testing.T) {
	a := win("P-1", 0, 1, 1, domain.FacadeSouth)
	b := win("P-1", 1, 1, 1, domain.FacadeSouth)
	b.OpeningWidthMM = 900
	if g := groupPozes([]domain.WindowWithCalc{a, b}); len(g) != 2 {
		t.Fatalf("want 2 groups, got %d", len(g))
	}
}
