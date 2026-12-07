import React from 'react';
import { Layers, Ruler, Trash2, Calculator, Copy } from 'lucide-react';
import type { WindowWithCalc } from '../types';
import { profileColor } from '../types';
import { fmtM2 } from '../utils/format';

interface WindowDetailPanelProps {
  windowItem: WindowWithCalc | null;
  readOnly?: boolean;
  onDelete?: (windowId: number) => void;
  onCopy?: (windowItem: WindowWithCalc) => void;
}

export const WindowDetailPanel: React.FC<WindowDetailPanelProps> = ({
  windowItem,
  readOnly = false,
  onDelete,
  onCopy,
}) => {
  if (!windowItem) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col items-center justify-center text-center min-h-[340px]">
        <Ruler className="w-10 h-10 text-slate-600 mb-3" />
        <h3 className="text-sm font-semibold text-slate-200">
          Pencere Seçilmedi
        </h3>
        <p className="text-xs text-slate-400 mt-1 max-w-[240px]">
          Kesit detayını, PVC profil düşüm parametrelerini ve net cam formülünü görmek için cephe modelinden bir pencereye tıklayın.
        </p>
      </div>
    );
  }

  const { calculation: calc, profile } = windowItem;
  const floorLabel = windowItem.floor === 0 ? 'Zemin Kat' : `${windowItem.floor}. Kat`;

  return (
    <div
      className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col"
      data-testid="window-detail-panel"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-xs font-bold">
              {windowItem.label}
            </span>
            <span className="text-xs font-medium text-slate-300">
              {floorLabel} · {windowItem.facade} Cephesi · Aks A{windowItem.axis_index}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {profile ? `${profile.brand} ${profile.model}` : 'Profil'} — {calc.opening_type_label}
          </p>
          <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5" data-testid="window-color">
            <span
              className="inline-block w-3 h-3 rounded-sm border border-slate-500"
              style={{ backgroundColor: profileColor(windowItem.color).hex }}
            />
            Renk: <span className="text-slate-200">{profileColor(windowItem.color).label}</span>
            {profileColor(windowItem.color).ral && <span>· RAL {profileColor(windowItem.color).ral}</span>}
          </p>
        </div>

        <div className="flex items-center gap-1">
        {!readOnly && onCopy && (
          <button
            type="button"
            onClick={() => onCopy(windowItem)}
            title="Bu pozu başka bir konuma kopyala"
            className="px-2 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-blue-300 hover:bg-blue-500/10 transition-colors cursor-pointer flex items-center gap-1"
          >
            <Copy className="w-4 h-4" />
            <span className="hidden sm:inline">Kopyala</span>
          </button>
        )}
        {!readOnly && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(windowItem.id)}
            title="Pencereyi Sil"
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {/* Technical Cross-Section Diagram */}
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
            <span className="font-medium text-slate-300">Teknik Kesit & Net Cam Şeması</span>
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
              stroke="#64748b"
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
              stroke="#334155"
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
                          fill="#0ea5e9"
                          fillOpacity="0.3"
                          stroke="#0284c7"
                          strokeWidth="1"
                        />
                        <text
                          x={px + colW / 2}
                          y={iy + upperH / 2 - 2}
                          textAnchor="middle"
                          fill="#e0f2fe"
                          fontSize={cols === 3 ? '8' : cols === 2 ? '9.5' : '11.5'}
                          fontWeight="700"
                        >
                          {pane.width_mm}×{pane.height_mm}
                        </text>
                        <text
                          x={px + colW / 2}
                          y={iy + upperH / 2 + 10}
                          textAnchor="middle"
                          fill="#7dd3fc"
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
                            stroke="#334155"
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
                        stroke="#334155"
                        strokeWidth="0.8"
                      />
                      <rect
                        x={ix}
                        y={iy + upperH + transomGap}
                        width={iw}
                        height={transomH}
                        fill="#0ea5e9"
                        fillOpacity="0.25"
                        stroke="#0284c7"
                        strokeWidth="1"
                      />
                      <text
                        x={ix + iw / 2}
                        y={iy + upperH + transomGap + transomH / 2 + 3}
                        textAnchor="middle"
                        fill="#e0f2fe"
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
            <text x="160" y="14" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontWeight="600">
              Boşluk Eni: {calc.opening_width_mm} mm (Kasa: {calc.frame_outer_w_mm} mm)
            </text>
            {/* Bottom Dimension */}
            <text x="160" y="165" textAnchor="middle" fill="#38bdf8" fontSize="9.5" fontWeight="600">
              Toplam Net Cam: {fmtM2(calc.total_glass_m2, 3)} m² ({calc.total_pane_count} parça)
            </text>
          </svg>
        </div>

        {/* Profile Deduction Parameters */}
        {profile && (
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 mb-2">
              <Layers className="w-3.5 h-3.5 text-blue-400" />
              <span>Profil Düşüm Parametreleri ({profile.brand})</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex justify-between bg-slate-900 px-2 py-1.5 rounded">
                <span className="text-slate-400">Duvar Boşluğu</span>
                <span className="font-mono text-slate-200">{profile.wall_clearance_mm} mm</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-2 py-1.5 rounded">
                <span className="text-slate-400">Kasa Kalınlığı</span>
                <span className="font-mono text-slate-200">{profile.frame_width_mm} mm</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-2 py-1.5 rounded">
                <span className="text-slate-400">Kanat Profili</span>
                <span className="font-mono text-slate-200">{profile.sash_width_mm} mm</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-2 py-1.5 rounded">
                <span className="text-slate-400">Binme Payı</span>
                <span className="font-mono text-slate-200">{profile.sash_overlap_mm} mm</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-2 py-1.5 rounded">
                <span className="text-slate-400">Orta Kayıt</span>
                <span className="font-mono text-slate-200">{profile.mullion_width_mm} mm</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-2 py-1.5 rounded">
                <span className="text-slate-400">Cam Takoz/Conta</span>
                <span className="font-mono text-slate-200">{profile.glass_clearance_mm} mm</span>
              </div>
              <div className="flex justify-between bg-slate-900 px-2 py-1.5 rounded">
                <span className="text-slate-400">Cam Yuvası</span>
                <span className="font-mono text-slate-200">{profile.glass_rebate_mm} mm</span>
              </div>
            </div>
          </div>
        )}

        {/* Formula Breakdown */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 mb-2">
            <Calculator className="w-3.5 h-3.5 text-emerald-400" />
            <span>Adım Adım Cam Ölçüsü Formülü</span>
          </div>
          <div className="space-y-1.5">
            {calc.formula_steps.map((step, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-2 text-[11px] bg-slate-900 px-2.5 py-1.5 rounded"
              >
                <div>
                  <div className="text-slate-200 font-medium">{step.label}</div>
                  <div className="text-slate-400 font-mono text-[10px]">{step.expression}</div>
                </div>
                <span className="font-mono font-bold text-sky-400 shrink-0">
                  {step.result_mm} mm
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

