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
		Columns:          1,
		OpeningTypeLabel: OpeningTypeLabelTR(openingType),
	}

	sashDims := func(bayW, bayH int) (int, int, int, int) {
		sw := bayW + 2*profile.SashOverlapMM
		sh := bayH + 2*profile.SashOverlapMM
		gw := sw - 2*profile.SashWidthMM - profile.GlassClearanceMM
		gh := sh - 2*profile.SashWidthMM - profile.GlassClearanceMM
		return sw, sh, gw, gh
	}

	mullionMtulSingle := 0.0
	sashMtulSingle := 0.0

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
		sashOuterW, sashOuterH, gw, gh := sashDims(frameInnerW, frameInnerH)
		if gw <= 0 || gh <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		sashMtulSingle = 2.0 * float64(sashOuterW+sashOuterH) / 1000.0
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

	case OpeningDoubleCasement, OpeningSlidingDouble:
		res.HasMullion = openingType == OpeningDoubleCasement
		if res.HasMullion {
			res.MullionCount = 1
			res.MullionWidthMM = profile.MullionWidthMM
			mullionMtulSingle = float64(frameInnerH) / 1000.0
		}
		res.Columns = 2

		mullionDeduct := 0
		if res.HasMullion {
			mullionDeduct = profile.MullionWidthMM
		}
		bayInnerW := (frameInnerW - mullionDeduct) / 2
		sashOuterW, sashOuterH, gw, gh := sashDims(bayInnerW, frameInnerH)
		if bayInnerW <= 0 || gw <= 0 || gh <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		sashMtulSingle = 2.0 * (2.0 * float64(sashOuterW+sashOuterH) / 1000.0)
		steps = append(steps,
			FormulaStep{
				Label:      "Göz İç Eni (2 Kanat)",
				Expression: fmt.Sprintf("(%d - %d) / 2", frameInnerW, mullionDeduct),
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
		leftRole, rightRole := "Sol Kanat", "Sağ Kanat"
		if openingType == OpeningSlidingDouble {
			leftRole, rightRole = "Sol Sürme Kanat", "Sağ Sürme Kanat"
		}
		res.Panes = []GlassPane{
			{Index: 1, Role: leftRole, WidthMM: gw, HeightMM: gh, AreaM2: paneArea, Operable: true},
			{Index: 2, Role: rightRole, WidthMM: gw, HeightMM: gh, AreaM2: paneArea, Operable: true},
		}

	case OpeningFixedPlusSash:
		res.HasMullion = true
		res.MullionCount = 1
		res.Columns = 2
		res.MullionWidthMM = profile.MullionWidthMM
		mullionMtulSingle = float64(frameInnerH) / 1000.0

		bayInnerW := (frameInnerW - profile.MullionWidthMM) / 2
		fixedGW := bayInnerW - profile.GlassClearanceMM
		fixedGH := frameInnerH - profile.GlassClearanceMM
		sashOuterW, sashOuterH, sashGW, sashGH := sashDims(bayInnerW, frameInnerH)

		if bayInnerW <= 0 || fixedGW <= 0 || fixedGH <= 0 || sashGW <= 0 || sashGH <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		sashMtulSingle = 2.0 * float64(sashOuterW+sashOuterH) / 1000.0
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

	case OpeningTripleCenterSash:
		res.HasMullion = true
		res.MullionCount = 2
		res.Columns = 3
		res.MullionWidthMM = profile.MullionWidthMM
		mullionMtulSingle = 2.0 * float64(frameInnerH) / 1000.0

		bayInnerW := (frameInnerW - 2*profile.MullionWidthMM) / 3
		fixedGW := bayInnerW - profile.GlassClearanceMM
		fixedGH := frameInnerH - profile.GlassClearanceMM
		sashOuterW, sashOuterH, sashGW, sashGH := sashDims(bayInnerW, frameInnerH)

		if bayInnerW <= 0 || fixedGW <= 0 || fixedGH <= 0 || sashGW <= 0 || sashGH <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		sashMtulSingle = 2.0 * float64(sashOuterW+sashOuterH) / 1000.0
		steps = append(steps,
			FormulaStep{
				Label:      "Göz İç Eni (3 Göz, 2 Kayıt)",
				Expression: fmt.Sprintf("(%d - 2×%d orta kayıt) / 3", frameInnerW, profile.MullionWidthMM),
				ResultMM:   bayInnerW,
			},
			FormulaStep{
				Label:      "Yan Sabit Camlar (x2)",
				Expression: fmt.Sprintf("(%d - %d) × (%d - %d)", bayInnerW, profile.GlassClearanceMM, frameInnerH, profile.GlassClearanceMM),
				ResultMM:   fixedGW,
			},
			FormulaStep{
				Label:      "Orta Açılır Kanat Cam Eni",
				Expression: fmt.Sprintf("(%d + 2×%d) - 2×%d - %d", bayInnerW, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassClearanceMM),
				ResultMM:   sashGW,
			},
		)
		res.Panes = []GlassPane{
			{Index: 1, Role: "Sol Sabit", WidthMM: fixedGW, HeightMM: fixedGH, AreaM2: areaM2(fixedGW, fixedGH), Operable: false},
			{Index: 2, Role: "Orta Açılır", WidthMM: sashGW, HeightMM: sashGH, AreaM2: areaM2(sashGW, sashGH), Operable: true},
			{Index: 3, Role: "Sağ Sabit", WidthMM: fixedGW, HeightMM: fixedGH, AreaM2: areaM2(fixedGW, fixedGH), Operable: false},
		}

	case OpeningFrenchSingle, OpeningFrenchDouble, OpeningFrenchTriple:
		// Standard Turkish French balcony: lower fixed parapet (~35% height, clamped 500..850mm) + horizontal transom + upper bays
		res.HasTransom = true
		res.MullionWidthMM = profile.MullionWidthMM
		lowerH := int(math.Round(float64(frameInnerH) * 0.36))
		if lowerH > 800 {
			lowerH = 800
		}
		if lowerH < 250 {
			lowerH = frameInnerH / 3
		}
		upperH := frameInnerH - profile.MullionWidthMM - lowerH
		if upperH <= 0 || lowerH <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		res.LowerBayHeightMM = lowerH

		// Horizontal transom bar length
		mullionMtulSingle = float64(frameInnerW) / 1000.0

		// Bottom fixed glass pane (full width)
		botGW := frameInnerW - profile.GlassClearanceMM
		botGH := lowerH - profile.GlassClearanceMM
		if botGW <= 0 || botGH <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}

		steps = append(steps,
			FormulaStep{
				Label:      "Alt Sabit Parapet Yüksekliği",
				Expression: fmt.Sprintf("Fransız yatay kayıt altı (~%d mm)", lowerH),
				ResultMM:   lowerH,
			},
			FormulaStep{
				Label:      "Üst Açılım Bölgesi Yüksekliği",
				Expression: fmt.Sprintf("%d - %d (yatay kayıt) - %d (alt sabit)", frameInnerH, profile.MullionWidthMM, lowerH),
				ResultMM:   upperH,
			},
		)

		switch openingType {
		case OpeningFrenchSingle:
			res.Columns = 1
			sashOuterW, sashOuterH, gw, gh := sashDims(frameInnerW, upperH)
			if gw <= 0 || gh <= 0 {
				return CalculationResult{}, ErrOpeningTooSmall
			}
			sashMtulSingle = 2.0 * float64(sashOuterW+sashOuterH) / 1000.0
			steps = append(steps,
				FormulaStep{
					Label:      "Üst Kanat Net Cam",
					Expression: fmt.Sprintf("(%d+2×%d)-2×%d-%d × (%d+2×%d)-2×%d-%d", frameInnerW, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassClearanceMM, upperH, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassClearanceMM),
					ResultMM:   gw,
				},
			)
			res.Panes = []GlassPane{
				{Index: 1, Role: "Üst Kanat (Çift Açılım)", WidthMM: gw, HeightMM: gh, AreaM2: areaM2(gw, gh), Operable: true},
				{Index: 2, Role: "Alt Sabit (Fransız)", WidthMM: botGW, HeightMM: botGH, AreaM2: areaM2(botGW, botGH), Operable: false},
			}

		case OpeningFrenchDouble:
			res.HasMullion = true
			res.MullionCount = 1
			res.Columns = 2
			mullionMtulSingle += float64(upperH) / 1000.0

			bayW := (frameInnerW - profile.MullionWidthMM) / 2
			sashOuterW, sashOuterH, gw, gh := sashDims(bayW, upperH)
			if bayW <= 0 || gw <= 0 || gh <= 0 {
				return CalculationResult{}, ErrOpeningTooSmall
			}
			sashMtulSingle = 2.0 * (2.0 * float64(sashOuterW+sashOuterH) / 1000.0)
			steps = append(steps,
				FormulaStep{
					Label:      "Üst Göz Eni (2 Kanat)",
					Expression: fmt.Sprintf("(%d - %d dikey kayıt) / 2", frameInnerW, profile.MullionWidthMM),
					ResultMM:   bayW,
				},
				FormulaStep{
					Label:      "Üst Kanatlar Net Cam (x2)",
					Expression: fmt.Sprintf("%d × %d mm", gw, gh),
					ResultMM:   gw,
				},
			)
			pArea := areaM2(gw, gh)
			res.Panes = []GlassPane{
				{Index: 1, Role: "Üst Sol Kanat", WidthMM: gw, HeightMM: gh, AreaM2: pArea, Operable: true},
				{Index: 2, Role: "Üst Sağ Kanat", WidthMM: gw, HeightMM: gh, AreaM2: pArea, Operable: true},
				{Index: 3, Role: "Alt Sabit (Fransız)", WidthMM: botGW, HeightMM: botGH, AreaM2: areaM2(botGW, botGH), Operable: false},
			}

		case OpeningFrenchTriple:
			res.HasMullion = true
			res.MullionCount = 2
			res.Columns = 3
			mullionMtulSingle += 2.0 * float64(upperH) / 1000.0

			bayW := (frameInnerW - 2*profile.MullionWidthMM) / 3
			fixedGW := bayW - profile.GlassClearanceMM
			fixedGH := upperH - profile.GlassClearanceMM
			sashOuterW, sashOuterH, sashGW, sashGH := sashDims(bayW, upperH)
			if bayW <= 0 || fixedGW <= 0 || fixedGH <= 0 || sashGW <= 0 || sashGH <= 0 {
				return CalculationResult{}, ErrOpeningTooSmall
			}
			sashMtulSingle = 2.0 * float64(sashOuterW+sashOuterH) / 1000.0
			steps = append(steps,
				FormulaStep{
					Label:      "Üst Göz Eni (3 Göz, 2 Kayıt)",
					Expression: fmt.Sprintf("(%d - 2×%d dikey kayıt) / 3", frameInnerW, profile.MullionWidthMM),
					ResultMM:   bayW,
				},
				FormulaStep{
					Label:      "Üst Orta Kanat Net Cam",
					Expression: fmt.Sprintf("%d × %d mm", sashGW, sashGH),
					ResultMM:   sashGW,
				},
			)
			res.Panes = []GlassPane{
				{Index: 1, Role: "Üst Sol Sabit", WidthMM: fixedGW, HeightMM: fixedGH, AreaM2: areaM2(fixedGW, fixedGH), Operable: false},
				{Index: 2, Role: "Üst Orta Kanat", WidthMM: sashGW, HeightMM: sashGH, AreaM2: areaM2(sashGW, sashGH), Operable: true},
				{Index: 3, Role: "Üst Sağ Sabit", WidthMM: fixedGW, HeightMM: fixedGH, AreaM2: areaM2(fixedGW, fixedGH), Operable: false},
				{Index: 4, Role: "Alt Sabit (Fransız)", WidthMM: botGW, HeightMM: botGH, AreaM2: areaM2(botGW, botGH), Operable: false},
			}
		}
	}

	var singleM2 float64
	for _, p := range res.Panes {
		singleM2 += p.AreaM2
	}

	// Calculate PVC profile running meters (mtül) per window × quantity
	qtyF := float64(quantity)
	frameMtulSingle := 2.0 * float64(frameOuterW+frameOuterH) / 1000.0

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

