import React, { useMemo, useState } from 'react';
import { X, Plus, Grid, Copy, AlertTriangle, Pencil } from 'lucide-react';
import type { Facade, OpeningType, PVCProfile, WindowWithCalc } from '../types';
import type { SashType } from '../types';
import {
  DEFAULT_COLOR_CODE,
  FACADES,
  OPENING_OPTIONS,
  PRESET_SASHES,
  SASH_TYPE_OPTIONS,
  profileColor,
} from '../types';
import { btn, field, label as labelCls } from '../ui';
import { ColorSwatches, ProfileSelect } from './ProfileFields';

type BayType = 'fixed' | 'single_casement' | 'tilt_turn' | 'vasistas';

const BAY_CYCLE: BayType[] = ['fixed', 'tilt_turn', 'single_casement', 'vasistas'];

const BAY_META: Record<BayType, { short: string; label: string; cls: string }> = {
  fixed: { short: 'S', label: 'Sabit', cls: 'bg-hover border-line-strong text-fg-muted' },
  tilt_turn: { short: 'ÇA', label: 'Çift Açılım', cls: 'bg-accent/18 border-accent text-accent' },
  single_casement: { short: 'TA', label: 'Tek Açılım', cls: 'bg-accent/18 border-accent text-accent' },
  vasistas: { short: 'V', label: 'Vasistas', cls: 'bg-amber-600/30 border-amber-400 text-amber-700 dark:text-amber-200' },
};

function defaultBaysForCols(cols: number): BayType[] {
  return Array.from({ length: cols }, (_, i) => {
    if (cols <= 2) return 'tilt_turn';
    if (i === 0 || i === cols - 1) return 'fixed';
    return 'tilt_turn';
  });
}

interface WindowFormModalProps {
  floorCount: number;
  profiles: PVCProfile[];
  defaultFacade: Facade;
  nextLabel: string;
  /** Windows already in the project; used for "copy from poz" and to warn about occupied positions. */
  existingWindows: WindowWithCalc[];
  /** Project-wide profile series new windows start with (null: first profile in the catalogue). */
  defaultProfileId?: number | null;
  /** Project-wide profile colour new windows start with. */
  defaultColor?: string;
  /** When set, the form opens as a copy of this window (same poz code and dimensions). */
  initialSource?: WindowWithCalc | null;
  onClose: () => void;
  onSubmit: (payload: {
    label: string;
    floor: number;
    facade: Facade;
    axis_index: number;
    opening_width_mm: number;
    opening_height_mm: number;
    profile_id: number;
    opening_type: OpeningType;
    column_count?: number;
    lower_transom_mm?: number;
    bay_config?: string;
    hinge_side: string;
    color: string;
    sash_types?: string;
    quantity: number;
  }) => Promise<void>;
}

// Keep in sync with validateWindowBounds in backend/internal/service/project_service.go.
const WINDOW_LIMITS = {
  minOpeningMM: 350,
  maxOpeningWidthMM: 6000,
  maxOpeningHeightMM: 4000,
  maxAxisIndex: 12,
  maxLowerTransomMM: 1500,
} as const;

const fmtInt = (v: number) => v.toLocaleString('tr-TR');

/** Validates the numeric fields with Turkish messages instead of the browser's own (English) bubbles. */
function validateWindowInput(v: {
  openingWidth: number;
  openingHeight: number;
  axisIndex: number;
  lowerTransomMM: number;
}): string | null {
  const L = WINDOW_LIMITS;
  const inRange = (x: number, min: number, max: number) => Number.isFinite(x) && x >= min && x <= max;
  if (!inRange(v.openingWidth, L.minOpeningMM, L.maxOpeningWidthMM)) {
    return `Boşluk eni ${fmtInt(L.minOpeningMM)} ile ${fmtInt(L.maxOpeningWidthMM)} mm arasında olmalıdır.`;
  }
  if (!inRange(v.openingHeight, L.minOpeningMM, L.maxOpeningHeightMM)) {
    return `Boşluk boyu ${fmtInt(L.minOpeningMM)} ile ${fmtInt(L.maxOpeningHeightMM)} mm arasında olmalıdır.`;
  }
  if (!Number.isInteger(v.axisIndex) || !inRange(v.axisIndex, 1, L.maxAxisIndex)) {
    return `Aks sırası 1 ile ${L.maxAxisIndex} arasında bir tam sayı olmalıdır.`;
  }
  if (!inRange(v.lowerTransomMM, 0, L.maxLowerTransomMM)) {
    return `Alt sabit parapet 0 ile ${fmtInt(L.maxLowerTransomMM)} mm arasında olmalıdır.`;
  }
  return null;
}

export const WindowFormModal: React.FC<WindowFormModalProps> = ({
  floorCount,
  profiles,
  defaultFacade,
  nextLabel,
  existingWindows,
  defaultProfileId = null,
  defaultColor = DEFAULT_COLOR_CODE,
  initialSource = null,
  onClose,
  onSubmit,
}) => {
  const [label, setLabel] = useState(initialSource?.label ?? nextLabel);
  // A copy starts one floor above its source (or on the next axis when the source is on the top floor).
  const sourceOnTop = !!initialSource && initialSource.floor + 1 >= floorCount;
  const [floor, setFloor] = useState(
    initialSource ? (sourceOnTop ? initialSource.floor : initialSource.floor + 1) : 0
  );
  const [facade, setFacade] = useState<Facade>(initialSource?.facade ?? defaultFacade);
  const [axisIndex, setAxisIndex] = useState(
    initialSource
      ? sourceOnTop
        ? Math.min(initialSource.axis_index + 1, WINDOW_LIMITS.maxAxisIndex)
        : initialSource.axis_index
      : 1
  );
  const [openingWidth, setOpeningWidth] = useState(1400);
  const [openingHeight, setOpeningHeight] = useState(1500);
  const projectProfileId =
    defaultProfileId && profiles.some((p) => p.id === defaultProfileId) ? defaultProfileId : null;
  const [profileId, setProfileId] = useState<number>(projectProfileId ?? profiles[0]?.id ?? 1);
  const [openingType, setOpeningType] = useState<OpeningType>('double_casement');
  const [hingeSide, setHingeSide] = useState('left');
  // Opening of each operable sash in preset types (e.g. left tek açılım, right çift açılım).
  const [sashTypes, setSashTypes] = useState<SashType[]>(PRESET_SASHES.double_casement!.defaults);
  // New windows start with the project's default colour.
  const [colorCode, setColorCode] = useState<string>(defaultColor || DEFAULT_COLOR_CODE);

  // Parametric multi-bay builder state
  const [useCustomGrid, setUseCustomGrid] = useState(false);
  const [columnCount, setColumnCount] = useState(4);
  const [lowerTransomMM, setLowerTransomMM] = useState(800);
  const [bays, setBays] = useState<BayType[]>(defaultBaysForCols(4));

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addedCount, setAddedCount] = useState(0);
  const [sourceLabel, setSourceLabel] = useState<string>(initialSource?.label ?? '');

  // One entry per poz code (the first window that uses it is the template).
  const pozTemplates = useMemo(() => {
    const seen = new Map<string, WindowWithCalc>();
    for (const w of existingWindows) {
      if (!seen.has(w.label)) seen.set(w.label, w);
    }
    return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label, 'tr', { numeric: true }));
  }, [existingWindows]);

  const applyTemplate = (w: WindowWithCalc) => {
    setLabel(w.label);
    setOpeningWidth(w.opening_width_mm);
    setOpeningHeight(w.opening_height_mm);
    setProfileId(w.profile_id);
    setOpeningType(w.opening_type);
    setHingeSide(w.hinge_side || 'left');
    setColorCode(w.color || DEFAULT_COLOR_CODE);
    const preset = PRESET_SASHES[w.opening_type];
    if (preset) {
      const saved = (w.sash_types || '').split(',').filter(Boolean) as SashType[];
      setSashTypes(preset.defaults.map((d, i) => saved[i] ?? d));
    }
    const hasGrid = w.opening_type === 'custom_grid' || (w.column_count ?? 0) > 0 || !!w.bay_config;
    setUseCustomGrid(hasGrid);
    if (hasGrid) {
      const cols = w.column_count && w.column_count > 0 ? w.column_count : 4;
      setColumnCount(cols);
      setLowerTransomMM(w.lower_transom_mm ?? 0);
      const parsed = (w.bay_config || '').split(',').filter(Boolean) as BayType[];
      setBays(parsed.length === cols ? parsed : defaultBaysForCols(cols));
    }
  };

  // Initialise dimensions from the copy source once.
  const [templateApplied, setTemplateApplied] = useState(false);
  if (initialSource && !templateApplied) {
    setTemplateApplied(true);
    applyTemplate(initialSource);
  }

  const handleSourceChange = (value: string) => {
    setSourceLabel(value);
    setError(null);
    if (!value) {
      setLabel(nextLabel);
      if (projectProfileId) setProfileId(projectProfileId);
      setColorCode(defaultColor || DEFAULT_COLOR_CODE);
      return;
    }
    const tpl = pozTemplates.find((w) => w.label === value);
    if (tpl) applyTemplate(tpl);
  };

  const occupiedBy = existingWindows.find(
    (w) => w.facade === facade && w.floor === floor && w.axis_index === axisIndex
  );
  const isCopy = sourceLabel !== '';
  // When copying, everything but the position comes from the source poz, so those fields stay folded away.
  const [editDetails, setEditDetails] = useState(false);
  const detailsHidden = isCopy && !editDetails;
  const profileName = (() => {
    const pr = profiles.find((x) => x.id === profileId);
    return pr ? `${pr.brand} ${pr.model}` : 'Profil';
  })();
  const openingLabel = OPENING_OPTIONS.find((o) => o.value === openingType)?.label ?? openingType;
  const selectedColor = profileColor(colorCode);

  const isFrenchOrCustom =
    openingType === 'custom_grid' ||
    openingType === 'french_single' ||
    openingType === 'french_double' ||
    openingType === 'french_triple';

  const showParametricBuilder = openingType === 'custom_grid' || useCustomGrid;
  const presetSashes = showParametricBuilder ? undefined : PRESET_SASHES[openingType];

  const handleColsChange = (nextCols: number) => {
    setColumnCount(nextCols);
    setBays(defaultBaysForCols(nextCols));
    if (nextCols >= 4 && openingWidth < 2400) {
      setOpeningWidth(nextCols * 700);
    }
  };

  const cycleBay = (idx: number) => {
    setBays((prev) =>
      prev.map((bt, i) => {
        if (i !== idx) return bt;
        const nextIdx = (BAY_CYCLE.indexOf(bt) + 1) % BAY_CYCLE.length;
        return BAY_CYCLE[nextIdx];
      })
    );
  };

  const submitWindow = async (keepOpen: boolean) => {
    const validationError = validateWindowInput({
      openingWidth,
      openingHeight,
      axisIndex,
      lowerTransomMM: showParametricBuilder ? lowerTransomMM : 0,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        label,
        floor,
        facade,
        axis_index: axisIndex,
        opening_width_mm: openingWidth,
        opening_height_mm: openingHeight,
        profile_id: profileId,
        opening_type: openingType,
        ...(showParametricBuilder
          ? {
              column_count: columnCount,
              lower_transom_mm: lowerTransomMM,
              bay_config: bays.join(','),
            }
          : {}),
        hinge_side: hingeSide,
        color: colorCode,
        ...(presetSashes ? { sash_types: sashTypes.slice(0, presetSashes.names.length).join(',') } : {}),
        quantity: 1,
      });
      if (keepOpen) {
        // Same poz, next position: move up one floor, or to the next axis on the top floor.
        setAddedCount((n) => n + 1);
        if (!isCopy) setSourceLabel(label);
        if (floor + 1 < floorCount) {
          setFloor(floor + 1);
        } else {
          setAxisIndex(Math.min(axisIndex + 1, WINDOW_LIMITS.maxAxisIndex));
        }
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pencere eklenemedi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitWindow(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 dark:bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-[fs-fade_140ms_ease-out]">
      <div className="bg-surface border border-line rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-auto animate-[fs-pop_160ms_ease-out]">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between bg-inset/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="px-2.5 py-0.5 rounded-lg bg-primary text-primary-fg text-xs font-bold shrink-0"
              title="Poz kodu otomatik verilir; kopyalanan pencereler aynı kodu taşır"
            >
              {label}
            </span>
            <h3 className="text-sm font-bold text-fg truncate">
              {isCopy ? 'Poz Kopyası Ekle' : 'Yeni Pencere Ekle'}
            </h3>
            {addedCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0">
                +{addedCount} eklendi
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7.5 h-7.5 rounded-lg inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-hover cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-700 dark:text-red-300 text-xs">
              {error}
            </div>
          )}

          {pozTemplates.length > 0 && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-fg-muted mb-1.5">
                <Copy className="w-3.5 h-3.5" /> Pozdan Kopyala
              </label>
              <select
                value={sourceLabel}
                onChange={(e) => handleSourceChange(e.target.value)}
                className={field}
              >
                <option value="">Yeni poz ({nextLabel})</option>
                {pozTemplates.map((w) => (
                  <option key={w.label} value={w.label}>
                    {w.label} · {w.opening_width_mm}×{w.opening_height_mm} · {w.calculation.opening_type_label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Cephe</label>
              <select
                value={facade}
                onChange={(e) => setFacade(e.target.value as Facade)}
                className={field}
              >
                {FACADES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Kat</label>
              <select
                value={floor}
                onChange={(e) => setFloor(Number(e.target.value))}
                className={field}
              >
                {Array.from({ length: Math.max(1, floorCount) }, (_, idx) => (
                  <option key={idx} value={idx}>
                    {idx === 0 ? 'Zemin' : `${idx}. Kat`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Aks</label>
              <select
                value={axisIndex}
                onChange={(e) => setAxisIndex(Number(e.target.value))}
                className={field}
              >
                {Array.from({ length: WINDOW_LIMITS.maxAxisIndex }, (_, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    A{idx + 1}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {occupiedBy && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                Bu konumda zaten {occupiedBy.label} var ({facade} · {floor === 0 ? 'Zemin' : `${floor}. Kat`} · A{axisIndex}).
              </span>
            </div>
          )}

          {detailsHidden ? (
            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-inset/70 border border-line">
              <div className="min-w-0 text-xs">
                <div className="text-fg-muted mb-0.5">Kopyalanan pencere</div>
                <div className="text-fg font-medium truncate">
                  <span className="font-mono">{openingWidth}×{openingHeight}</span> · {profileName}
                </div>
                <div className="text-fg-muted truncate flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm border border-line-strong shrink-0"
                    style={{ backgroundColor: selectedColor.hex }}
                  />
                  {selectedColor.label} · {openingLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditDetails(true)}
                className="shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium text-accent hover:bg-accent/10 border border-accent/40 flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Ölçüleri düzenle
              </button>
            </div>
          ) : (
            <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Boşluk Eni (mm)</label>
              <input
                type="number"
                min={WINDOW_LIMITS.minOpeningMM}
                max={WINDOW_LIMITS.maxOpeningWidthMM}
                value={openingWidth}
                onChange={(e) => setOpeningWidth(Number(e.target.value))}
                required
                className={field}
              />
            </div>
            <div>
              <label className={labelCls}>Boşluk Boyu (mm)</label>
              <input
                type="number"
                min={WINDOW_LIMITS.minOpeningMM}
                max={WINDOW_LIMITS.maxOpeningHeightMM}
                value={openingHeight}
                onChange={(e) => setOpeningHeight(Number(e.target.value))}
                required
                className={field}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`${labelCls} mb-0`} htmlFor="window-profile">Profil serisi</label>
              {projectProfileId &&
                (profileId === projectProfileId ? (
                  <span className="text-[11px] text-fg-subtle">Proje varsayılanı</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setProfileId(projectProfileId)}
                    className="text-[11px] text-accent hover:underline cursor-pointer"
                  >
                    Proje varsayılanına dön
                  </button>
                ))}
            </div>
            <ProfileSelect
              id="window-profile"
              profiles={profiles}
              value={profileId}
              onChange={(id) => id && setProfileId(id)}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className={`${labelCls} mb-0`}>
                Profil rengi · <span className="text-fg">{selectedColor.label}</span>
                {selectedColor.ral && <span className="text-fg-subtle"> · RAL {selectedColor.ral}</span>}
              </span>
              {colorCode !== defaultColor && (
                <button
                  type="button"
                  onClick={() => setColorCode(defaultColor)}
                  className="text-[11px] text-accent hover:underline cursor-pointer"
                >
                  Proje varsayılanına dön
                </button>
              )}
            </div>
            <ColorSwatches value={colorCode} onChange={setColorCode} />
          </div>

          <div>
            <div>
              <label className={labelCls}>Açılım Tipi</label>
              <select
                value={openingType}
                onChange={(e) => {
                  const next = e.target.value as OpeningType;
                  setOpeningType(next);
                  const nextPreset = PRESET_SASHES[next];
                  if (nextPreset) setSashTypes(nextPreset.defaults);
                  if (next === 'french_single') {
                    setOpeningWidth(1000);
                    setOpeningHeight(2150);
                    setUseCustomGrid(false);
                  } else if (next === 'french_double') {
                    setOpeningWidth(1600);
                    setOpeningHeight(2150);
                    setUseCustomGrid(false);
                  } else if (next === 'french_triple') {
                    setOpeningWidth(2100);
                    setOpeningHeight(2150);
                    setUseCustomGrid(false);
                  } else if (next === 'custom_grid') {
                    setOpeningWidth(2800);
                    setOpeningHeight(2200);
                    setColumnCount(4);
                    setLowerTransomMM(800);
                    setBays(defaultBaysForCols(4));
                    setUseCustomGrid(true);
                  } else if (next === 'triple_center_sash') {
                    setOpeningWidth(2100);
                    setOpeningHeight(1400);
                    setUseCustomGrid(false);
                  } else if (next === 'sliding_double') {
                    setOpeningWidth(2000);
                    setOpeningHeight(2100);
                    setUseCustomGrid(false);
                  } else {
                    setUseCustomGrid(false);
                  }
                }}
                className={field}
              >
                {OPENING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Toggle Parametric Builder for French presets */}
          {isFrenchOrCustom && openingType !== 'custom_grid' && (
            <label className="flex items-center gap-2 text-xs text-accent cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useCustomGrid}
                onChange={(e) => setUseCustomGrid(e.target.checked)}
                className="rounded border-line-strong bg-inset"
              />
              <span>Özel bölme sayısı (1–6 göz) ve alt sabit yüksekliği (mm) özelleştir</span>
            </label>
          )}

          {/* Parametric Multi-Bay Configurator */}
          {showParametricBuilder && (
            <div className="bg-inset/90 border border-accent/30 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-accent">
                  <Grid className="w-3.5 h-3.5" />
                  <span>Parametrik Bölme Yapılandırıcısı</span>
                </div>
                <span className="text-[10px] text-fg-muted">
                  Gözlere tıklayarak tip değiştirin
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-fg-muted mb-1">
                    Bölme (Göz) Sayısı
                  </label>
                  <div className="grid grid-cols-6 gap-1">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => handleColsChange(n)}
                        className={`py-1.5 rounded text-xs font-bold cursor-pointer border transition-colors ${
                          columnCount === n
                            ? 'bg-primary border-accent text-primary-fg'
                            : 'bg-surface border-line-strong text-fg-muted hover:text-fg'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-fg-muted mb-1">
                    Alt Sabit Parapet (mm) — 0 = Yok
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={WINDOW_LIMITS.maxLowerTransomMM}
                    step={50}
                    value={lowerTransomMM}
                    onChange={(e) => setLowerTransomMM(Number(e.target.value))}
                    className="w-full bg-surface border border-line-strong rounded-lg px-2.5 py-1.5 text-xs text-fg font-mono focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Interactive Visual Bay Selector */}
              <div className="border-2 border-line-strong rounded-lg p-1.5 bg-surface space-y-1.5">
                <div
                  className="grid gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
                >
                  {bays.map((bt, idx) => {
                    const meta = BAY_META[bt];
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => cycleBay(idx)}
                        title={`Göz ${idx + 1}: ${meta.label} (değiştirmek için tıklayın)`}
                        className={`h-16 rounded border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all hover:brightness-110 ${meta.cls}`}
                      >
                        <span className="text-xs font-bold">{meta.short}</span>
                        <span className="text-[9px] opacity-85 truncate max-w-full px-1">
                          {meta.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {lowerTransomMM > 0 && (
                  <div className="h-8 rounded border border-line-strong bg-hover/80 flex items-center justify-center text-[10px] font-mono text-fg-muted">
                    Alt Sabit Parapet ({lowerTransomMM} mm)
                  </div>
                )}
              </div>
            </div>
          )}

          {presetSashes && (
            <div className="space-y-1.5" data-testid="sash-types">
              <label className="block text-xs text-fg-muted">Açılır Kanat Açılımı</label>
              {presetSashes.names.map((name, idx) => (
                <div key={name} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 text-[11px] text-fg-muted truncate">{name}</span>
                  <div className="flex-1 grid grid-cols-3 gap-1" role="radiogroup" aria-label={`${name} açılımı`}>
                    {SASH_TYPE_OPTIONS.map((opt) => {
                      const active = (sashTypes[idx] ?? presetSashes.defaults[idx]) === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() =>
                            setSashTypes((prev) => {
                              const nextTypes = presetSashes.defaults.map((d, i) => prev[i] ?? d);
                              nextTypes[idx] = opt.value;
                              return nextTypes;
                            })
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                            active
                              ? 'bg-accent/13 border-accent text-accent'
                              : 'bg-inset border-line-strong text-fg-muted hover:text-fg'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {(openingType === 'single_casement' || openingType === 'tilt_turn') && (
            <div>
              <label className={labelCls}>Menteşe Yönü</label>
              <div className="flex gap-2">
                {(['left', 'right'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setHingeSide(side)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      hingeSide === side
                        ? 'bg-accent/13 border-accent text-accent'
                        : 'bg-inset border-line-strong text-fg-muted'
                    }`}
                  >
                    {side === 'left' ? 'Sol Menteşe' : 'Sağ Menteşe'}
                  </button>
                ))}
              </div>
            </div>
          )}

            </>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className={btn.ghost}
            >
              İptal
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitWindow(true)}
              title="Ekler ve formu açık tutar; aynı pozu bir sonraki kata yerleştirmeye hazır olur"
              className={btn.secondary}
            >
              <Copy className="w-3.5 h-3.5" />
              Ekle, Sonraki Konum
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={btn.primary}
            >
              <Plus className="w-3.5 h-3.5" />
              {submitting ? 'Hesaplanıyor...' : addedCount > 0 ? 'Ekle ve Kapat' : 'Ekle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
