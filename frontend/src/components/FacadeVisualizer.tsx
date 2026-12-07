import React from 'react';
import { Plus } from 'lucide-react';
import type { Facade, OpeningType, WindowWithCalc } from '../types';
import { FACADES, profileColor } from '../types';

interface FacadeVisualizerProps {
  floorCount: number;
  windows: WindowWithCalc[];
  activeFacade: Facade;
  onFacadeChange: (f: Facade) => void;
  selectedWindowId: number | null;
  onSelectWindow: (win: WindowWithCalc) => void;
  onAddWindow?: () => void;
}

export const FacadeVisualizer: React.FC<FacadeVisualizerProps> = ({
  floorCount,
  windows,
  activeFacade,
  onFacadeChange,
  selectedWindowId,
  onSelectWindow,
  onAddWindow,
}) => {
  const facadeWindows = windows.filter((w) => w.facade === activeFacade);

  // Determine how many axes (columns) to draw on this elevation
  const maxAxis = Math.max(
    4,
    ...facadeWindows.map((w) => w.axis_index)
  );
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

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
      {/* Facade Toolbar */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900/90">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            İnşaat Cephe & Kat Modeli
          </h2>
          <p className="text-xs text-slate-400">
            Kesit detayı ve net cam formülünü incelemek için pencereye tıklayın
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
          <div className="grid grid-cols-4 sm:flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 w-full sm:w-auto">
            {FACADES.map((f) => {
              const active = f === activeFacade;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => onFacadeChange(f)}
                  className={`px-2 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <span>{f}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] ${
                      active
                        ? 'bg-blue-500/40 text-blue-50'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {facadeCounts[f]}
                  </span>
                </button>
              );
            })}
          </div>

          {onAddWindow && (
            <button
              type="button"
              onClick={onAddWindow}
              className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Pencere Ekle
            </button>
          )}
        </div>
      </div>

      {/* Architectural SVG Elevation */}
      <div className="p-4 overflow-x-auto bg-[#0a101f] flex justify-center">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full max-w-[920px] h-auto select-none"
          role="img"
          aria-label={`${activeFacade} Cephesi İnşaat Modeli`}
        >
          <defs>
            <linearGradient id="glassGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.38" />
              <stop offset="50%" stopColor="#0ea5e9" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="glassSelected" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.72" />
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
                stroke="#1e293b"
                strokeWidth="0.6"
              />
            </pattern>
          </defs>

          {/* Blueprint Grid Background */}
          <rect width={svgW} height={svgH} fill="url(#blueprintGrid)" rx="8" />

          {/* Roof / Parapet Cap */}
          <polygon
            points={`${marginLeft - 10},${marginTop} ${marginLeft + buildingW + 10},${marginTop} ${marginLeft + buildingW},${marginTop - 16} ${marginLeft},${marginTop - 16}`}
            fill="#1e293b"
            stroke="#475569"
            strokeWidth="1.5"
          />
          <text
            x={marginLeft + buildingW / 2}
            y={marginTop - 5}
            textAnchor="middle"
            fill="#94a3b8"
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
            fill="#111827"
            stroke="#475569"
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
                    stroke="#1e293b"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={axX}
                  cy={marginTop + buildingH + 24}
                  r="11"
                  fill="#0f172a"
                  stroke="#3b82f6"
                  strokeWidth="1.2"
                />
                <text
                  x={axX}
                  y={marginTop + buildingH + 28}
                  textAnchor="middle"
                  fill="#93c5fd"
                  fontSize="10"
                  fontWeight="700"
                >
                  A{idx + 1}
                </text>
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
                  fill="#1e293b"
                  stroke="#334155"
                  strokeWidth="0.8"
                />
                {/* Elevation marker on left */}
                <line
                  x1={14}
                  y1={yBottom}
                  x2={marginLeft}
                  y2={yBottom}
                  stroke="#334155"
                  strokeDasharray="3 3"
                />
                <text
                  x={marginLeft - 10}
                  y={yTop + floorHeight / 2 - 4}
                  textAnchor="end"
                  fill="#e2e8f0"
                  fontSize="10"
                  fontWeight="700"
                >
                  {label}
                </text>
                <text
                  x={marginLeft - 10}
                  y={yTop + floorHeight / 2 + 10}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9"
                >
                  +{elevationM}m
                </text>
              </g>
            );
          })}

          {/* Ground Line */}
          <line
            x1={marginLeft - 24}
            y1={marginTop + buildingH}
            x2={marginLeft + buildingW + 24}
            y2={marginTop + buildingH}
            stroke="#64748b"
            strokeWidth="2.5"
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
            const isSelected = win.id === selectedWindowId;

            const framePad = 5;
            const ix = wx + framePad;
            const iy = wy + framePad;
            const iw = wPx - framePad * 2;
            const ih = hPx - framePad * 2;

            return (
              <g
                key={win.id}
                onClick={() => onSelectWindow(win)}
                className="cursor-pointer group"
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
                    stroke="#3b82f6"
                    strokeWidth="2"
                  />
                )}

                {/* Rough Wall Opening Dashed Border */}
                <rect
                  x={wx - 1.5}
                  y={wy - 1.5}
                  width={wPx + 3}
                  height={hPx + 3}
                  fill="none"
                  stroke="#64748b"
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
                  stroke={isSelected ? '#2563eb' : '#334155'}
                  strokeWidth="1.5"
                  rx="1.5"
                />

                {/* Panes (supports 1/2/3 columns and optional French balcony lower transom) */}
                {(() => {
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
                                stroke="#475569"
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
                            stroke="#475569"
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
                  fill={isSelected ? '#2563eb' : '#1e293b'}
                  stroke={isSelected ? '#60a5fa' : '#475569'}
                  strokeWidth="0.8"
                />
                <text
                  x={wx + 5}
                  y={wy - 4.5}
                  fill="#f8fafc"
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
                  fill="#94a3b8"
                  fontSize="8"
                >
                  {win.opening_width_mm}×{win.opening_height_mm}
                </text>
              </g>
            );
          })}

          {/* Empty Facade Hint */}
          {facadeWindows.length === 0 && (
            <text
              x={marginLeft + buildingW / 2}
              y={marginTop + buildingH / 2}
              textAnchor="middle"
              fill="#64748b"
              fontSize="13"
            >
              {activeFacade} cephesinde henüz pencere tanımlanmadı
            </text>
          )}
        </svg>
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
          fill="#cbd5e1"
          stroke="#475569"
          strokeWidth="0.8"
        />
      )}
      <rect
        x={gx}
        y={gy}
        width={gw}
        height={gh}
        fill={selected ? 'url(#glassSelected)' : 'url(#glassGrad)'}
        stroke="#0284c7"
        strokeWidth="0.8"
      />

      {/* Opening Direction Architectural Triangles */}
      {pane.operable && openingType === 'vasistas' && (
        <polyline
          points={`${gx},${gy + gh} ${gx + gw / 2},${gy} ${gx + gw},${gy + gh}`}
          fill="none"
          stroke="#f8fafc"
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
              stroke="#f8fafc"
              strokeWidth="1"
              strokeDasharray="3 2"
              opacity="0.85"
            />
          ) : (
            <polyline
              points={`${gx + gw},${gy} ${gx},${gy + gh / 2} ${gx + gw},${gy + gh}`}
              fill="none"
              stroke="#f8fafc"
              strokeWidth="1"
              strokeDasharray="3 2"
              opacity="0.85"
            />
          )}
          {openingType === 'tilt_turn' && (
            <polyline
              points={`${gx},${gy + gh} ${gx + gw / 2},${gy} ${gx + gw},${gy + gh}`}
              fill="none"
              stroke="#fde047"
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
        <rect x={cx - boxW / 2} y={cy - 8} width={boxW} height={16} rx="2" fill="#0f172a" fillOpacity="0.78" />
        <text x={cx} y={cy + 3} textAnchor="middle" fill="#7dd3fc" fontSize={singleFont} fontWeight="700">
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
      <rect x={cx - boxW / 2} y={cy - lineH - 2} width={boxW} height={lineH * 2 + 4} rx="2" fill="#0f172a" fillOpacity="0.78" />
      <text textAnchor="middle" fill="#7dd3fc" fontSize={font} fontWeight="700">
        <tspan x={cx} y={cy - 1.5}>{top}</tspan>
        <tspan x={cx} y={cy - 1.5 + lineH}>{bottom}</tspan>
      </text>
    </g>
  );
};
