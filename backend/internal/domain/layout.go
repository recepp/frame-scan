package domain

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
)

// LayoutNode represents a recursive binary-space-partitioning tree for custom Draw.io-style windows.
// Each node is either a "split" (vertical or horizontal mullion/transom dividing the region into 2 children)
// or a "leaf" (a single glazing/panel bay with its own opening type, hinge side, and glass type).
type LayoutNode struct {
	ID           string        `json:"id"`
	Kind         string        `json:"kind"` // "split" | "leaf"
	Axis         string        `json:"axis,omitempty"`         // "vertical" | "horizontal"
	Ratio        float64       `json:"ratio,omitempty"`        // 0.05..0.95 (first child share when SplitMM <= 0)
	SplitMM      int           `json:"split_mm,omitempty"`     // exact mm from left/top inner edge for first child (optional)
	MullionType  string        `json:"mullion_type,omitempty"` // "standard" | "floating" (bini, 0 deduction)
	Children     []*LayoutNode `json:"children,omitempty"`     // len == 2 when Kind == "split"
	OpeningType  string        `json:"opening_type,omitempty"` // "fixed" | "single_casement" | "tilt_turn" | "vasistas" | "sliding" | "panel"
	HingeSide    string        `json:"hinge_side,omitempty"`   // "left" | "right" | "bottom"
	GlassType    string        `json:"glass_type,omitempty"`   // optional override per bay
	HasFlyscreen bool          `json:"has_flyscreen,omitempty"`
}

// MullionBar describes a calculated vertical or horizontal divider bar for rendering and cutting.
type MullionBar struct {
	NodeID      string  `json:"node_id"`
	Axis        string  `json:"axis"` // "vertical" | "horizontal"
	MullionType string  `json:"mullion_type"`
	LengthMM    int     `json:"length_mm"`
	WidthMM     int     `json:"width_mm"`
	RectX       float64 `json:"rect_x"`
	RectY       float64 `json:"rect_y"`
	RectW       float64 `json:"rect_w"`
	RectH       float64 `json:"rect_h"`
}

var ErrInvalidLayout = errors.New("geçersiz pencere çizim şeması")

// ParseLayoutJSON parses and validates a JSON layout tree string.
func ParseLayoutJSON(raw string) (*LayoutNode, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	var root LayoutNode
	if err := json.Unmarshal([]byte(raw), &root); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalidLayout, err)
	}
	if err := validateLayoutNode(&root, 0); err != nil {
		return nil, err
	}
	return &root, nil
}

func validateLayoutNode(n *LayoutNode, depth int) error {
	if n == nil {
		return fmt.Errorf("%w: boş düğüm", ErrInvalidLayout)
	}
	if depth > 12 {
		return fmt.Errorf("%w: çok derin bölme seviyesi", ErrInvalidLayout)
	}
	switch n.Kind {
	case "leaf":
		switch n.OpeningType {
		case "", "fixed", "single_casement", "tilt_turn", "vasistas", "sliding", "panel":
		default:
			return fmt.Errorf("%w: geçersiz göz tipi (%s)", ErrInvalidLayout, n.OpeningType)
		}
		return nil
	case "split":
		if n.Axis != "vertical" && n.Axis != "horizontal" {
			return fmt.Errorf("%w: bölme ekseni vertical veya horizontal olmalı", ErrInvalidLayout)
		}
		if len(n.Children) != 2 {
			return fmt.Errorf("%w: her bölme tam 2 alt göz içermelidir", ErrInvalidLayout)
		}
		if n.SplitMM <= 0 && (n.Ratio <= 0.02 || n.Ratio >= 0.98) {
			n.Ratio = 0.5
		}
		if err := validateLayoutNode(n.Children[0], depth+1); err != nil {
			return err
		}
		return validateLayoutNode(n.Children[1], depth+1)
	default:
		return fmt.Errorf("%w: bilinmeyen düğüm türü (%s)", ErrInvalidLayout, n.Kind)
	}
}

func leafOpeningLabelTR(bt string) string {
	switch bt {
	case "", "fixed":
		return "Sabit"
	case "single_casement":
		return "Tek Açılım"
	case "tilt_turn":
		return "Çift Açılım"
	case "vasistas":
		return "Vasistas"
	case "sliding":
		return "Sürme"
	case "panel":
		return "Panel / Lambri"
	default:
		return bt
	}
}

// IsPanelPane reports whether a GlassPane is filled with an opaque PVC sandwich panel / lambri
// rather than glass.
func IsPanelPane(p GlassPane) bool {
	if p.BayType == "panel" {
		return true
	}
	gt := strings.ToLower(strings.TrimSpace(p.GlassType))
	return strings.Contains(gt, "panel") || strings.Contains(gt, "lambri")
}

// calculateFromLayoutTree recursively computes panes, mullions, mtül, and formula steps
// for a custom Draw.io-style window layout tree.
func calculateFromLayoutTree(
	root *LayoutNode,
	frameOuterW, frameOuterH, frameInnerW, frameInnerH int,
	profile PVCProfile,
	quantity int,
	threeSidedFrame bool,
	thresholdMtulSingle float64,
	baseSteps []FormulaStep,
) (CalculationResult, error) {
	glassAllowance := 2*profile.GlassRebateMM - profile.GlassClearanceMM

	sashDims := func(bayW, bayH int) (int, int, int, int) {
		sw := bayW + 2*profile.SashOverlapMM
		sh := bayH + 2*profile.SashOverlapMM
		gw := sw - 2*profile.SashWidthMM + glassAllowance
		gh := sh - 2*profile.SashWidthMM + glassAllowance
		return sw, sh, gw, gh
	}

	var panes []GlassPane
	var mullions []MullionBar
	var mullionMtulSingle, sashMtulSingle float64
	vMullions := 0
	hMullions := 0
	steps := append([]FormulaStep{}, baseSteps...)

	var walk func(node *LayoutNode, xMM, yMM, wMM, hMM int) error
	walk = func(node *LayoutNode, xMM, yMM, wMM, hMM int) error {
		if wMM <= 0 || hMM <= 0 {
			return ErrOpeningTooSmall
		}
		if node.Kind == "leaf" {
			bt := node.OpeningType
			if bt == "" {
				bt = "fixed"
			}
			hinge := node.HingeSide
			if hinge == "" {
				if bt == "vasistas" {
					hinge = "bottom"
				} else {
					hinge = "left"
				}
			}
			glassType := strings.TrimSpace(node.GlassType)
			if glassType == "" {
				if bt == "panel" {
					glassType = "Sandviç Panel"
				} else {
					glassType = profile.GlassThickness
				}
			}

			var gw, gh int
			operable := false
			if bt == "fixed" || bt == "panel" {
				gw = wMM + glassAllowance
				gh = hMM + glassAllowance
			} else {
				operable = true
				sw, sh, sgw, sgh := sashDims(wMM, hMM)
				gw, gh = sgw, sgh
				sashMtulSingle += 2.0 * float64(sw+sh) / 1000.0
			}
			if gw <= 0 || gh <= 0 {
				return ErrOpeningTooSmall
			}

			idx := len(panes) + 1
			role := fmt.Sprintf("Göz %d (%s)", idx, leafOpeningLabelTR(bt))
			panes = append(panes, GlassPane{
				Index:     idx,
				NodeID:    node.ID,
				Role:      role,
				BayType:   bt,
				HingeSide: hinge,
				GlassType: glassType,
				WidthMM:   gw,
				HeightMM:  gh,
				AreaM2:    areaM2(gw, gh),
				Operable:  operable,
				RectX:     float64(xMM) / float64(frameInnerW),
				RectY:     float64(yMM) / float64(frameInnerH),
				RectW:     float64(wMM) / float64(frameInnerW),
				RectH:     float64(hMM) / float64(frameInnerH),
				BayXMM:    xMM,
				BayYMM:    yMM,
				BayWMM:    wMM,
				BayHMM:    hMM,
			})
			return nil
		}

		// Split node
		mType := node.MullionType
		if mType == "" {
			mType = "standard"
		}
		deduct := profile.MullionWidthMM
		if mType == "floating" {
			deduct = 0
		}

		if node.Axis == "vertical" {
			usableW := wMM - deduct
			if usableW <= 40 {
				return ErrOpeningTooSmall
			}
			var firstW int
			if node.SplitMM > 0 {
				firstW = node.SplitMM
			} else {
				r := node.Ratio
				if r <= 0.02 || r >= 0.98 {
					r = 0.5
				}
				firstW = int(math.Round(float64(usableW) * r))
			}
			if firstW < 20 || firstW > usableW-20 {
				return ErrOpeningTooSmall
			}
			secondW := usableW - firstW

			if deduct > 0 {
				vMullions++
				mullionMtulSingle += float64(hMM) / 1000.0
				mx := xMM + firstW
				mullions = append(mullions, MullionBar{
					NodeID:      node.ID,
					Axis:        "vertical",
					MullionType: mType,
					LengthMM:    hMM,
					WidthMM:     deduct,
					RectX:       float64(mx) / float64(frameInnerW),
					RectY:       float64(yMM) / float64(frameInnerH),
					RectW:       float64(deduct) / float64(frameInnerW),
					RectH:       float64(hMM) / float64(frameInnerH),
				})
			} else {
				// Floating (bini) still shows a thin indicator bar
				mx := xMM + firstW
				mullions = append(mullions, MullionBar{
					NodeID:      node.ID,
					Axis:        "vertical",
					MullionType: "floating",
					LengthMM:    hMM,
					WidthMM:     0,
					RectX:       float64(mx) / float64(frameInnerW),
					RectY:       float64(yMM) / float64(frameInnerH),
					RectW:       0,
					RectH:       float64(hMM) / float64(frameInnerH),
				})
			}

			if err := walk(node.Children[0], xMM, yMM, firstW, hMM); err != nil {
				return err
			}
			return walk(node.Children[1], xMM+firstW+deduct, yMM, secondW, hMM)
		}

		// Horizontal split
		usableH := hMM - deduct
		if usableH <= 40 {
			return ErrOpeningTooSmall
		}
		var firstH int
		if node.SplitMM > 0 {
			firstH = node.SplitMM
		} else {
			r := node.Ratio
			if r <= 0.02 || r >= 0.98 {
				r = 0.5
			}
			firstH = int(math.Round(float64(usableH) * r))
		}
		if firstH < 20 || firstH > usableH-20 {
			return ErrOpeningTooSmall
		}
		secondH := usableH - firstH

		if deduct > 0 {
			hMullions++
			mullionMtulSingle += float64(wMM) / 1000.0
			my := yMM + firstH
			mullions = append(mullions, MullionBar{
				NodeID:      node.ID,
				Axis:        "horizontal",
				MullionType: mType,
				LengthMM:    wMM,
				WidthMM:     deduct,
				RectX:       float64(xMM) / float64(frameInnerW),
				RectY:       float64(my) / float64(frameInnerH),
				RectW:       float64(wMM) / float64(frameInnerW),
				RectH:       float64(deduct) / float64(frameInnerH),
			})
		}

		if err := walk(node.Children[0], xMM, yMM, wMM, firstH); err != nil {
			return err
		}
		return walk(node.Children[1], xMM, yMM+firstH+deduct, wMM, secondH)
	}

	if err := walk(root, 0, 0, frameInnerW, frameInnerH); err != nil {
		return CalculationResult{}, err
	}

	var singleM2, singlePanelM2 float64
	glassPaneCount := 0
	for _, p := range panes {
		if IsPanelPane(p) {
			singlePanelM2 += p.AreaM2
		} else {
			singleM2 += p.AreaM2
			glassPaneCount++
		}
		steps = append(steps, FormulaStep{
			Label:      p.Role,
			Expression: fmt.Sprintf("Göz %d×%d mm → Net %d×%d mm", p.BayWMM, p.BayHMM, p.WidthMM, p.HeightMM),
			ResultMM:   p.WidthMM,
		})
	}

	qtyF := float64(quantity)
	frameMtulSingle := 2.0 * float64(frameOuterW+frameOuterH) / 1000.0
	if threeSidedFrame {
		frameMtulSingle = float64(frameOuterW+2*frameOuterH) / 1000.0
	}
	frameMtul := round2(frameMtulSingle * qtyF)
	mullionMtul := round2(mullionMtulSingle * qtyF)
	sashMtul := round2(sashMtulSingle * qtyF)
	thresholdMtul := round2(thresholdMtulSingle * qtyF)

	return CalculationResult{
		OpeningWidthMM:   frameOuterW + 2*profile.WallClearanceMM,
		OpeningHeightMM:  frameOuterH + 2*profile.WallClearanceMM,
		FrameOuterWMM:    frameOuterW,
		FrameOuterHMM:    frameOuterH,
		FrameInnerWMM:    frameInnerW,
		FrameInnerHMM:    frameInnerH,
		HasMullion:       vMullions > 0,
		MullionCount:     vMullions,
		HasTransom:       hMullions > 0,
		Columns:          len(panes),
		MullionWidthMM:   profile.MullionWidthMM,
		FrameMtul:        frameMtul,
		MullionMtul:      mullionMtul,
		SashMtul:         sashMtul,
		ThresholdMtul:    thresholdMtul,
		TotalProfileMtul: round2(frameMtul + mullionMtul + sashMtul),
		Panes:            panes,
		Mullions:         mullions,
		HasCustomLayout:  true,
		SingleWindowM2:   round3(singleM2),
		TotalGlassM2:     round3(singleM2 * qtyF),
		SinglePanelM2:    round3(singlePanelM2),
		TotalPanelM2:     round3(singlePanelM2 * qtyF),
		TotalPaneCount:   glassPaneCount * quantity,
		FormulaSteps:     steps,
		OpeningTypeLabel: fmt.Sprintf("Özel Çizim (%d Göz)", len(panes)),
	}, nil
}
