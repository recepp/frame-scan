package service

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"strings"
	"time"

	"frame-scan/backend/internal/domain"

	"github.com/johnfercher/maroto/v2"
	"github.com/johnfercher/maroto/v2/pkg/components/col"
	imgcomp "github.com/johnfercher/maroto/v2/pkg/components/image"
	"github.com/johnfercher/maroto/v2/pkg/components/line"
	"github.com/johnfercher/maroto/v2/pkg/components/row"
	"github.com/johnfercher/maroto/v2/pkg/components/text"
	"github.com/johnfercher/maroto/v2/pkg/config"
	"github.com/johnfercher/maroto/v2/pkg/consts/align"
	"github.com/johnfercher/maroto/v2/pkg/consts/extension"
	"github.com/johnfercher/maroto/v2/pkg/consts/fontstyle"
	"github.com/johnfercher/maroto/v2/pkg/consts/orientation"
	"github.com/johnfercher/maroto/v2/pkg/consts/pagesize"
	"github.com/johnfercher/maroto/v2/pkg/props"
	"golang.org/x/image/font"
	"golang.org/x/image/font/basicfont"
	"golang.org/x/image/math/fixed"
)

type PDFService struct{}

func NewPDFService() *PDFService {
	return &PDFService{}
}

// asciiSafe transliterates Turkish characters for built-in PDF Helvetica font compatibility.
func asciiSafe(s string) string {
	replacer := strings.NewReplacer(
		"ğ", "g", "Ğ", "G",
		"ş", "s", "Ş", "S",
		"ı", "i", "İ", "I",
		"ö", "o", "Ö", "O",
		"ü", "u", "Ü", "U",
		"ç", "c", "Ç", "C",
		"²", "2", "×", "x",
		"₺", "TL", "–", "-", "—", "-", "→", "->",
		"“", "\"", "”", "\"", "‘", "'", "’", "'",
	)
	return replacer.Replace(s)
}

// formatTR formats a float with Turkish thousands '.' and decimal ',' (e.g., 139.700,00).
func formatTR(v float64) string {
	neg := v < 0
	if neg {
		v = -v
	}
	rounded := math.Round(v*100) / 100
	intPart := int64(rounded)
	fracPart := int64(math.Round((rounded - float64(intPart)) * 100))
	if fracPart >= 100 {
		intPart++
		fracPart -= 100
	}
	raw := fmt.Sprintf("%d", intPart)
	var b strings.Builder
	if neg {
		b.WriteByte('-')
	}
	rem := len(raw) % 3
	if rem > 0 {
		b.WriteString(raw[:rem])
		if len(raw) > rem {
			b.WriteByte('.')
		}
	}
	for i := rem; i < len(raw); i += 3 {
		b.WriteString(raw[i : i+3])
		if i+3 < len(raw) {
			b.WriteByte('.')
		}
	}
	return fmt.Sprintf("%s,%02d", b.String(), fracPart)
}

func (p *PDFService) GenerateProjectPDF(summary domain.ProjectSummary) ([]byte, error) {
	cfg := config.NewBuilder().
		WithPageSize(pagesize.A4).
		WithOrientation(orientation.Vertical).
		WithLeftMargin(10).
		WithRightMargin(10).
		WithTopMargin(10).
		WithBottomMargin(10).
		Build()

	m := maroto.New(cfg)
	pozes := groupPozes(summary.Windows)

	black := &props.Color{Red: 15, Green: 23, Blue: 42}
	muted := &props.Color{Red: 71, Green: 85, Blue: 105}
	accent := &props.Color{Red: 234, Green: 88, Blue: 12} // crisp PVC industry orange accent
	blue := &props.Color{Red: 29, Green: 78, Blue: 216}
	rowAlt := &props.Color{Red: 248, Green: 250, Blue: 252}
	white := &props.Color{Red: 255, Green: 255, Blue: 255}

	// 1. Clean Top Header (matching professional PVC Fiyat Teklifi)
	m.AddRows(
		row.New(11).Add(
			col.New(7).Add(
				text.New("FRAMESCAN PVC & CAM SISTEMLERI", props.Text{
					Top:   1,
					Size:  13,
					Style: fontstyle.Bold,
					Color: black,
				}),
				text.New("PVC Dograma Metraj, Net Cam Kesim & Fiyat Teklif Foyu", props.Text{
					Top:   6.5,
					Size:  8,
					Color: muted,
				}),
			),
			col.New(5).Add(
				text.New("FRAMESCAN", props.Text{
					Top:   1,
					Size:  16,
					Style: fontstyle.Bold,
					Align: align.Right,
					Color: accent,
				}),
				text.New(fmt.Sprintf("Tarih: %s", time.Now().Format("02.01.2006 15:04")), props.Text{
					Top:   7,
					Size:  7.5,
					Align: align.Right,
					Color: muted,
				}),
			),
		),
		line.NewRow(1),
		row.New(2),
	)

	// 2. Customer & Offer Info Grid
	colorLine := asciiSafe(": " + colorUsageSummary(summary.Windows))
	colorRowHeight := 5.2
	if len(colorLine) > 100 {
		colorRowHeight = 9 // wraps onto a second line
	}
	m.AddRows(
		row.New(5.2).Add(
			col.New(2).Add(text.New("Proje / Santiye", props.Text{Size: 8, Style: fontstyle.Bold, Color: muted})),
			col.New(4).Add(text.New(asciiSafe(": "+summary.Project.Name), props.Text{Size: 8, Style: fontstyle.Bold, Color: black})),
			col.New(2).Add(text.New("Teklif No", props.Text{Size: 8, Style: fontstyle.Bold, Color: muted})),
			col.New(4).Add(text.New(fmt.Sprintf(": FS-%05d", summary.Project.ID), props.Text{Size: 8, Color: black})),
		),
		row.New(5.2).Add(
			col.New(2).Add(text.New("Musteri / Firma", props.Text{Size: 8, Style: fontstyle.Bold, Color: muted})),
			col.New(4).Add(text.New(asciiSafe(": "+fallback(summary.Project.Customer, "-")), props.Text{Size: 8, Color: black})),
			col.New(2).Add(text.New("Poz / Adet", props.Text{Size: 8, Style: fontstyle.Bold, Color: muted})),
			col.New(4).Add(text.New(fmt.Sprintf(": %d Poz  |  %d Adet", len(pozes), summary.TotalWindowUnits), props.Text{Size: 8, Color: black})),
		),
		row.New(5.2).Add(
			col.New(2).Add(text.New("Adres", props.Text{Size: 8, Style: fontstyle.Bold, Color: muted})),
			col.New(4).Add(text.New(asciiSafe(": "+fallback(summary.Project.Address, "-")), props.Text{Size: 8, Color: black})),
			col.New(2).Add(text.New("Birim Fiyatlar", props.Text{Size: 8, Style: fontstyle.Bold, Color: muted})),
			col.New(4).Add(text.New(fmt.Sprintf(": Profil %s TL/mtul  |  Cam %s TL/m2", formatTR(summary.Project.ProfilePricePerMtul), formatTR(summary.Project.GlassPricePerM2)), props.Text{Size: 7.5, Color: black})),
		),
		row.New(colorRowHeight).Add(
			col.New(2).Add(text.New("Profil Renkleri", props.Text{Size: 8, Style: fontstyle.Bold, Color: muted})),
			col.New(10).Add(text.New(colorLine, props.Text{Size: 8, Color: black})),
		),
		row.New(3),
	)

	// 3. Centered Spaced Title: F I Y A T   T E K L I F I
	m.AddRows(
		row.New(8).Add(
			col.New(12).Add(
				text.New("F I Y A T   T E K L I F I", props.Text{
					Top:   1,
					Size:  12,
					Style: fontstyle.Bold,
					Align: align.Center,
					Color: black,
				}),
			),
		),
	)

	// 4. Pricing Table Header
	m.AddRows(
		row.New(6.5).Add(
			col.New(5).Add(text.New("Aciklama", props.Text{Top: 1, Size: 8.5, Style: fontstyle.Bold, Color: black})),
			col.New(2).Add(text.New("Metraj", props.Text{Top: 1, Size: 8.5, Style: fontstyle.Bold, Align: align.Right, Color: black})),
			col.New(1).Add(text.New("Birim", props.Text{Top: 1, Size: 8.5, Style: fontstyle.Bold, Align: align.Center, Color: black})),
			col.New(2).Add(text.New("Birim Tutar", props.Text{Top: 1, Size: 8.5, Style: fontstyle.Bold, Align: align.Right, Color: black})),
			col.New(2).Add(text.New("Toplam Tutar", props.Text{Top: 1, Size: 8.5, Style: fontstyle.Bold, Align: align.Right, Color: black})),
		),
		line.NewRow(0.8),
	)

	// Pricing Line Items
	for i, item := range summary.Pricing.Items {
		bg := white
		if i%2 == 1 {
			bg = rowAlt
		}
		m.AddRows(
			row.New(6).WithStyle(&props.Cell{BackgroundColor: bg}).Add(
				col.New(5).Add(text.New(asciiSafe(item.Description), props.Text{Top: 1, Size: 8.5, Color: black})),
				col.New(2).Add(text.New(formatTR(item.Quantity), props.Text{Top: 1, Size: 8.5, Align: align.Right, Color: black})),
				col.New(1).Add(text.New(asciiSafe(item.Unit), props.Text{Top: 1, Size: 8.5, Align: align.Center, Color: muted})),
				col.New(2).Add(text.New(fmt.Sprintf("x  %s TL", formatTR(item.UnitPrice)), props.Text{Top: 1, Size: 8.5, Align: align.Right, Color: black})),
				col.New(2).Add(text.New(fmt.Sprintf("=  %s TL", formatTR(item.TotalPrice)), props.Text{Top: 1, Size: 8.5, Style: fontstyle.Bold, Align: align.Right, Color: black})),
			),
		)
	}

	// Accessory Line Items (if any)
	if len(summary.Pricing.AccessoryItems) > 0 {
		m.AddRows(
			row.New(5.5).WithStyle(&props.Cell{BackgroundColor: rowAlt}).Add(
				col.New(12).Add(text.New("AKSESUAR & EK KALEMLER", props.Text{Top: 1, Left: 1, Size: 7.5, Style: fontstyle.Bold, Color: muted})),
			),
		)
		for i, item := range summary.Pricing.AccessoryItems {
			bg := white
			if i%2 == 1 {
				bg = rowAlt
			}
			m.AddRows(
				row.New(5.8).WithStyle(&props.Cell{BackgroundColor: bg}).Add(
					col.New(5).Add(text.New(asciiSafe(item.Description), props.Text{Top: 1, Size: 8.2, Color: black})),
					col.New(2).Add(text.New(formatTR(item.Quantity), props.Text{Top: 1, Size: 8.2, Align: align.Right, Color: black})),
					col.New(1).Add(text.New(asciiSafe(item.Unit), props.Text{Top: 1, Size: 8.2, Align: align.Center, Color: muted})),
					col.New(2).Add(text.New(fmt.Sprintf("x  %s TL", formatTR(item.UnitPrice)), props.Text{Top: 1, Size: 8.2, Align: align.Right, Color: black})),
					col.New(2).Add(text.New(fmt.Sprintf("=  %s TL", formatTR(item.TotalPrice)), props.Text{Top: 1, Size: 8.2, Style: fontstyle.Bold, Align: align.Right, Color: black})),
				),
			)
		}
	}

	m.AddRows(
		line.NewRow(0.8),
		row.New(2),
	)

	// 5. Totals & Summary Split Block (Left: Counts, Right: Subtotal / KDV / GENEL TOPLAM / CAMSIZ)
	m.AddRows(
		row.New(5.5).Add(
			col.New(3).Add(text.New("Toplam Poz Adedi", props.Text{Size: 8.5, Color: black})),
			col.New(3).Add(text.New(fmt.Sprintf(":  %d", len(pozes)), props.Text{Size: 8.5, Style: fontstyle.Bold, Color: black})),
			col.New(3).Add(text.New("Pozlar Toplami", props.Text{Size: 8.5, Align: align.Right, Color: black})),
			col.New(3).Add(text.New(fmt.Sprintf("%s TL", formatTR(summary.Pricing.SubtotalTL)), props.Text{Size: 8.5, Align: align.Right, Color: black})),
		),
		row.New(5.5).Add(
			col.New(3).Add(text.New("Toplam Dograma Adedi", props.Text{Size: 8.5, Color: black})),
			col.New(3).Add(text.New(fmt.Sprintf(":  %d", summary.TotalWindowUnits), props.Text{Size: 8.5, Style: fontstyle.Bold, Color: black})),
			col.New(3).Add(text.New(fmt.Sprintf("KDV orani %% %s", formatTR(summary.Pricing.VATRate)), props.Text{Size: 8.5, Align: align.Right, Color: black})),
			col.New(3).Add(text.New(fmt.Sprintf("%s TL", formatTR(summary.Pricing.VATAmountTL)), props.Text{Size: 8.5, Align: align.Right, Color: black})),
		),
		row.New(6.5).Add(
			col.New(3).Add(text.New("Toplam Profil / Cam", props.Text{Size: 8.5, Color: black})),
			col.New(3).Add(text.New(fmt.Sprintf(":  %s mtul / %s m2", formatTR(summary.Pricing.TotalProfileMtul), formatTR(summary.TotalGlassAreaM2)), props.Text{Size: 8.5, Style: fontstyle.Bold, Color: blue})),
			col.New(3).Add(text.New("GENEL TOPLAM", props.Text{Size: 9.5, Style: fontstyle.Bold, Align: align.Right, Color: black})),
			col.New(3).Add(text.New(fmt.Sprintf("%s TL", formatTR(summary.Pricing.GrandTotalTL)), props.Text{Size: 9.5, Style: fontstyle.Bold, Align: align.Right, Color: black})),
		),
		row.New(7).Add(
			col.New(6),
			col.New(6).Add(
				text.New(fmt.Sprintf("CAMSIZ TOPLAM (KDV DAHIL): %s TL", formatTR(summary.Pricing.WithoutGlassTotalTL)), props.Text{
					Top:   1,
					Size:  10,
					Style: fontstyle.Bold,
					Align: align.Right,
					Color: accent,
				}),
			),
		),
		row.New(4),
	)

	// 6. Poz list: each poz once, with its unit count and every location it is used at.
	if len(pozes) > 0 {
		hdr := props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Color: black}
		m.AddRows(
			row.New(7).Add(
				col.New(12).Add(text.New("POZ LISTESI", props.Text{Top: 1, Size: 9, Style: fontstyle.Bold, Color: black})),
			),
			row.New(6).WithStyle(&props.Cell{BackgroundColor: rowAlt}).Add(
				col.New(1).Add(text.New("Poz", props.Text{Top: 1, Left: 1, Size: 8, Style: fontstyle.Bold, Color: black})),
				col.New(2).Add(text.New("Olcu (mm)", hdr)),
				col.New(4).Add(text.New("Tip", hdr)),
				col.New(1).Add(text.New("Adet", props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Align: align.Center, Color: black})),
				col.New(4).Add(text.New("Aksesuar / Detay", hdr)),
			),
		)
		for i, g := range pozes {
			bg := white
			if i%2 == 1 {
				bg = rowAlt
			}
			typ := asciiSafe(g.Rep.Calculation.OpeningTypeLabel)
			if g.Rep.UnitType == domain.UnitTypeDoor {
				doorLbl := asciiSafe(domain.UnitTypeLabelTR(g.Rep.UnitType, g.Rep.DoorSubtype))
				if g.Rep.ThresholdType != "" && g.Rep.ThresholdType != domain.ThresholdFrame {
					doorLbl += " (" + asciiSafe(domain.ThresholdTypeLabelTR(g.Rep.ThresholdType)) + ")"
				}
				typ = doorLbl + " - " + typ
			}
			details := "-"
			if accs, err := domain.ParseAccessoriesJSON(g.Rep.AccessoriesJSON); err == nil && len(accs) > 0 {
				accNames := make([]string, 0, len(accs))
				for _, a := range accs {
					accNames = append(accNames, asciiSafe(a.Name))
				}
				details = strings.Join(accNames, ", ")
			}
			lines := maxInt(1, maxInt(wrapLines(details, 56), wrapLines(typ, 48)))
			cell := props.Text{Top: 1, Size: 7.5, Color: black}
			m.AddRows(
				row.New(2.4+3.6*float64(lines)).WithStyle(&props.Cell{BackgroundColor: bg}).Add(
					col.New(1).Add(text.New(asciiSafe(g.Rep.Label), props.Text{Top: 1, Left: 1, Size: 8, Style: fontstyle.Bold, Color: black})),
					col.New(2).Add(text.New(fmt.Sprintf("%d x %d", g.Rep.OpeningWidthMM, g.Rep.OpeningHeightMM), cell)),
					col.New(4).Add(text.New(typ, cell)),
					col.New(1).Add(text.New(fmt.Sprintf("%d", g.Units), props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Align: align.Center, Color: black})),
					col.New(4).Add(text.New(details, cell)),
				),
			)
		}
		m.AddRows(row.New(5))
	}

	// 7. CAD-Style Technical Position Drawings Grid: one drawing per poz, 3 per row
	if len(pozes) > 0 {
		const perRow = 3
		for start := 0; start < len(pozes); start += perRow {
			end := start + perRow
			if end > len(pozes) {
				end = len(pozes)
			}
			chunk := pozes[start:end]
			diagramPNG, err := renderCADPositionsRowPNG(chunk)
			if err == nil && len(diagramPNG) > 0 {
				m.AddRows(
					row.New(64).Add(
						col.New(12).Add(
							imgcomp.NewFromBytes(diagramPNG, extension.Png, props.Rect{
								Center:  true,
								Percent: 100,
							}),
						),
					),
					row.New(2),
				)
			}
		}
	}

	// 8. Compact Glass Factory Cutting List (En x Boy x Adet)
	if len(summary.CuttingList) > 0 {
		m.AddRows(
			row.New(4),
			line.NewRow(0.8),
			row.New(7).Add(
				col.New(12).Add(
					text.New("CAM KESIM OZET LISTESI (NET EN x BOY x ADET)", props.Text{
						Top:   1,
						Size:  9,
						Style: fontstyle.Bold,
						Color: black,
					}),
				),
			),
			row.New(6).WithStyle(&props.Cell{BackgroundColor: rowAlt}).Add(
				col.New(4).Add(text.New("Profil Serisi", props.Text{Top: 1, Left: 1, Size: 8, Style: fontstyle.Bold, Color: black})),
				col.New(3).Add(text.New("Net Cam Olcusu (mm)", props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Color: black})),
				col.New(1).Add(text.New("Adet", props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Align: align.Center, Color: black})),
				col.New(2).Add(text.New("Birim m2", props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Align: align.Right, Color: black})),
				col.New(2).Add(text.New("Toplam m2", props.Text{Top: 1, Right: 1, Size: 8, Style: fontstyle.Bold, Align: align.Right, Color: black})),
			),
		)

		for i, c := range summary.CuttingList {
			bg := white
			if i%2 == 1 {
				bg = rowAlt
			}
			m.AddRows(
				row.New(5.8).WithStyle(&props.Cell{BackgroundColor: bg}).Add(
					col.New(4).Add(text.New(asciiSafe(c.ProfileName), props.Text{Top: 0.8, Left: 1, Size: 8, Color: black})),
					col.New(3).Add(text.New(fmt.Sprintf("%d x %d mm", c.WidthMM, c.HeightMM), props.Text{Top: 0.8, Size: 8, Style: fontstyle.Bold, Color: blue})),
					col.New(1).Add(text.New(fmt.Sprintf("%d", c.Count), props.Text{Top: 0.8, Size: 8, Style: fontstyle.Bold, Align: align.Center, Color: black})),
					col.New(2).Add(text.New(formatTR(c.UnitAreaM2), props.Text{Top: 0.8, Size: 8, Align: align.Right, Color: black})),
					col.New(2).Add(text.New(formatTR(c.TotalAreaM2), props.Text{Top: 0.8, Right: 1, Size: 8, Style: fontstyle.Bold, Align: align.Right, Color: black})),
				),
			)
		}
	}

	// 8b. Sandwich Panel / Lambri Cutting List (if any PVC doors or panel bays exist)
	if len(summary.PanelCuttingList) > 0 {
		m.AddRows(
			row.New(4),
			line.NewRow(0.8),
			row.New(7).Add(
				col.New(12).Add(
					text.New("SANDVIC PANEL / LAMBRI KESIM LISTESI (NET EN x BOY x ADET)", props.Text{
						Top:   1,
						Size:  9,
						Style: fontstyle.Bold,
						Color: black,
					}),
				),
			),
			row.New(6).WithStyle(&props.Cell{BackgroundColor: rowAlt}).Add(
				col.New(4).Add(text.New("Profil Serisi", props.Text{Top: 1, Left: 1, Size: 8, Style: fontstyle.Bold, Color: black})),
				col.New(3).Add(text.New("Net Panel Olcusu (mm)", props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Color: black})),
				col.New(1).Add(text.New("Adet", props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Align: align.Center, Color: black})),
				col.New(2).Add(text.New("Birim m2", props.Text{Top: 1, Size: 8, Style: fontstyle.Bold, Align: align.Right, Color: black})),
				col.New(2).Add(text.New("Toplam m2", props.Text{Top: 1, Right: 1, Size: 8, Style: fontstyle.Bold, Align: align.Right, Color: black})),
			),
		)

		for i, c := range summary.PanelCuttingList {
			bg := white
			if i%2 == 1 {
				bg = rowAlt
			}
			m.AddRows(
				row.New(5.8).WithStyle(&props.Cell{BackgroundColor: bg}).Add(
					col.New(4).Add(text.New(asciiSafe(c.ProfileName), props.Text{Top: 0.8, Left: 1, Size: 8, Color: black})),
					col.New(3).Add(text.New(fmt.Sprintf("%d x %d mm", c.WidthMM, c.HeightMM), props.Text{Top: 0.8, Size: 8, Style: fontstyle.Bold, Color: accent})),
					col.New(1).Add(text.New(fmt.Sprintf("%d", c.Count), props.Text{Top: 0.8, Size: 8, Style: fontstyle.Bold, Align: align.Center, Color: black})),
					col.New(2).Add(text.New(formatTR(c.UnitAreaM2), props.Text{Top: 0.8, Size: 8, Align: align.Right, Color: black})),
					col.New(2).Add(text.New(formatTR(c.TotalAreaM2), props.Text{Top: 0.8, Right: 1, Size: 8, Style: fontstyle.Bold, Align: align.Right, Color: black})),
				),
			)
		}
	}

	// Footer
	m.AddRows(
		row.New(4),
		line.NewRow(0.5),
		row.New(5.5).Add(
			col.New(12).Add(
				text.New("FrameScan tarafindan otomatik olusturulmustur. Tum kasa ve net cam olculeri milimetre (mm) cinsindendir.", props.Text{
					Top:   1,
					Size:  7,
					Align: align.Center,
					Color: muted,
				}),
			),
		),
	)

	doc, err := m.Generate()
	if err != nil {
		return nil, fmt.Errorf("pdf generation failed: %w", err)
	}
	return doc.GetBytes(), nil
}

func fallback(s, def string) string {
	if strings.TrimSpace(s) == "" {
		return def
	}
	return s
}

// renderCADPositionsRowPNG renders up to 3 windows in clean black-and-white CAD elevation
// style matching professional Turkish PVC offer sheets (Poz header, double-line frames & sashes,
// opening triangles, glass thickness + net glass dimensions inside panes, bottom & right dimension lines).
func renderCADPositionsRowPNG(groups []pozGroup) ([]byte, error) {
	const slots = 3
	width, height := 1020, 320
	img := image.NewRGBA(image.Rect(0, 0, width, height))

	white := color.RGBA{255, 255, 255, 255}
	ink := color.RGBA{15, 23, 42, 255}
	dimInk := color.RGBA{71, 85, 105, 255}
	glassTint := color.RGBA{240, 249, 255, 255}
	blueInk := color.RGBA{29, 78, 216, 255}
	lightBorder := color.RGBA{226, 232, 240, 255}

	fillRect(img, 0, 0, width-1, height-1, white)

	slotW := width / slots
	for i := 0; i < len(groups) && i < slots; i++ {
		g := groups[i]
		w := g.Rep
		sx0 := i*slotW + 6
		sx1 := (i+1)*slotW - 6
		cx := (sx0 + sx1) / 2

		// Subtle divider box
		strokeRect(img, sx0, 4, sx1, height-4, lightBorder)

		// Top Position Title (e.g. "Poz: P-01 / Ad: 2 - Winsa Dorado 76")
		profShort := "PVC"
		glassSpec := "4+16+4"
		if w.Profile != nil {
			profShort = w.Profile.Brand + " " + w.Profile.Model
			if idx := strings.IndexByte(w.Profile.GlassThickness, ' '); idx > 0 {
				glassSpec = w.Profile.GlassThickness[:idx]
			}
		}
		title := asciiSafe(fmt.Sprintf("Poz: %s / Ad: %d - %s", w.Label, g.Units, profShort))
		if len(title) > 42 {
			title = title[:42]
		}
		drawTextCentered(img, cx, 22, title, ink)

		subTitle := asciiSafe(w.Calculation.OpeningTypeLabel)
		if len(subTitle) > 46 {
			subTitle = subTitle[:45] + "."
		}
		drawTextCentered(img, cx, 36, subTitle, dimInk)

		// Scale window proportionally inside 200x185 CAD drawing box
		maxW, maxH := 200.0, 185.0
		aspect := float64(w.Calculation.FrameOuterWMM) / float64(w.Calculation.FrameOuterHMM)
		var rw, rh int
		if aspect >= maxW/maxH {
			rw = int(maxW)
			rh = int(maxW / aspect)
		} else {
			rh = int(maxH)
			rw = int(maxH * aspect)
		}
		if rw < 118 {
			rw = 118
		}
		if rh < 100 {
			rh = 100
		}

		// Shift slightly left to leave clean space for right vertical dimension line
		x0 := cx - rw/2 - 18
		y0 := 52 + (190-rh)/2
		x1 := x0 + rw
		y1 := y0 + rh

		// Frame finish (colour) fills the profile band; panes paint glass over it.
		pc := domain.FindProfileColor(w.Color)
		frameFill := hexToRGBA(pc.Hex)
		fillRect(img, x0, y0, x1, y1, frameFill)

		// Double-line CAD outer frame
		strokeRect(img, x0, y0, x1, y1, ink)
		strokeRect(img, x0+1, y0+1, x1-1, y1-1, ink)
		pad := 8
		ix0, iy0, ix1, iy1 := x0+pad, y0+pad, x1-pad, y1-pad
		strokeRect(img, ix0, iy0, ix1, iy1, ink)

		// Custom Draw.io-style recursive layout rendering
		if w.Calculation.HasCustomLayout && len(w.Calculation.Panes) > 0 {
			iw := float64(ix1 - ix0)
			ih := float64(iy1 - iy0)
			for _, pane := range w.Calculation.Panes {
				px0 := ix0 + int(math.Round(pane.RectX*iw))
				py0 := iy0 + int(math.Round(pane.RectY*ih))
				px1 := ix0 + int(math.Round((pane.RectX+pane.RectW)*iw))
				py1 := iy0 + int(math.Round((pane.RectY+pane.RectH)*ih))
				paneType := domain.OpeningFixed
				if pane.BayType != "" {
					paneType = domain.OpeningType(pane.BayType)
				}
				pSpec := glassSpec
				if pane.GlassType != "" {
					pSpec = asciiSafe(pane.GlassType)
				}
				drawCADPane(img, px0, py0, px1, py1, pane, paneType, pane.HingeSide != "right", pSpec, ink, glassTint, blueInk)
			}
			for _, m := range w.Calculation.Mullions {
				mx0 := ix0 + int(math.Round(m.RectX*iw))
				my0 := iy0 + int(math.Round(m.RectY*ih))
				mx1 := ix0 + int(math.Round((m.RectX+m.RectW)*iw))
				my1 := iy0 + int(math.Round((m.RectY+m.RectH)*ih))
				if m.MullionType == "floating" {
					drawLine(img, mx0, my0, mx0, my1, dimInk)
				} else {
					if mx1-mx0 < 3 {
						mx1 = mx0 + 3
					}
					if my1-my0 < 3 {
						my1 = my0 + 3
					}
					fillRect(img, mx0, my0, mx1, my1, frameFill)
					strokeRect(img, mx0, my0, mx1, my1, ink)
				}
			}
			drawDimH(img, x0, x1, y1+20, fmt.Sprintf("%d", w.Calculation.FrameOuterWMM), ink)
		} else {
		// Draw panes, optional horizontal transom (French balcony), and 1/2/3 vertical bays
		upperY1 := iy1
		upperPanes := w.Calculation.Panes
		if w.Calculation.HasTransom && len(w.Calculation.Panes) >= 2 {
			lowerRatio := 0.36
			if w.Calculation.FrameInnerHMM > 0 && w.Calculation.LowerBayHeightMM > 0 {
				lowerRatio = float64(w.Calculation.LowerBayHeightMM) / float64(w.Calculation.FrameInnerHMM)
			}
			transomY := iy1 - int(float64(iy1-iy0)*lowerRatio)
			tHalf := 4
			upperY1 = transomY - tHalf
			lowerY0 := transomY + tHalf
			bottomPane := w.Calculation.Panes[len(w.Calculation.Panes)-1]
			upperPanes = w.Calculation.Panes[:len(w.Calculation.Panes)-1]

			// Draw lower fixed French glass parapet
			drawCADPane(img, ix0, lowerY0, ix1, iy1, bottomPane, domain.OpeningFixed, true, glassSpec, ink, glassTint, blueInk)
			// Horizontal transom bar
			fillRect(img, ix0, transomY-tHalf, ix1, transomY+tHalf, frameFill)
			strokeRect(img, ix0, transomY-tHalf, ix1, transomY+tHalf, ink)
			drawLine(img, ix0, transomY, ix1, transomY, dimInk)
		}

		cols := w.Calculation.Columns
		if cols < 1 {
			cols = 1
		}
		if cols > len(upperPanes) && len(upperPanes) > 0 {
			cols = len(upperPanes)
		}

		if cols == 1 && len(upperPanes) >= 1 {
			paneType := w.OpeningType
			if bt := upperPanes[0].BayType; bt != "" {
				paneType = domain.OpeningType(bt)
			}
			drawCADPane(img, ix0, iy0, ix1, upperY1, upperPanes[0], paneType, w.HingeSide != "right", glassSpec, ink, glassTint, blueInk)
			drawDimH(img, x0, x1, y1+20, fmt.Sprintf("%d", w.Calculation.FrameOuterWMM), ink)
		} else if cols >= 2 {
			mHalf := 3
			innerSpan := ix1 - ix0
			colStep := innerSpan / cols
			for c := 0; c < cols; c++ {
				bx0 := ix0 + c*colStep
				bx1 := ix0 + (c+1)*colStep
				if c == cols-1 {
					bx1 = ix1
				}
				if c > 0 {
					bx0 += mHalf
				}
				if c < cols-1 {
					bx1 -= mHalf
				}
				hingeLeft := c == 0 || (cols == 3 && c == 1)
				paneType := w.OpeningType
				if bt := upperPanes[c].BayType; bt != "" {
					paneType = domain.OpeningType(bt)
				}
				drawCADPane(img, bx0, iy0, bx1, upperY1, upperPanes[c], paneType, hingeLeft, glassSpec, ink, glassTint, blueInk)

				// Vertical mullion between columns
				if c < cols-1 {
					mx := ix0 + (c+1)*colStep
					fillRect(img, mx-mHalf, iy0, mx+mHalf, upperY1, frameFill)
					strokeRect(img, mx-mHalf, iy0, mx+mHalf, upperY1, ink)
					drawLine(img, mx, iy0, mx, upperY1, dimInk)
				}

				// Sub-bay horizontal dimension line: outer edge (or mullion axis) to mullion axis
				subW := bayAxisWidthMM(w.Calculation, c, cols)
				drawDimH(img, x0+c*((x1-x0)/cols), x0+(c+1)*((x1-x0)/cols), y1+14, fmt.Sprintf("%d", subW), dimInk)
			}
			// Overall horizontal dimension line
			drawDimH(img, x0, x1, y1+32, fmt.Sprintf("%d", w.Calculation.FrameOuterWMM), ink)
		}
		}

		// Right vertical dimension line (Frame Outer Height)
		drawDimV(img, x1+16, y0, y1, fmt.Sprintf("%d", w.Calculation.FrameOuterHMM), ink)

		// Colour swatch + name
		colorTxt := asciiSafe("Renk: " + pc.Label)
		if pc.RAL != "" {
			colorTxt += " (RAL " + pc.RAL + ")"
		}
		tw := len(colorTxt) * 7
		swX := cx - (tw+16)/2
		fillRect(img, swX, height-35, swX+10, height-25, frameFill)
		strokeRect(img, swX, height-35, swX+10, height-25, ink)
		drawTextLeft(img, swX+16, height-26, colorTxt, ink)

		// Bottom caption: Net Glass / Panel & Profile mtul
		capParts := []string{fmt.Sprintf("Profil: %s mtul", formatTR(g.ProfileMtul))}
		if g.GlassM2 > 0 {
			capParts = append(capParts, fmt.Sprintf("Cam: %s m2", formatTR(g.GlassM2)))
		}
		if g.PanelM2 > 0 {
			capParts = append(capParts, fmt.Sprintf("Panel: %s m2", formatTR(g.PanelM2)))
		}
		drawTextCentered(img, cx, height-12, strings.Join(capParts, " | "), dimInk)
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func drawCADPane(
	img *image.RGBA,
	x0, y0, x1, y1 int,
	pane domain.GlassPane,
	openingType domain.OpeningType,
	hingeLeft bool,
	glassSpec string,
	ink, glassTint, blueInk color.RGBA,
) {
	gx0, gy0, gx1, gy1 := x0+2, y0+2, x1-2, y1-2
	if pane.Operable {
		// Operable sash inner border
		strokeRect(img, x0+3, y0+3, x1-3, y1-3, ink)
		gx0, gy0, gx1, gy1 = x0+8, y0+8, x1-8, y1-8
		strokeRect(img, gx0, gy0, gx1, gy1, ink)

		// Small handle rectangle on opposite side of hinge
		midY := (y0 + y1) / 2
		if openingType != domain.OpeningVasistas {
			if hingeLeft {
				strokeRect(img, x1-6, midY-6, x1-2, midY+6, ink)
			} else {
				strokeRect(img, x0+2, midY-6, x0+6, midY+6, ink)
			}
		}
	}

	isPanel := domain.IsPanelPane(pane)
	paneFill := glassTint
	if isPanel {
		paneFill = color.RGBA{234, 236, 240, 255}
	}
	fillRect(img, gx0+1, gy0+1, gx1-1, gy1-1, paneFill)
	if isPanel {
		panelLine := color.RGBA{203, 213, 225, 255}
		for ly := gy0 + 10; ly < gy1-6; ly += 10 {
			drawLine(img, gx0+2, ly, gx1-2, ly, panelLine)
		}
	}

	// CAD Opening Triangles
	if pane.Operable {
		midY := (gy0 + gy1) / 2
		midX := (gx0 + gx1) / 2
		if openingType == domain.OpeningVasistas {
			drawLine(img, gx0, gy1, midX, gy0, ink)
			drawLine(img, gx1, gy1, midX, gy0, ink)
		} else {
			if hingeLeft {
				drawLine(img, gx0, gy0, gx1, midY, ink)
				drawLine(img, gx0, gy1, gx1, midY, ink)
			} else {
				drawLine(img, gx1, gy0, gx0, midY, ink)
				drawLine(img, gx1, gy1, gx0, midY, ink)
			}
			if openingType == domain.OpeningTiltTurn {
				drawLine(img, gx0, gy1, midX, gy0, ink)
				drawLine(img, gx1, gy1, midX, gy0, ink)
			}
		}
	}

	// Glass spec & Net Glass Cutting Dimensions centered inside pane
	cx := (gx0 + gx1) / 2
	cy := (gy0 + gy1) / 2
	netLabel := fmt.Sprintf("%dx%d", pane.WidthMM, pane.HeightMM)
	// Small white halo behind text for readability over opening lines
	tw := len(netLabel) * 7
	fillRect(img, cx-tw/2-2, cy-8, cx+tw/2+2, cy+6, color.RGBA{255, 255, 255, 255})
	drawTextCentered(img, cx, cy+3, netLabel, blueInk)

	if gy1-gy0 > 54 {
		drawTextCentered(img, cx, gy1-6, asciiSafe(glassSpec), ink)
	}
}

func drawDimH(img *image.RGBA, x0, x1, y int, label string, col color.RGBA) {
	drawLine(img, x0, y, x1, y, col)
	drawLine(img, x0, y-4, x0, y+4, col)
	drawLine(img, x1, y-4, x1, y+4, col)
	cx := (x0 + x1) / 2
	tw := len(label) * 7
	fillRect(img, cx-tw/2-3, y-6, cx+tw/2+3, y+6, color.RGBA{255, 255, 255, 255})
	drawTextCentered(img, cx, y+4, label, col)
}

func drawDimV(img *image.RGBA, x, y0, y1 int, label string, col color.RGBA) {
	drawLine(img, x, y0, x, y1, col)
	drawLine(img, x-4, y0, x+4, y0, col)
	drawLine(img, x-4, y1, x+4, y1, col)
	cy := (y0 + y1) / 2
	drawTextLeft(img, x+5, cy+4, label, col)
}

func strokeRect(img *image.RGBA, x0, y0, x1, y1 int, col color.RGBA) {
	drawLine(img, x0, y0, x1, y0, col)
	drawLine(img, x0, y1, x1, y1, col)
	drawLine(img, x0, y0, x0, y1, col)
	drawLine(img, x1, y0, x1, y1, col)
}

func drawTextCentered(img *image.RGBA, cx, baselineY int, text string, col color.RGBA) {
	w := len(text) * 7
	drawTextLeft(img, cx-w/2, baselineY, text, col)
}

func drawTextLeft(img *image.RGBA, x, baselineY int, text string, col color.RGBA) {
	d := &font.Drawer{
		Dst:  img,
		Src:  image.NewUniform(col),
		Face: basicfont.Face7x13,
		Dot:  fixed.Point26_6{X: fixed.I(x), Y: fixed.I(baselineY)},
	}
	d.DrawString(text)
}

func fillRect(img *image.RGBA, x0, y0, x1, y1 int, col color.RGBA) {
	for y := y0; y <= y1; y++ {
		for x := x0; x <= x1; x++ {
			img.Set(x, y, col)
		}
	}
}

func drawLine(img *image.RGBA, x0, y0, x1, y1 int, col color.RGBA) {
	dx := abs(x1 - x0)
	dy := -abs(y1 - y0)
	sx, sy := 1, 1
	if x0 >= x1 {
		sx = -1
	}
	if y0 >= y1 {
		sy = -1
	}
	err := dx + dy
	for {
		img.Set(x0, y0, col)
		if x0 == x1 && y0 == y1 {
			break
		}
		e2 := 2 * err
		if e2 >= dy {
			err += dy
			x0 += sx
		}
		if e2 <= dx {
			err += dx
			y0 += sy
		}
	}
}

func abs(v int) int {
	if v < 0 {
		return -v
	}
	return v
}

// bayAxisWidthMM returns the width of column c measured from the frame's outer edge or the
// adjoining mullion axis, so the sub-dimensions add up to the frame outer width.
func bayAxisWidthMM(calc domain.CalculationResult, c, cols int) int {
	if cols <= 1 {
		return calc.FrameOuterWMM
	}
	frame := (calc.FrameOuterWMM - calc.FrameInnerWMM) / 2
	mullion := calc.MullionWidthMM
	bay := (calc.FrameInnerWMM - (cols-1)*mullion) / cols
	if c == 0 || c == cols-1 {
		w := frame + bay + mullion/2
		if c == cols-1 {
			// absorb integer rounding so the chain closes exactly
			w = calc.FrameOuterWMM - (cols-2)*(bay+mullion) - (frame + bay + mullion/2)
		}
		return w
	}
	return bay + mullion
}

// colorUsageSummary lists the frame colours used in the project with their unit counts.
func colorUsageSummary(windows []domain.WindowWithCalc) string {
	counts := map[string]int{}
	for _, w := range windows {
		counts[domain.FindProfileColor(w.Color).Code] += w.Quantity
	}
	if len(counts) == 0 {
		return "-"
	}
	parts := make([]string, 0, len(counts))
	for _, c := range domain.ProfileColors {
		if n, ok := counts[c.Code]; ok {
			label := c.Label
			if c.RAL != "" {
				label += " (RAL " + c.RAL + ")"
			}
			parts = append(parts, fmt.Sprintf("%s: %d adet", label, n))
		}
	}
	return strings.Join(parts, "  |  ")
}

func hexToRGBA(hex string) color.RGBA {
	hex = strings.TrimPrefix(hex, "#")
	var r, g, b uint8
	if len(hex) == 6 {
		if _, err := fmt.Sscanf(hex, "%02x%02x%02x", &r, &g, &b); err == nil {
			return color.RGBA{r, g, b, 255}
		}
	}
	return color.RGBA{244, 244, 241, 255}
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

// wrapLines estimates how many lines s takes at about perLine characters a line.
func wrapLines(s string, perLine int) int {
	if s == "" {
		return 1
	}
	return (len(s) + perLine - 1) / perLine
}
