import React, { useMemo, useState } from 'react';
import {
  Plus,
  DoorOpen,
  LayoutGrid,
  Wrench,
  Trash2,
  Minus,
  Check,
  X,
  PenTool,
  Package,
} from 'lucide-react';
import type {
  AccessoryCatalogItem,
  AccessoryItem,
  AccessoryUnit,
  DoorSubtype,
  Facade,
  NewWindowPayload,
  PVCProfile,
  ProjectAccessory,
  ProjectSummary,
  ThresholdType,
  UpsertProjectAccessoryPayload,
  WindowWithCalc,
} from '../types';
import {
  DEFAULT_COLOR_CODE,
  FACADES,
  parseAccessories,
  profileColor,
  thresholdTypeLabel,
  unitTypeLabel,
} from '../types';
import { createStarterLayout } from '../utils/layoutEngine';
import { ColorSwatches } from './ProfileFields';
import { fmtM2 } from '../utils/format';
import { btn, card, fieldSm } from '../ui';

type FilterTab = 'all' | 'window' | 'door' | 'accessory';

interface ProjectListPanelProps {
  summary: ProjectSummary;
  profiles: PVCProfile[];
  accessoryCatalog: AccessoryCatalogItem[];
  selectedWindowId: number | null;
  onSelectWindow: (w: WindowWithCalc) => void;
  onOpenPozStudio: (preset?: 'window' | 'wc_door' | 'bathroom_door' | 'balcony_door') => void;
  onQuickAddWindowOrDoor: (payload: NewWindowPayload) => Promise<void>;
  onUpdateWindow: (windowId: number, payload: NewWindowPayload) => Promise<void>;
  onDeleteWindow: (windowId: number) => Promise<void>;
  onAddProjectAccessory: (payload: UpsertProjectAccessoryPayload) => Promise<void>;
  onDeleteProjectAccessory: (accId: number) => Promise<void>;
}

const fmtTL = (v: number) =>
  new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

function nextCode(windows: WindowWithCalc[], prefix: 'P' | 'K'): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  const maxNo = windows.reduce((max, w) => {
    const m = re.exec(w.label.trim());
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
  return `${prefix}-${String(maxNo + 1).padStart(2, '0')}`;
}

function defaultDoorAccessories(
  subtype: DoorSubtype,
  widthMM: number,
  threshold: ThresholdType,
  catalog: AccessoryCatalogItem[]
): AccessoryItem[] {
  const find = (code: string) => catalog.find((c) => c.code === code);
  const list: AccessoryItem[] = [];
  if (subtype === 'wc' || subtype === 'bathroom') {
    const lock = find('wc_kilit_kol');
    if (lock) {
      list.push({
        code: lock.code,
        name: lock.name,
        category: lock.category,
        unit: lock.unit,
        quantity: 1,
        unit_price: lock.default_price,
      });
    }
    const vent = find('havalandirma_menfez');
    if (vent) {
      list.push({
        code: vent.code,
        name: vent.name,
        category: vent.category,
        unit: vent.unit,
        quantity: 1,
        unit_price: vent.default_price,
      });
    }
  } else if (subtype === 'exterior') {
    const lock = find('barelli_kilit_kol');
    if (lock) {
      list.push({
        code: lock.code,
        name: lock.name,
        category: lock.category,
        unit: lock.unit,
        quantity: 1,
        unit_price: lock.default_price,
      });
    }
  }
  if (threshold === 'aluminum') {
    const esik = find('aluminyum_esik');
    if (esik) {
      list.push({
        code: esik.code,
        name: esik.name,
        category: esik.category,
        unit: esik.unit,
        quantity: Math.round((widthMM / 1000) * 100) / 100,
        unit_price: esik.default_price,
      });
    }
  }
  return list;
}

export const ProjectListPanel: React.FC<ProjectListPanelProps> = ({
  summary,
  profiles,
  accessoryCatalog,
  selectedWindowId,
  onSelectWindow,
  onOpenPozStudio,
  onQuickAddWindowOrDoor,
  onUpdateWindow,
  onDeleteWindow,
  onAddProjectAccessory,
  onDeleteProjectAccessory,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [busyId, setBusyId] = useState<number | null>(null);

  // Quick Door Modal state
  const [quickDoorType, setQuickDoorType] = useState<DoorSubtype | null>(null);
  const [doorLabel, setDoorLabel] = useState('');
  const [doorWidth, setDoorWidth] = useState(800);
  const [doorHeight, setDoorHeight] = useState(2050);
  const [doorFloor, setDoorFloor] = useState(0);
  const [doorFacade, setDoorFacade] = useState<Facade>('İç Mekan');
  const [doorQty, setDoorQty] = useState(1);
  const [doorThreshold, setDoorThreshold] = useState<ThresholdType>('aluminum');
  const projectProfileId = summary.project.default_profile_id ?? profiles[0]?.id ?? 1;
  const projectProfile = profiles.find((p) => p.id === projectProfileId) ?? profiles[0];
  const [doorColor, setDoorColor] = useState<string>(
    summary.project.default_color || DEFAULT_COLOR_CODE
  );
  const [doorAccessories, setDoorAccessories] = useState<AccessoryItem[]>([]);
  const [doorSaving, setDoorSaving] = useState(false);
  const [doorError, setDoorError] = useState<string | null>(null);

  // Quick Project Accessory state
  const [showAccForm, setShowAccForm] = useState(false);
  const [accCode, setAccCode] = useState<string>(accessoryCatalog[0]?.code ?? 'custom');
  const [accName, setAccName] = useState<string>(accessoryCatalog[0]?.name ?? '');
  const [accCategory, setAccCategory] = useState<string>(accessoryCatalog[0]?.category ?? 'diger');
  const [accUnit, setAccUnit] = useState<AccessoryUnit>(accessoryCatalog[0]?.unit ?? 'adet');
  const [accQty, setAccQty] = useState<number>(1);
  const [accPrice, setAccPrice] = useState<number>(accessoryCatalog[0]?.default_price ?? 0);
  const [accNotes, setAccNotes] = useState<string>('');
  const [accSaving, setAccSaving] = useState(false);
  const [accError, setAccError] = useState<string | null>(null);

  // Inline window accessory picker state
  const [accModalWindow, setAccModalWindow] = useState<WindowWithCalc | null>(null);
  const [winAccDraft, setWinAccDraft] = useState<AccessoryItem[]>([]);
  const [winAccSaving, setWinAccSaving] = useState(false);

  const windowsOnly = useMemo(
    () => summary.windows.filter((w) => w.unit_type !== 'door'),
    [summary.windows]
  );
  const doorsOnly = useMemo(
    () => summary.windows.filter((w) => w.unit_type === 'door'),
    [summary.windows]
  );
  const projectAccessories: ProjectAccessory[] = summary.project_accessories ?? [];

  const filteredUnits = useMemo(() => {
    if (filter === 'window') return windowsOnly;
    if (filter === 'door') return doorsOnly;
    if (filter === 'accessory') return [];
    return summary.windows;
  }, [filter, summary.windows, windowsOnly, doorsOnly]);

  const applyDoorSubtype = (subtype: DoorSubtype, keepLabel = false) => {
    const starterId =
      subtype === 'wc'
        ? 'wc_door'
        : subtype === 'bathroom'
        ? 'bathroom_door'
        : 'balcony_door';
    const starter = createStarterLayout(starterId);
    const width = subtype === 'exterior' ? 950 : starter.width;
    const height = subtype === 'exterior' ? 2150 : starter.height;
    const th: ThresholdType =
      subtype === 'balcony' ? 'frame' : 'aluminum';
    setQuickDoorType(subtype);
    if (!keepLabel) {
      setDoorLabel(nextCode(summary.windows, 'K'));
    }
    setDoorWidth(width);
    setDoorHeight(height);
    setDoorFloor(0);
    setDoorFacade(subtype === 'wc' || subtype === 'bathroom' ? 'İç Mekan' : 'Güney');
    setDoorQty(1);
    setDoorThreshold(th);
    setDoorColor(summary.project.default_color || DEFAULT_COLOR_CODE);
    setDoorAccessories(defaultDoorAccessories(subtype, width, th, accessoryCatalog));
    setDoorError(null);
  };

  const openQuickDoor = (subtype: DoorSubtype = 'wc') => {
    applyDoorSubtype(subtype, false);
  };

  const handleSaveQuickDoor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickDoorType) return;
    setDoorSaving(true);
    setDoorError(null);
    try {
      const starterId =
        quickDoorType === 'wc'
          ? 'wc_door'
          : quickDoorType === 'bathroom'
          ? 'bathroom_door'
          : 'balcony_door';
      const starter = createStarterLayout(starterId);
      await onQuickAddWindowOrDoor({
        label: doorLabel.trim() || nextCode(summary.windows, 'K'),
        floor: doorFloor,
        facade: doorFacade,
        axis_index: 1,
        opening_width_mm: doorWidth,
        opening_height_mm: doorHeight,
        profile_id: projectProfileId,
        opening_type: 'custom_layout',
        hinge_side: 'left',
        color: doorColor,
        unit_type: 'door',
        door_subtype: quickDoorType,
        threshold_type: doorThreshold,
        layout_json: JSON.stringify(starter.layout),
        accessories_json: doorAccessories.length > 0 ? JSON.stringify(doorAccessories) : '',
        quantity: Math.max(1, doorQty),
      });
      setQuickDoorType(null);
    } catch (err) {
      setDoorError(err instanceof Error ? err.message : 'Kapı eklenemedi');
    } finally {
      setDoorSaving(false);
    }
  };

  const handleStepQty = async (w: WindowWithCalc, delta: number) => {
    const nextQty = w.quantity + delta;
    if (nextQty < 1) return;
    setBusyId(w.id);
    try {
      await onUpdateWindow(w.id, {
        label: w.label,
        floor: w.floor,
        facade: w.facade,
        axis_index: w.axis_index,
        opening_width_mm: w.opening_width_mm,
        opening_height_mm: w.opening_height_mm,
        profile_id: w.profile_id,
        opening_type: w.opening_type,
        column_count: w.column_count,
        lower_transom_mm: w.lower_transom_mm,
        bay_config: w.bay_config,
        hinge_side: w.hinge_side,
        color: w.color || DEFAULT_COLOR_CODE,
        unit_type: w.unit_type || 'window',
        door_subtype: w.door_subtype || '',
        threshold_type: w.threshold_type || 'frame',
        sash_types: w.sash_types,
        layout_json: w.layout_json,
        accessories_json: w.accessories_json,
        poz_template_id: w.poz_template_id,
        quantity: nextQty,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSelectCatalogAcc = (code: string) => {
    setAccCode(code);
    if (code === 'custom') {
      setAccName('');
      setAccCategory('diger');
      setAccUnit('adet');
      setAccPrice(0);
      return;
    }
    const item = accessoryCatalog.find((c) => c.code === code);
    if (item) {
      setAccName(item.name);
      setAccCategory(item.category);
      setAccUnit(item.unit);
      setAccPrice(item.default_price);
    }
  };

  const handleSaveProjectAcc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    setAccSaving(true);
    setAccError(null);
    try {
      await onAddProjectAccessory({
        code: accCode,
        name: accName.trim(),
        category: accCategory,
        unit: accUnit,
        quantity: Math.max(0.01, accQty),
        unit_price: Math.max(0, accPrice),
        notes: accNotes.trim(),
      });
      setShowAccForm(false);
      setAccQty(1);
      setAccNotes('');
    } catch (err) {
      setAccError(err instanceof Error ? err.message : 'Aksesuar eklenemedi');
    } finally {
      setAccSaving(false);
    }
  };

  const openWindowAccModal = (w: WindowWithCalc) => {
    setAccModalWindow(w);
    setWinAccDraft(parseAccessories(w.accessories_json));
  };

  const toggleCatalogItemOnDraft = (
    catItem: AccessoryCatalogItem,
    wMM: number,
    hMM: number,
    list: AccessoryItem[],
    setter: React.Dispatch<React.SetStateAction<AccessoryItem[]>>
  ) => {
    const exists = list.some((x) => x.code === catItem.code);
    if (exists) {
      setter(list.filter((x) => x.code !== catItem.code));
    } else {
      let qty = 1;
      if (catItem.auto_measure === 'width_mtul') {
        qty = Math.round((wMM / 1000) * 100) / 100;
      } else if (catItem.auto_measure === 'area_m2') {
        qty = Math.round(((wMM * hMM) / 1_000_000) * 100) / 100;
      }
      setter([
        ...list,
        {
          code: catItem.code,
          name: catItem.name,
          category: catItem.category,
          unit: catItem.unit,
          quantity: Math.max(0.1, qty),
          unit_price: catItem.default_price,
        },
      ]);
    }
  };

  const handleSaveWindowAcc = async () => {
    if (!accModalWindow) return;
    setWinAccSaving(true);
    try {
      const w = accModalWindow;
      await onUpdateWindow(w.id, {
        label: w.label,
        floor: w.floor,
        facade: w.facade,
        axis_index: w.axis_index,
        opening_width_mm: w.opening_width_mm,
        opening_height_mm: w.opening_height_mm,
        profile_id: w.profile_id,
        opening_type: w.opening_type,
        column_count: w.column_count,
        lower_transom_mm: w.lower_transom_mm,
        bay_config: w.bay_config,
        hinge_side: w.hinge_side,
        color: w.color || DEFAULT_COLOR_CODE,
        unit_type: w.unit_type || 'window',
        door_subtype: w.door_subtype || '',
        threshold_type: w.threshold_type || 'frame',
        sash_types: w.sash_types,
        layout_json: w.layout_json,
        accessories_json: winAccDraft.length > 0 ? JSON.stringify(winAccDraft) : '',
        poz_template_id: w.poz_template_id,
        quantity: w.quantity,
      });
      setAccModalWindow(null);
    } finally {
      setWinAccSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick Add Action Bar */}
      <div className={`${card} p-3 sm:p-3.5 space-y-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenPozStudio('window')}
            className={btn.secondary}
          >
            <PenTool className="w-3.5 h-3.5" /> Pencere Çiz
          </button>
          <button
            type="button"
            onClick={() => openQuickDoor('wc')}
            className={btn.secondary}
          >
            <DoorOpen className="w-3.5 h-3.5" /> + PVC Kapı Ekle
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAccForm((v) => !v);
              setAccError(null);
              if (!accName && accessoryCatalog[0]) {
                handleSelectCatalogAcc(accessoryCatalog[0].code);
              }
            }}
            className={btn.secondary}
          >
            <Wrench className="w-3.5 h-3.5" /> + Aksesuar Ekle
          </button>
        </div>

        {/* Inline Quick Project Accessory Form */}
        {showAccForm && (
          <form
            onSubmit={handleSaveProjectAcc}
            className="pt-3 border-t border-line grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-inset/40 p-3 rounded-xl"
          >
            {accError && (
              <div className="sm:col-span-12 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {accError}
              </div>
            )}
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Aksesuar Kataloğu
              </label>
              <select
                value={accCode}
                onChange={(e) => handleSelectCatalogAcc(e.target.value)}
                className={fieldSm}
              >
                {accessoryCatalog.map((c) => (
                  <option key={c.code} value={c.code}>
                    [{c.category_label}] {c.name} ({fmtTL(c.default_price)} ₺/{c.unit})
                  </option>
                ))}
                <option value="custom">Özel Aksesuar / Kalem Gir...</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Kalem Adı
              </label>
              <input
                type="text"
                required
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="Örn: Plise Sineklik"
                className={fieldSm}
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Miktar
              </label>
              <input
                type="number"
                min={0.1}
                step="0.1"
                value={accQty}
                onChange={(e) => setAccQty(Number(e.target.value))}
                className={`${fieldSm} tabular-nums`}
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Birim
              </label>
              <select
                value={accUnit}
                onChange={(e) => setAccUnit(e.target.value as AccessoryUnit)}
                className={fieldSm}
              >
                <option value="adet">adet</option>
                <option value="mtul">mtül</option>
                <option value="m2">m²</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Birim Fiyat (₺)
              </label>
              <input
                type="number"
                min={0}
                step="10"
                value={accPrice}
                onChange={(e) => setAccPrice(Number(e.target.value))}
                className={`${fieldSm} tabular-nums`}
              />
            </div>
            <div className="sm:col-span-1 flex items-center gap-1">
              <button
                type="submit"
                disabled={accSaving}
                className={`${btn.primary} w-full h-9 px-2.5`}
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowAccForm(false)}
                className={`${btn.ghost} h-9 px-2`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 bg-surface border border-line p-1 rounded-xl">
          {(
            [
              { id: 'all', label: `Tümü (${summary.windows.length + projectAccessories.length})` },
              { id: 'window', label: `Pencereler (${windowsOnly.length})` },
              { id: 'door', label: `PVC Kapılar (${doorsOnly.length})` },
              { id: 'accessory', label: `Aksesuarlar (${projectAccessories.length})` },
            ] as { id: FilterTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 h-8 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                filter === t.id
                  ? 'bg-primary text-primary-fg shadow-xs'
                  : 'text-fg-muted hover:text-fg hover:bg-hover'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-fg-muted font-mono">
          Toplam: <b className="text-fg">{summary.total_window_units}</b> doğrama ·{' '}
          <b className="text-fg">{fmtM2(summary.total_glass_area_m2)}</b> m² cam
          {(summary.total_panel_area_m2 ?? 0) > 0 && (
            <>
              {' '}· <b className="text-fg">{fmtM2(summary.total_panel_area_m2 ?? 0)}</b> m² panel
            </>
          )}
        </div>
      </div>

      {/* Main Windows & Doors List */}
      {filter !== 'accessory' && (
        <div className={`${card} overflow-hidden`}>
          <div className="px-4 py-3 border-b border-line flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-accent" />
              <h3 className="text-sm font-bold text-fg">
                {filter === 'door'
                  ? 'PVC Kapı Listesi'
                  : filter === 'window'
                  ? 'Pencere Listesi'
                  : 'Pencere & PVC Kapı Listesi'}
              </h3>
            </div>
            <span className="text-xs text-fg-muted">{filteredUnits.length} kalem</span>
          </div>

          {filteredUnits.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-fg">Henüz doğrama eklenmedi</p>
              <p className="text-xs text-fg-muted">
                Yukarıdaki butonlardan pencere çizebilir veya tek tıkla WC, Banyo, Balkon kapısı ekleyebilirsiniz.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {filteredUnits.map((w) => {
                const isDoor = w.unit_type === 'door';
                const col = profileColor(w.color);
                const accs = parseAccessories(w.accessories_json);
                const selected = selectedWindowId === w.id;
                const badgeClass = !isDoor
                  ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20'
                  : w.door_subtype === 'wc'
                  ? 'bg-purple-500/12 text-purple-700 dark:text-purple-300 border-purple-500/25'
                  : w.door_subtype === 'bathroom'
                  ? 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25'
                  : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25';

                return (
                  <div
                    key={w.id}
                    onClick={() => onSelectWindow(w)}
                    className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors ${
                      selected ? 'bg-accent-soft/60' : 'hover:bg-hover/60'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-inset border border-line text-fg">
                          {w.label}
                        </span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badgeClass}`}>
                          {unitTypeLabel(w.unit_type, w.door_subtype)}
                        </span>
                        <span className="font-mono text-xs font-semibold text-fg">
                          {w.opening_width_mm} × {w.opening_height_mm} mm
                        </span>
                        {isDoor && w.threshold_type && (
                          <span className="text-[11px] text-fg-muted">
                            · {thresholdTypeLabel(w.threshold_type)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20 inline-block"
                            style={{ backgroundColor: col.hex }}
                          />
                          {w.profile ? `${w.profile.brand} ${w.profile.model}` : ''} ({col.label})
                        </span>
                        <span>
                          {w.facade} · {w.floor === 0 ? 'Zemin' : `${w.floor}. Kat`}
                        </span>
                        <span className="font-mono">
                          {w.calculation.total_profile_mtul.toFixed(2)} mtül
                          {w.calculation.total_glass_m2 > 0 && ` · ${fmtM2(w.calculation.total_glass_m2)} m² cam`}
                          {(w.calculation.total_panel_m2 ?? 0) > 0 &&
                            ` · ${fmtM2(w.calculation.total_panel_m2 ?? 0)} m² panel`}
                        </span>
                      </div>

                      {/* Attached accessories */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {accs.map((a, idx) => (
                          <span
                            key={`${a.code}-${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-inset border border-line text-[11px] text-fg-muted"
                          >
                            <Wrench className="w-2.5 h-2.5 text-accent" />
                            {a.name} ({a.quantity} {a.unit})
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openWindowAccModal(w);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-line-strong text-[11px] font-medium text-accent hover:bg-accent-soft cursor-pointer"
                        >
                          <Plus className="w-2.5 h-2.5" /> Aksesuar
                        </button>
                      </div>
                    </div>

                    {/* Right Controls: Quantity Stepper + Delete */}
                    <div
                      className="flex items-center gap-2 shrink-0 self-end sm:self-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center border border-line rounded-lg bg-surface">
                        <button
                          type="button"
                          disabled={busyId === w.id || w.quantity <= 1}
                          onClick={() => void handleStepQty(w, -1)}
                          className="w-7 h-7 inline-flex items-center justify-center text-fg-muted hover:text-fg disabled:opacity-35 cursor-pointer"
                          title="Adet Azalt"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-mono text-xs font-bold text-fg tabular-nums">
                          {w.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={busyId === w.id}
                          onClick={() => void handleStepQty(w, 1)}
                          className="w-7 h-7 inline-flex items-center justify-center text-fg-muted hover:text-fg disabled:opacity-35 cursor-pointer"
                          title="Adet Artır"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteWindow(w.id)}
                        className={`${btn.icon} text-red-600 dark:text-red-400 hover:bg-red-500/10`}
                        title="Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Standalone Project Accessories Section */}
      {(filter === 'all' || filter === 'accessory') && (
        <div className={`${card} overflow-hidden`}>
          <div className="px-4 py-3 border-b border-line flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-accent" />
              <h3 className="text-sm font-bold text-fg">Genel Aksesuar &amp; Ek Kalemler</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAccForm(true);
                if (!accName && accessoryCatalog[0]) {
                  handleSelectCatalogAcc(accessoryCatalog[0].code);
                }
              }}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer"
            >
              + Yeni Kalem
            </button>
          </div>

          {projectAccessories.length === 0 ? (
            <div className="p-6 text-center text-xs text-fg-muted">
              Genel aksesuar veya ek kalem eklenmedi. Sineklik, denizlik, panjur, montaj sarf veya kapı donanımı ekleyebilirsiniz.
            </div>
          ) : (
            <div className="divide-y divide-line">
              {projectAccessories.map((pa) => (
                <div
                  key={pa.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-fg truncate">{pa.name}</div>
                    {pa.notes && <div className="text-[11px] text-fg-muted">{pa.notes}</div>}
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="font-mono text-fg-muted tabular-nums">
                      {pa.quantity} {pa.unit} × {fmtTL(pa.unit_price)} ₺
                    </span>
                    <span className="font-mono font-bold text-fg tabular-nums w-24 text-right">
                      {fmtTL(pa.quantity * pa.unit_price)} ₺
                    </span>
                    <button
                      type="button"
                      onClick={() => void onDeleteProjectAccessory(pa.id)}
                      className={`${btn.icon} text-red-600 dark:text-red-400 hover:bg-red-500/10`}
                      title="Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quick Door Add Modal */}
      {quickDoorType && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveQuickDoor}
            className={`${card} w-full max-w-xl max-h-[90dvh] overflow-y-auto p-5 space-y-4`}
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="text-base font-bold text-fg">PVC Kapı Ekle</h3>
                <p className="text-xs text-fg-muted">
                  Kapı türünü seçin; standart ölçü ve aksesuarlar otomatik dolar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickDoorType(null)}
                className={btn.icon}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {doorError && (
              <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {doorError}
              </div>
            )}

            {/* Door Subtype Picker inside Modal */}
            <div>
              <label className="block text-[11px] font-semibold text-fg-subtle mb-1.5">
                Kapı Türü
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'wc', label: 'Tuvalet (WC)', sub: '80×205 Lambri' },
                    { id: 'bathroom', label: 'Banyo', sub: 'Buzlu + Panel' },
                    { id: 'balcony', label: 'Balkon', sub: '90×215 Camlı' },
                    { id: 'exterior', label: 'Dış Kapı', sub: '95×215 Barelli' },
                  ] as { id: DoorSubtype; label: string; sub: string }[]
                ).map((d) => {
                  const active = quickDoorType === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => applyDoorSubtype(d.id, true)}
                      className={`px-3 py-2 rounded-xl border text-left cursor-pointer transition-all ${
                        active
                          ? 'bg-accent-soft border-accent text-accent'
                          : 'bg-inset/40 border-line text-fg-muted hover:text-fg hover:bg-hover'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{d.label}</div>
                      <div className="text-[10px] opacity-80 mt-0.5">{d.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-fg-subtle mb-1">Poz Kodu</label>
                <input
                  type="text"
                  required
                  value={doorLabel}
                  onChange={(e) => setDoorLabel(e.target.value)}
                  className={fieldSm}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-fg-subtle mb-1">En (mm)</label>
                <input
                  type="number"
                  min={500}
                  max={2400}
                  value={doorWidth}
                  onChange={(e) => setDoorWidth(Number(e.target.value))}
                  className={`${fieldSm} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-fg-subtle mb-1">Boy (mm)</label>
                <input
                  type="number"
                  min={1600}
                  max={2800}
                  value={doorHeight}
                  onChange={(e) => setDoorHeight(Number(e.target.value))}
                  className={`${fieldSm} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-fg-subtle mb-1">Eşik Tipi</label>
                <select
                  value={doorThreshold}
                  onChange={(e) => setDoorThreshold(e.target.value as ThresholdType)}
                  className={fieldSm}
                >
                  <option value="aluminum">Alüminyum Alçak Eşik</option>
                  <option value="frame">4 Taraf PVC Kasa</option>
                  <option value="none">Eşiksiz</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-fg-subtle mb-1">Konum / Cephe</label>
                <select
                  value={doorFacade}
                  onChange={(e) => setDoorFacade(e.target.value as Facade)}
                  className={fieldSm}
                >
                  {FACADES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-fg-subtle mb-1">Kat &amp; Adet</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={doorFloor}
                    onChange={(e) => setDoorFloor(Number(e.target.value))}
                    className={fieldSm}
                  >
                    {Array.from({ length: Math.max(1, summary.project.floor_count) }, (_, i) => (
                      <option key={i} value={i}>
                        {i === 0 ? 'Zemin' : `${i}. Kat`}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={doorQty}
                    onChange={(e) => setDoorQty(Number(e.target.value))}
                    className={`${fieldSm} tabular-nums`}
                    title="Adet"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {projectProfile && (
                <div className="text-xs text-fg-muted">
                  Profil Serisi:{' '}
                  <span className="font-semibold text-fg">
                    {projectProfile.brand} {projectProfile.model}
                  </span>
                </div>
              )}
              <ColorSwatches value={doorColor} onChange={setDoorColor} />
            </div>

            {/* Door Accessories Selector */}
            <div className="space-y-2 pt-2 border-t border-line">
              <div className="text-xs font-semibold text-fg">Kapı Aksesuarları</div>
              <div className="flex flex-wrap gap-1.5">
                {accessoryCatalog
                  .filter((c) => c.recommended_for !== 'window')
                  .map((c) => {
                    const active = doorAccessories.some((a) => a.code === c.code);
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() =>
                          toggleCatalogItemOnDraft(
                            c,
                            doorWidth,
                            doorHeight,
                            doorAccessories,
                            setDoorAccessories
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition-all ${
                          active
                            ? 'bg-accent-soft border-accent text-accent'
                            : 'bg-inset/50 border-line text-fg-muted hover:text-fg'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {c.name} ({fmtTL(c.default_price)} ₺)
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setQuickDoorType(null)}
                className={btn.secondary}
              >
                Vazgeç
              </button>
              <button type="submit" disabled={doorSaving} className={btn.primary}>
                <Check className="w-4 h-4" /> Listeye Ekle
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Window / Door Accessory Picker Modal */}
      {accModalWindow && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className={`${card} w-full max-w-lg max-h-[85dvh] overflow-y-auto p-5 space-y-4`}>
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="text-sm font-bold text-fg">
                  {accModalWindow.label} — Bağlı Aksesuarlar
                </h3>
                <p className="text-[11px] text-fg-muted">
                  Seçilen aksesuarlar bu pozun adediyle ({accModalWindow.quantity} adet) otomatik çarpılır.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAccModalWindow(null)}
                className={btn.icon}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {accessoryCatalog.map((c) => {
                const active = winAccDraft.some((a) => a.code === c.code);
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() =>
                      toggleCatalogItemOnDraft(
                        c,
                        accModalWindow.opening_width_mm,
                        accModalWindow.opening_height_mm,
                        winAccDraft,
                        setWinAccDraft
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition-all ${
                      active
                        ? 'bg-accent-soft border-accent text-accent'
                        : 'bg-inset/50 border-line text-fg-muted hover:text-fg'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {c.name}
                  </button>
                );
              })}
            </div>

            {winAccDraft.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-line">
                {winAccDraft.map((item, idx) => (
                  <div
                    key={`${item.code}-${idx}`}
                    className="grid grid-cols-12 gap-2 items-center text-xs"
                  >
                    <span className="col-span-5 font-medium text-fg truncate">{item.name}</span>
                    <input
                      type="number"
                      min={0.1}
                      step="0.1"
                      value={item.quantity}
                      onChange={(e) =>
                        setWinAccDraft((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, quantity: Number(e.target.value) || 0 } : x
                          )
                        )
                      }
                      className={`${fieldSm} col-span-2 tabular-nums`}
                    />
                    <span className="col-span-1 text-fg-muted text-[11px]">{item.unit}</span>
                    <input
                      type="number"
                      min={0}
                      step="10"
                      value={item.unit_price}
                      onChange={(e) =>
                        setWinAccDraft((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, unit_price: Number(e.target.value) || 0 } : x
                          )
                        )
                      }
                      className={`${fieldSm} col-span-3 tabular-nums`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setWinAccDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 text-red-500 hover:text-red-700 cursor-pointer flex justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setAccModalWindow(null)}
                className={btn.secondary}
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={winAccSaving}
                onClick={() => void handleSaveWindowAcc()}
                className={btn.primary}
              >
                <Check className="w-4 h-4" /> Kaydet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
