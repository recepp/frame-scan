package http

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"frame-scan/backend/internal/domain"
	"frame-scan/backend/internal/service"
)

func TestPozStudio_CustomLayoutSyncBulkDeleteAndPDF(t *testing.T) {
	router := setupTestRouter(t)

	// Login as admin
	loginRec := doReq(router, http.MethodPost, "/api/auth/login", strings.NewReader(`{"email":"admin@framescan.local","password":"framescan123"}`), "")
	if loginRec.Code != http.StatusOK {
		t.Fatalf("login failed: %d %s", loginRec.Code, loginRec.Body.String())
	}
	var authRes service.AuthResponse
	if err := json.Unmarshal(loginRec.Body.Bytes(), &authRes); err != nil {
		t.Fatalf("decode login: %v", err)
	}
	token := authRes.Token

	// Fetch profiles
	profRec := doReq(router, http.MethodGet, "/api/profiles", nil, token)
	var profiles []domain.PVCProfile
	if err := json.Unmarshal(profRec.Body.Bytes(), &profiles); err != nil || len(profiles) == 0 {
		t.Fatalf("expected profiles, got err=%v len=%d", err, len(profiles))
	}
	profID := profiles[0].ID

	// Create project
	projRec := doReq(router, http.MethodPost, "/api/projects", strings.NewReader(`{"name":"Stüdyo Test","customer":"Test Müşteri","address":"İstanbul","floor_count":4}`), token)
	if projRec.Code != http.StatusCreated {
		t.Fatalf("create project failed: %d %s", projRec.Code, projRec.Body.String())
	}
	var project domain.Project
	_ = json.Unmarshal(projRec.Body.Bytes(), &project)

	// 1. Create persistent PozTemplate with nested Draw.io layout_json (vertical + horizontal + panel)
	layoutJSON := `{"id":"r","kind":"split","axis":"vertical","split_mm":700,"mullion_type":"standard","children":[{"id":"l","kind":"leaf","opening_type":"tilt_turn","hinge_side":"left"},{"id":"rt","kind":"split","axis":"horizontal","split_mm":450,"mullion_type":"standard","children":[{"id":"rt1","kind":"leaf","opening_type":"vasistas","hinge_side":"bottom"},{"id":"rt2","kind":"leaf","opening_type":"panel"}]}]}`
	tplPayload, _ := json.Marshal(map[string]any{
		"label":             "P-01",
		"opening_width_mm":  1600,
		"opening_height_mm": 1500,
		"profile_id":        profID,
		"opening_type":      "custom_layout",
		"hinge_side":        "left",
		"color":             "antrasit",
		"layout_json":       layoutJSON,
	})
	tplRec := doReq(router, http.MethodPost, fmt.Sprintf("/api/projects/%d/poz-templates", project.ID), bytes.NewReader(tplPayload), token)
	if tplRec.Code != http.StatusCreated {
		t.Fatalf("create poz template failed: %d %s", tplRec.Code, tplRec.Body.String())
	}
	var tpl domain.PozTemplateWithCalc
	if err := json.Unmarshal(tplRec.Body.Bytes(), &tpl); err != nil {
		t.Fatalf("decode poz template: %v", err)
	}
	if !tpl.Calculation.HasCustomLayout || len(tpl.Calculation.Panes) != 3 {
		t.Fatalf("expected custom layout with 3 panes, got hasCustom=%v panes=%d", tpl.Calculation.HasCustomLayout, len(tpl.Calculation.Panes))
	}

	// 2. Place 3 copies of P-01 on the building
	var winIDs []uint
	for axis := 1; axis <= 3; axis++ {
		wPayload, _ := json.Marshal(map[string]any{
			"label":             tpl.Label,
			"floor":             1,
			"facade":            "Güney",
			"axis_index":        axis,
			"opening_width_mm":  tpl.OpeningWidthMM,
			"opening_height_mm": tpl.OpeningHeightMM,
			"profile_id":        profID,
			"opening_type":      "custom_layout",
			"hinge_side":        "left",
			"color":             "antrasit",
			"layout_json":       layoutJSON,
			"poz_template_id":   tpl.ID,
			"quantity":          1,
		})
		wRec := doReq(router, http.MethodPost, fmt.Sprintf("/api/projects/%d/windows", project.ID), bytes.NewReader(wPayload), token)
		if wRec.Code != http.StatusCreated {
			t.Fatalf("add window axis %d failed: %d %s", axis, wRec.Code, wRec.Body.String())
		}
		var createdWin domain.WindowWithCalc
		_ = json.Unmarshal(wRec.Body.Bytes(), &createdWin)
		winIDs = append(winIDs, createdWin.ID)
	}

	// 3. Update PozTemplate with sync_windows=true (width 1600 -> 1800)
	updTplPayload, _ := json.Marshal(map[string]any{
		"label":             "P-01",
		"opening_width_mm":  1800,
		"opening_height_mm": 1500,
		"profile_id":        profID,
		"opening_type":      "custom_layout",
		"hinge_side":        "left",
		"color":             "antrasit",
		"layout_json":       layoutJSON,
		"sync_windows":      true,
	})
	updTplRec := doReq(router, http.MethodPut, fmt.Sprintf("/api/projects/%d/poz-templates/%d", project.ID, tpl.ID), bytes.NewReader(updTplPayload), token)
	if updTplRec.Code != http.StatusOK {
		t.Fatalf("update poz template failed: %d %s", updTplRec.Code, updTplRec.Body.String())
	}

	// Verify all 3 placed windows were synced to 1800mm
	sumRec := doReq(router, http.MethodGet, fmt.Sprintf("/api/projects/%d", project.ID), nil, token)
	var summary domain.ProjectSummary
	if err := json.Unmarshal(sumRec.Body.Bytes(), &summary); err != nil {
		t.Fatalf("decode summary: %v", err)
	}
	if len(summary.Windows) != 3 {
		t.Fatalf("expected 3 windows, got %d", len(summary.Windows))
	}
	for _, w := range summary.Windows {
		if w.OpeningWidthMM != 1800 {
			t.Fatalf("expected synced window width 1800, got %d", w.OpeningWidthMM)
		}
	}
	if len(summary.PozTemplates) != 1 || summary.PozTemplates[0].PlacedCount != 3 {
		t.Fatalf("expected 1 poz template with placed_count=3, got %+v", summary.PozTemplates)
	}

	// 4. Generate PDF with custom layout windows
	pdfRec := doReq(router, http.MethodGet, fmt.Sprintf("/api/projects/%d/pdf", project.ID), nil, token)
	if pdfRec.Code != http.StatusOK {
		t.Fatalf("PDF generation failed: %d %s", pdfRec.Code, pdfRec.Body.String())
	}
	if !bytes.HasPrefix(pdfRec.Body.Bytes(), []byte("%PDF-")) {
		t.Fatalf("expected valid PDF header")
	}

	// 5. Bulk delete 2 of the 3 windows
	bulkBody, _ := json.Marshal(map[string]any{"window_ids": []uint{winIDs[0], winIDs[1]}})
	bulkRec := doReq(router, http.MethodPost, fmt.Sprintf("/api/projects/%d/windows/bulk-delete", project.ID), bytes.NewReader(bulkBody), token)
	if bulkRec.Code != http.StatusOK {
		t.Fatalf("bulk delete failed: %d %s", bulkRec.Code, bulkRec.Body.String())
	}
	var bulkRes struct {
		Deleted int64 `json:"deleted"`
	}
	_ = json.Unmarshal(bulkRec.Body.Bytes(), &bulkRes)
	if bulkRes.Deleted != 2 {
		t.Fatalf("expected deleted=2, got %d", bulkRes.Deleted)
	}

	// 6. Delete PozTemplate and confirm remaining 1 window is intact
	delTplRec := doReq(router, http.MethodDelete, fmt.Sprintf("/api/projects/%d/poz-templates/%d", project.ID, tpl.ID), nil, token)
	if delTplRec.Code != http.StatusNoContent {
		t.Fatalf("delete poz template failed: %d %s", delTplRec.Code, delTplRec.Body.String())
	}
	sumRec2 := doReq(router, http.MethodGet, fmt.Sprintf("/api/projects/%d", project.ID), nil, token)
	var summary2 domain.ProjectSummary
	_ = json.Unmarshal(sumRec2.Body.Bytes(), &summary2)
	if len(summary2.Windows) != 1 || len(summary2.PozTemplates) != 0 {
		t.Fatalf("expected 1 remaining window and 0 templates, got windows=%d templates=%d", len(summary2.Windows), len(summary2.PozTemplates))
	}

	// 7. Verify LayoutOverrides validation (out-of-range rejected with 400)
	badOverrideJSON := `{"id":"r","kind":"leaf","opening_type":"fixed","overrides":{"frame_top_mm":999}}`
	badPayload, _ := json.Marshal(map[string]any{
		"label":             "P-BAD",
		"opening_width_mm":  1400,
		"opening_height_mm": 1500,
		"profile_id":        profID,
		"opening_type":      "custom_layout",
		"hinge_side":        "left",
		"color":             "beyaz",
		"layout_json":       badOverrideJSON,
	})
	badRec := doReq(router, http.MethodPost, fmt.Sprintf("/api/projects/%d/poz-templates", project.ID), bytes.NewReader(badPayload), token)
	if badRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for out-of-range frame_top_mm override, got %d (%s)", badRec.Code, badRec.Body.String())
	}

	// 8. Verify valid LayoutOverrides persistence and effective calculation via API
	goodOverrideJSON := `{"id":"r","kind":"split","axis":"vertical","ratio":0.5,"overrides":{"frame_top_mm":80,"frame_bottom_mm":20,"frame_left_mm":80,"frame_right_mm":80,"sash_width_mm":105,"mullion_mm":105},"children":[{"id":"l","kind":"leaf","opening_type":"fixed"},{"id":"rt","kind":"leaf","opening_type":"tilt_turn","hinge_side":"right"}]}`
	goodPayload, _ := json.Marshal(map[string]any{
		"label":             "P-OV",
		"opening_width_mm":  1600,
		"opening_height_mm": 1500,
		"profile_id":        profID,
		"opening_type":      "custom_layout",
		"hinge_side":        "left",
		"color":             "beyaz",
		"layout_json":       goodOverrideJSON,
	})
	goodRec := doReq(router, http.MethodPost, fmt.Sprintf("/api/projects/%d/poz-templates", project.ID), bytes.NewReader(goodPayload), token)
	if goodRec.Code != http.StatusCreated {
		t.Fatalf("expected 201 for valid layout overrides, got %d (%s)", goodRec.Code, goodRec.Body.String())
	}
	var ovTpl domain.PozTemplateWithCalc
	if err := json.Unmarshal(goodRec.Body.Bytes(), &ovTpl); err != nil {
		t.Fatalf("decode ovTpl: %v", err)
	}
	if ovTpl.Calculation.MullionWidthMM != 105 {
		t.Fatalf("expected overridden MullionWidthMM=105, got %d", ovTpl.Calculation.MullionWidthMM)
	}
}
