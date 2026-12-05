import React from 'react';
import { Layers, Ruler, Trash2, Calculator } from 'lucide-react';
import type { WindowWithCalc } from '../types';

interface WindowDetailPanelProps {
  windowItem: WindowWithCalc | null;
  readOnly?: boolean;
  onDelete?: (windowId: number) => void;
}

export const WindowDetailPanel: React.FC<WindowDetailPanelProps> = ({
  windowItem,
  readOnly = false,
  onDelete,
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
        </div>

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
              fill={profile?.color_hex || '#e2e8f0'}
              stroke="#334155"
              strokeWidth="1.5"
              rx="2"
            />
            {/* Inner Opening */}
            {calc.has_mullion && calc.panes.length === 2 ? (
              <>
                <rect x="68" y="42" width="88" height="86" fill="#0ea5e9" fillOpacity="0.3" stroke="#0284c7" strokeWidth="1" />
                <rect x="156" y="42" width="8" height="86" fill="#cbd5e1" stroke="#334155" strokeWidth="1" />
                <rect x="164" y="42" width="88" height="86" fill="#0ea5e9" fillOpacity="0.3" stroke="#0284c7" strokeWidth="1" />
                <text x="112" y="83" textAnchor="middle" fill="#e0f2fe" fontSize="10" fontWeight="700">
                  {calc.panes[0].width_mm}×{calc.panes[0].height_mm}
                </text>
                <text x="112" y="96" textAnchor="middle" fill="#7dd3fc" fontSize="8">
                  {calc.panes[0].role}
                </text>
                <text x="208" y="83" textAnchor="middle" fill="#e0f2fe" fontSize="10" fontWeight="700">
                  {calc.panes[1].width_mm}×{calc.panes[1].height_mm}
                </text>
                <text x="208" y="96" textAnchor="middle" fill="#7dd3fc" fontSize="8">
                  {calc.panes[1].role}
                </text>
              </>
            ) : (
              <>
                <rect x="68" y="42" width="184" height="86" fill="#0ea5e9" fillOpacity="0.3" stroke="#0284c7" strokeWidth="1" />
                {calc.panes[0] && (
                  <>
                    <text x="160" y="83" textAnchor="middle" fill="#e0f2fe" fontSize="12" fontWeight="700">
                      {calc.panes[0].width_mm} × {calc.panes[0].height_mm} mm
                    </text>
                    <text x="160" y="98" textAnchor="middle" fill="#7dd3fc" fontSize="9">
                      {calc.panes[0].role} ({calc.panes[0].area_m2} m²)
                    </text>
                  </>
                )}
              </>
            )}

            {/* Top Dimension (Rough Opening Width) */}
            <text x="160" y="14" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontWeight="600">
              Boşluk Eni: {calc.opening_width_mm} mm (Kasa: {calc.frame_outer_w_mm} mm)
            </text>
            {/* Bottom Dimension */}
            <text x="160" y="165" textAnchor="middle" fill="#38bdf8" fontSize="9.5" fontWeight="600">
              Toplam Net Cam: {calc.total_glass_m2} m² ({calc.total_pane_count} parça)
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

