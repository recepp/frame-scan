import React from 'react';
import { Plus } from 'lucide-react';
import type { WindowWithCalc } from '../types';
import { profileColor } from '../types';

/** Small schematic of a poz: frame in its profile colour, upper bays and an optional lower fixed bay. */
export const PozThumb: React.FC<{ win: WindowWithCalc; size?: number }> = ({ win, size = 34 }) => {
  const calc = win.calculation;
  const ratio = win.opening_width_mm / Math.max(1, win.opening_height_mm);
  const w = ratio >= 1 ? size : Math.max(14, size * ratio);
  const h = ratio >= 1 ? Math.max(14, size / ratio) : size;
  const hasTransom = calc.has_transom && calc.panes.length >= 2;
  const upper = Math.max(1, hasTransom ? calc.panes.length - 1 : calc.panes.length);
  const pad = 2.5;
  const iw = w - pad * 2;
  const ih = h - pad * 2;
  const lowerH = hasTransom ? ih * 0.35 : 0;
  const gap = 1.2;
  const upperH = ih - lowerH - (hasTransom ? gap : 0);
  const colW = (iw - gap * (upper - 1)) / upper;
  const frame = profileColor(win.color).hex;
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
}) => (
  <div className="flex md:flex-col gap-1.5 overflow-x-auto md:overflow-x-visible md:overflow-y-auto md:max-h-[640px] p-2 md:p-0 md:pr-1">
    {templates.length === 0 && (
      <p className="text-[11px] text-fg-subtle px-1 py-2 md:py-0 whitespace-nowrap md:whitespace-normal">
        Henüz poz yok. İlk pozu ekleyin, sonra buradan cepheye yerleştirin.
      </p>
    )}
    {templates.map((t) => {
      const armed = armedLabel === t.label;
      return (
        <button
          key={t.label}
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
          className={`shrink-0 w-[138px] md:w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl border text-left cursor-grab active:cursor-grabbing transition-all ${
            armed
              ? 'border-accent bg-accent-soft ring-2 ring-accent/30 shadow-xs'
              : 'border-line bg-surface hover:border-line-strong hover:bg-hover/60 shadow-2xs'
          }`}
        >
          <PozThumb win={t} />
          <span className="min-w-0">
            <span className="flex items-baseline gap-1.5">
              <span className="text-xs font-bold text-fg">{t.label}</span>
              <span className="text-[10px] font-mono text-fg-subtle tabular-nums">{counts[t.label] ?? 0}×</span>
            </span>
            <span className="block text-[11px] font-mono text-fg-muted tabular-nums truncate mt-0.5">
              {t.opening_width_mm}×{t.opening_height_mm}
            </span>
          </span>
        </button>
      );
    })}
    {onNewPoz && (
      <button
        type="button"
        onClick={onNewPoz}
        className="shrink-0 w-[138px] md:w-full flex items-center justify-center gap-1.5 px-2.5 h-9.5 rounded-xl border border-dashed border-line-strong text-xs font-medium text-fg-muted hover:text-accent hover:border-accent/60 hover:bg-accent-soft/40 cursor-pointer transition-all"
      >
        <Plus className="w-3.5 h-3.5" /> Yeni poz
      </button>
    )}
  </div>
);
