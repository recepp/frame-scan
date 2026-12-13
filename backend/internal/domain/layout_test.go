package domain

import (
	"testing"
)

func TestCalculateCustomLayoutTreeNested(t *testing.T) {
	prof := DefaultPVCProfiles()[0] // Rehau Euro-Design 70: wall=12, frame=64, sash=78, overlap=8, mullion=82, glassClear=8, glassRebate=20

	// Asymmetric vertical split (left 700mm tilt_turn), right side split horizontally (top 400mm vasistas, bottom fixed)
	layoutJSON := `{
		"id": "root",
		"kind": "split",
		"axis": "vertical",
		"split_mm": 700,
		"children": [
			{"id": "left", "kind": "leaf", "opening_type": "tilt_turn", "hinge_side": "left"},
			{
				"id": "right",
				"kind": "split",
				"axis": "horizontal",
				"split_mm": 400,
				"children": [
					{"id": "rt", "kind": "leaf", "opening_type": "vasistas", "hinge_side": "bottom"},
					{"id": "rb", "kind": "leaf", "opening_type": "fixed"}
				]
			}
		]
	}`

	win := Window{
		OpeningWidthMM:  1800,
		OpeningHeightMM: 1500,
		OpeningType:     OpeningCustomLayout,
		LayoutJSON:      layoutJSON,
		Quantity:        2,
	}

	res, err := CalculateWindowGlassWithConfig(win, prof)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.HasCustomLayout {
		t.Fatalf("expected HasCustomLayout=true")
	}
	if len(res.Panes) != 3 {
		t.Fatalf("expected 3 panes, got %d", len(res.Panes))
	}
	if len(res.Mullions) != 2 {
		t.Fatalf("expected 2 mullions (1 vertical + 1 horizontal), got %d", len(res.Mullions))
	}
	// frameOuterW = 1800 - 24 = 1776, frameInnerW = 1776 - 128 = 1648
	// frameOuterH = 1500 - 24 = 1476, frameInnerH = 1476 - 128 = 1348
	if res.FrameInnerWMM != 1648 || res.FrameInnerHMM != 1348 {
		t.Fatalf("unexpected frame inner dims: %dx%d", res.FrameInnerWMM, res.FrameInnerHMM)
	}
	// Right bay width = 1648 - 82 - 700 = 866; bottom right height = 1348 - 82 - 400 = 866
	rb := res.Panes[2]
	// glassAllowance = 2*20 - 8 = 32 -> fixed glass = 866 + 32 = 898
	if rb.WidthMM != 898 || rb.HeightMM != 898 {
		t.Fatalf("expected bottom-right fixed glass 898x898, got %dx%d", rb.WidthMM, rb.HeightMM)
	}
	if res.TotalPaneCount != 6 {
		t.Fatalf("expected TotalPaneCount=6 (3 panes x 2 qty), got %d", res.TotalPaneCount)
	}
	if res.TotalProfileMtul <= 0 {
		t.Fatalf("expected positive TotalProfileMtul, got %f", res.TotalProfileMtul)
	}
}

func TestCalculateCustomLayoutWithThicknessOverrides(t *testing.T) {
	prof := DefaultPVCProfiles()[0] // wall=12, frame=64, sash=78, overlap=8, mullion=82, glassClear=8, glassRebate=20

	// Override top=100, bottom=20 (aluminum threshold), left=80, right=80, sash=105, mullion=110
	layoutJSON := `{
		"id": "root",
		"kind": "split",
		"axis": "vertical",
		"ratio": 0.5,
		"overrides": {
			"frame_top_mm": 100,
			"frame_bottom_mm": 20,
			"frame_left_mm": 80,
			"frame_right_mm": 80,
			"sash_width_mm": 105,
			"mullion_mm": 110
		},
		"children": [
			{"id": "l", "kind": "leaf", "opening_type": "fixed"},
			{"id": "r", "kind": "leaf", "opening_type": "tilt_turn", "hinge_side": "right"}
		]
	}`

	win := Window{
		OpeningWidthMM:  1600,
		OpeningHeightMM: 1500,
		OpeningType:     OpeningCustomLayout,
		LayoutJSON:      layoutJSON,
		Quantity:        1,
	}

	res, err := CalculateWindowGlassWithConfig(win, prof)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	// frameOuterW = 1600 - 24 = 1576 -> frameInnerW = 1576 - 80 - 80 = 1416
	// frameOuterH = 1500 - 24 = 1476 -> frameInnerH = 1476 - 100 - 20 = 1356
	if res.FrameInnerWMM != 1416 || res.FrameInnerHMM != 1356 {
		t.Fatalf("expected overridden frameInner 1416x1356, got %dx%d", res.FrameInnerWMM, res.FrameInnerHMM)
	}
	// Mullion deduct = 110 -> usableW = 1306 -> each bay = 653
	if len(res.Mullions) != 1 || res.Mullions[0].WidthMM != 110 {
		t.Fatalf("expected mullion width 110, got %+v", res.Mullions)
	}
	// Right operable sash: sw = 653 + 16 = 669, gw = 669 - 2*105 + 32 = 491
	if res.Panes[1].WidthMM != 491 {
		t.Fatalf("expected overridden door sash glass width 491, got %d", res.Panes[1].WidthMM)
	}
}
