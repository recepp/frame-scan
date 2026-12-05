package service

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/png"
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
	)
	return replacer.Replace(s)
}

func (p *PDFService) GenerateProjectPDF(summary domain.ProjectSummary) ([]byte, error) {
	cfg := config.NewBuilder().
		WithPageSize(pagesize.A4).
		WithOrientation(orientation.Vertical).
		WithLeftMargin(12).
		WithRightMargin(12).
		WithTopMargin(12).
		WithBottomMargin(12).
		Build()

	m := maroto.New(cfg)

	darkSlate := &props.Color{Red: 15, Green: 23, Blue: 42}
	accentBlue := &props.Color{Red: 37, Green: 99, Blue: 235}
	mutedGray := &props.Color{Red: 100, Green: 116, Blue: 139}
	lightBg := &props.Color{Red: 241, Green: 245, Blue: 249}
	white := &props.Color{Red: 255, Green: 255, Blue: 255}

	// Header Banner
	m.AddRows(
		row.New(16).WithStyle(&props.Cell{BackgroundColor: darkSlate}).Add(
			col.New(8).Add(
				text.New("FRAMESCAN - PVC PENCERE & CAM KESIM RAPORU", props.Text{
					Top:   3,
					Left:  3,
					Size:  12,
					Style: fontstyle.Bold,
					Color: white,
				}),
				text.New(asciiSafe(fmt.Sprintf("Proje: %s  |  Musteri: %s", summary.Project.Name, fallback(summary.Project.Customer, "-"))), props.Text{
					Top:   9.5,
					Left:  3,
					Size:  8.5,
					Color: &props.Color{Red: 203, Green: 213, Blue: 225},
				}),
			),
			col.New(4).Add(
				text.New(fmt.Sprintf("Tarih: %s", time.Now().Format("02.01.2006")), props.Text{
					Top:   4,
					Right: 3,
					Size:  8.5,
					Align: align.Right,
					Color: white,
				}),
				text.New(fmt.Sprintf("Kat Sayisi: %d", summary.Project.FloorCount), props.Text{
					Top:   9.5,
					Right: 3,
					Size:  8.5,
					Align: align.Right,
					Color: &props.Color{Red: 147, Green: 197, Blue: 253},
				}),
			),
		),
	)

	// KPI Summary Row
	m.AddRows(
		row.New(4),
		row.New(14).WithStyle(&props.Cell{BackgroundColor: lightBg}).Add(
			col.New(3).Add(
				text.New("Toplam Pencere", props.Text{Top: 2, Size: 7.5, Align: align.Center, Color: mutedGray}),
				text.New(fmt.Sprintf("%d Adet", summary.TotalWindowUnits), props.Text{Top: 6.5, Size: 11, Style: fontstyle.Bold, Align: align.Center, Color: darkSlate}),
			),
			col.New(3).Add(
				text.New("Toplam Cam Parca", props.Text{Top: 2, Size: 7.5, Align: align.Center, Color: mutedGray}),
				text.New(fmt.Sprintf("%d Adet", summary.TotalGlassPanes), props.Text{Top: 6.5, Size: 11, Style: fontstyle.Bold, Align: align.Center, Color: darkSlate}),
			),
			col.New(3).Add(
				text.New("Net Cam Alani", props.Text{Top: 2, Size: 7.5, Align: align.Center, Color: mutedGray}),
				text.New(fmt.Sprintf("%.3f m2", summary.TotalGlassAreaM2), props.Text{Top: 6.5, Size: 11, Style: fontstyle.Bold, Align: align.Center, Color: accentBlue}),
			),
			col.New(3).Add(
				text.New("Kaba Bosluk Alani", props.Text{Top: 2, Size: 7.5, Align: align.Center, Color: mutedGray}),
				text.New(fmt.Sprintf("%.3f m2", summary.TotalOpeningAreaM2), props.Text{Top: 6.5, Size: 11, Style: fontstyle.Bold, Align: align.Center, Color: darkSlate}),
			),
		),
		row.New(5),
	)

	// Section 1: Window Schedule (Kat/Cephe bazli)
	m.AddRows(
		row.New(8).Add(
			col.New(12).Add(
				text.New("1. KAT VE CEPHE BAZLI PENCERE VE CAM LISTESI", props.Text{
					Size:  10,
					Style: fontstyle.Bold,
					Color: darkSlate,
				}),
			),
		),
		row.New(7).WithStyle(&props.Cell{BackgroundColor: darkSlate}).Add(
			col.New(1).Add(text.New("Kod", props.Text{Top: 1.5, Left: 1, Size: 7.5, Style: fontstyle.Bold, Color: white})),
			col.New(2).Add(text.New("Kat / Cephe", props.Text{Top: 1.5, Size: 7.5, Style: fontstyle.Bold, Color: white})),
			col.New(2).Add(text.New("Profil Modeli", props.Text{Top: 1.5, Size: 7.5, Style: fontstyle.Bold, Color: white})),
			col.New(2).Add(text.New("Kasa Dis (mm)", props.Text{Top: 1.5, Size: 7.5, Style: fontstyle.Bold, Color: white})),
			col.New(2).Add(text.New("Acilim Tipi", props.Text{Top: 1.5, Size: 7.5, Style: fontstyle.Bold, Color: white})),
			col.New(2).Add(text.New("Net Cam (mm)", props.Text{Top: 1.5, Size: 7.5, Style: fontstyle.Bold, Color: white})),
			col.New(1).Add(text.New("Adet/m2", props.Text{Top: 1.5, Size: 7.5, Style: fontstyle.Bold, Align: align.Right, Color: white})),
		),
	)

	for i, w := range summary.Windows {
		bg := white
		if i%2 == 1 {
			bg = lightBg
		}
		profileName := "-"
		if w.Profile != nil {
			profileName = fmt.Sprintf("%s %s", w.Profile.Brand, w.Profile.Model)
		}
		var paneStrs []string
		for _, pane := range w.Calculation.Panes {
			paneStrs = append(paneStrs, fmt.Sprintf("%dx%d", pane.WidthMM, pane.HeightMM))
		}
		floorLabel := fmt.Sprintf("%d. Kat", w.Floor)
		if w.Floor == 0 {
			floorLabel = "Zemin"
		}

		m.AddRows(
			row.New(8).WithStyle(&props.Cell{BackgroundColor: bg}).Add(
				col.New(1).Add(text.New(asciiSafe(w.Label), props.Text{Top: 1.5, Left: 1, Size: 7.5, Style: fontstyle.Bold})),
				col.New(2).Add(text.New(asciiSafe(fmt.Sprintf("%s / %s", floorLabel, w.Facade)), props.Text{Top: 1.5, Size: 7.5})),
				col.New(2).Add(text.New(asciiSafe(profileName), props.Text{Top: 1.5, Size: 7.5})),
				col.New(2).Add(text.New(fmt.Sprintf("%dx%d", w.Calculation.FrameOuterWMM, w.Calculation.FrameOuterHMM), props.Text{Top: 1.5, Size: 7.5})),
				col.New(2).Add(text.New(asciiSafe(w.Calculation.OpeningTypeLabel), props.Text{Top: 1.5, Size: 7.5})),
				col.New(2).Add(text.New(strings.Join(paneStrs, ", "), props.Text{Top: 1.5, Size: 7.5, Style: fontstyle.Bold, Color: accentBlue})),
				col.New(1).Add(text.New(fmt.Sprintf("%dx / %.2f", w.Quantity, w.Calculation.TotalGlassM2), props.Text{Top: 1.5, Size: 7.5, Align: align.Right})),
			),
		)
	}

	// Section 2: Grouped Glass Cutting List
	m.AddRows(
		row.New(6),
		row.New(8).Add(
			col.New(12).Add(
				text.New("2. CAM URETIM / KESIM OZET LISTESI (EN x BOY x ADET)", props.Text{
					Size:  10,
					Style: fontstyle.Bold,
					Color: darkSlate,
				}),
			),
		),
		row.New(7).WithStyle(&props.Cell{BackgroundColor: darkSlate}).Add(
			col.New(4).Add(text.New("Profil Serisi", props.Text{Top: 1.5, Left: 1, Size: 8, Style: fontstyle.Bold, Color: white})),
			col.New(3).Add(text.New("Net Cam Olcusu (mm)", props.Text{Top: 1.5, Size: 8, Style: fontstyle.Bold, Color: white})),
			col.New(1).Add(text.New("Adet", props.Text{Top: 1.5, Size: 8, Style: fontstyle.Bold, Align: align.Center, Color: white})),
			col.New(2).Add(text.New("Birim m2", props.Text{Top: 1.5, Size: 8, Style: fontstyle.Bold, Align: align.Right, Color: white})),
			col.New(2).Add(text.New("Toplam m2", props.Text{Top: 1.5, Right: 1, Size: 8, Style: fontstyle.Bold, Align: align.Right, Color: white})),
		),
	)

	for i, c := range summary.CuttingList {
		bg := white
		if i%2 == 1 {
			bg = lightBg
		}
		m.AddRows(
			row.New(7.5).WithStyle(&props.Cell{BackgroundColor: bg}).Add(
				col.New(4).Add(text.New(asciiSafe(c.ProfileName), props.Text{Top: 1.5, Left: 1, Size: 8})),
				col.New(3).Add(text.New(fmt.Sprintf("%d x %d mm", c.WidthMM, c.HeightMM), props.Text{Top: 1.5, Size: 8, Style: fontstyle.Bold, Color: accentBlue})),
				col.New(1).Add(text.New(fmt.Sprintf("%d", c.Count), props.Text{Top: 1.5, Size: 8, Style: fontstyle.Bold, Align: align.Center})),
				col.New(2).Add(text.New(fmt.Sprintf("%.3f", c.UnitAreaM2), props.Text{Top: 1.5, Size: 8, Align: align.Right})),
				col.New(2).Add(text.New(fmt.Sprintf("%.3f", c.TotalAreaM2), props.Text{Top: 1.5, Right: 1, Size: 8, Style: fontstyle.Bold, Align: align.Right})),
			),
		)
	}

	// Section 3: Dimensioned Technical Cutting Schematics (all windows, 3 per row)
	if len(summary.Windows) > 0 {
		m.AddRows(
			row.New(6),
			row.New(8).Add(
				col.New(12).Add(
					text.New("3. OLCULU TEKNIK KESIM SEMALARI (KASA & NET CAM OLCULERI)", props.Text{
						Size:  10,
						Style: fontstyle.Bold,
						Color: darkSlate,
					}),
				),
			),
		)

		const perRow = 3
		for start := 0; start < len(summary.Windows); start += perRow {
			end := start + perRow
			if end > len(summary.Windows) {
				end = len(summary.Windows)
			}
			chunk := summary.Windows[start:end]
			diagramPNG, err := renderMiniSchematicPNG(chunk)
			if err == nil && len(diagramPNG) > 0 {
				m.AddRows(
					row.New(56).Add(
						col.New(12).Add(
							imgcomp.NewFromBytes(diagramPNG, extension.Png, props.Rect{
								Center:  true,
								Percent: 98,
							}),
						),
					),
					row.New(2),
				)
			}
		}
	}

	// Footer line
	m.AddRows(
		row.New(4),
		line.NewRow(1),
		row.New(6).Add(
			col.New(12).Add(
				text.New("FrameScan tarafindan otomatik uretilmistir. Tum olculer milimetre (mm) cinsindendir.", props.Text{
					Top:   1,
					Size:  7,
					Align: align.Center,
					Color: mutedGray,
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

// renderMiniSchematicPNG draws a crisp, dimensioned technical fabrication sheet
// for up to 3 windows per row: outer frame width/height dimension lines, mullion,
// sash swing triangles, and exact net glass cutting dimensions inside each pane.
func renderMiniSchematicPNG(windows []domain.WindowWithCalc) ([]byte, error) {
	const slots = 3
	width, height := 960, 290
	img := image.NewRGBA(image.Rect(0, 0, width, height))

	// Fill background
	bg := color.RGBA{248, 250, 252, 255}
	fillRect(img, 0, 0, width-1, height-1, bg)

	cardBg := color.RGBA{255, 255, 255, 255}
	cardBorder := color.RGBA{203, 213, 225, 255}
	frameColor := color.RGBA{30, 41, 59, 255}
	sashColor := color.RGBA{100, 116, 139, 255}
	glassColor := color.RGBA{186, 230, 253, 255}
	swingColor := color.RGBA{37, 99, 235, 255}
	dimColor := color.RGBA{71, 85, 105, 255}
	darkText := color.RGBA{15, 23, 42, 255}
	pillBg := color.RGBA{15, 23, 42, 255}
	pillText := color.RGBA{224, 242, 254, 255}
	accentText := color.RGBA{37, 99, 235, 255}

	slotW := width / slots
	for i := 0; i < len(windows) && i < slots; i++ {
		w := windows[i]
		cardX0 := i*slotW + 8
		cardY0 := 6
		cardX1 := (i+1)*slotW - 8
		cardY1 := height - 6

		fillRect(img, cardX0, cardY0, cardX1, cardY1, cardBg)
		strokeRect(img, cardX0, cardY0, cardX1, cardY1, cardBorder)

		cx := (cardX0 + cardX1) / 2
		cy := 152

		// Header: Window code + Floor / Facade + Quantity
		floorTxt := fmt.Sprintf("%d.Kat", w.Floor)
		if w.Floor == 0 {
			floorTxt = "Zemin"
		}
		header := asciiSafe(fmt.Sprintf("%s (x%d) | %s - %s", w.Label, w.Quantity, floorTxt, w.Facade))
		drawTextCentered(img, cx, cardY0+18, header, darkText)

		// Scale window proportionally inside 185x145 drawing area
		maxW, maxH := 185.0, 145.0
		aspect := float64(w.OpeningWidthMM) / float64(w.OpeningHeightMM)
		var rw, rh int
		if aspect >= maxW/maxH {
			rw = int(maxW)
			rh = int(maxW / aspect)
		} else {
			rh = int(maxH)
			rw = int(maxH * aspect)
		}
		if rw < 110 {
			rw = 110
		}
		if rh < 86 {
			rh = 86
		}

		// Shift slightly left to leave room for right-side height dimension label
		x0 := cx - rw/2 - 16
		y0 := cy - rh/2 + 4
		x1 := x0 + rw
		y1 := y0 + rh

		// Top Horizontal Dimension Line (Kasa Dis Eni)
		dimY := y0 - 14
		drawLine(img, x0, dimY, x1, dimY, dimColor)
		drawLine(img, x0, dimY-4, x0, dimY+4, dimColor)
		drawLine(img, x1, dimY-4, x1, dimY+4, dimColor)
		drawTextCentered(img, (x0+x1)/2, dimY-6, fmt.Sprintf("Kasa: %d mm", w.Calculation.FrameOuterWMM), accentText)

		// Right Vertical Dimension Line (Kasa Dis Boyu)
		dimX := x1 + 12
		drawLine(img, dimX, y0, dimX, y1, dimColor)
		drawLine(img, dimX-4, y0, dimX+4, y0, dimColor)
		drawLine(img, dimX-4, y1, dimX+4, y1, dimColor)
		drawTextLeft(img, dimX+6, (y0+y1)/2+4, fmt.Sprintf("%d", w.Calculation.FrameOuterHMM), accentText)
		drawTextLeft(img, dimX+6, (y0+y1)/2+16, "mm", dimColor)

		// Outer PVC Frame
		fillRect(img, x0, y0, x1, y1, frameColor)
		pad := 8
		ix0, iy0, ix1, iy1 := x0+pad, y0+pad, x1-pad, y1-pad

		if w.Calculation.HasMullion && len(w.Calculation.Panes) >= 2 {
			mid := (ix0 + ix1) / 2
			mHalf := 4
			drawBayWithLabel(img, ix0, iy0, mid-mHalf, iy1, w.Calculation.Panes[0], w.OpeningType, true, sashColor, glassColor, swingColor, pillBg, pillText)
			drawBayWithLabel(img, mid+mHalf, iy0, ix1, iy1, w.Calculation.Panes[1], w.OpeningType, false, sashColor, glassColor, swingColor, pillBg, pillText)
			fillRect(img, mid-mHalf, iy0, mid+mHalf, iy1, frameColor)
		} else if len(w.Calculation.Panes) > 0 {
			drawBayWithLabel(img, ix0, iy0, ix1, iy1, w.Calculation.Panes[0], w.OpeningType, w.HingeSide != "right", sashColor, glassColor, swingColor, pillBg, pillText)
		}

		// Footer: Profile & Opening Type
		profName := "-"
		if w.Profile != nil {
			profName = fmt.Sprintf("%s %s", w.Profile.Brand, w.Profile.Model)
		}
		footer1 := asciiSafe(profName)
		footer2 := asciiSafe(fmt.Sprintf("%s | Bosluk: %dx%d", w.Calculation.OpeningTypeLabel, w.OpeningWidthMM, w.OpeningHeightMM))
		drawTextCentered(img, cx, cardY1-24, footer1, darkText)
		drawTextCentered(img, cx, cardY1-10, footer2, dimColor)
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func drawBayWithLabel(
	img *image.RGBA,
	x0, y0, x1, y1 int,
	pane domain.GlassPane,
	openingType domain.OpeningType,
	hingeLeft bool,
	sashCol, glassCol, swingCol, pillBg, pillText color.RGBA,
) {
	gx0, gy0, gx1, gy1 := x0, y0, x1, y1
	if pane.Operable {
		fillRect(img, x0, y0, x1, y1, sashCol)
		gx0, gy0, gx1, gy1 = x0+6, y0+6, x1-6, y1-6
	}
	fillRect(img, gx0, gy0, gx1, gy1, glassCol)

	if pane.Operable {
		midY := (gy0 + gy1) / 2
		midX := (gx0 + gx1) / 2
		if openingType == domain.OpeningVasistas {
			drawLine(img, gx0, gy1, midX, gy0, swingCol)
			drawLine(img, gx1, gy1, midX, gy0, swingCol)
		} else if hingeLeft {
			drawLine(img, gx0, gy0, gx1, midY, swingCol)
			drawLine(img, gx0, gy1, gx1, midY, swingCol)
		} else {
			drawLine(img, gx1, gy0, gx0, midY, swingCol)
			drawLine(img, gx1, gy1, gx0, midY, swingCol)
		}
	}

	// Net glass cutting dimension badge centered inside pane
	label := fmt.Sprintf("%dx%d", pane.WidthMM, pane.HeightMM)
	textW := len(label) * 7
	cx := (gx0 + gx1) / 2
	cy := (gy0 + gy1) / 2
	px0 := cx - textW/2 - 4
	px1 := cx + textW/2 + 4
	py0 := cy - 8
	py1 := cy + 7
	if px0 < gx0+1 {
		px0 = gx0 + 1
	}
	if px1 > gx1-1 {
		px1 = gx1 - 1
	}
	fillRect(img, px0, py0, px1, py1, pillBg)
	drawTextCentered(img, cx, cy+4, label, pillText)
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

