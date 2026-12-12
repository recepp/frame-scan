import React, { useMemo, useState } from 'react';
import { Scissors, Grid, Search } from 'lucide-react';
import type { GlassPane, ProjectSummary, WindowWithCalc } from '../types';
import { profileColor } from '../types';
import { fmtM2 } from '../utils/format';
import { card, fieldSm } from '../ui';

interface GlassSummaryTableProps {
  summary: ProjectSummary;
  selectedWindowId?: number | null;
  onSelectWindow?: (win: WindowWithCalc) => void;
}

/** Groups identical pane dimensions into compact labels like "2× 475×1240". */
function formatPaneSummary(panes: GlassPane[]): string[] {
  const counts = new Map<string, number>();
  for (const p of panes) {
    const key = `${p.width_mm}×${p.height_mm}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].map(([dim, n]) => (n > 1 ? `${n}× ${dim}` : dim));
}

export const GlassSummaryTable: React.FC<GlassSummaryTableProps> = ({
  summary,
}) => {
  const [activeList, setActiveList] = useState<'cutting' | 'poz'>('cutting');
  const [pozFilter, setPozFilter] = useState('');
  const [expandedPoz, setExpandedPoz] = useState<Record<string, boolean>>({});

  // Windows with the same poz code and the same make-up are one poz; list them once with their count.
  const pozGroups = useMemo(() => {
    const groups = new Map<string, { key: string; windows: WindowWithCalc[]; units: number; area: number }>();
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
      const g = groups.get(key) ?? { key, windows: [], units: 0, area: 0 };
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
    <div className={`${card} overflow-hidden`}>
      {/* Unified Header with Segmented Switch */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 bg-inset p-1 rounded-xl border border-line">
          <button
            type="button"
            onClick={() => setActiveList('cutting')}
            className={`px-2.5 sm:px-3.5 h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              activeList === 'cutting'
                ? 'bg-primary text-primary-fg shadow-xs'
                : 'text-fg-muted hover:text-fg hover:bg-hover'
            }`}
          >
            <Scissors className="w-3.5 h-3.5 shrink-0" />
            <span>Cam Kesim</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveList('poz')}
            className={`px-2.5 sm:px-3.5 h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
              activeList === 'poz'
                ? 'bg-primary text-primary-fg shadow-xs'
                : 'text-fg-muted hover:text-fg hover:bg-hover'
            }`}
          >
            <Grid className="w-3.5 h-3.5 shrink-0" />
            <span>Poz Listesi</span>
          </button>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          {activeList === 'poz' && pozGroups.length > 3 && (
            <div className="relative flex-1 sm:flex-none sm:w-52">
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

          <div className="text-xs text-fg-muted font-mono tabular-nums whitespace-nowrap">
            <span className="font-semibold text-fg">{fmtM2(summary.total_glass_area_m2)} m²</span>
            <span className="mx-1.5 text-line-strong">·</span>
            <span>{summary.total_glass_panes} cam</span>
          </div>
        </div>
      </div>

      {/* VIEW 1: CAM KESİM LİSTESİ */}
      {activeList === 'cutting' && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-line/80 text-[11px] font-medium text-fg-subtle">
                <th className="py-3 pl-5 pr-4 font-medium">Profil Serisi</th>
                <th className="py-3 px-4 font-medium">Net Cam (mm)</th>
                <th className="py-3 px-4 font-medium text-right">Adet</th>
                <th className="py-3 pl-4 pr-5 font-medium text-right">Toplam m²</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {summary.cutting_list.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-12 text-center text-fg-subtle">
                    Henüz cam kesim verisi yok.
                  </td>
                </tr>
              ) : (
                summary.cutting_list.map((row, idx) => (
                  <tr key={idx} className="hover:bg-hover/35 transition-colors">
                    <td className="py-3 pl-5 pr-4 text-fg-muted whitespace-nowrap">
                      {row.profile_name}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-fg tabular-nums whitespace-nowrap">
                      {row.width_mm} × {row.height_mm}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-fg tabular-nums whitespace-nowrap">
                      {row.count}
                    </td>
                    <td className="py-3 pl-4 pr-5 text-right font-mono text-fg tabular-nums whitespace-nowrap">
                      {fmtM2(row.total_area_m2, 3)} m²
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW 2: PENCERE POZ LİSTESİ */}
      {activeList === 'poz' && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-line/80 text-[11px] font-medium text-fg-subtle">
                <th className="py-3 pl-5 pr-3 font-medium">Poz</th>
                <th className="py-3 px-3 font-medium text-right">Adet</th>
                <th className="py-3 px-3 font-medium">Boşluk</th>
                <th className="py-3 px-3 font-medium">Renk</th>
                <th className="py-3 px-3 font-medium">Net Cam (mm)</th>
                <th className="py-3 px-3 font-medium">Konumlar</th>
                <th className="py-3 pl-3 pr-5 font-medium text-right">Toplam m²</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {visiblePozGroups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-fg-subtle">
                    {summary.windows.length === 0
                      ? 'Projeye henüz pencere eklenmedi.'
                      : 'Aramayla eşleşen poz bulunamadı.'}
                  </td>
                </tr>
              ) : (
                visiblePozGroups.map((g) => {
                  const w = g.windows[0];
                  const paneLines = formatPaneSummary(w.calculation.panes);
                  const isExpanded = !!expandedPoz[g.key];
                  const visibleLocations = isExpanded ? g.windows : g.windows.slice(0, 3);
                  const hiddenCount = g.windows.length - visibleLocations.length;

                  return (
                    <tr
                      key={g.key}
                      className="hover:bg-hover/35 transition-colors"
                    >
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-md font-bold text-[11px] bg-inset border border-line text-fg">
                          {w.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-fg tabular-nums whitespace-nowrap">
                        {g.units}
                      </td>
                      <td className="py-3 px-3 font-mono text-fg-muted whitespace-nowrap tabular-nums">
                        {w.opening_width_mm}×{w.opening_height_mm}
                      </td>
                      <td className="py-3 px-3 text-fg-muted whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-xs border border-line-strong shrink-0"
                            style={{ backgroundColor: profileColor(w.color).hex }}
                          />
                          {profileColor(w.color).label}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-fg tabular-nums whitespace-nowrap">
                        {paneLines.join(' · ')}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {visibleLocations.map((x) => (
                            <span
                              key={x.id}
                              title={`${x.floor === 0 ? 'Zemin Kat' : `${x.floor}. Kat`} · ${x.facade} · Aks A${x.axis_index}`}
                              className="px-1.5 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap bg-surface border-line text-fg-muted"
                            >
                              {x.facade} {x.floor === 0 ? 'Z' : `${x.floor}.K`} A{x.axis_index}
                              {x.quantity > 1 ? ` ×${x.quantity}` : ''}
                            </span>
                          ))}
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPoz((prev) => ({ ...prev, [g.key]: true }))
                              }
                              className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-accent hover:bg-accent-soft cursor-pointer transition-colors whitespace-nowrap"
                            >
                              +{hiddenCount} daha
                            </button>
                          )}
                          {isExpanded && g.windows.length > 3 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPoz((prev) => ({ ...prev, [g.key]: false }))
                              }
                              className="px-1.5 py-0.5 rounded-md text-[10px] font-medium text-fg-subtle hover:text-fg cursor-pointer transition-colors whitespace-nowrap"
                            >
                              Gizle
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono font-semibold text-fg tabular-nums whitespace-nowrap">
                        {fmtM2(g.area)} m²
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {(summary.panel_cutting_list?.length ?? 0) > 0 && (
        <div className="border-t border-line">
          <div className="px-5 py-3 bg-inset/50 flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-[0.05em] text-fg-muted">
              Sandviç Panel / Lambri Kesim Listesi
            </h4>
            <span className="text-xs font-mono font-semibold text-fg">
              Toplam: {fmtM2(summary.total_panel_area_m2 ?? 0)} m²
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-inset/30 text-fg-subtle border-y border-line uppercase text-[10px]">
                <tr>
                  <th className="py-2.5 pl-5 pr-3">Profil Serisi</th>
                  <th className="py-2.5 px-3">Net Panel Ölçüsü (mm)</th>
                  <th className="py-2.5 px-3 text-right">Adet</th>
                  <th className="py-2.5 px-3 text-right">Birim m²</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Toplam m²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {(summary.panel_cutting_list ?? []).map((p, idx) => (
                  <tr key={idx} className="hover:bg-hover/35">
                    <td className="py-2.5 pl-5 pr-3 text-fg">{p.profile_name}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-amber-700 dark:text-amber-300">
                      {p.width_mm} × {p.height_mm} mm
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-fg">
                      {p.count}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-fg-muted">
                      {fmtM2(p.unit_area_m2)}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono font-semibold text-fg">
                      {fmtM2(p.total_area_m2)} m²
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
