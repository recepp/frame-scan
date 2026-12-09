import React, { useState } from 'react';
import { Layers, Ruler, Trash2, Calculator, Copy, ChevronDown, ChevronRight } from 'lucide-react';
import type { WindowWithCalc } from '../types';
import { profileColor } from '../types';
import { fmtM2 } from '../utils/format';

interface WindowDetailPanelProps {
  windowItem: WindowWithCalc | null;
  readOnly?: boolean;
  /** 'stacked' arranges the 3 detail cards vertically (ideal for a side column). */
  layout?: 'horizontal' | 'stacked';
  onDelete?: (windowId: number) => void;
  onCopy?: (windowItem: WindowWithCalc) => void;
}

export const WindowDetailPanel: React.FC<WindowDetailPanelProps> = ({
  windowItem,
  readOnly = false,
  layout = 'horizontal',
  onDelete,
  onCopy,
}) => {
  const [paramsOpen, setParamsOpen] = useState(false);
  const [formulaOpen, setFormulaOpen] = useState(false);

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
          Kesit detayını, PVC profil düşüm parametrelerini ve net cam formülünü görmek için cephe modelinden bir pencereye tıklayın.
        </p>
      </div>
    );
  }

  const { calculation: calc, profile } = windowItem;
  const floorLabel = windowItem.floor === 0 ? 'Zemin Kat' : `${windowItem.floor}. Kat`;

  return (
    <div
      className="bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col"
      data-testid="window-detail-panel"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-line flex items-start justify-between gap-2.5 bg-surface">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-lg bg-primary text-primary-fg text-xs font-bold whitespace-nowrap shrink-0">
              {windowItem.label}
            </span>
            <span className="text-xs font-semibold text-fg">
              {floorLabel} · {windowItem.facade} Cephesi · Aks A{windowItem.axis_index}
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-inset border border-line text-fg-muted">
              {windowItem.opening_width_mm}×{windowItem.opening_height_mm} mm
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted mt-1.5">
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

        <div className="flex items-center gap-1.5 shrink-0">
          {!readOnly && onCopy && (
            <button
              type="button"
              onClick={() => onCopy(windowItem)}
              title="Bu pozu başka bir konuma kopyala"
              aria-label="Kopyala"
              className="w-8 h-8 rounded-xl border border-line bg-surface inline-flex items-center justify-center text-fg-muted hover:text-accent hover:border-accent/40 hover:bg-accent-soft transition-all cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}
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
          <svg viewBox="0 0 320 175" className="w-full h-auto">
            {/* Outer Wall Clearance */}
            <rect
              x="44"
              y="22"
              width="232"
              height="126"
              fill="none"
              stroke="var(--draw-line)"
              strokeDasharray="4 3"
              strokeWidth="1"
            />
            {/* Kasa */}
            <rect
              x="54"
              y="30"
              width="212"
              height="110"
              fill={profileColor(windowItem.color).hex}
              stroke="var(--draw-wall-edge)"
              strokeWidth="1.5"
              rx="2"
            />
            {/* Inner Opening (1/2/3 cols + optional French lower transom) */}
            {(() => {
              const hasTransom = calc.has_transom && calc.panes.length >= 2;
              const ix = 68;
              const iy = 42;
              const iw = 184;
              const ih = 86;
              const transomH = hasTransom ? 26 : 0;
              const transomGap = hasTransom ? 5 : 0;
              const upperH = ih - transomH - transomGap;
              const upperPanes = hasTransom ? calc.panes.slice(0, calc.panes.length - 1) : calc.panes;
              const bottomPane = hasTransom ? calc.panes[calc.panes.length - 1] : null;
              const cols = Math.max(1, upperPanes.length);
              const gap = cols > 1 ? 6 : 0;
              const colW = (iw - gap * (cols - 1)) / cols;

              return (
                <>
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
                          y={iy + upperH / 2 - 2}
                          textAnchor="middle"
                          fill="var(--draw-text-strong)"
                          fontSize={cols === 3 ? '8' : cols === 2 ? '9.5' : '11.5'}
                          fontWeight="700"
                        >
                          {pane.width_mm}×{pane.height_mm}
                        </text>
                        <text
                          x={px + colW / 2}
                          y={iy + upperH / 2 + 10}
                          textAnchor="middle"
                          fill="var(--draw-text)"
                          fontSize={cols === 3 ? '6.5' : '8'}
                        >
                          {pane.role}
                        </text>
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
                        fontSize="9"
                        fontWeight="700"
                      >
                        {bottomPane.width_mm}×{bottomPane.height_mm} (Alt Sabit)
                      </text>
                    </g>
                  )}
                </>
              );
            })()}

            {/* Top Dimension (Rough Opening Width) */}
            <text x="160" y="14" textAnchor="middle" fill="var(--draw-text)" fontSize="9.5" fontWeight="600">
              Boşluk Eni: {calc.opening_width_mm} mm (Kasa: {calc.frame_outer_w_mm} mm)
            </text>
            {/* Bottom Dimension */}
            <text x="160" y="165" textAnchor="middle" fill="var(--draw-dim)" fontSize="9.5" fontWeight="600">
              Toplam Net Cam: {fmtM2(calc.total_glass_m2, 3)} m² ({calc.total_pane_count} parça)
            </text>
          </svg>
        </div>

        {/* Profile Deduction Parameters (Collapsible, closed by default) */}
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
              <div className="px-3.5 pb-3.5 pt-1 grid grid-cols-2 gap-2 text-[11px] border-t border-line/70">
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
                <div className="flex justify-between bg-surface border border-line/70 px-2.5 py-2 rounded-lg col-span-2">
                  <span className="text-fg-muted">Cam Yuvası</span>
                  <span className="font-mono font-semibold text-fg">{profile.glass_rebate_mm} mm</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Formula Breakdown (Collapsible, closed by default) */}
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

