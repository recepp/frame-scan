package domain

import "testing"

func TestWCDoorWithAluminumThresholdAndPanel(t *testing.T) {
	prof := DefaultPVCProfiles()[0]
	wcLayout := `{"id":"leaf1","kind":"leaf","opening_type":"single_casement","hinge_side":"left","glass_type":"Sandviç Panel (Lambri)"}`

	res, err := CalculateWindowGlassWithConfig(Window{
		OpeningWidthMM:  800,
		OpeningHeightMM: 2050,
		OpeningType:     OpeningCustomLayout,
		UnitType:        UnitTypeDoor,
		DoorSubtype:     DoorSubtypeWC,
		ThresholdType:   ThresholdAluminum,
		LayoutJSON:      wcLayout,
		Quantity:        2,
	}, prof)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.TotalGlassM2 != 0 {
		t.Fatalf("expected 0 glass m2 for full-lambri WC door, got %v", res.TotalGlassM2)
	}
	if res.TotalPanelM2 <= 0 {
		t.Fatalf("expected positive panel m2 for full-lambri WC door, got %v", res.TotalPanelM2)
	}
	if res.ThresholdMtul <= 0 {
		t.Fatalf("expected positive aluminum threshold mtul, got %v", res.ThresholdMtul)
	}
	// Verify 3-sided frame deduction: frameInnerH = frameOuterH - FrameWidthMM - 20
	wantInnerH := res.FrameOuterHMM - prof.FrameWidthMM - 20
	if res.FrameInnerHMM != wantInnerH {
		t.Fatalf("expected FrameInnerHMM=%d, got %d", wantInnerH, res.FrameInnerHMM)
	}
}

func TestBathroomDoorSplitGlassAndPanel(t *testing.T) {
	prof := DefaultPVCProfiles()[0]
	bathLayout := `{"id":"s1","kind":"split","axis":"horizontal","ratio":0.42,"mullion_type":"standard","children":[{"id":"l1","kind":"leaf","opening_type":"single_casement","hinge_side":"left","glass_type":"4+16+4 Buzlu Isıcam"},{"id":"l2","kind":"leaf","opening_type":"panel","glass_type":"Sandviç Panel (Lambri)"}]}`

	res, err := CalculateWindowGlassWithConfig(Window{
		OpeningWidthMM:  800,
		OpeningHeightMM: 2050,
		OpeningType:     OpeningCustomLayout,
		UnitType:        UnitTypeDoor,
		DoorSubtype:     DoorSubtypeBathroom,
		ThresholdType:   ThresholdAluminum,
		LayoutJSON:      bathLayout,
		Quantity:        1,
	}, prof)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.TotalGlassM2 <= 0 {
		t.Fatalf("expected positive glass m2 for top frosted pane, got %v", res.TotalGlassM2)
	}
	if res.TotalPanelM2 <= 0 {
		t.Fatalf("expected positive panel m2 for bottom lambri pane, got %v", res.TotalPanelM2)
	}
	if res.TotalPaneCount != 1 {
		t.Fatalf("expected 1 glass pane (panel excluded), got %d", res.TotalPaneCount)
	}
}

func TestAccessoriesParsingAndCatalog(t *testing.T) {
	cat := DefaultAccessoryCatalog()
	if len(cat) < 10 {
		t.Fatalf("expected rich accessory catalog, got %d items", len(cat))
	}
	items, err := ParseAccessoriesJSON(`[{"code":"wc_kilit_kol","name":"WC Kilit","category":"kilit_kol","unit":"adet","quantity":1,"unit_price":650}]`)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(items) != 1 || items[0].UnitPrice != 650 {
		t.Fatalf("unexpected parsed items: %+v", items)
	}
}
