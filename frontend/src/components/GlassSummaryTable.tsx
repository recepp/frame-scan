import React, { useMemo } from 'react';
import { Scissors, Grid } from 'lucide-react';
import type { ProjectSummary, WindowWithCalc } from '../types';
import { profileColor } from '../types';
import { fmtM2 } from '../utils/format';

interface GlassSummaryTableProps {
  summary: ProjectSummary;
  selectedWindowId: number | null;
  onSelectWindow: (win: WindowWithCalc) => void;
}

export const GlassSummaryTable: React.FC<GlassSummaryTableProps> = ({
  summary,
  selectedWindowId,
  onSelectWindow,
}) => {
  // Windows with the same poz code and the same make-up are one poz; list them once with their count.
  const pozGroups = useMemo(() => {
    const groups = new Map<string, { windows: WindowWithCalc[]; units: number; area: number }>();
    for (const w of summary.windows) {
      const key = [
        w.label,
        w.opening_width_mm,
        w.opening_height_mm,
        w.profile_id,
        w.opening_type,
        w.hinge_side,
        w.color ?? '',
        w.sash_types ?? '',
        w.column_count ?? 0,
        w.lower_transom_mm ?? 0,
        w.bay_config ?? '',
      ].join('|');
      const g = groups.get(key) ?? { windows: [], units: 0, area: 0 };
      g.windows.push(w);
      g.units += w.quantity;
      g.area += w.calculation.total_glass_m2;
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) =>
      a.windows[0].label.localeCompare(b.windows[0].label, 'tr', { numeric: true })
    );
  }, [summary.windows]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {/* Grouped Cutting List */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-fg-subtle" />
            <h3 className="text-sm font-semibold text-fg">
              Cam Kesim Listesi (En × Boy × Adet)
            </h3>
          </div>
          <span className="text-xs font-mono text-fg font-semibold">
            Toplam: {fmtM2(summary.total_glass_area_m2)} m²
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-inset/70 text-fg-muted border-b border-line">
              <tr>
                <th className="px-4 py-2.5 font-medium">Profil Serisi</th>
                <th className="px-4 py-2.5 font-medium">Net Cam (mm)</th>
                <th className="px-4 py-2.5 font-medium text-center">Adet</th>
                <th className="px-4 py-2.5 font-medium text-right">Toplam m²</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {summary.cutting_list.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-fg-subtle">
                    Henüz cam kesim verisi yok.
                  </td>
                </tr>
              ) : (
                summary.cutting_list.map((row, idx) => (
                  <tr key={idx} className="hover:bg-hover/40">
                    <td className="px-4 py-2.5 text-fg-muted">{row.profile_name}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-fg">
                      {row.width_mm} × {row.height_mm}
                    </td>
                    <td className="px-4 py-2.5 text-center font-semibold text-fg">
                      {row.count}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-fg">
                      {fmtM2(row.total_area_m2, 3)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full Window Schedule */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Grid className="w-4 h-4 text-fg-subtle" />
            <h3 className="text-sm font-semibold text-fg">
              Pencere Poz Listesi ({pozGroups.length} poz)
            </h3>
          </div>
          <span className="text-xs text-fg-muted">
            {summary.total_window_units} pencere · {summary.total_glass_panes} cam
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-inset/70 text-fg-muted border-b border-line">
              <tr>
                <th className="px-3 py-2.5 font-medium">Kod</th>
                <th className="px-3 py-2.5 font-medium text-right">Adet</th>
                <th className="px-3 py-2.5 font-medium">Konumlar</th>
                <th className="px-3 py-2.5 font-medium">Renk</th>
                <th className="px-3 py-2.5 font-medium">Boşluk / Kasa</th>
                <th className="px-3 py-2.5 font-medium">Net Cam</th>
                <th className="px-3 py-2.5 font-medium text-right">m²</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {summary.windows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-fg-subtle">
                    Projeye henüz pencere eklenmedi.
                  </td>
                </tr>
              ) : (
                pozGroups.map((g) => {
                  const w = g.windows[0];
                  const selected = g.windows.some((x) => x.id === selectedWindowId);
                  return (
                    <tr
                      key={g.windows.map((x) => x.id).join('-')}
                      onClick={() => onSelectWindow(w)}
                      className={`cursor-pointer transition-colors align-top ${
                        selected ? 'bg-accent/13' : 'hover:bg-hover/50'
                      }`}
                    >
                      <td className="px-3 py-2.5 font-semibold text-fg whitespace-nowrap">
                        {w.label}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-fg">
                        {g.units}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {g.windows.map((x) => (
                            <button
                              key={x.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectWindow(x);
                              }}
                              title={`${x.floor === 0 ? 'Zemin Kat' : `${x.floor}. Kat`} · ${x.facade} · Aks A${x.axis_index}`}
                              className={`px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap cursor-pointer ${
                                x.id === selectedWindowId
                                  ? 'bg-primary border-accent text-primary-fg'
                                  : 'bg-inset border-line-strong text-fg-muted hover:border-accent'
                              }`}
                            >
                              {x.facade} {x.floor === 0 ? 'Z' : `${x.floor}.K`} A{x.axis_index}
                              {x.quantity > 1 ? ` ×${x.quantity}` : ''}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-fg-muted whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block w-3 h-3 rounded-sm border border-line-strong"
                            style={{ backgroundColor: profileColor(w.color).hex }}
                          />
                          {profileColor(w.color).label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-fg-muted whitespace-nowrap">
                        {w.opening_width_mm}×{w.opening_height_mm}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-fg">
                        {w.calculation.panes.map((p) => `${p.width_mm}×${p.height_mm}`).join(', ')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-fg">
                        {fmtM2(g.area)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

