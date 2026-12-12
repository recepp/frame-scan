package service

import (
	"fmt"
	"math"
	"sort"
	"strings"
	"unicode"

	"frame-scan/backend/internal/domain"
)

// pozGroup is one poz (window type) in the PDF: drawn once, with how many
// units it has and every place on the building where it is used.
type pozGroup struct {
	Rep         domain.WindowWithCalc   // first window, used for the drawing
	Windows     []domain.WindowWithCalc // every placement, sorted by location
	Units       int                     // sum of quantities
	ProfileMtul float64
	GlassM2     float64
}

// pozKey keeps windows that share a label but differ in build apart, so a
// mislabelled window never hides behind another poz's drawing.
func pozKey(w domain.Window) string {
	return fmt.Sprintf("%s|%d|%d|%d|%s|%s|%s|%s|%s|%d|%d|%s|%s|%s|%s|%s",
		w.Label, w.OpeningWidthMM, w.OpeningHeightMM, w.ProfileID, w.Color,
		w.UnitType, w.DoorSubtype, w.ThresholdType,
		w.OpeningType, w.ColumnCount, w.LowerTransomMM, w.BayConfig, w.SashTypes, w.HingeSide, w.LayoutJSON, w.AccessoriesJSON)
}

func groupPozes(windows []domain.WindowWithCalc) []pozGroup {
	idx := map[string]int{}
	var groups []pozGroup
	for _, w := range windows {
		k := pozKey(w.Window)
		i, ok := idx[k]
		if !ok {
			i = len(groups)
			idx[k] = i
			groups = append(groups, pozGroup{Rep: w})
		}
		g := &groups[i]
		g.Windows = append(g.Windows, w)
		g.Units += w.Quantity
		g.ProfileMtul += w.Calculation.TotalProfileMtul
		g.GlassM2 += w.Calculation.TotalGlassM2
	}
	for i := range groups {
		g := &groups[i]
		g.ProfileMtul = math.Round(g.ProfileMtul*100) / 100
		g.GlassM2 = math.Round(g.GlassM2*1000) / 1000
		sort.SliceStable(g.Windows, func(a, b int) bool {
			wa, wb := g.Windows[a], g.Windows[b]
			if fa, fb := facadeOrder(wa.Facade), facadeOrder(wb.Facade); fa != fb {
				return fa < fb
			}
			if wa.Floor != wb.Floor {
				return wa.Floor < wb.Floor
			}
			return wa.AxisIndex < wb.AxisIndex
		})
	}
	sort.SliceStable(groups, func(a, b int) bool {
		return naturalLess(groups[a].Rep.Label, groups[b].Rep.Label)
	})
	return groups
}

func facadeOrder(f domain.Facade) int {
	switch f {
	case domain.FacadeSouth:
		return 0
	case domain.FacadeNorth:
		return 1
	case domain.FacadeEast:
		return 2
	case domain.FacadeWest:
		return 3
	}
	return 4
}

func floorShort(floor int) string {
	if floor == 0 {
		return "Zemin"
	}
	return fmt.Sprintf("%d.Kat", floor)
}

// locationText lists placements per facade, e.g.
// "Guney: Zemin A1, 1.Kat A1 (2 ad.)  /  Kuzey: 2.Kat A3".
func (g pozGroup) locationText() string {
	var parts []string
	var cur domain.Facade
	var items []string
	flush := func() {
		if len(items) > 0 {
			parts = append(parts, fmt.Sprintf("%s: %s", cur, strings.Join(items, ", ")))
		}
		items = nil
	}
	for i, w := range g.Windows {
		if i == 0 || w.Facade != cur {
			flush()
			cur = w.Facade
		}
		item := fmt.Sprintf("%s A%d", floorShort(w.Floor), w.AxisIndex)
		if w.Quantity > 1 {
			item += fmt.Sprintf(" (%d ad.)", w.Quantity)
		}
		items = append(items, item)
	}
	flush()
	return asciiSafe(strings.Join(parts, "  /  "))
}

// shortLocation is a one-line location for the drawing card.
func (g pozGroup) shortLocation() string {
	if len(g.Windows) == 1 {
		w := g.Windows[0]
		return asciiSafe(fmt.Sprintf("%s / %s A%d", floorShort(w.Floor), w.Facade, w.AxisIndex))
	}
	facades := map[domain.Facade]bool{}
	for _, w := range g.Windows {
		facades[w.Facade] = true
	}
	if len(facades) == 1 {
		return asciiSafe(fmt.Sprintf("%d konum / %s", len(g.Windows), g.Windows[0].Facade))
	}
	return fmt.Sprintf("%d konum / %d cephe", len(g.Windows), len(facades))
}

// naturalLess orders "P-2" before "P-10".
func naturalLess(a, b string) bool {
	ra, rb := []rune(a), []rune(b)
	i, j := 0, 0
	for i < len(ra) && j < len(rb) {
		if unicode.IsDigit(ra[i]) && unicode.IsDigit(rb[j]) {
			si := i
			for i < len(ra) && unicode.IsDigit(ra[i]) {
				i++
			}
			sj := j
			for j < len(rb) && unicode.IsDigit(rb[j]) {
				j++
			}
			na := strings.TrimLeft(string(ra[si:i]), "0")
			nb := strings.TrimLeft(string(rb[sj:j]), "0")
			if len(na) != len(nb) {
				return len(na) < len(nb)
			}
			if na != nb {
				return na < nb
			}
			continue
		}
		ca, cb := unicode.ToLower(ra[i]), unicode.ToLower(rb[j])
		if ca != cb {
			return ca < cb
		}
		i++
		j++
	}
	return len(ra)-i < len(rb)-j
}
