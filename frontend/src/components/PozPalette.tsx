import React from 'react';
import { Plus, Pencil } from 'lucide-react';
import type { WindowWithCalc } from '../types';
import { profileColor } from '../types';

/** Small schematic of a poz: frame in its profile colour, supporting custom layouts and legacy presets. */
export const PozThumb: React.FC<{ win: WindowWithCalc; size?: number }> = ({ win, size = 34 }) => {
  const calc = win.calculation;
  const ratio = win.opening_width_mm / Math.max(1, win.opening_height_mm);
  const w = ratio >= 1 ? size : Math.max(14, size * ratio);
  const h = ratio >= 1 ? Math.max(14, size / ratio) : size;
  const pad = 2.5;
  const iw = w - pad * 2;
  const ih = h - pad * 2;
  const frame = profileColor(win.color).hex;

  if (calc.has_custom_layout && calc.panes.length > 0) {
    return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0">
        <g transform={`translate(${(size - w) / 2} ${(size - h) / 2})`}>
          <rect width={w} height={h} rx="1.5" fill={frame} stroke="var(--draw-line)" strokeWidth="0.8" />
          {calc.panes.map((p) => (
            <rect
              key={p.index}
              x={pad + (p.rect_x ?? 0) * iw}
              y={pad + (p.rect_y ?? 0) * ih}
              width={Math.max(1.5, (p.rect_w ?? 1) * iw)}
              height={Math.max(1.5, (p.rect_h ?? 1) * ih)}
              fill={p.bay_type === 'panel' ? frame : 'var(--draw-glass-a)'}
              stroke="var(--draw-line)"
              strokeWidth="0.4"
              opacity="0.9"
            />
          ))}
        </g>
      </svg>
    );
  }

  const hasTransom = calc.has_transom && calc.panes.length >= 2;
  const upper = Math.max(1, hasTransom ? calc.panes.length - 1 : calc.panes.length);
  const lowerH = hasTransom ? ih * 0.35 : 0;
  const gap = 1.2;
  const upperH = ih - lowerH - (hasTransom ? gap : 0);
  const colW = (iw - gap * (upper - 1)) / upper;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0">
      <g transform={`translate(${(size - w) / 2} ${(size - h) / 2})`}>
        <rect width={w} height={h} rx="1.5" fill={frame} stroke="var(--draw-line)" strokeWidth="0.8" />
        {Array.from({ length: upper }, (_, i) => (
          <rect
            key={i}
            x={pad + i * (colW + gap)}
            y={pad}
            width={colW}
            height={upperH}
            fill="var(--draw-glass-a)"
            opacity="0.85"
          />
        ))}
        {hasTransom && (
          <rect x={pad} y={pad + upperH + gap} width={iw} height={lowerH} fill="var(--draw-glass-a)" opacity="0.85" />
        )}
      </g>
    </svg>
  );
};

interface PozPaletteProps {
  templates: WindowWithCalc[];
  counts: Record<string, number>;
  armedLabel: string | null;
  onArm: (label: string | null) => void;
  onDragStart: (label: string) => void;
  onDragEnd: () => void;
  onNewPoz?: () => void;
  onEditPoz?: (tpl: WindowWithCalc) => void;
}

/** Pozes of the project; drag one onto the facade, or click it and then click cells to place copies. */
export const PozPalette: React.FC<PozPaletteProps> = ({
  templates,
  counts,
  armedLabel,
  onArm,
  onDragStart,
  onDragEnd,
  onNewPoz,
  onEditPoz,
}) => (
  <div className="flex md:flex-col items-center md:items-stretch gap-1.5 overflow-x-auto md:overflow-x-visible md:overflow-y-auto md:max-h-[640px] p-2 md:p-0 md:pr-1">
    {templates.map((t) => {
      const armed = armedLabel === t.label;
      return (
        <div
          key={t.label}
          className={`group shrink-0 w-auto md:w-full flex items-center gap-0.5 rounded-lg border transition-all ${
            armed
              ? 'border-accent bg-accent-soft ring-2 ring-accent/25 shadow-xs'
              : 'border-line bg-surface hover:border-line-strong hover:bg-hover/60'
          }`}
        >
          <button
            type="button"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', t.label);
              e.dataTransfer.effectAllowed = 'copy';
              onDragStart(t.label);
            }}
            onDragEnd={onDragEnd}
            onClick={() => onArm(armed ? null : t.label)}
            aria-pressed={armed}
            title={`${t.label} · ${t.opening_width_mm}×${t.opening_height_mm} · ${t.calculation.opening_type_label}\nSürükleyip bırakın veya tıklayıp hücrelere yerleştirin`}
            data-testid={`poz-palette-${t.label}`}
            className="min-w-0 flex-1 flex items-center gap-2 px-2 py-1.5 text-left cursor-grab active:cursor-grabbing"
          >
            <PozThumb win={t} size={24} />
            <span className="min-w-0 leading-tight">
              <span className="flex items-center gap-1 whitespace-nowrap">
                <span className="text-[11px] font-bold text-fg">{t.label}</span>
                <span className="text-[10px] font-mono text-fg-subtle tabular-nums">{counts[t.label] ?? 0}×</span>
              </span>
              <span className="block text-[10px] font-mono text-fg-muted tabular-nums whitespace-nowrap mt-0.5">
                {t.opening_width_mm}×{t.opening_height_mm}
              </span>
            </span>
          </button>
          {onEditPoz && (
            <button
              type="button"
              onClick={() => onEditPoz(t)}
              title="Poz Stüdyosunda Düzenle"
              aria-label="Pozu Düzenle"
              className="mr-1 w-5 h-5 rounded-md inline-flex items-center justify-center text-fg-subtle hover:text-blue-600 hover:bg-blue-500/10 cursor-pointer shrink-0"
            >
              <Pencil className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      );
    })}
    {onNewPoz && (
      <button
        type="button"
        onClick={onNewPoz}
        className="shrink-0 md:w-full flex items-center justify-center gap-1 px-3 h-9 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 shadow-xs shadow-blue-600/20 active:scale-[0.98] cursor-pointer transition-all whitespace-nowrap"
      >
        <Plus className="w-3.5 h-3.5" /> Yeni poz
      </button>
    )}
  </div>
);
