import React, { useState } from 'react';
import { Layers, Ruler, Trash2, Calculator, ChevronDown, ChevronRight, Info } from 'lucide-react';
import type { WindowWithCalc } from '../types';
import { profileColor } from '../types';
import { fmtM2 } from '../utils/format';

interface WindowDetailPanelProps {
  windowItem: WindowWithCalc | null;
  readOnly?: boolean;
  /** 'stacked' arranges the 3 detail cards vertically (ideal for a side column). */
  layout?: 'horizontal' | 'stacked';
  onDelete?: (windowId: number) => void;
}

export const WindowDetailPanel: React.FC<WindowDetailPanelProps> = ({
  windowItem,
  readOnly = false,
  layout = 'horizontal',
  onDelete,
}) => {
  const [infoOpen, setInfoOpen] = useState(false);
  const [paramsOpen, setParamsOpen] = useState(true);
  const [formulaOpen, setFormulaOpen] = useState(true);

  if (!windowItem) {
    return (
      <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-8 flex flex-col items-center justify-center text-center min-h-[260px]">
        <span className="w-12 h-12 rounded-2xl bg-inset border border-line flex items-center justify-center text-fg-subtle mb-3">
          <Ruler className="w-6 h-6" />
        </span>
        <h3 className="text-sm font-bold text-fg">
          Pencere Seçilmedi
        </h3>
        <p className="text-xs text-fg-muted mt-1.5 max-w-[280px] leading-relaxed">
          Kesit detayını, PVC profil düşüm parametrelerini ve net cam formülünü görmek için listeden bir pencereye tıklayın.
        </p>
      </div>
    );
  }

  const { calculation: calc, profile } = windowItem;

  return (
    <div
      className="bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col"
      data-testid="window-detail-panel"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3 border-b border-line flex items-center justify-between gap-2.5 bg-surface">
        <span className="px-2.5 py-0.5 rounded-lg bg-primary text-primary-fg text-xs font-bold whitespace-nowrap shrink-0">
          {windowItem.label}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            aria-expanded={infoOpen}
            title="Pencere Bilgileri"
            aria-label="Pencere Bilgileri"
            className={`w-8 h-8 rounded-xl border inline-flex items-center justify-center transition-all cursor-pointer ${
              infoOpen
                ? 'border-accent/40 bg-accent-soft text-accent'
                : 'border-line bg-surface text-fg-muted hover:text-accent hover:border-accent/40 hover:bg-accent-soft'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
          </button>
          {!readOnly && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(windowItem.id)}
              title="Pencereyi Sil"
              aria-label="Pencereyi Sil"
              className="w-8 h-8 rounded-xl border border-red-500/35 bg-red-500/12 inline-flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Window Info */}
      {infoOpen && (
        <div className="px-4 sm:px-5 py-3 border-b border-line bg-inset/50 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-fg">
              {windowItem.label}
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-surface border border-line text-fg-muted">
              {windowItem.opening_width_mm}×{windowItem.opening_height_mm} mm
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-muted">
            <span>
              {profile ? `${profile.brand} ${profile.model}` : 'Profil'} —{' '}
              <span className="text-fg font-medium">{calc.opening_type_label}</span>
            </span>
            <span className="text-line-strong hidden sm:inline">·</span>
            <span className="inline-flex items-center gap-1.5" data-testid="window-color">
              <span
                className="inline-block w-3 h-3 rounded-sm border border-line-strong"
                style={{ backgroundColor: profileColor(windowItem.color).hex }}
              />
              <span>Renk:</span>
              <span className="text-fg font-medium">{profileColor(windowItem.color).label}</span>
              {profileColor(windowItem.color).ral && (
                <span className="font-mono text-[11px] text-fg-subtle">RAL {profileColor(windowItem.color).ral}</span>
              )}
            </span>
          </div>
        </div>
      )}

      <div
        className={`p-4 grid grid-cols-1 gap-3.5 items-start ${
          layout === 'stacked' ? '' : 'sm:p-5 lg:grid-cols-3 gap-4'
        }`}
      >
        {/* Technical Cross-Section Diagram */}
        <div className="bg-inset border border-line rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-fg-muted mb-2">
            <span className="font-medium text-fg-muted">Teknik Kesit & Net Cam Şeması</span>
            <span>Adet: {windowItem.quantity}×</span>
          </div>
          {(() => {
            const svgW = 320;
            const topPad = 24;
            const bottomPad = 26;
            const maxW = 240;
            const maxH = 210;

            const openW = Math.max(1, calc.opening_width_mm);
            const openH = Math.max(1, calc.opening_height_mm);
            const scale = Math.min(maxW / openW, maxH / openH);

            const wallW = openW * scale;
            const wallH = openH * scale;
            const wallX = (svgW - wallW) / 2;
            const wallY = topPad;
            const svgH = Math.ceil(wallY + wallH + bottomPad);

            const wcMM = Math.max(0, (openW - calc.frame_outer_w_mm) / 2);
            const wcPx = Math.max(3, Math.min(8, wcMM * scale));
            const frameX = wallX + wcPx;
            const frameY = wallY + wcPx;
            const frameW = Math.max(16, wallW - wcPx * 2);
            const frameH = Math.max(16, wallH - wcPx * 2);

            const frameThickMM = profile?.frame_width_mm ?? 64;
            const frameThickPx = Math.max(4, Math.min(frameW * 0.16, frameH * 0.16, frameThickMM * scale));
            const ix = frameX + frameThickPx;
            const iy = frameY + frameThickPx;
            const iw = Math.max(10, frameW - frameThickPx * 2);
            const ih = Math.max(10, frameH - frameThickPx * 2);

            const hasTransom = calc.has_transom && calc.panes.length >= 2;
            const mullionMM = profile?.mullion_width_mm ?? 78;
            const transomGap = hasTransom ? Math.max(3, Math.min(ih * 0.06, mullionMM * scale)) : 0;
            const transomRatio =
              hasTransom && calc.lower_bay_height_mm > 0
                ? Math.min(0.65, Math.max(0.15, calc.lower_bay_height_mm / openH))
                : 0.3;
            const transomH = hasTransom ? Math.max(14, (ih - transomGap) * transomRatio) : 0;
            const upperH = Math.max(14, ih - transomH - transomGap);
            const upperPanes = hasTransom ? calc.panes.slice(0, calc.panes.length - 1) : calc.panes;
            const bottomPane = hasTransom ? calc.panes[calc.panes.length - 1] : null;
            const cols = Math.max(1, upperPanes.length);
            const gap = cols > 1 ? Math.max(3, Math.min(iw * 0.08, mullionMM * scale)) : 0;
            const colW = (iw - gap * (cols - 1)) / cols;

            const dimFont = Math.max(6.5, Math.min(11, colW / 7.2, upperH / 3.5));
            const roleFont = Math.max(5.5, Math.min(8, colW / 10.5, upperH / 5));
            const showRole = colW >= 46 && upperH >= 32;

            return (
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto">
                {/* Outer Wall Clearance */}
                <rect
                  x={wallX}
                  y={wallY}
                  width={wallW}
                  height={wallH}
                  fill="none"
                  stroke="var(--draw-line)"
                  strokeDasharray="4 3"
                  strokeWidth="1"
                />
                {/* Kasa */}
                <rect
                  x={frameX}
                  y={frameY}
                  width={frameW}
                  height={frameH}
                  fill={profileColor(windowItem.color).hex}
                  stroke="var(--draw-wall-edge)"
                  strokeWidth="1.5"
                  rx="2"
                />

                {/* Inner Opening: Custom Draw.io Layout Tree OR Legacy Preset */}
                {calc.has_custom_layout && calc.panes.length > 0 ? (
                  <>
                    {calc.panes.map((pane) => {
                      const px = ix + (pane.rect_x ?? 0) * iw;
                      const py = iy + (pane.rect_y ?? 0) * ih;
                      const pw = Math.max(4, (pane.rect_w ?? 1) * iw);
                      const ph = Math.max(4, (pane.rect_h ?? 1) * ih);
                      const pDimFont = Math.max(6, Math.min(10, pw / 7, ph / 3.5));
                      const pRoleFont = Math.max(5.5, Math.min(7.5, pw / 10, ph / 5));
                      const isPanel =
                        pane.bay_type === 'panel' ||
                        (pane.glass_type ?? '').toLowerCase().includes('panel') ||
                        (pane.glass_type ?? '').toLowerCase().includes('lambri');
                      return (
                        <g key={pane.index}>
                          <rect
                            x={px}
                            y={py}
                            width={pw}
                            height={ph}
                            fill={isPanel ? profileColor(windowItem.color).hex : 'var(--draw-glass-a)'}
                            fillOpacity={isPanel ? 0.8 : 0.55}
                            stroke="var(--draw-glass-edge)"
                            strokeWidth="1"
                          />
                          {pw >= 28 && ph >= 18 && (
                            <text
                              x={px + pw / 2}
                              y={pw >= 44 && ph >= 30 ? py + ph / 2 - 1.5 : py + ph / 2 + pDimFont * 0.35}
                              textAnchor="middle"
                              fill="var(--draw-text-strong)"
                              fontSize={pDimFont}
                              fontWeight="700"
                            >
                              {pane.width_mm}×{pane.height_mm}
                            </text>
                          )}
                          {pw >= 44 && ph >= 30 && (
                            <text
                              x={px + pw / 2}
                              y={py + ph / 2 + pRoleFont + 2}
                              textAnchor="middle"
                              fill="var(--draw-text)"
                              fontSize={pRoleFont}
                            >
                              {pane.role}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {(calc.mullions ?? []).map((m, idx) => {
                      const mx = ix + m.rect_x * iw;
                      const my = iy + m.rect_y * ih;
                      const mw = m.axis === 'vertical' ? Math.max(3, m.rect_w * iw) : m.rect_w * iw;
                      const mh = m.axis === 'horizontal' ? Math.max(3, m.rect_h * ih) : m.rect_h * ih;
                      return m.mullion_type === 'floating' ? (
                        <line
                          key={idx}
                          x1={mx}
                          y1={my}
                          x2={mx}
                          y2={my + mh}
                          stroke="var(--draw-wall-edge)"
                          strokeWidth="1.2"
                          strokeDasharray="3 2"
                        />
                      ) : (
                        <rect
                          key={idx}
                          x={mx}
                          y={my}
                          width={mw}
                          height={mh}
                          fill={profileColor(windowItem.color).hex}
                          stroke="var(--draw-wall-edge)"
                          strokeWidth="0.8"
                        />
                      );
                    })}
                  </>
                ) : (
                  <>
                {/* Inner Opening (true-ratio cols + optional proportional lower transom) */}
                {upperPanes.map((pane, idx) => {
                  const px = ix + idx * (colW + gap);
                  return (
                    <g key={pane.index}>
                      <rect
                        x={px}
                        y={iy}
                        width={colW}
                        height={upperH}
                        fill="var(--draw-glass-a)"
                        fillOpacity="0.55"
                        stroke="var(--draw-glass-edge)"
                        strokeWidth="1"
                      />
                      <text
                        x={px + colW / 2}
                        y={showRole ? iy + upperH / 2 - 2 : iy + upperH / 2 + dimFont * 0.35}
                        textAnchor="middle"
                        fill="var(--draw-text-strong)"
                        fontSize={dimFont}
                        fontWeight="700"
                      >
                        {pane.width_mm}×{pane.height_mm}
                      </text>
                      {showRole && (
                        <text
                          x={px + colW / 2}
                          y={iy + upperH / 2 + roleFont + 2}
                          textAnchor="middle"
                          fill="var(--draw-text)"
                          fontSize={roleFont}
                        >
                          {pane.role}
                        </text>
                      )}
                      {idx < cols - 1 && (
                        <rect
                          x={px + colW}
                          y={iy}
                          width={gap}
                          height={upperH}
                          fill={profileColor(windowItem.color).hex}
                          stroke="var(--draw-wall-edge)"
                          strokeWidth="0.8"
                        />
                      )}
                    </g>
                  );
                })}

                {hasTransom && bottomPane && (
                  <g>
                    <rect
                      x={ix}
                      y={iy + upperH}
                      width={iw}
                      height={transomGap}
                      fill={profileColor(windowItem.color).hex}
                      stroke="var(--draw-wall-edge)"
                      strokeWidth="0.8"
                    />
                    <rect
                      x={ix}
                      y={iy + upperH + transomGap}
                      width={iw}
                      height={transomH}
                      fill="var(--draw-glass-a)"
                      fillOpacity="0.45"
                      stroke="var(--draw-glass-edge)"
                      strokeWidth="1"
                    />
                    <text
                      x={ix + iw / 2}
                      y={iy + upperH + transomGap + transomH / 2 + 3}
                      textAnchor="middle"
                      fill="var(--draw-text-strong)"
                      fontSize={Math.max(6.5, Math.min(9, transomH * 0.45, iw / 16))}
                      fontWeight="700"
                    >
                      {bottomPane.width_mm}×{bottomPane.height_mm} (Alt Sabit)
                    </text>
                  </g>
                )}
                  </>
                )}

                {/* Left Dimension (Rough Opening Height) */}
                <text
                  x={wallX - 10}
                  y={wallY + wallH / 2}
                  textAnchor="middle"
                  fill="var(--draw-text)"
                  fontSize="8.5"
                  fontWeight="600"
                  transform={`rotate(-90 ${wallX - 10} ${wallY + wallH / 2})`}
                >
                  {calc.opening_height_mm} mm
                </text>

                {/* Top Dimension (Rough Opening Width) */}
                <text x={svgW / 2} y="14" textAnchor="middle" fill="var(--draw-text)" fontSize="9.5" fontWeight="600">
                  Boşluk Eni: {calc.opening_width_mm} mm (Kasa: {calc.frame_outer_w_mm} mm)
                </text>

                {/* Bottom Dimension */}
                <text x={svgW / 2} y={svgH - 8} textAnchor="middle" fill="var(--draw-dim)" fontSize="9.5" fontWeight="600">
                  {calc.total_glass_m2 > 0 ? `Net Cam: ${fmtM2(calc.total_glass_m2, 3)} m²` : ''}
                  {calc.total_glass_m2 > 0 && (calc.total_panel_m2 ?? 0) > 0 ? ' · ' : ''}
                  {(calc.total_panel_m2 ?? 0) > 0 ? `Panel: ${fmtM2(calc.total_panel_m2 ?? 0, 3)} m²` : ''}
                  {' '}({calc.total_pane_count} parça)
                </text>
              </svg>
            );
          })()}
        </div>

        {/* Profile Deduction Parameters (Collapsible, open by default) */}
        {profile && (
          <div className="bg-inset border border-line rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setParamsOpen((v) => !v)}
              aria-expanded={paramsOpen}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-xs font-bold text-fg hover:bg-hover/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-accent-soft text-accent inline-flex items-center justify-center shrink-0">
                  <Layers className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">Profil Düşüm Parametreleri ({profile.brand})</span>
              </span>
              {paramsOpen ? (
                <ChevronDown className="w-4 h-4 text-fg-muted shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-fg-muted shrink-0" />
              )}
            </button>
            {paramsOpen && (
              <div className="px-3.5 pb-3.5 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] border-t border-line/70">
                <div className="flex justify-between bg-surface border border-line/70 px-2.5 py-2 rounded-lg">
                  <span className="text-fg-muted">Duvar Boşluğu</span>
                  <span className="font-mono font-semibold text-fg">{profile.wall_clearance_mm} mm</span>
                </div>
                <div className="flex justify-between bg-surface border border-line/70 px-2.5 py-2 rounded-lg">
                  <span className="text-fg-muted">Kasa Kalınlığı</span>
                  <span className="font-mono font-semibold text-fg">{profile.frame_width_mm} mm</span>
                </div>
                <div className="flex justify-between bg-surface border border-line/70 px-2.5 py-2 rounded-lg">
                  <span className="text-fg-muted">Kanat Profili</span>
                  <span className="font-mono font-semibold text-fg">{profile.sash_width_mm} mm</span>
                </div>
                <div className="flex justify-between bg-surface border border-line/70 px-2.5 py-2 rounded-lg">
                  <span className="text-fg-muted">Binme Payı</span>
                  <span className="font-mono font-semibold text-fg">{profile.sash_overlap_mm} mm</span>
                </div>
                <div className="flex justify-between bg-surface border border-line/70 px-2.5 py-2 rounded-lg">
                  <span className="text-fg-muted">Orta Kayıt</span>
                  <span className="font-mono font-semibold text-fg">{profile.mullion_width_mm} mm</span>
                </div>
                <div className="flex justify-between bg-surface border border-line/70 px-2.5 py-2 rounded-lg">
                  <span className="text-fg-muted">Cam Takoz/Conta</span>
                  <span className="font-mono font-semibold text-fg">{profile.glass_clearance_mm} mm</span>
                </div>
                <div className="flex justify-between bg-surface border border-line/70 px-2.5 py-2 rounded-lg sm:col-span-2">
                  <span className="text-fg-muted">Cam Yuvası</span>
                  <span className="font-mono font-semibold text-fg">{profile.glass_rebate_mm} mm</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Formula Breakdown (Collapsible, open by default) */}
        <div className="bg-inset border border-line rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setFormulaOpen((v) => !v)}
            aria-expanded={formulaOpen}
            className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-xs font-bold text-fg hover:bg-hover/50 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-lg bg-accent-soft text-accent inline-flex items-center justify-center shrink-0">
                <Calculator className="w-3.5 h-3.5" />
              </span>
              <span className="truncate">Adım Adım Cam Ölçüsü Formülü</span>
            </span>
            {formulaOpen ? (
              <ChevronDown className="w-4 h-4 text-fg-muted shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-fg-muted shrink-0" />
            )}
          </button>
          {formulaOpen && (
            <div className="px-3.5 pb-3.5 pt-2 space-y-2 border-t border-line/70">
              {calc.formula_steps.map((step, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 text-[11px] bg-surface border border-line/70 px-3 py-2 rounded-lg"
                >
                  <div className="min-w-0">
                    <div className="text-fg font-semibold">{step.label}</div>
                    <div className="text-fg-muted font-mono text-[10px] truncate">{step.expression}</div>
                  </div>
                  <span className="font-mono font-bold text-accent bg-accent-soft px-2 py-0.5 rounded-md shrink-0">
                    {step.result_mm} mm
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

