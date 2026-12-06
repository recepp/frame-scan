package domain

import (
	"errors"
	"testing"
)

func testRehauProfile() PVCProfile {
	return DefaultPVCProfiles()[0] // Rehau Euro-Design 70: wall=12, frame=64, sash=78, overlap=8, mullion=82, glassClear=8
}

func TestCalculateWindowGlass_Fixed(t *testing.T) {
	p := testRehauProfile()
	res, err := CalculateWindowGlass(1200, 1400, p, OpeningFixed, 2)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// Frame outer: 1200 - 24 = 1176, 1400 - 24 = 1376
	// Frame inner: 1176 - 128 = 1048, 1376 - 128 = 1248
	// Glass: 1048 - 8 = 1040, 1248 - 8 = 1240
	if res.FrameOuterWMM != 1176 || res.FrameOuterHMM != 1376 {
		t.Fatalf("unexpected frame outer: %dx%d", res.FrameOuterWMM, res.FrameOuterHMM)
	}
	if len(res.Panes) != 1 {
		t.Fatalf("expected 1 pane, got %d", len(res.Panes))
	}
	if res.Panes[0].WidthMM != 1040 || res.Panes[0].HeightMM != 1240 {
		t.Fatalf("expected glass 1040x1240, got %dx%d", res.Panes[0].WidthMM, res.Panes[0].HeightMM)
	}
	if res.TotalPaneCount != 2 {
		t.Fatalf("expected total pane count 2, got %d", res.TotalPaneCount)
	}
	if res.SingleWindowM2 != 1.29 {
		t.Fatalf("expected single window m2 1.29, got %v", res.SingleWindowM2)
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
	// Glass: 864 - 156 - 8 = 700, 1164 - 156 - 8 = 1000
	if len(res.Panes) != 1 {
		t.Fatalf("expected 1 pane, got %d", len(res.Panes))
	}
	if res.Panes[0].WidthMM != 700 || res.Panes[0].HeightMM != 1000 {
		t.Fatalf("expected glass 700x1000, got %dx%d", res.Panes[0].WidthMM, res.Panes[0].HeightMM)
	}
	if res.SingleWindowM2 != 0.7 {
		t.Fatalf("expected 0.7 m2, got %v", res.SingleWindowM2)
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
	// Glass per pane: 799 - 156 - 8 = 635, 1364 - 156 - 8 = 1200
	if !res.HasMullion {
		t.Fatalf("expected HasMullion=true")
	}
	if len(res.Panes) != 2 {
		t.Fatalf("expected 2 panes, got %d", len(res.Panes))
	}
	for i, pane := range res.Panes {
		if pane.WidthMM != 635 || pane.HeightMM != 1200 {
			t.Fatalf("pane %d: expected 635x1200, got %dx%d", i, pane.WidthMM, pane.HeightMM)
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
	// Fixed pane: 783 - 8 = 775, 1348 - 8 = 1340
	// Sash pane: 635 x 1200
	if len(res.Panes) != 2 {
		t.Fatalf("expected 2 panes, got %d", len(res.Panes))
	}
	if res.Panes[0].WidthMM != 775 || res.Panes[0].HeightMM != 1340 {
		t.Fatalf("expected fixed pane 775x1340, got %dx%d", res.Panes[0].WidthMM, res.Panes[0].HeightMM)
	}
	if res.Panes[1].WidthMM != 635 || res.Panes[1].HeightMM != 1200 {
		t.Fatalf("expected sash pane 635x1200, got %dx%d", res.Panes[1].WidthMM, res.Panes[1].HeightMM)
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

