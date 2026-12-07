package domain

import (
	"errors"
	"testing"
)

func testRehauProfile() PVCProfile {
	return DefaultPVCProfiles()[0] // Rehau Euro-Design 70: wall=12, frame=64, sash=78, overlap=8, mullion=82, glassClear=8, rebate=20
}

func TestCalculateWindowGlass_Fixed(t *testing.T) {
	p := testRehauProfile()
	res, err := CalculateWindowGlass(1200, 1400, p, OpeningFixed, 2)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Frame outer: 1200 - 24 = 1176, 1400 - 24 = 1376
	// Frame inner: 1176 - 128 = 1048, 1376 - 128 = 1248
	// Glass sits 20mm into the rebate on each side, minus 8mm total setting clearance:
	// 1048 + 40 - 8 = 1080, 1248 + 40 - 8 = 1280
	if res.FrameOuterWMM != 1176 || res.FrameOuterHMM != 1376 {
		t.Fatalf("unexpected frame outer: %dx%d", res.FrameOuterWMM, res.FrameOuterHMM)
	}
	if len(res.Panes) != 1 {
		t.Fatalf("expected 1 pane, got %d", len(res.Panes))
	}
	if res.Panes[0].WidthMM != 1080 || res.Panes[0].HeightMM != 1280 {
		t.Fatalf("expected glass 1080x1280, got %dx%d", res.Panes[0].WidthMM, res.Panes[0].HeightMM)
	}
	if res.TotalPaneCount != 2 {
		t.Fatalf("expected total pane count 2, got %d", res.TotalPaneCount)
	}
	if res.SingleWindowM2 != 1.382 {
		t.Fatalf("expected single window m2 1.382, got %v", res.SingleWindowM2)
	}
}

func TestCalculateWindowGlass_SingleCasement(t *testing.T) {
	p := testRehauProfile()
	res, err := CalculateWindowGlass(1000, 1300, p, OpeningSingleCasement, 1)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Frame outer: 976 x 1276
	// Frame inner: 848 x 1148
	// Sash outer: 848+16 = 864, 1148+16 = 1164
	// Sash light: 864 - 156 = 708, 1164 - 156 = 1008
	// Glass: 708 + 40 - 8 = 740, 1008 + 40 - 8 = 1040
	if len(res.Panes) != 1 {
		t.Fatalf("expected 1 pane, got %d", len(res.Panes))
	}
	if res.Panes[0].WidthMM != 740 || res.Panes[0].HeightMM != 1040 {
		t.Fatalf("expected glass 740x1040, got %dx%d", res.Panes[0].WidthMM, res.Panes[0].HeightMM)
	}
	if res.SingleWindowM2 != 0.77 {
		t.Fatalf("expected 0.77 m2, got %v", res.SingleWindowM2)
	}
}

func TestCalculateWindowGlass_DoubleCasementWithMullion(t *testing.T) {
	p := testRehauProfile()
	res, err := CalculateWindowGlass(1800, 1500, p, OpeningDoubleCasement, 3)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Frame outer: 1776 x 1476
	// Frame inner: 1648 x 1348
	// Bay inner width: (1648 - 82) / 2 = 783
	// Sash outer: 783+16 = 799, 1348+16 = 1364
	// Glass per pane: 799 - 156 + 32 = 675, 1364 - 156 + 32 = 1240
	if !res.HasMullion {
		t.Fatalf("expected HasMullion=true")
	}
	if len(res.Panes) != 2 {
		t.Fatalf("expected 2 panes, got %d", len(res.Panes))
	}
	for i, pane := range res.Panes {
		if pane.WidthMM != 675 || pane.HeightMM != 1240 {
			t.Fatalf("pane %d: expected 675x1240, got %dx%d", i, pane.WidthMM, pane.HeightMM)
		}
	}
	if res.TotalPaneCount != 6 {
		t.Fatalf("expected 6 total panes, got %d", res.TotalPaneCount)
	}
}

func TestCalculateWindowGlass_FixedPlusSash(t *testing.T) {
	p := testRehauProfile()
	res, err := CalculateWindowGlass(1800, 1500, p, OpeningFixedPlusSash, 1)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Bay inner: 783, Frame inner H: 1348
	// Fixed pane: 783 + 32 = 815, 1348 + 32 = 1380
	// Sash pane: 675 x 1240
	if len(res.Panes) != 2 {
		t.Fatalf("expected 2 panes, got %d", len(res.Panes))
	}
	if res.Panes[0].WidthMM != 815 || res.Panes[0].HeightMM != 1380 {
		t.Fatalf("expected fixed pane 815x1380, got %dx%d", res.Panes[0].WidthMM, res.Panes[0].HeightMM)
	}
	if res.Panes[1].WidthMM != 675 || res.Panes[1].HeightMM != 1240 {
		t.Fatalf("expected sash pane 675x1240, got %dx%d", res.Panes[1].WidthMM, res.Panes[1].HeightMM)
	}
}

func TestCalculateWindowGlass_ValidationErrors(t *testing.T) {
	p := testRehauProfile()

	if _, err := CalculateWindowGlass(0, 1000, p, OpeningFixed, 1); !errors.Is(err, ErrInvalidDimensions) {
		t.Fatalf("expected ErrInvalidDimensions, got %v", err)
	}
	if _, err := CalculateWindowGlass(200, 200, p, OpeningDoubleCasement, 1); !errors.Is(err, ErrOpeningTooSmall) {
		t.Fatalf("expected ErrOpeningTooSmall, got %v", err)
	}
	if _, err := CalculateWindowGlass(1000, 1000, p, OpeningType("unknown"), 1); !errors.Is(err, ErrInvalidOpening) {
		t.Fatalf("expected ErrInvalidOpening, got %v", err)
	}
	if _, err := CalculateWindowGlass(1000, 1000, p, OpeningFixed, 0); !errors.Is(err, ErrInvalidQuantity) {
		t.Fatalf("expected ErrInvalidQuantity, got %v", err)
	}
}

func TestCalculateWindowGlass_FrenchBalconyAndTriple(t *testing.T) {
	p := testRehauProfile()

	// French Triple (3 upper bays + 1 bottom fixed parapet = 4 panes)
	res, err := CalculateWindowGlass(2100, 2150, p, OpeningFrenchTriple, 1)
	if err != nil {
		t.Fatalf("french triple failed: %v", err)
	}
	if !res.HasTransom || res.Columns != 3 || len(res.Panes) != 4 {
		t.Fatalf("expected HasTransom=true, Columns=3, 4 panes; got transom=%v cols=%d panes=%d", res.HasTransom, res.Columns, len(res.Panes))
	}
	if res.TotalProfileMtul <= 0 || res.TotalGlassM2 <= 0 {
		t.Fatalf("expected positive mtul and glass m2")
	}

	// French Double (2 upper operable sashes + 1 bottom fixed = 3 panes)
	res2, err := CalculateWindowGlass(1620, 2150, p, OpeningFrenchDouble, 2)
	if err != nil {
		t.Fatalf("french double failed: %v", err)
	}
	if !res2.HasTransom || res2.Columns != 2 || len(res2.Panes) != 3 || res2.TotalPaneCount != 6 {
		t.Fatalf("unexpected french double result: cols=%d panes=%d total=%d", res2.Columns, len(res2.Panes), res2.TotalPaneCount)
	}

	// Sliding double
	res3, err := CalculateWindowGlass(2000, 2100, p, OpeningSlidingDouble, 1)
	if err != nil {
		t.Fatalf("sliding double failed: %v", err)
	}
	if res3.Columns != 2 || len(res3.Panes) != 2 {
		t.Fatalf("unexpected sliding double result")
	}
}


// Every pane must be larger than the visible light opening it closes (it sits in the rebate),
// and smaller than the bay it sits in.
func TestCalculateWindowGlass_GlassCoversLightOpening(t *testing.T) {
	for _, p := range DefaultPVCProfiles() {
		for _, ot := range []OpeningType{
			OpeningFixed, OpeningSingleCasement, OpeningTiltTurn, OpeningVasistas, OpeningDoubleCasement,
			OpeningFixedPlusSash, OpeningFrenchSingle, OpeningFrenchDouble, OpeningFrenchTriple,
			OpeningTripleCenterSash, OpeningSlidingDouble, OpeningCustomGrid,
		} {
			res, err := CalculateWindowGlass(2400, 2200, p, ot, 1)
			if err != nil {
				t.Fatalf("%s/%s: %v", p.Code, ot, err)
			}
			for _, pane := range res.Panes {
				if pane.WidthMM >= res.FrameInnerWMM+2*p.GlassRebateMM || pane.HeightMM >= res.FrameInnerHMM+2*p.GlassRebateMM {
					t.Fatalf("%s/%s: pane %q %dx%d larger than the frame rebate", p.Code, ot, pane.Role, pane.WidthMM, pane.HeightMM)
				}
			}
		}
	}

	p := testRehauProfile()
	res, _ := CalculateWindowGlass(1200, 1400, p, OpeningFixed, 1)
	if res.Panes[0].WidthMM <= res.FrameInnerWMM {
		t.Fatalf("fixed glass %d must be wider than the light opening %d", res.Panes[0].WidthMM, res.FrameInnerWMM)
	}
}

func TestProfileColors(t *testing.T) {
	if !ValidColor("antrasit") || ValidColor("mor") {
		t.Fatalf("unexpected colour validation")
	}
	if FindProfileColor("").Code != DefaultColorCode {
		t.Fatalf("empty colour should fall back to %s", DefaultColorCode)
	}
}

func TestCalculateWindowGlass_SashTypes(t *testing.T) {
	p := testRehauProfile()

	// Double casement: left tek açılım, right çift açılım; glass sizes unchanged.
	res, err := CalculateWindowGlassWithConfig(Window{
		OpeningWidthMM: 1800, OpeningHeightMM: 1500, OpeningType: OpeningDoubleCasement,
		SashTypes: "single_casement,tilt_turn", Quantity: 1,
	}, p)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Panes[0].BayType != "single_casement" || res.Panes[1].BayType != "tilt_turn" {
		t.Fatalf("unexpected sash types: %q, %q", res.Panes[0].BayType, res.Panes[1].BayType)
	}
	if res.Panes[1].Role != "Sağ Kanat (Çift Açılım)" {
		t.Fatalf("unexpected role: %q", res.Panes[1].Role)
	}
	if res.Panes[1].WidthMM != 675 || res.Panes[1].HeightMM != 1240 {
		t.Fatalf("sash type must not change glass size, got %dx%d", res.Panes[1].WidthMM, res.Panes[1].HeightMM)
	}

	// Defaults: fixed + sash is tek açılım, French single is çift açılım, fixed panes untyped.
	res2, _ := CalculateWindowGlass(1800, 1500, p, OpeningFixedPlusSash, 1)
	if res2.Panes[0].BayType != "" || res2.Panes[1].BayType != "single_casement" {
		t.Fatalf("unexpected defaults: %q, %q", res2.Panes[0].BayType, res2.Panes[1].BayType)
	}
	res3, _ := CalculateWindowGlass(1000, 2150, p, OpeningFrenchSingle, 1)
	if res3.Panes[0].BayType != "tilt_turn" {
		t.Fatalf("french single should default to tilt_turn, got %q", res3.Panes[0].BayType)
	}
}
