package domain

import (
	"errors"
	"fmt"
	"math"
)

var (
	ErrInvalidDimensions = errors.New("pencere boşluk ölçüleri pozitif olmalıdır")
	ErrOpeningTooSmall   = errors.New("pencere boşluğu seçilen profil için çok küçük; net cam ölçüsü pozitif değil")
	ErrInvalidOpening    = errors.New("geçersiz açılım tipi")
	ErrInvalidQuantity   = errors.New("adet en az 1 olmalıdır")
)

func round3(v float64) float64 {
	return math.Round(v*1000) / 1000
}

func areaM2(wMM, hMM int) float64 {
	return round3(float64(wMM) * float64(hMM) / 1_000_000.0)
}

// CalculateWindowGlass computes outer frame, inner frame, and net glass cutting
// dimensions based on rough wall opening size, PVC profile deductions, and opening type.
func CalculateWindowGlass(openingWMM, openingHMM int, profile PVCProfile, openingType OpeningType, quantity int) (CalculationResult, error) {
	if openingWMM <= 0 || openingHMM <= 0 {
		return CalculationResult{}, ErrInvalidDimensions
	}
	if !ValidOpeningType(openingType) {
		return CalculationResult{}, ErrInvalidOpening
	}
	if quantity <= 0 {
		return CalculationResult{}, ErrInvalidQuantity
	}

	frameOuterW := openingWMM - 2*profile.WallClearanceMM
	frameOuterH := openingHMM - 2*profile.WallClearanceMM
	frameInnerW := frameOuterW - 2*profile.FrameWidthMM
	frameInnerH := frameOuterH - 2*profile.FrameWidthMM

	if frameInnerW <= 0 || frameInnerH <= 0 {
		return CalculationResult{}, ErrOpeningTooSmall
	}

	steps := []FormulaStep{
		{
			Label:      "Kasa Dış Eni",
			Expression: fmt.Sprintf("%d - 2 × %d (duvar boşluğu)", openingWMM, profile.WallClearanceMM),
			ResultMM:   frameOuterW,
		},
		{
			Label:      "Kasa Dış Boyu",
			Expression: fmt.Sprintf("%d - 2 × %d (duvar boşluğu)", openingHMM, profile.WallClearanceMM),
			ResultMM:   frameOuterH,
		},
		{
			Label:      "Kasa İç Boşluk Eni",
			Expression: fmt.Sprintf("%d - 2 × %d (kasa kalınlığı)", frameOuterW, profile.FrameWidthMM),
			ResultMM:   frameInnerW,
		},
		{
			Label:      "Kasa İç Boşluk Boyu",
			Expression: fmt.Sprintf("%d - 2 × %d (kasa kalınlığı)", frameOuterH, profile.FrameWidthMM),
			ResultMM:   frameInnerH,
		},
	}

	res := CalculationResult{
		OpeningWidthMM:   openingWMM,
		OpeningHeightMM:  openingHMM,
		FrameOuterWMM:    frameOuterW,
		FrameOuterHMM:    frameOuterH,
		FrameInnerWMM:    frameInnerW,
		FrameInnerHMM:    frameInnerH,
		OpeningTypeLabel: OpeningTypeLabelTR(openingType),
	}

	switch openingType {
	case OpeningFixed:
		gw := frameInnerW - profile.GlassClearanceMM
		gh := frameInnerH - profile.GlassClearanceMM
		if gw <= 0 || gh <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		steps = append(steps,
			FormulaStep{
				Label:      "Net Cam Eni (Sabit)",
				Expression: fmt.Sprintf("%d - %d (cam boşluğu)", frameInnerW, profile.GlassClearanceMM),
				ResultMM:   gw,
			},
			FormulaStep{
				Label:      "Net Cam Boyu (Sabit)",
				Expression: fmt.Sprintf("%d - %d (cam boşluğu)", frameInnerH, profile.GlassClearanceMM),
				ResultMM:   gh,
			},
		)
		res.Panes = []GlassPane{
			{Index: 1, Role: "Sabit Cam", WidthMM: gw, HeightMM: gh, AreaM2: areaM2(gw, gh), Operable: false},
		}

	case OpeningSingleCasement, OpeningTiltTurn, OpeningVasistas:
		sashOuterW := frameInnerW + 2*profile.SashOverlapMM
		sashOuterH := frameInnerH + 2*profile.SashOverlapMM
		gw := sashOuterW - 2*profile.SashWidthMM - profile.GlassClearanceMM
		gh := sashOuterH - 2*profile.SashWidthMM - profile.GlassClearanceMM
		if gw <= 0 || gh <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		steps = append(steps,
			FormulaStep{
				Label:      "Kanat Dış Eni",
				Expression: fmt.Sprintf("%d + 2 × %d (binme payı)", frameInnerW, profile.SashOverlapMM),
				ResultMM:   sashOuterW,
			},
			FormulaStep{
				Label:      "Kanat Dış Boyu",
				Expression: fmt.Sprintf("%d + 2 × %d (binme payı)", frameInnerH, profile.SashOverlapMM),
				ResultMM:   sashOuterH,
			},
			FormulaStep{
				Label:      "Net Cam Eni (Kanat)",
				Expression: fmt.Sprintf("%d - 2 × %d (kanat) - %d (cam boşluğu)", sashOuterW, profile.SashWidthMM, profile.GlassClearanceMM),
				ResultMM:   gw,
			},
			FormulaStep{
				Label:      "Net Cam Boyu (Kanat)",
				Expression: fmt.Sprintf("%d - 2 × %d (kanat) - %d (cam boşluğu)", sashOuterH, profile.SashWidthMM, profile.GlassClearanceMM),
				ResultMM:   gh,
			},
		)
		res.Panes = []GlassPane{
			{Index: 1, Role: OpeningTypeLabelTR(openingType), WidthMM: gw, HeightMM: gh, AreaM2: areaM2(gw, gh), Operable: true},
		}

	case OpeningDoubleCasement:
		res.HasMullion = true
		res.MullionWidthMM = profile.MullionWidthMM
		bayInnerW := (frameInnerW - profile.MullionWidthMM) / 2
		sashOuterW := bayInnerW + 2*profile.SashOverlapMM
		sashOuterH := frameInnerH + 2*profile.SashOverlapMM
		gw := sashOuterW - 2*profile.SashWidthMM - profile.GlassClearanceMM
		gh := sashOuterH - 2*profile.SashWidthMM - profile.GlassClearanceMM
		if bayInnerW <= 0 || gw <= 0 || gh <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		steps = append(steps,
			FormulaStep{
				Label:      "Göz İç Eni (Orta Kayıtlı)",
				Expression: fmt.Sprintf("(%d - %d orta kayıt) / 2", frameInnerW, profile.MullionWidthMM),
				ResultMM:   bayInnerW,
			},
			FormulaStep{
				Label:      "Kanat Dış Eni (x2)",
				Expression: fmt.Sprintf("%d + 2 × %d (binme payı)", bayInnerW, profile.SashOverlapMM),
				ResultMM:   sashOuterW,
			},
			FormulaStep{
				Label:      "Net Cam Eni (Her Kanat)",
				Expression: fmt.Sprintf("%d - 2 × %d (kanat) - %d (cam boşluğu)", sashOuterW, profile.SashWidthMM, profile.GlassClearanceMM),
				ResultMM:   gw,
			},
			FormulaStep{
				Label:      "Net Cam Boyu (Her Kanat)",
				Expression: fmt.Sprintf("(%d + 2 × %d) - 2 × %d - %d", frameInnerH, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassClearanceMM),
				ResultMM:   gh,
			},
		)
		paneArea := areaM2(gw, gh)
		res.Panes = []GlassPane{
			{Index: 1, Role: "Sol Kanat", WidthMM: gw, HeightMM: gh, AreaM2: paneArea, Operable: true},
			{Index: 2, Role: "Sağ Kanat", WidthMM: gw, HeightMM: gh, AreaM2: paneArea, Operable: true},
		}

	case OpeningFixedPlusSash:
		res.HasMullion = true
		res.MullionWidthMM = profile.MullionWidthMM
		bayInnerW := (frameInnerW - profile.MullionWidthMM) / 2
		fixedGW := bayInnerW - profile.GlassClearanceMM
		fixedGH := frameInnerH - profile.GlassClearanceMM

		sashOuterW := bayInnerW + 2*profile.SashOverlapMM
		sashOuterH := frameInnerH + 2*profile.SashOverlapMM
		sashGW := sashOuterW - 2*profile.SashWidthMM - profile.GlassClearanceMM
		sashGH := sashOuterH - 2*profile.SashWidthMM - profile.GlassClearanceMM

		if bayInnerW <= 0 || fixedGW <= 0 || fixedGH <= 0 || sashGW <= 0 || sashGH <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		steps = append(steps,
			FormulaStep{
				Label:      "Göz İç Eni (Orta Kayıtlı)",
				Expression: fmt.Sprintf("(%d - %d orta kayıt) / 2", frameInnerW, profile.MullionWidthMM),
				ResultMM:   bayInnerW,
			},
			FormulaStep{
				Label:      "Sabit Göz Cam Ölçüsü",
				Expression: fmt.Sprintf("(%d - %d) × (%d - %d)", bayInnerW, profile.GlassClearanceMM, frameInnerH, profile.GlassClearanceMM),
				ResultMM:   fixedGW,
			},
			FormulaStep{
				Label:      "Açılır Kanat Cam Eni",
				Expression: fmt.Sprintf("(%d + 2×%d) - 2×%d - %d", bayInnerW, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassClearanceMM),
				ResultMM:   sashGW,
			},
			FormulaStep{
				Label:      "Açılır Kanat Cam Boyu",
				Expression: fmt.Sprintf("(%d + 2×%d) - 2×%d - %d", frameInnerH, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassClearanceMM),
				ResultMM:   sashGH,
			},
		)
		res.Panes = []GlassPane{
			{Index: 1, Role: "Sabit Göz", WidthMM: fixedGW, HeightMM: fixedGH, AreaM2: areaM2(fixedGW, fixedGH), Operable: false},
			{Index: 2, Role: "Açılır Kanat", WidthMM: sashGW, HeightMM: sashGH, AreaM2: areaM2(sashGW, sashGH), Operable: true},
		}
	}

	var singleM2 float64
	for _, p := range res.Panes {
		singleM2 += p.AreaM2
	}

	// Calculate PVC profile running meters (mtül) per window × quantity
	qtyF := float64(quantity)
	frameMtulSingle := 2.0 * float64(frameOuterW+frameOuterH) / 1000.0
	mullionMtulSingle := 0.0
	if res.HasMullion {
		mullionMtulSingle = float64(frameInnerH) / 1000.0
	}
	sashMtulSingle := 0.0
	switch openingType {
	case OpeningSingleCasement, OpeningTiltTurn, OpeningVasistas:
		sashW := frameInnerW + 2*profile.SashOverlapMM
		sashH := frameInnerH + 2*profile.SashOverlapMM
		sashMtulSingle = 2.0 * float64(sashW+sashH) / 1000.0
	case OpeningDoubleCasement:
		bayW := (frameInnerW - profile.MullionWidthMM) / 2
		sashW := bayW + 2*profile.SashOverlapMM
		sashH := frameInnerH + 2*profile.SashOverlapMM
		sashMtulSingle = 2.0 * (2.0 * float64(sashW+sashH) / 1000.0)
	case OpeningFixedPlusSash:
		bayW := (frameInnerW - profile.MullionWidthMM) / 2
		sashW := bayW + 2*profile.SashOverlapMM
		sashH := frameInnerH + 2*profile.SashOverlapMM
		sashMtulSingle = 2.0 * float64(sashW+sashH) / 1000.0
	}

	res.FrameMtul = round2(frameMtulSingle * qtyF)
	res.MullionMtul = round2(mullionMtulSingle * qtyF)
	res.SashMtul = round2(sashMtulSingle * qtyF)
	res.TotalProfileMtul = round2(res.FrameMtul + res.MullionMtul + res.SashMtul)

	res.SingleWindowM2 = round3(singleM2)
	res.TotalGlassM2 = round3(singleM2 * qtyF)
	res.TotalPaneCount = len(res.Panes) * quantity
	res.FormulaSteps = steps
	return res, nil
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

