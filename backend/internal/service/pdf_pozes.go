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
	PanelM2     float64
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
		g.PanelM2 += w.Calculation.TotalPanelM2
	}
	for i := range groups {
		g := &groups[i]
		g.ProfileMtul = math.Round(g.ProfileMtul*100) / 100
		g.GlassM2 = math.Round(g.GlassM2*1000) / 1000
		g.PanelM2 = math.Round(g.PanelM2*1000) / 1000
		sort.SliceStable(g.Windows, func(a, b int) bool {
			return g.Windows[a].ID < g.Windows[b].ID
		})
	}
	sort.SliceStable(groups, func(a, b int) bool {
		return naturalLess(groups[a].Rep.Label, groups[b].Rep.Label)
	})
	return groups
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
