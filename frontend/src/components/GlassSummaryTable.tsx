import React, { useMemo, useState } from 'react';
import { Scissors, Grid, Search } from 'lucide-react';
import type { ProjectSummary, WindowWithCalc } from '../types';
import { profileColor } from '../types';
import { fmtM2 } from '../utils/format';
import { card, fieldSm } from '../ui';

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
  const [pozFilter, setPozFilter] = useState('');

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

  const visiblePozGroups = useMemo(() => {
    const q = pozFilter.trim().toLowerCase();
    if (!q) return pozGroups;
    return pozGroups.filter((g) => {
      const w = g.windows[0];
      return (
        w.label.toLowerCase().includes(q) ||
        `${w.opening_width_mm}x${w.opening_height_mm}`.includes(q) ||
        `${w.opening_width_mm}×${w.opening_height_mm}`.includes(q) ||
        g.windows.some((x) => x.facade.toLowerCase().includes(q))
      );
    });
  }, [pozGroups, pozFilter]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      {/* Grouped Cutting List */}
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 sm:px-5 py-3.5 border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent inline-flex items-center justify-center shrink-0">
              <Scissors className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-fg tracking-tight">
                Cam Kesim Listesi
              </h3>
              <p className="text-[11px] text-fg-muted">En × Boy × Adet gruplu net cam ölçüleri</p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-accent-soft border border-accent/20 text-xs font-mono text-accent font-semibold shrink-0">
            {fmtM2(summary.total_glass_area_m2)} m²
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-inset/80 text-fg-subtle border-b border-line uppercase text-[11px] tracking-[0.04em]">
              <tr>
                <th className="px-4 sm:px-5 py-2.5 font-semibold">Profil Serisi</th>
                <th className="px-4 py-2.5 font-semibold">Net Cam (mm)</th>
                <th className="px-4 py-2.5 font-semibold text-center">Adet</th>
                <th className="px-4 sm:px-5 py-2.5 font-semibold text-right">Toplam m²</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {summary.cutting_list.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-fg-subtle">
                    Henüz cam kesim verisi yok.
                  </td>
                </tr>
              ) : (
                summary.cutting_list.map((row, idx) => (
                  <tr key={idx} className="hover:bg-hover/40 transition-colors">
                    <td className="px-4 sm:px-5 py-2.5 text-fg-muted">{row.profile_name}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-fg tabular-nums">
                      {row.width_mm} × {row.height_mm}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span className="inline-flex items-center justify-center min-w-6 px-1.5 py-0.5 rounded-md bg-inset border border-line font-mono font-semibold text-fg">
                        {row.count}
                      </span>
                    </td>
                    <td className="px-4 sm:px-5 py-2.5 text-right font-mono text-fg tabular-nums">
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
      <div className={`${card} overflow-hidden`}>
        <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-inset border border-line text-fg-muted inline-flex items-center justify-center shrink-0">
              <Grid className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-fg tracking-tight">
                Pencere Poz Listesi ({pozGroups.length} poz)
              </h3>
              <p className="text-[11px] text-fg-muted">
                {summary.total_window_units} pencere · {summary.total_glass_panes} cam parçası
              </p>
            </div>
          </div>

          {pozGroups.length > 3 && (
            <div className="relative w-full sm:w-44">
              <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={pozFilter}
                onChange={(e) => setPozFilter(e.target.value)}
                placeholder="Poz veya cephe ara..."
                className={`${fieldSm} pl-8 h-8`}
              />
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-inset/80 text-fg-subtle border-b border-line uppercase text-[11px] tracking-[0.04em]">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">Kod</th>
                <th className="px-3 py-2.5 font-semibold text-right">Adet</th>
                <th className="px-3 py-2.5 font-semibold">Konumlar</th>
                <th className="px-3 py-2.5 font-semibold">Renk</th>
                <th className="px-3 py-2.5 font-semibold">Boşluk</th>
                <th className="px-3 py-2.5 font-semibold">Net Cam</th>
                <th className="px-3.5 py-2.5 font-semibold text-right">m²</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {visiblePozGroups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-fg-subtle">
                    {summary.windows.length === 0
                      ? 'Projeye henüz pencere eklenmedi.'
                      : 'Aramayla eşleşen poz bulunamadı.'}
                  </td>
                </tr>
              ) : (
                visiblePozGroups.map((g) => {
                  const w = g.windows[0];
                  const selected = g.windows.some((x) => x.id === selectedWindowId);
                  return (
                    <tr
                      key={g.windows.map((x) => x.id).join('-')}
                      onClick={() => onSelectWindow(w)}
                      className={`cursor-pointer transition-colors align-top ${
                        selected ? 'bg-accent-soft/75' : 'hover:bg-hover/50'
                      }`}
                    >
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-bold text-[11px] ${
                            selected
                              ? 'bg-accent text-white'
                              : 'bg-inset border border-line text-fg'
                          }`}
                        >
                          {w.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-fg tabular-nums">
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
                              className={`px-1.5 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                                x.id === selectedWindowId
                                  ? 'bg-primary border-primary text-primary-fg'
                                  : 'bg-surface border-line text-fg-muted hover:border-accent hover:text-fg'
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
                      <td className="px-3 py-2.5 font-mono text-fg-muted whitespace-nowrap tabular-nums">
                        {w.opening_width_mm}×{w.opening_height_mm}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-fg tabular-nums">
                        {w.calculation.panes.map((p) => `${p.width_mm}×${p.height_mm}`).join(', ')}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-fg tabular-nums">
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
