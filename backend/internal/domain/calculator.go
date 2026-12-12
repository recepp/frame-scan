package domain

import (
	"errors"
	"fmt"
	"math"
	"strings"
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

// CalculateWindowGlass computes dimensions using preset opening types.
func CalculateWindowGlass(openingWMM, openingHMM int, profile PVCProfile, openingType OpeningType, quantity int) (CalculationResult, error) {
	return CalculateWindowGlassWithConfig(Window{
		OpeningWidthMM:  openingWMM,
		OpeningHeightMM: openingHMM,
		OpeningType:     openingType,
		Quantity:        quantity,
	}, profile)
}

// CalculateWindowGlassWithConfig computes outer frame, inner frame, PVC mtül, and net glass
// cutting dimensions, supporting both preset opening types and parametric 1..6 bay grids.
func CalculateWindowGlassWithConfig(win Window, profile PVCProfile) (CalculationResult, error) {
	openingWMM := win.OpeningWidthMM
	openingHMM := win.OpeningHeightMM
	openingType := win.OpeningType
	quantity := win.Quantity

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

	bottomDeduct := profile.FrameWidthMM
	bottomDeductLabel := "kasa kalınlığı"
	threeSidedFrame := false
	thresholdMtulSingle := 0.0
	switch win.ThresholdType {
	case ThresholdAluminum:
		bottomDeduct = 20
		bottomDeductLabel = "alüminyum eşik (20mm)"
		threeSidedFrame = true
		thresholdMtulSingle = float64(frameOuterW) / 1000.0
	case ThresholdNone:
		bottomDeduct = 0
		bottomDeductLabel = "eşiksiz (0mm)"
		threeSidedFrame = true
	}
	frameInnerH := frameOuterH - profile.FrameWidthMM - bottomDeduct

	if frameInnerW <= 0 || frameInnerH <= 0 {
		return CalculationResult{}, ErrOpeningTooSmall
	}

	heightInnerExpr := fmt.Sprintf("%d - 2 × %d (kasa kalınlığı)", frameOuterH, profile.FrameWidthMM)
	if threeSidedFrame {
		heightInnerExpr = fmt.Sprintf("%d - %d (üst kasa) - %d (%s)", frameOuterH, profile.FrameWidthMM, bottomDeduct, bottomDeductLabel)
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
			Expression: heightInnerExpr,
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

	// The glass is larger than the visible light opening: it sits in the profile's glazing
	// rebate on every side. Net cam = ışık ölçüsü + 2 × cam yuvası − toplam takoz/conta boşluğu.
	glassAllowance := 2*profile.GlassRebateMM - profile.GlassClearanceMM

	sashDims := func(bayW, bayH int) (int, int, int, int) {
		sw := bayW + 2*profile.SashOverlapMM
		sh := bayH + 2*profile.SashOverlapMM
		gw := sw - 2*profile.SashWidthMM + glassAllowance
		gh := sh - 2*profile.SashWidthMM + glassAllowance
		return sw, sh, gw, gh
	}

	mullionMtulSingle := 0.0
	sashMtulSingle := 0.0

	// Custom Draw.io-style recursive layout tree takes precedence when provided.
	if strings.TrimSpace(win.LayoutJSON) != "" {
		root, err := ParseLayoutJSON(win.LayoutJSON)
		if err != nil {
			return CalculationResult{}, err
		}
		return calculateFromLayoutTree(root, frameOuterW, frameOuterH, frameInnerW, frameInnerH, profile, quantity, threeSidedFrame, thresholdMtulSingle, steps)
	}
	if openingType == OpeningCustomLayout {
		return CalculationResult{}, ErrInvalidLayout
	}

	// Parametric multi-bay / custom French balcony path (1..6 columns + optional custom lower transom mm + per-bay types)
	useParametric := openingType == OpeningCustomGrid || win.ColumnCount > 0 || win.LowerTransomMM > 0 || strings.TrimSpace(win.BayConfig) != ""
	if useParametric {
		cols := win.ColumnCount
		if cols <= 0 {
			switch openingType {
			case OpeningFrenchDouble, OpeningDoubleCasement, OpeningFixedPlusSash, OpeningSlidingDouble:
				cols = 2
			case OpeningFrenchTriple, OpeningTripleCenterSash:
				cols = 3
			default:
				cols = 4
			}
		}
		if cols > 6 {
			cols = 6
		}
		res.Columns = cols
		res.MullionCount = cols - 1
		res.HasMullion = cols > 1
		res.MullionWidthMM = profile.MullionWidthMM

		// Parse per-bay types
		bayTypes := make([]string, cols)
		rawParts := strings.Split(strings.TrimSpace(win.BayConfig), ",")
		for i := 0; i < cols; i++ {
			bt := ""
			if i < len(rawParts) {
				bt = strings.TrimSpace(rawParts[i])
			}
			switch bt {
			case "fixed", "single_casement", "tilt_turn", "vasistas":
				bayTypes[i] = bt
			default:
				// Sensible architectural default: center bays operable, outer bays fixed for 3+ cols
				if cols == 1 || cols == 2 {
					bayTypes[i] = "tilt_turn"
				} else if i == 0 || i == cols-1 {
					bayTypes[i] = "fixed"
				} else {
					bayTypes[i] = "tilt_turn"
				}
			}
		}

		// Lower fixed transom (Fransız parapet)
		upperH := frameInnerH
		lowerH := win.LowerTransomMM
		if lowerH > 0 {
			if lowerH >= frameInnerH-profile.MullionWidthMM-200 {
				return CalculationResult{}, ErrOpeningTooSmall
			}
			res.HasTransom = true
			res.LowerBayHeightMM = lowerH
			upperH = frameInnerH - profile.MullionWidthMM - lowerH
			mullionMtulSingle += float64(frameInnerW) / 1000.0
			steps = append(steps,
				FormulaStep{
					Label:      "Alt Sabit Parapet (Yatay Kayıt)",
					Expression: fmt.Sprintf("Özel parapet yüksekliği: %d mm", lowerH),
					ResultMM:   lowerH,
				},
				FormulaStep{
					Label:      "Üst Bölge Yüksekliği",
					Expression: fmt.Sprintf("%d - %d (yatay kayıt) - %d (alt sabit)", frameInnerH, profile.MullionWidthMM, lowerH),
					ResultMM:   upperH,
				},
			)
		}

		totalMullionW := (cols - 1) * profile.MullionWidthMM
		bayInnerW := (frameInnerW - totalMullionW) / cols
		if bayInnerW <= 0 || upperH <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		if cols > 1 {
			mullionMtulSingle += float64(cols-1) * float64(upperH) / 1000.0
		}

		steps = append(steps, FormulaStep{
			Label:      fmt.Sprintf("Göz İç Eni (%d Bölme)", cols),
			Expression: fmt.Sprintf("(%d - %d×%d dikey kayıt) / %d", frameInnerW, cols-1, profile.MullionWidthMM, cols),
			ResultMM:   bayInnerW,
		})

		panes := make([]GlassPane, 0, cols+1)
		for i := 0; i < cols; i++ {
			bt := bayTypes[i]
			if bt == "fixed" {
				gw := bayInnerW + glassAllowance
				gh := upperH + glassAllowance
				if gw <= 0 || gh <= 0 {
					return CalculationResult{}, ErrOpeningTooSmall
				}
				panes = append(panes, GlassPane{
					Index:    i + 1,
					Role:     fmt.Sprintf("Göz %d (Sabit)", i+1),
					BayType:  "fixed",
					WidthMM:  gw,
					HeightMM: gh,
					AreaM2:   areaM2(gw, gh),
					Operable: false,
				})
			} else {
				sw, sh, gw, gh := sashDims(bayInnerW, upperH)
				if gw <= 0 || gh <= 0 {
					return CalculationResult{}, ErrOpeningTooSmall
				}
				sashMtulSingle += 2.0 * float64(sw+sh) / 1000.0
				roleLbl := OpeningTypeLabelTR(OpeningType(bt))
				panes = append(panes, GlassPane{
					Index:    i + 1,
					Role:     fmt.Sprintf("Göz %d (%s)", i+1, roleLbl),
					BayType:  bt,
					WidthMM:  gw,
					HeightMM: gh,
					AreaM2:   areaM2(gw, gh),
					Operable: true,
				})
			}
		}

		if res.HasTransom {
			botGW := frameInnerW + glassAllowance
			botGH := lowerH + glassAllowance
			if botGW <= 0 || botGH <= 0 {
				return CalculationResult{}, ErrOpeningTooSmall
			}
			panes = append(panes, GlassPane{
				Index:    cols + 1,
				Role:     fmt.Sprintf("Alt Sabit (%dmm)", lowerH),
				BayType:  "fixed",
				WidthMM:  botGW,
				HeightMM: botGH,
				AreaM2:   areaM2(botGW, botGH),
				Operable: false,
			})
		}

		res.Panes = panes
		if res.HasTransom {
			res.OpeningTypeLabel = fmt.Sprintf("Fransız (%d Göz + %dmm Alt Sabit)", cols, lowerH)
		} else {
			res.OpeningTypeLabel = fmt.Sprintf("Çok Bölmeli (%d Göz)", cols)
		}

		var singleM2 float64
		for _, p := range res.Panes {
			singleM2 += p.AreaM2
		}
		qtyF := float64(quantity)
		frameMtulSingle := 2.0 * float64(frameOuterW+frameOuterH) / 1000.0
		if threeSidedFrame {
			frameMtulSingle = float64(frameOuterW+2*frameOuterH) / 1000.0
		}
		res.FrameMtul = round2(frameMtulSingle * qtyF)
		res.MullionMtul = round2(mullionMtulSingle * qtyF)
		res.SashMtul = round2(sashMtulSingle * qtyF)
		res.ThresholdMtul = round2(thresholdMtulSingle * qtyF)
		res.TotalProfileMtul = round2(res.FrameMtul + res.MullionMtul + res.SashMtul)
		res.SingleWindowM2 = round3(singleM2)
		res.TotalGlassM2 = round3(singleM2 * qtyF)
		res.TotalPaneCount = len(res.Panes) * quantity
		res.FormulaSteps = steps
		return res, nil
	}

	switch openingType {
	case OpeningFixed:
		gw := frameInnerW + glassAllowance
		gh := frameInnerH + glassAllowance
		if gw <= 0 || gh <= 0 {
			return CalculationResult{}, ErrOpeningTooSmall
		}
		steps = append(steps,
			FormulaStep{
				Label:      "Net Cam Eni (Sabit)",
				Expression: fmt.Sprintf("%d + 2 × %d (cam yuvası) - %d (takoz)", frameInnerW, profile.GlassRebateMM, profile.GlassClearanceMM),
				ResultMM:   gw,
			},
			FormulaStep{
				Label:      "Net Cam Boyu (Sabit)",
				Expression: fmt.Sprintf("%d + 2 × %d (cam yuvası) - %d (takoz)", frameInnerH, profile.GlassRebateMM, profile.GlassClearanceMM),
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
				Expression: fmt.Sprintf("%d - 2 × %d (kanat) + 2 × %d (cam yuvası) - %d (takoz)", sashOuterW, profile.SashWidthMM, profile.GlassRebateMM, profile.GlassClearanceMM),
				ResultMM:   gw,
			},
			FormulaStep{
				Label:      "Net Cam Boyu (Kanat)",
				Expression: fmt.Sprintf("%d - 2 × %d (kanat) + 2 × %d (cam yuvası) - %d (takoz)", sashOuterH, profile.SashWidthMM, profile.GlassRebateMM, profile.GlassClearanceMM),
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
				Expression: fmt.Sprintf("%d - 2 × %d (kanat) + 2 × %d (cam yuvası) - %d (takoz)", sashOuterW, profile.SashWidthMM, profile.GlassRebateMM, profile.GlassClearanceMM),
				ResultMM:   gw,
			},
			FormulaStep{
				Label:      "Net Cam Boyu (Her Kanat)",
				Expression: fmt.Sprintf("(%d + 2×%d) - 2×%d + 2×%d - %d", frameInnerH, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassRebateMM, profile.GlassClearanceMM),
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
		fixedGW := bayInnerW + glassAllowance
		fixedGH := frameInnerH + glassAllowance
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
				Expression: fmt.Sprintf("(%d + %d) × (%d + %d) (2×cam yuvası - takoz)", bayInnerW, glassAllowance, frameInnerH, glassAllowance),
				ResultMM:   fixedGW,
			},
			FormulaStep{
				Label:      "Açılır Kanat Cam Eni",
				Expression: fmt.Sprintf("(%d + 2×%d) - 2×%d + 2×%d - %d", bayInnerW, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassRebateMM, profile.GlassClearanceMM),
				ResultMM:   sashGW,
			},
			FormulaStep{
				Label:      "Açılır Kanat Cam Boyu",
				Expression: fmt.Sprintf("(%d + 2×%d) - 2×%d + 2×%d - %d", frameInnerH, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassRebateMM, profile.GlassClearanceMM),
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
		fixedGW := bayInnerW + glassAllowance
		fixedGH := frameInnerH + glassAllowance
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
				Expression: fmt.Sprintf("(%d + %d) × (%d + %d) (2×cam yuvası - takoz)", bayInnerW, glassAllowance, frameInnerH, glassAllowance),
				ResultMM:   fixedGW,
			},
			FormulaStep{
				Label:      "Orta Açılır Kanat Cam Eni",
				Expression: fmt.Sprintf("(%d + 2×%d) - 2×%d + 2×%d - %d", bayInnerW, profile.SashOverlapMM, profile.SashWidthMM, profile.GlassRebateMM, profile.GlassClearanceMM),
				ResultMM:   sashGW,
			},
		)
		res.Panes = []GlassPane{
			{Index: 1, Role: "Sol Sabit", WidthMM: fixedGW, HeightMM: fixedGH, AreaM2: areaM2(fixedGW, fixedGH), Operable: false},
			{Index: 2, Role: "Orta Açılır", WidthMM: sashGW, HeightMM: sashGH, AreaM2: areaM2(sashGW, sashGH), Operable: true},
			{Index: 3, Role: "Sağ Sabit", WidthMM: fixedGW, HeightMM: fixedGH, AreaM2: areaM2(fixedGW, fixedGH), Operable: false},
		}

	case OpeningFrenchSingle, OpeningFrenchDouble, OpeningFrenchTriple:
		// Standard Turkish French balcony: lower fixed parapet (~36% of frame inner height, max 800mm) + horizontal transom + upper bays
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
		botGW := frameInnerW + glassAllowance
		botGH := lowerH + glassAllowance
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
					Expression: fmt.Sprintf("%d × %d mm (kanat ışığı + 2×%d cam yuvası - %d takoz)", gw, gh, profile.GlassRebateMM, profile.GlassClearanceMM),
					ResultMM:   gw,
				},
			)
			res.Panes = []GlassPane{
				{Index: 1, Role: "Üst Kanat", WidthMM: gw, HeightMM: gh, AreaM2: areaM2(gw, gh), Operable: true},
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
			fixedGW := bayW + glassAllowance
			fixedGH := upperH + glassAllowance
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
	default:
		return CalculationResult{}, ErrInvalidOpening
	}

	applySashTypes(res.Panes, openingType, win.SashTypes)

	var singleM2 float64
	for _, p := range res.Panes {
		singleM2 += p.AreaM2
	}

	// Calculate PVC profile running meters (mtül) per window × quantity
	qtyF := float64(quantity)
	frameMtulSingle := 2.0 * float64(frameOuterW+frameOuterH) / 1000.0
	if threeSidedFrame {
		frameMtulSingle = float64(frameOuterW+2*frameOuterH) / 1000.0
	}

	res.FrameMtul = round2(frameMtulSingle * qtyF)
	res.MullionMtul = round2(mullionMtulSingle * qtyF)
	res.SashMtul = round2(sashMtulSingle * qtyF)
	res.ThresholdMtul = round2(thresholdMtulSingle * qtyF)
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


// sashTypeLabels are the opening options a single operable sash can have.
var sashTypeLabels = map[string]string{
	"single_casement": "Tek Açılım",
	"tilt_turn":       "Çift Açılım",
	"vasistas":        "Vasistas",
}

// ValidSashType reports whether t is an opening option for an operable sash.
func ValidSashType(t string) bool {
	_, ok := sashTypeLabels[t]
	return ok
}

// OperableSashCount returns how many operable sashes a preset opening type has whose
// opening (tek açılım / çift açılım / vasistas) can be chosen per sash.
func OperableSashCount(o OpeningType) int {
	switch o {
	case OpeningDoubleCasement, OpeningFrenchDouble:
		return 2
	case OpeningFixedPlusSash, OpeningTripleCenterSash, OpeningFrenchSingle, OpeningFrenchTriple:
		return 1
	default:
		return 0
	}
}

func defaultSashType(o OpeningType) string {
	switch o {
	case OpeningSingleCasement, OpeningTiltTurn, OpeningVasistas:
		return string(o)
	case OpeningFrenchSingle:
		return "tilt_turn"
	default:
		return "single_casement"
	}
}

// applySashTypes sets the opening option of each operable pane of a preset window from the
// CSV sashTypes (one entry per operable sash, left to right) and names it in the pane role.
// Sliding sashes keep no type. Glass sizes do not depend on the opening option.
func applySashTypes(panes []GlassPane, o OpeningType, sashTypes string) {
	if o == OpeningSlidingDouble {
		return
	}
	parts := strings.Split(strings.TrimSpace(sashTypes), ",")
	n := 0
	for i := range panes {
		if !panes[i].Operable {
			continue
		}
		t := defaultSashType(o)
		if OperableSashCount(o) > 0 && n < len(parts) {
			if v := strings.TrimSpace(parts[n]); ValidSashType(v) {
				t = v
			}
		}
		n++
		panes[i].BayType = t
		if OperableSashCount(o) > 0 {
			panes[i].Role = fmt.Sprintf("%s (%s)", panes[i].Role, sashTypeLabels[t])
		}
	}
}
