import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MousePointerClick, Plus, Trash2, CheckSquare, X } from 'lucide-react';
import type { Facade, FacadeCell, OpeningType, WindowWithCalc } from '../types';
import { FACADES, MAX_AXIS_INDEX, pozTemplatesOf, profileColor } from '../types';
import { PozPalette } from './PozPalette';

interface FacadeVisualizerProps {
  floorCount: number;
  windows: WindowWithCalc[];
  /** Unplaced poz templates shown in the palette so users can place them manually. */
  extraTemplates?: WindowWithCalc[];
  activeFacade: Facade;
  onFacadeChange: (f: Facade) => void;
  selectedWindowId: number | null;
  onSelectWindow: (win: WindowWithCalc) => void;
  onAddWindow?: () => void;
  onEditPoz?: (tpl: WindowWithCalc) => void;
  /**
   * Places a copy of a poz on a cell. When given, a poz palette is shown next to the drawing:
   * drag a poz onto a cell, or click it and then click cells. Returns the created window.
   */
  onPlaceWindow?: (template: WindowWithCalc, cell: FacadeCell) => Promise<WindowWithCalc>;
  /** Removes a window just placed (the "Geri al" action). */
  onUndoPlace?: (windowId: number) => Promise<void>;
  /** Bulk-deletes multiple selected windows at once. */
  onBulkDeleteWindows?: (windowIds: number[]) => Promise<void>;
}

const floorName = (f: number) => (f === 0 ? 'Zemin' : `${f}. Kat`);

export const FacadeVisualizer: React.FC<FacadeVisualizerProps> = ({
  floorCount,
  windows,
  extraTemplates,
  activeFacade,
  onFacadeChange,
  selectedWindowId,
  onSelectWindow,
  onAddWindow,
  onEditPoz,
  onPlaceWindow,
  onUndoPlace,
  onBulkDeleteWindows,
}) => {
  const facadeWindows = windows.filter((w) => w.facade === activeFacade);
  const editable = !!onPlaceWindow;

  // Placement: a poz is "armed" by clicking it in the palette, or being dragged.
  const [armedLabel, setArmedLabel] = useState<string | null>(null);
  const [dragLabel, setDragLabel] = useState<string | null>(null);
  const [hoverCell, setHoverCell] = useState<{ floor: number; axis: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; undoId?: number; error?: boolean } | null>(null);
  // Bulk-select delete mode
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<number>>(new Set());
  const svgRef = useRef<SVGSVGElement | null>(null);

  const templates = useMemo(
    () => pozTemplatesOf([...windows, ...(extraTemplates ?? [])]),
    [windows, extraTemplates]
  );
  const pozCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const w of windows) c[w.label] = (c[w.label] ?? 0) + w.quantity;
    return c;
  }, [windows]);
  const placingLabel = dragLabel ?? armedLabel;
  const placingTemplate = templates.find((t) => t.label === placingLabel) ?? null;
  const placing = editable && !!placingTemplate;

  // Leave placement or bulk mode with Esc.
  useEffect(() => {
    if (!armedLabel && !bulkMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setArmedLabel(null);
        setBulkMode(false);
        setBulkSelectedIds(new Set());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [armedLabel, bulkMode]);

  const toggleBulkId = (id: number) => {
    setBulkSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleBulkGroup = (ids: number[]) => {
    if (ids.length === 0) return;
    setBulkSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = ids.every((id) => next.has(id));
      for (const id of ids) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const handleConfirmBulkDelete = async () => {
    if (!onBulkDeleteWindows || bulkSelectedIds.size === 0 || busy) return;
    setBusy(true);
    try {
      const ids = [...bulkSelectedIds];
      await onBulkDeleteWindows(ids);
      setBulkSelectedIds(new Set());
      setBulkMode(false);
    } finally {
      setBusy(false);
    }
  };

  // Notices fade after a few seconds.
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), notice.undoId ? 6000 : 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  // Determine how many axes (columns) to draw on this elevation; while placing, one empty axis more.
  const usedAxis = Math.max(4, ...facadeWindows.map((w) => w.axis_index));
  const maxAxis = placing ? Math.min(MAX_AXIS_INDEX, usedAxis + 1) : usedAxis;
  const floors = Math.max(1, floorCount);

  const marginLeft = 78;
  const marginRight = 32;
  const marginTop = 44;
  const marginBottom = 46;
  const colWidth = 172;
  const floorHeight = 132;

  const buildingW = maxAxis * colWidth;
  const buildingH = floors * floorHeight;
  const svgW = marginLeft + buildingW + marginRight;
  const svgH = marginTop + buildingH + marginBottom;

  const facadeCounts = FACADES.reduce<Record<Facade, number>>(
    (acc, f) => {
      acc[f] = windows.filter((w) => w.facade === f).length;
      return acc;
    },
    { Güney: 0, Kuzey: 0, Doğu: 0, Batı: 0 }
  );

  // Scale factor: 1000mm -> ~52px, clamped nicely to fit inside each floor/axis cell
  const pxPerMM = 0.052;

  const occupantOf = (floor: number, axis: number) =>
    facadeWindows.find((w) => w.floor === floor && w.axis_index === axis) ?? null;

  /** Floor/axis cell under a screen point, or null outside the building. */
  const cellAt = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const p = pt.matrixTransform(ctm.inverse());
    const col = Math.floor((p.x - marginLeft) / colWidth);
    const row = Math.floor((p.y - marginTop) / floorHeight);
    if (col < 0 || col >= maxAxis || row < 0 || row >= floors) return null;
    return { floor: floors - 1 - row, axis: col + 1 };
  };

  const place = async (label: string, cell: { floor: number; axis: number }) => {
    const tpl = templates.find((t) => t.label === label);
    if (!tpl || !onPlaceWindow || busy) return;
    const where = `${activeFacade} · ${floorName(cell.floor)} · A${cell.axis}`;
    const occupant = occupantOf(cell.floor, cell.axis);
    if (occupant) {
      setNotice({ text: `${where} dolu (${occupant.label}).`, error: true });
      return;
    }
    setBusy(true);
    try {
      const created = await onPlaceWindow(tpl, { facade: activeFacade, floor: cell.floor, axis_index: cell.axis });
      setNotice({ text: `${label} → ${where} eklendi.`, undoId: created.id });
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Pencere eklenemedi', error: true });
    } finally {
      setBusy(false);
    }
  };

  const undo = async (id: number) => {
    if (!onUndoPlace) return;
    setNotice(null);
    try {
      await onUndoPlace(id);
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Geri alınamadı', error: true });
    }
  };

  const hoverOccupant = hoverCell ? occupantOf(hoverCell.floor, hoverCell.axis) : null;

  return (
    <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col">
      {/* Facade Toolbar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3 bg-surface">
        <div>
          <h2 className="text-sm font-bold text-fg tracking-tight">
            İnşaat Cephe &amp; Kat Modeli
          </h2>
          <p className="hidden sm:block text-xs text-fg-muted mt-0.5">
            {editable
              ? 'Pozu cepheye sürükleyip bırakın ya da poza tıklayıp boş hücrelere yerleştirin'
              : 'Kesit detayı ve net cam formülünü incelemek için pencereye tıklayın'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
          <div className="grid grid-cols-4 sm:flex items-center gap-0.5 sm:gap-1 bg-inset p-1 rounded-xl border border-line w-full sm:w-auto">
            {FACADES.map((f) => {
              const active = f === activeFacade;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => onFacadeChange(f)}
                  className={`min-w-0 px-1 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-primary text-primary-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg hover:bg-hover'
                  }`}
                >
                  <span>{f}</span>
                  <span
                    className={`hidden sm:inline sm:px-1.5 sm:py-0.5 sm:rounded-md text-[10px] font-mono tabular-nums ${
                      active
                        ? 'text-primary-fg/75 sm:text-primary-fg sm:bg-white/15'
                        : 'text-fg-subtle sm:text-fg-muted sm:bg-surface sm:border sm:border-line'
                    }`}
                  >
                    {facadeCounts[f]}
                  </span>
                </button>
              );
            })}
          </div>

          {onBulkDeleteWindows && windows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBulkMode((v) => {
                  const next = !v;
                  if (next) setArmedLabel(null);
                  else setBulkSelectedIds(new Set());
                  return next;
                });
              }}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                bulkMode
                  ? 'bg-red-600 text-white border-red-600 shadow-xs'
                  : 'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>{bulkMode ? 'Toplu Silme Açık' : 'Toplu Sil'}</span>
            </button>
          )}

          {onAddWindow && !editable && (
            <button
              type="button"
              onClick={onAddWindow}
              className="w-full sm:w-auto px-3.5 py-2 sm:py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all"
            >
              <Plus className="w-3.5 h-3.5" /> Pencere Ekle
            </button>
          )}
        </div>
      </div>

      {/* Bulk Delete Action Bar */}
      {bulkMode && onBulkDeleteWindows && (
        <div className="px-4 sm:px-5 py-2.5 border-b border-red-500/25 bg-red-500/8 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-red-700 dark:text-red-300 font-medium">
            Silmek istediğiniz <b>pencerelere</b>, <b>kat adına</b> veya <b>aks numarasına</b> tıklayın.
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {facadeWindows.length > 0 && (
              <button
                type="button"
                onClick={() => toggleBulkGroup(facadeWindows.map((w) => w.id))}
                className="px-2.5 h-7 rounded-lg border border-red-500/30 bg-surface text-fg text-[11px] font-semibold hover:bg-hover cursor-pointer"
              >
                {facadeWindows.every((w) => bulkSelectedIds.has(w.id))
                  ? `${activeFacade} Seçimini Kaldır`
                  : `${activeFacade} Cephesini Seç (${facadeWindows.length})`}
              </button>
            )}
            {bulkSelectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setBulkSelectedIds(new Set())}
                className="px-2.5 h-7 rounded-lg border border-line bg-surface text-fg-muted text-[11px] font-semibold hover:bg-hover cursor-pointer"
              >
                Temizle
              </button>
            )}
            <button
              type="button"
              disabled={bulkSelectedIds.size === 0 || busy}
              onClick={handleConfirmBulkDelete}
              className="px-3 h-7 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Seçilenleri Sil ({bulkSelectedIds.size})
            </button>
            <button
              type="button"
              onClick={() => {
                setBulkMode(false);
                setBulkSelectedIds(new Set());
              }}
              className="w-7 h-7 rounded-lg border border-line bg-surface text-fg-muted hover:text-fg inline-flex items-center justify-center cursor-pointer"
              title="İptal (Esc)"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row min-w-0">
      {editable && (
        <aside className="md:w-52 shrink-0 border-b md:border-b-0 md:border-r border-line bg-inset/45 md:p-3.5">
          <div className="hidden md:flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.07em] text-fg-subtle mb-2.5">
            <span>Poz Paleti</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-surface border border-line text-fg-muted">
              {templates.length}
            </span>
          </div>
          <PozPalette
            templates={templates}
            counts={pozCounts}
            armedLabel={armedLabel}
            onArm={(label) => {
              setArmedLabel(label);
              setHoverCell(null);
            }}
            onDragStart={(label) => setDragLabel(label)}
            onDragEnd={() => {
              setDragLabel(null);
              setHoverCell(null);
            }}
            onNewPoz={onAddWindow}
            onEditPoz={onEditPoz}
          />
        </aside>
      )}

      {/* Architectural SVG Elevation */}
      <div className="relative flex-1 min-w-0 p-3 sm:p-4 overflow-x-auto bg-[var(--draw-bg)] flex justify-start sm:justify-center">
        {armedLabel && placingTemplate && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 sm:gap-2 pl-3 pr-1 h-8 max-w-[calc(100%-16px)] rounded-full bg-primary text-primary-fg text-[11px] sm:text-xs shadow-md">
            <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              <b>{armedLabel}</b> · boş hücreye dokunun
            </span>
            <button
              type="button"
              onClick={() => setArmedLabel(null)}
              title="Bitir (Esc)"
              className="w-6 h-6 inline-flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className={`absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2.5 px-3 py-1.5 min-h-9 max-w-[calc(100%-16px)] rounded-lg border text-xs shadow-md ${
              notice.error
                ? 'bg-surface border-red-500/40 text-red-700 dark:text-red-300'
                : 'bg-surface border-line text-fg'
            }`}
          >
            <span className="truncate">{notice.text}</span>
            {notice.undoId && onUndoPlace && (
              <button
                type="button"
                onClick={() => undo(notice.undoId!)}
                className="font-semibold text-accent hover:underline cursor-pointer shrink-0"
              >
                Geri al
              </button>
            )}
          </div>
        )}

        <svg
          ref={svgRef}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className={`min-w-[520px] sm:min-w-0 w-full max-w-[920px] h-auto select-none ${placing ? 'cursor-crosshair' : ''}`}
          role="img"
          aria-label={`${activeFacade} Cephesi İnşaat Modeli`}
          onMouseMove={armedLabel ? (e) => setHoverCell(cellAt(e.clientX, e.clientY)) : undefined}
          onMouseLeave={armedLabel ? () => setHoverCell(null) : undefined}
          onClick={
            armedLabel
              ? (e) => {
                  const cell = cellAt(e.clientX, e.clientY);
                  if (cell) void place(armedLabel, cell);
                }
              : undefined
          }
          onDragOver={
            editable
              ? (e) => {
                  if (!dragLabel) return;
                  const cell = cellAt(e.clientX, e.clientY);
                  setHoverCell(cell);
                  if (cell && !occupantOf(cell.floor, cell.axis)) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                  }
                }
              : undefined
          }
          onDragLeave={editable ? () => setHoverCell(null) : undefined}
          onDrop={
            editable
              ? (e) => {
                  e.preventDefault();
                  const label = dragLabel ?? e.dataTransfer.getData('text/plain');
                  const cell = cellAt(e.clientX, e.clientY);
                  setDragLabel(null);
                  setHoverCell(null);
                  if (label && cell) void place(label, cell);
                }
              : undefined
          }
        >
          <defs>
            <linearGradient id="glassGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--draw-glass-a)" stopOpacity="0.75" />
              <stop offset="50%" stopColor="var(--draw-glass-b)" stopOpacity="0.6" />
              <stop offset="100%" stopColor="var(--draw-glass-a)" stopOpacity="0.8" />
            </linearGradient>
            <linearGradient id="glassSelected" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--draw-sel)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--draw-sel)" stopOpacity="0.6" />
            </linearGradient>
            <pattern
              id="blueprintGrid"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="var(--draw-grid)"
                strokeWidth="0.6"
              />
            </pattern>
          </defs>

          {/* Blueprint Grid Background */}
          <rect width={svgW} height={svgH} fill="url(#blueprintGrid)" rx="8" />

          {/* Roof / Parapet Cap */}
          <polygon
            points={`${marginLeft - 10},${marginTop} ${marginLeft + buildingW + 10},${marginTop} ${marginLeft + buildingW},${marginTop - 16} ${marginLeft},${marginTop - 16}`}
            fill="var(--draw-slab)"
            stroke="var(--draw-wall-edge)"
            strokeWidth="1.5"
          />
          <text
            x={marginLeft + buildingW / 2}
            y={marginTop - 5}
            textAnchor="middle"
            fill="var(--draw-text)"
            fontSize="10"
            fontWeight="600"
            letterSpacing="1.2"
          >
            {activeFacade.toUpperCase()} CEPHESİ — ÖLÇEKLİ ELEVASYON
          </text>

          {/* Building Exterior Wall Body */}
          <rect
            x={marginLeft}
            y={marginTop}
            width={buildingW}
            height={buildingH}
            fill="var(--draw-wall)"
            stroke="var(--draw-wall-edge)"
            strokeWidth="2"
          />

          {/* Vertical Structural Axes */}
          {Array.from({ length: maxAxis }, (_, idx) => {
            const axX = marginLeft + idx * colWidth + colWidth / 2;
            const sepX = marginLeft + idx * colWidth;
            return (
              <g key={`axis-${idx}`}>
                {idx > 0 && (
                  <line
                    x1={sepX}
                    y1={marginTop}
                    x2={sepX}
                    y2={marginTop + buildingH}
                    stroke="var(--draw-wall-edge)"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                )}
                <g
                  onClick={
                    bulkMode
                      ? () =>
                          toggleBulkGroup(
                            facadeWindows.filter((w) => w.axis_index === idx + 1).map((w) => w.id)
                          )
                      : undefined
                  }
                  className={bulkMode ? 'cursor-pointer' : undefined}
                >
                  <circle
                    cx={axX}
                    cy={marginTop + buildingH + 24}
                    r="11"
                    fill={bulkMode ? '#fef2f2' : 'var(--draw-label-bg)'}
                    stroke={bulkMode ? '#dc2626' : 'var(--draw-line)'}
                    strokeWidth="1.2"
                  />
                  <text
                    x={axX}
                    y={marginTop + buildingH + 28}
                    textAnchor="middle"
                    fill={bulkMode ? '#b91c1c' : 'var(--draw-text-strong)'}
                    fontSize="10"
                    fontWeight="700"
                  >
                    A{idx + 1}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Floors & Slab Lines (0 = Zemin at bottom, floors-1 at top) */}
          {Array.from({ length: floors }, (_, i) => {
            const floorIndex = floors - 1 - i; // top to bottom
            const yTop = marginTop + i * floorHeight;
            const yBottom = yTop + floorHeight;
            const label = floorIndex === 0 ? 'ZEMİN' : `${floorIndex}. KAT`;
            const elevationM = (floorIndex * 3.0).toFixed(2);
            return (
              <g key={`floor-${floorIndex}`}>
                {/* Slab divider */}
                <rect
                  x={marginLeft}
                  y={yBottom - 6}
                  width={buildingW}
                  height={6}
                  fill="var(--draw-slab)"
                  stroke="var(--draw-line)"
                  strokeWidth="0.8"
                />
                {/* Elevation marker on left */}
                <line
                  x1={14}
                  y1={yBottom}
                  x2={marginLeft}
                  y2={yBottom}
                  stroke="var(--draw-line)"
                  strokeDasharray="3 3"
                />
                <g
                  onClick={
                    bulkMode
                      ? () =>
                          toggleBulkGroup(
                            facadeWindows.filter((w) => w.floor === floorIndex).map((w) => w.id)
                          )
                      : undefined
                  }
                  className={bulkMode ? 'cursor-pointer' : undefined}
                >
                  {bulkMode && (
                    <rect
                      x={6}
                      y={yTop + floorHeight / 2 - 18}
                      width={marginLeft - 12}
                      height={34}
                      rx="6"
                      fill="#fef2f2"
                      stroke="#fca5a5"
                      strokeWidth="1"
                    />
                  )}
                  <text
                    x={marginLeft - 10}
                    y={yTop + floorHeight / 2 - 4}
                    textAnchor="end"
                    fill={bulkMode ? '#b91c1c' : 'var(--draw-text-strong)'}
                    fontSize="10"
                    fontWeight="700"
                  >
                    {label}
                  </text>
                  <text
                    x={marginLeft - 10}
                    y={yTop + floorHeight / 2 + 10}
                    textAnchor="end"
                    fill={bulkMode ? '#dc2626' : 'var(--draw-text)'}
                    fontSize="9"
                  >
                    {bulkMode ? 'Katı seç' : `+${elevationM}m`}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Ground Line */}
          <line
            x1={marginLeft - 24}
            y1={marginTop + buildingH}
            x2={marginLeft + buildingW + 24}
            y2={marginTop + buildingH}
            stroke="var(--draw-text-strong)"
            strokeWidth="2"
          />

          {/* Render Windows on this Facade */}
          {facadeWindows.map((win) => {
            const clampedFloor = Math.min(Math.max(win.floor, 0), floors - 1);
            const rowFromTop = floors - 1 - clampedFloor;
            const cellX = marginLeft + (win.axis_index - 1) * colWidth;
            const cellY = marginTop + rowFromTop * floorHeight;

            const rawW = win.opening_width_mm * pxPerMM;
            const rawH = win.opening_height_mm * pxPerMM;
            const maxW = colWidth - 26;
            const maxH = floorHeight - 28;
            const scale = Math.min(1, maxW / rawW, maxH / rawH);
            const wPx = Math.max(54, rawW * scale);
            const hPx = Math.max(46, rawH * scale);

            const wx = cellX + (colWidth - wPx) / 2;
            const wy = cellY + (floorHeight - 6 - hPx) / 2;
            const isSelected = !bulkMode && win.id === selectedWindowId;
            const isBulkSelected = bulkMode && bulkSelectedIds.has(win.id);

            const framePad = 5;
            const ix = wx + framePad;
            const iy = wy + framePad;
            const iw = wPx - framePad * 2;
            const ih = hPx - framePad * 2;

            return (
              <g
                key={win.id}
                onClick={
                  bulkMode
                    ? () => toggleBulkId(win.id)
                    : armedLabel
                    ? undefined
                    : () => onSelectWindow(win)
                }
                className={bulkMode || !armedLabel ? 'cursor-pointer group' : undefined}
                data-testid={`facade-window-${win.label}`}
              >
                {/* Selection Halo */}
                {isSelected && (
                  <rect
                    x={wx - 4}
                    y={wy - 4}
                    width={wPx + 8}
                    height={hPx + 8}
                    rx="4"
                    fill="none"
                    stroke="var(--draw-sel)"
                    strokeWidth="2"
                  />
                )}
                {isBulkSelected && (
                  <g pointerEvents="none">
                    <rect
                      x={wx - 5}
                      y={wy - 5}
                      width={wPx + 10}
                      height={hPx + 10}
                      rx="5"
                      fill="#dc2626"
                      fillOpacity="0.16"
                      stroke="#dc2626"
                      strokeWidth="2.2"
                    />
                    <circle cx={wx + wPx + 2} cy={wy - 2} r="8" fill="#dc2626" />
                    <path
                      d={`M${wx + wPx - 1.5} ${wy - 2} L${wx + wPx + 1} ${wy + 0.8} L${wx + wPx + 5.5} ${wy - 4.5}`}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                )}

                {/* Rough Wall Opening Dashed Border */}
                <rect
                  x={wx - 1.5}
                  y={wy - 1.5}
                  width={wPx + 3}
                  height={hPx + 3}
                  fill="none"
                  stroke="var(--draw-line)"
                  strokeDasharray="2 2"
                  strokeWidth="0.8"
                />

                {/* Outer PVC Frame */}
                <rect
                  x={wx}
                  y={wy}
                  width={wPx}
                  height={hPx}
                  fill={profileColor(win.color).hex}
                  stroke={isSelected ? 'var(--draw-sel)' : 'var(--draw-line)'}
                  strokeWidth="1.5"
                  rx="1.5"
                />

                {/* Panes (supports custom Draw.io layouts as well as 1/2/3 columns + French transom) */}
                {(() => {
                  if (win.calculation.has_custom_layout && win.calculation.panes.length > 0) {
                    return (
                      <>
                        {win.calculation.panes.map((pane) => {
                          const px = ix + (pane.rect_x ?? 0) * iw;
                          const py = iy + (pane.rect_y ?? 0) * ih;
                          const pw = Math.max(2, (pane.rect_w ?? 1) * iw);
                          const ph = Math.max(2, (pane.rect_h ?? 1) * ih);
                          return (
                            <PaneSVG
                              key={pane.index}
                              x={px}
                              y={py}
                              w={pw}
                              h={ph}
                              pane={pane}
                              openingType={(pane.bay_type as OpeningType | undefined) || 'fixed'}
                              isLeft={pane.hinge_side !== 'right'}
                              selected={isSelected}
                            />
                          );
                        })}
                        {(win.calculation.mullions ?? []).map((m, idx) => {
                          const mx = ix + m.rect_x * iw;
                          const my = iy + m.rect_y * ih;
                          const mw = m.axis === 'vertical' ? Math.max(2.2, m.rect_w * iw) : m.rect_w * iw;
                          const mh = m.axis === 'horizontal' ? Math.max(2.2, m.rect_h * ih) : m.rect_h * ih;
                          return m.mullion_type === 'floating' ? (
                            <line
                              key={idx}
                              x1={mx}
                              y1={my}
                              x2={mx}
                              y2={my + mh}
                              stroke="var(--draw-wall-edge)"
                              strokeWidth="0.9"
                              strokeDasharray="2 1.5"
                            />
                          ) : (
                            <rect
                              key={idx}
                              x={mx}
                              y={my}
                              width={mw}
                              height={mh}
                              fill={profileColor(win.color).hex}
                              stroke="var(--draw-wall-edge)"
                              strokeWidth="0.6"
                            />
                          );
                        })}
                      </>
                    );
                  }

                  const hasTransom = win.calculation.has_transom && win.calculation.panes.length >= 2;
                  const lowerRatio =
                    win.calculation.frame_inner_h_mm > 0 && win.calculation.lower_bay_height_mm > 0
                      ? win.calculation.lower_bay_height_mm / win.calculation.frame_inner_h_mm
                      : 0.36;
                  const transomH = hasTransom ? ih * lowerRatio : 0;
                  const transomGap = hasTransom ? 3.5 : 0;
                  const upperH = ih - transomH - transomGap;
                  const upperPanes = hasTransom
                    ? win.calculation.panes.slice(0, win.calculation.panes.length - 1)
                    : win.calculation.panes;
                  const bottomPane = hasTransom
                    ? win.calculation.panes[win.calculation.panes.length - 1]
                    : null;
                  const cols = Math.max(1, upperPanes.length);
                  const mGap = cols > 1 ? 3 : 0;
                  const colW = (iw - mGap * (cols - 1)) / cols;

                  return (
                    <>
                      {upperPanes.map((pane, idx) => {
                        const px = ix + idx * (colW + mGap);
                        return (
                          <React.Fragment key={pane.index}>
                            <PaneSVG
                              x={px}
                              y={iy}
                              w={colW}
                              h={upperH}
                              pane={pane}
                              openingType={(pane.bay_type as OpeningType | undefined) || win.opening_type}
                              isLeft={cols === 1 ? win.hinge_side !== 'right' : idx === 0 || (cols === 3 && idx === 1)}
                              selected={isSelected}
                            />
                            {idx < cols - 1 && (
                              <rect
                                x={px + colW}
                                y={iy}
                                width={mGap}
                                height={upperH}
                                fill={profileColor(win.color).hex}
                                stroke="var(--draw-wall-edge)"
                                strokeWidth="0.6"
                              />
                            )}
                          </React.Fragment>
                        );
                      })}

                      {hasTransom && bottomPane && (
                        <>
                          <rect
                            x={ix}
                            y={iy + upperH}
                            width={iw}
                            height={transomGap}
                            fill={profileColor(win.color).hex}
                            stroke="var(--draw-wall-edge)"
                            strokeWidth="0.6"
                          />
                          <PaneSVG
                            x={ix}
                            y={iy + upperH + transomGap}
                            w={iw}
                            h={transomH}
                            pane={bottomPane}
                            openingType="fixed"
                            isLeft={true}
                            selected={isSelected}
                          />
                        </>
                      )}
                    </>
                  );
                })()}

                {/* Window Code Badge (top-left) */}
                <rect
                  x={wx}
                  y={wy - 14}
                  width={Math.max(34, (win.label.length + (win.quantity > 1 ? ` ×${win.quantity}`.length : 0)) * 6 + 10)}
                  height={13}
                  rx="2.5"
                  fill={isSelected ? 'var(--draw-sel)' : 'var(--draw-chip)'}
                  stroke="none"
                  strokeWidth="0.8"
                />
                <text
                  x={wx + 5}
                  y={wy - 4.5}
                  fill={isSelected ? 'var(--draw-chip-sel-fg)' : 'var(--draw-chip-fg)'}
                  fontSize="8.5"
                  fontWeight="700"
                >
                  {win.label}
                  {win.quantity > 1 ? ` ×${win.quantity}` : ''}
                </text>

                {/* Rough Opening Dimension Label (bottom) */}
                <text
                  x={wx + wPx / 2}
                  y={wy + hPx + 10}
                  textAnchor="middle"
                  fill="var(--draw-text)"
                  fontSize="8"
                >
                  {win.opening_width_mm}×{win.opening_height_mm}
                </text>
              </g>
            );
          })}

          {/* Placement target: the hovered cell, green-ish when free, red when taken */}
          {placing && hoverCell && placingTemplate && (() => {
            const cx = marginLeft + (hoverCell.axis - 1) * colWidth;
            const cy = marginTop + (floors - 1 - hoverCell.floor) * floorHeight;
            const taken = !!hoverOccupant;
            const scale = Math.min(
              1,
              (colWidth - 26) / (placingTemplate.opening_width_mm * pxPerMM),
              (floorHeight - 28) / (placingTemplate.opening_height_mm * pxPerMM)
            );
            const gw = Math.max(54, placingTemplate.opening_width_mm * pxPerMM * scale);
            const gh = Math.max(46, placingTemplate.opening_height_mm * pxPerMM * scale);
            const color = taken ? '#dc2626' : 'var(--draw-sel)';
            return (
              <g pointerEvents="none">
                <rect x={cx + 3} y={cy + 3} width={colWidth - 6} height={floorHeight - 12} rx="4" fill={color} fillOpacity="0.08" stroke={color} strokeWidth="1.5" strokeDasharray="5 4" />
                {!taken && (
                  <rect x={cx + (colWidth - gw) / 2} y={cy + (floorHeight - 6 - gh) / 2} width={gw} height={gh} rx="1.5" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.2" />
                )}
                <text x={cx + colWidth / 2} y={cy + floorHeight - 14} textAnchor="middle" fill={color} fontSize="9" fontWeight="700">
                  {taken ? `Dolu · ${hoverOccupant!.label}` : `${placingTemplate.label} · ${floorName(hoverCell.floor)} · A${hoverCell.axis}`}
                </text>
              </g>
            );
          })()}

          {/* Empty Facade Hint */}
          {facadeWindows.length === 0 && !placing && (
            <text
              x={marginLeft + buildingW / 2}
              y={marginTop + buildingH / 2}
              textAnchor="middle"
              fill="var(--draw-text)"
              fontSize="13"
            >
              {activeFacade} cephesinde henüz pencere tanımlanmadı
            </text>
          )}
        </svg>
      </div>
      </div>
    </div>
  );
};

interface PaneSVGProps {
  x: number;
  y: number;
  w: number;
  h: number;
  pane: { width_mm: number; height_mm: number; operable: boolean };
  openingType: string;
  isLeft: boolean;
  selected: boolean;
}

const PaneSVG: React.FC<PaneSVGProps> = ({
  x,
  y,
  w,
  h,
  pane,
  openingType,
  isLeft,
  selected,
}) => {
  const sashPad = pane.operable ? 3.5 : 0;
  const gx = x + sashPad;
  const gy = y + sashPad;
  const gw = Math.max(8, w - sashPad * 2);
  const gh = Math.max(8, h - sashPad * 2);

  return (
    <g>
      {pane.operable && (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill="var(--draw-sash)"
          stroke="var(--draw-wall-edge)"
          strokeWidth="0.8"
        />
      )}
      <rect
        x={gx}
        y={gy}
        width={gw}
        height={gh}
        fill={selected ? 'url(#glassSelected)' : 'url(#glassGrad)'}
        stroke="var(--draw-glass-edge)"
        strokeWidth="0.8"
      />

      {/* Opening Direction Architectural Triangles */}
      {pane.operable && openingType === 'vasistas' && (
        <polyline
          points={`${gx},${gy + gh} ${gx + gw / 2},${gy} ${gx + gw},${gy + gh}`}
          fill="none"
          stroke="var(--draw-swing)"
          strokeWidth="1"
          strokeDasharray="3 2"
          opacity="0.85"
        />
      )}

      {pane.operable && openingType !== 'vasistas' && (
        <>
          {isLeft ? (
            <polyline
              points={`${gx},${gy} ${gx + gw},${gy + gh / 2} ${gx},${gy + gh}`}
              fill="none"
              stroke="var(--draw-swing)"
              strokeWidth="1"
              strokeDasharray="3 2"
              opacity="0.85"
            />
          ) : (
            <polyline
              points={`${gx + gw},${gy} ${gx},${gy + gh / 2} ${gx + gw},${gy + gh}`}
              fill="none"
              stroke="var(--draw-swing)"
              strokeWidth="1"
              strokeDasharray="3 2"
              opacity="0.85"
            />
          )}
          {openingType === 'tilt_turn' && (
            <polyline
              points={`${gx},${gy + gh} ${gx + gw / 2},${gy} ${gx + gw},${gy + gh}`}
              fill="none"
              stroke="var(--draw-tilt)"
              strokeWidth="0.9"
              strokeDasharray="2 2"
              opacity="0.85"
            />
          )}
        </>
      )}

      {/* Net Glass Dimension Label — one line when it fits, otherwise width over height so narrow bays stay readable */}
      <PaneDimensionLabel
        cx={gx + gw / 2}
        cy={gy + gh / 2}
        maxWidth={gw - 4}
        widthMM={pane.width_mm}
        heightMM={pane.height_mm}
      />
    </g>
  );
};

// Approximate advance width of a bold monospace-ish digit, as a fraction of font size.
const CHAR_W = 0.7;

const PaneDimensionLabel: React.FC<{
  cx: number;
  cy: number;
  maxWidth: number;
  widthMM: number;
  heightMM: number;
}> = ({ cx, cy, maxWidth, widthMM, heightMM }) => {
  const oneLine = `${widthMM}×${heightMM}`;
  const room = Math.max(maxWidth, 12);
  const fitFont = (text: string, max: number) => Math.min(max, room / (text.length * CHAR_W));

  const singleFont = fitFont(oneLine, 8.5);
  if (singleFont >= 7) {
    const boxW = Math.min(room, oneLine.length * CHAR_W * singleFont + 6);
    return (
      <g>
        <title>{`Net cam: ${oneLine} mm`}</title>
        <rect x={cx - boxW / 2} y={cy - 8} width={boxW} height={16} rx="2" fill="var(--draw-label-bg)" fillOpacity="0.88" />
        <text x={cx} y={cy + 3} textAnchor="middle" fill="var(--draw-dim)" fontSize={singleFont} fontWeight="700">
          {oneLine}
        </text>
      </g>
    );
  }

  const top = `${widthMM}`;
  const bottom = `×${heightMM}`;
  const font = Math.max(5.5, fitFont(bottom.length > top.length ? bottom : top, 8));
  const boxW = Math.min(room, Math.max(top.length, bottom.length) * CHAR_W * font + 4);
  const lineH = font + 1.5;
  return (
    <g>
      <title>{`Net cam: ${oneLine} mm`}</title>
      <rect x={cx - boxW / 2} y={cy - lineH - 2} width={boxW} height={lineH * 2 + 4} rx="2" fill="var(--draw-label-bg)" fillOpacity="0.88" />
      <text textAnchor="middle" fill="var(--draw-dim)" fontSize={font} fontWeight="700">
        <tspan x={cx} y={cy - 1.5}>{top}</tspan>
        <tspan x={cx} y={cy - 1.5 + lineH}>{bottom}</tspan>
      </text>
    </g>
  );
};
