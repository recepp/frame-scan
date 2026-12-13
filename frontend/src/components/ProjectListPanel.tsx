import React, { useEffect, useMemo, useState } from 'react';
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
  CheckSquare,
} from 'lucide-react';
import type {
  AccessoryCatalogItem,
  AccessoryItem,
  AccessoryUnit,
  DoorSubtype,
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
  parseAccessories,
  profileColor,
  thresholdTypeLabel,
  unitTypeLabel,
} from '../types';
import { createStarterLayout, type StarterPresetId } from '../utils/layoutEngine';
import type { DoorStudioDraft, WindowStudioDraft } from './PozStudio';
import { ColorSwatches } from './ProfileFields';
import { CustomSelect } from './CustomSelect';
import { AccessoryCombobox } from './AccessoryCombobox';
import { fmtM2, fmtNumber } from '../utils/format';
import { btn, card, fieldSm, modal } from '../ui';

export type FilterTab = 'all' | 'window' | 'door' | 'accessory';

interface ProjectListPanelProps {
  summary: ProjectSummary;
  profiles: PVCProfile[];
  accessoryCatalog: AccessoryCatalogItem[];
  selectedWindowId: number | null;
  filter?: FilterTab;
  onFilterChange?: (filter: FilterTab) => void;
  onSelectWindow: (w: WindowWithCalc) => void;
  onOpenPozStudio: (draft?: WindowStudioDraft) => void;
  onOpenDoorStudio: (draft: DoorStudioDraft) => void;
  onQuickAddWindowOrDoor: (payload: NewWindowPayload) => Promise<void>;
  onUpdateWindow: (windowId: number, payload: NewWindowPayload) => Promise<void>;
  onDeleteWindow: (windowId: number) => Promise<void>;
  onBulkDeleteWindows?: (windowIds: number[]) => Promise<void>;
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
  filter: controlledFilter,
  onFilterChange,
  onSelectWindow,
  onOpenPozStudio,
  onOpenDoorStudio,
  onQuickAddWindowOrDoor,
  onUpdateWindow,
  onDeleteWindow,
  onBulkDeleteWindows,
  onAddProjectAccessory,
  onDeleteProjectAccessory,
}) => {
  const [internalFilter, setInternalFilter] = useState<FilterTab>('all');
  const filter = controlledFilter ?? internalFilter;
  const setFilter = (next: FilterTab) => {
    setInternalFilter(next);
    onFilterChange?.(next);
  };
  const [busyId, setBusyId] = useState<number | null>(null);

  // Quick Window Modal state
  const [quickWinPreset, setQuickWinPreset] = useState<StarterPresetId | null>(null);
  const [winLabel, setWinLabel] = useState('');
  const [winWidth, setWinWidth] = useState(1400);
  const [winHeight, setWinHeight] = useState(1500);
  const [winQty, setWinQty] = useState(1);
  const [winColor, setWinColor] = useState<string>(
    summary.project.default_color || DEFAULT_COLOR_CODE
  );
  const [winAccessories, setWinAccessories] = useState<AccessoryItem[]>([]);
  const [winSaving, setWinSaving] = useState(false);
  const [winError, setWinError] = useState<string | null>(null);

  // Quick Door Modal state
  const [quickDoorType, setQuickDoorType] = useState<DoorSubtype | null>(null);
  const [doorLabel, setDoorLabel] = useState('');
  const [doorWidth, setDoorWidth] = useState(800);
  const [doorHeight, setDoorHeight] = useState(2050);
  const [doorQty, setDoorQty] = useState(1);
  const [doorThreshold, setDoorThreshold] = useState<ThresholdType>('aluminum');
  const projectProfileId = summary.project.default_profile_id ?? profiles[0]?.id ?? 1;
  const [doorColor, setDoorColor] = useState<string>(
    summary.project.default_color || DEFAULT_COLOR_CODE
  );
  const [doorAccessories, setDoorAccessories] = useState<AccessoryItem[]>([]);
  const [doorSaving, setDoorSaving] = useState(false);
  const [doorError, setDoorError] = useState<string | null>(null);

  // Quick Project Accessory state
  const [showAccForm, setShowAccForm] = useState(false);
  const [accCode, setAccCode] = useState<string>('custom');
  const [accName, setAccName] = useState<string>('');
  const [accCategory, setAccCategory] = useState<string>('diger');
  const [accUnit, setAccUnit] = useState<AccessoryUnit>('adet');
  const [accQty, setAccQty] = useState<number>(1);
  const [accPrice, setAccPrice] = useState<number>(0);
  const [accNotes, setAccNotes] = useState<string>('');
  const [accSaving, setAccSaving] = useState(false);
  const [accError, setAccError] = useState<string | null>(null);

  // Inline window accessory picker state
  const [accModalWindow, setAccModalWindow] = useState<WindowWithCalc | null>(null);
  const [winAccDraft, setWinAccDraft] = useState<AccessoryItem[]>([]);
  const [winAccSaving, setWinAccSaving] = useState(false);

  // Multi-select bulk delete state
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<number>>(new Set());
  const [lastCheckedIndex, setLastCheckedIndex] = useState<number | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Exit bulk delete mode on Escape and prune stale IDs if windows change
  useEffect(() => {
    if (!bulkMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBulkMode(false);
        setBulkSelectedIds(new Set());
        setLastCheckedIndex(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bulkMode]);

  useEffect(() => {
    if (bulkSelectedIds.size === 0) return;
    const valid = new Set(summary.windows.map((w) => w.id));
    setBulkSelectedIds((prev) => {
      let changed = false;
      const next = new Set<number>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [summary.windows, bulkSelectedIds.size]);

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

  const applyWindowPreset = (preset: StarterPresetId, keepLabel = false) => {
    const starter = createStarterLayout(preset);
    setQuickWinPreset(preset);
    if (!keepLabel) {
      setWinLabel(nextCode(summary.windows, 'P'));
      setWinQty(1);
      setWinColor(summary.project.default_color || DEFAULT_COLOR_CODE);
      setWinAccessories([]);
    }
    setWinWidth(starter.width);
    setWinHeight(starter.height);
    setWinError(null);
  };

  const openQuickWindow = (preset: StarterPresetId = 'double') => {
    applyWindowPreset(preset, false);
  };

  const handleSaveQuickWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickWinPreset) return;
    setWinSaving(true);
    setWinError(null);
    try {
      const starter = createStarterLayout(quickWinPreset);
      await onQuickAddWindowOrDoor({
        label: winLabel.trim() || nextCode(summary.windows, 'P'),
        opening_width_mm: winWidth,
        opening_height_mm: winHeight,
        profile_id: projectProfileId,
        opening_type: 'custom_layout',
        hinge_side: 'left',
        color: winColor,
        unit_type: 'window',
        door_subtype: '',
        threshold_type: 'frame',
        layout_json: JSON.stringify(starter.layout),
        accessories_json: winAccessories.length > 0 ? JSON.stringify(winAccessories) : '',
        quantity: Math.max(1, winQty),
      });
      setQuickWinPreset(null);
    } catch (err) {
      setWinError(err instanceof Error ? err.message : 'Pencere eklenemedi');
    } finally {
      setWinSaving(false);
    }
  };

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

  const handleSelectCatalogAccItem = (item: AccessoryCatalogItem) => {
    setAccCode(item.code);
    setAccName(item.name);
    setAccCategory(item.category);
    setAccUnit(item.unit);
    setAccPrice(item.default_price);
  };

  const handleChangeAccText = (text: string) => {
    setAccName(text);
    const exact = accessoryCatalog.find(
      (c) => c.name.trim().toLocaleLowerCase('tr') === text.trim().toLocaleLowerCase('tr')
    );
    if (exact) {
      setAccCode(exact.code);
      setAccCategory(exact.category);
    } else {
      setAccCode('custom');
      setAccCategory('diger');
    }
  };

  const handleSaveProjectAcc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) {
      setAccError('Kalem adı giriniz.');
      return;
    }
    if (!Number.isFinite(accQty) || accQty <= 0) {
      setAccError('Miktar 0’dan büyük olmalıdır.');
      return;
    }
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
      setAccCode('custom');
      setAccName('');
      setAccCategory('diger');
      setAccUnit('adet');
      setAccPrice(0);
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
      <div className={`${card} p-2 sm:p-3.5 space-y-2.5 sm:space-y-3`}>
        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => openQuickWindow('double')}
            className={`${btn.secondary} max-sm:px-1.5 max-sm:text-[11px] max-sm:gap-1 whitespace-nowrap`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">+ Pencere</span>
            <span className="hidden sm:inline">+ Pencere Ekle</span>
          </button>
          <button
            type="button"
            onClick={() => openQuickDoor('wc')}
            className={`${btn.secondary} max-sm:px-1.5 max-sm:text-[11px] max-sm:gap-1 whitespace-nowrap`}
          >
            <DoorOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">+ Kapı</span>
            <span className="hidden sm:inline">+ PVC Kapı Ekle</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAccForm((v) => !v);
              setAccError(null);
            }}
            className={`${btn.secondary} max-sm:px-1.5 max-sm:text-[11px] max-sm:gap-1 whitespace-nowrap`}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">+ Aksesuar</span>
            <span className="hidden sm:inline">+ Aksesuar Ekle</span>
          </button>
        </div>

        {/* Inline Quick Project Accessory Form */}
        {showAccForm && (
          <form
            onSubmit={handleSaveProjectAcc}
            noValidate
            className="pt-3 border-t border-line grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-inset/40 p-3 rounded-xl"
          >
            {accError && (
              <div className="sm:col-span-12 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {accError}
              </div>
            )}
            <div className="sm:col-span-7">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Aksesuar Kataloğu
              </label>
              <AccessoryCombobox
                catalog={accessoryCatalog}
                value={accName}
                selectedCode={accCode}
                onChangeText={handleChangeAccText}
                onSelectCatalog={handleSelectCatalogAccItem}
                placeholder="Aksesuar seçin veya adını yazın..."
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Miktar
              </label>
              <input
                type="number"
                min={0}
                step={accUnit === 'adet' ? 1 : 'any'}
                value={accQty}
                onChange={(e) => setAccQty(Number(e.target.value))}
                className={`${fieldSm} tabular-nums`}
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Birim
              </label>
              <CustomSelect<AccessoryUnit>
                size="sm"
                value={accUnit}
                onChange={setAccUnit}
                options={[
                  { value: 'adet', label: 'adet' },
                  { value: 'mtul', label: 'mtül' },
                  { value: 'm2', label: 'm²' },
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-fg-subtle mb-1">
                Birim Fiyat (₺)
              </label>
              <input
                type="number"
                min={0}
                step="any"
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
        <div className="w-full sm:w-auto flex sm:inline-flex items-center gap-0.5 sm:gap-1 bg-surface border border-line p-1 rounded-xl">
          {(
            [
              {
                id: 'all',
                shortLabel: 'Tümü',
                count: summary.windows.length + projectAccessories.length,
                label: `Tümü (${summary.windows.length + projectAccessories.length})`,
              },
              {
                id: 'window',
                shortLabel: 'Pencere',
                count: windowsOnly.length,
                label: `Pencereler (${windowsOnly.length})`,
              },
              {
                id: 'door',
                shortLabel: 'Kapı',
                count: doorsOnly.length,
                label: `PVC Kapılar (${doorsOnly.length})`,
              },
              {
                id: 'accessory',
                shortLabel: 'Aksesuar',
                count: projectAccessories.length,
                label: `Aksesuarlar (${projectAccessories.length})`,
              },
            ] as { id: FilterTab; shortLabel: string; count: number; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`flex-auto sm:flex-none px-1.5 sm:px-3 h-8 rounded-lg text-[11px] sm:text-xs font-semibold cursor-pointer transition-all whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                filter === t.id
                  ? 'bg-primary text-primary-fg shadow-xs'
                  : 'text-fg-muted hover:text-fg hover:bg-hover'
              }`}
            >
              <span className="sm:hidden">{t.shortLabel}</span>
              <span className="sm:hidden text-[10px] opacity-75">{t.count}</span>
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="text-[11px] sm:text-xs text-fg-muted font-mono px-0.5 sm:px-0">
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
      {filter !== 'accessory' && (() => {
        const visibleIds = filteredUnits.map((w) => w.id);
        const visibleSelectedCount = visibleIds.filter((id) => bulkSelectedIds.has(id)).length;
        const allVisibleSelected =
          visibleIds.length > 0 && visibleSelectedCount === visibleIds.length;
        const showBulkBar = Boolean(onBulkDeleteWindows) && (bulkMode || bulkSelectedIds.size > 0);

        const toggleRowCheck = (id: number, idx: number, shiftKey: boolean) => {
          setBulkSelectedIds((prev) => {
            const next = new Set(prev);
            if (shiftKey && lastCheckedIndex !== null && lastCheckedIndex !== idx) {
              const start = Math.min(lastCheckedIndex, idx);
              const end = Math.max(lastCheckedIndex, idx);
              const targetChecked = !prev.has(id);
              for (let i = start; i <= end; i++) {
                const rowId = filteredUnits[i]?.id;
                if (rowId !== undefined) {
                  if (targetChecked) next.add(rowId);
                  else next.delete(rowId);
                }
              }
            } else {
              if (next.has(id)) next.delete(id);
              else next.add(id);
            }
            return next;
          });
          setLastCheckedIndex(idx);
        };

        const toggleSelectAllVisible = () => {
          setBulkSelectedIds((prev) => {
            const next = new Set(prev);
            if (allVisibleSelected) {
              for (const id of visibleIds) next.delete(id);
            } else {
              for (const id of visibleIds) next.add(id);
            }
            return next;
          });
        };

        const handleBulkDeleteClick = async () => {
          if (!onBulkDeleteWindows || bulkSelectedIds.size === 0 || bulkDeleting) return;
          setBulkDeleting(true);
          try {
            const ids = [...bulkSelectedIds];
            await onBulkDeleteWindows(ids);
            setBulkSelectedIds(new Set());
            setBulkMode(false);
            setLastCheckedIndex(null);
          } finally {
            setBulkDeleting(false);
          }
        };

        return (
        <div className={`${card} overflow-hidden`}>
          <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <LayoutGrid className="w-4 h-4 text-accent shrink-0" />
              <h3 className="text-sm font-bold text-fg truncate">
                {filter === 'door'
                  ? 'PVC Kapı Listesi'
                  : filter === 'window'
                  ? 'Pencere Listesi'
                  : 'Pencere & PVC Kapı Listesi'}
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-fg-muted whitespace-nowrap">
                {filteredUnits.length} kalem
              </span>
              {onBulkDeleteWindows && filteredUnits.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkMode((v) => {
                      const next = !v;
                      if (!next) {
                        setBulkSelectedIds(new Set());
                        setLastCheckedIndex(null);
                      }
                      return next;
                    });
                  }}
                  className={`px-2.5 h-7 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                    bulkMode || bulkSelectedIds.size > 0
                      ? 'bg-red-600 text-white border-red-600 shadow-xs'
                      : 'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>{bulkMode ? 'Seçim Açık' : 'Toplu Sil'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Sticky Bulk Action Bar */}
          {showBulkBar && (
            <div className="sticky top-0 z-10 px-4 py-2.5 border-b border-red-500/25 bg-red-500/10 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-medium">
                <span>
                  <b>{bulkSelectedIds.size}</b> kalem seçildi
                </span>
                <span className="hidden sm:inline text-[11px] opacity-80">
                  · Aralık seçmek için <kbd className="px-1 py-0.5 rounded bg-surface/80 border border-red-500/25 font-mono text-[10px]">Shift</kbd>+Tık
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  className="px-2.5 h-7 rounded-lg border border-red-500/30 bg-surface text-fg text-[11px] font-semibold hover:bg-hover cursor-pointer"
                >
                  {allVisibleSelected
                    ? 'Seçimi Kaldır'
                    : `Tümünü Seç (${filteredUnits.length})`}
                </button>
                <button
                  type="button"
                  disabled={bulkSelectedIds.size === 0 || bulkDeleting}
                  onClick={() => void handleBulkDeleteClick()}
                  className="px-3 h-7 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {bulkDeleting ? 'Siliniyor...' : `Seçilenleri Sil (${bulkSelectedIds.size})`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkMode(false);
                    setBulkSelectedIds(new Set());
                    setLastCheckedIndex(null);
                  }}
                  title="İptal"
                  className="w-7 h-7 rounded-lg border border-line bg-surface text-fg-muted hover:text-fg inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {filteredUnits.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-fg">Henüz doğrama eklenmedi</p>
              <p className="text-xs text-fg-muted">
                Yukarıdaki butonlardan pencere çizebilir veya tek tıkla WC, Banyo, Balkon kapısı ekleyebilirsiniz.
              </p>
            </div>
          ) : (
            <div>
              {/* Column Headers (Desktop) */}
              <div
                className={`hidden md:grid items-center gap-3 px-4 py-2 bg-inset/60 border-b border-line text-[10px] font-semibold uppercase tracking-wider text-fg-muted ${
                  bulkMode
                    ? 'md:grid-cols-[24px_minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.05fr)_116px_124px]'
                    : 'md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.05fr)_116px_124px]'
                }`}
              >
                {bulkMode && (
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    aria-label="Tümünü seç"
                    title="Tümünü seç"
                    className="w-4 h-4 rounded border-line-strong text-red-600 focus:ring-red-500 cursor-pointer accent-red-600"
                  />
                )}
                <span>Poz & Tip</span>
                <span>Ölçü & Renk</span>
                <span>Metraj</span>
                <span>Aksesuar</span>
                <span className="text-right">Adet</span>
              </div>

              <div className="divide-y divide-line">
                {filteredUnits.map((w, idx) => {
                  const isDoor = w.unit_type === 'door';
                  const col = profileColor(w.color);
                  const accs = parseAccessories(w.accessories_json);
                  const selected = selectedWindowId === w.id;
                  const isChecked = bulkSelectedIds.has(w.id);
                  const dotClass = !isDoor
                    ? 'bg-blue-500'
                    : w.door_subtype === 'wc'
                    ? 'bg-purple-500'
                    : w.door_subtype === 'bathroom'
                    ? 'bg-cyan-500'
                    : 'bg-amber-500';
                  const accTooltip = accs
                    .map((a) => `${a.name} (${a.quantity} ${a.unit})`)
                    .join('\n');

                  const accessoryButton = (
                    <button
                      type="button"
                      title={accTooltip || 'Aksesuar ekle veya düzenle'}
                      onClick={() => openWindowAccModal(w)}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                        accs.length > 0
                          ? 'bg-inset border border-line text-fg hover:border-accent/40 hover:bg-accent-soft hover:text-accent'
                          : 'border border-dashed border-line-strong text-fg-muted hover:text-accent hover:border-accent/40 hover:bg-accent-soft'
                      }`}
                    >
                      {accs.length > 0 ? (
                        <>
                          <Wrench className="w-3 h-3 text-accent shrink-0" />
                          <span>{accs.length} aksesuar</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3 shrink-0" />
                          <span>Aksesuar</span>
                        </>
                      )}
                    </button>
                  );

                  const qtyStepper = (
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
                      <span className="w-7 text-center font-mono text-xs font-bold text-fg tabular-nums">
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
                  );

                  const deleteButton = (
                    <button
                      type="button"
                      onClick={() => void onDeleteWindow(w.id)}
                      className={`${btn.icon} text-red-600 dark:text-red-400 hover:bg-red-500/10 shrink-0`}
                      title="Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  );

                  return (
                    <div
                      key={w.id}
                      onClick={(e) => {
                        if (bulkMode) {
                          toggleRowCheck(w.id, idx, e.shiftKey);
                        } else {
                          onSelectWindow(w);
                        }
                      }}
                      className={`border-l-[3px] cursor-pointer transition-colors ${
                        isChecked
                          ? 'border-l-red-600 bg-red-500/8'
                          : selected
                          ? 'border-l-accent bg-accent-soft/45'
                          : 'border-l-transparent hover:bg-hover/60'
                      }`}
                    >
                      {/* Mobile Card Layout */}
                      <div className="md:hidden px-3.5 py-3 space-y-2.5">
                        {/* Row 1: Poz + Type + Delete */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-2">
                            {bulkMode && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleRowCheck(w.id, idx, e.shiftKey);
                                }}
                                onChange={() => {}}
                                aria-label={`${w.label} seç`}
                                className="w-4 h-4 rounded border-line-strong text-red-600 shrink-0 cursor-pointer accent-red-600"
                              />
                            )}
                            <span
                              className={`font-mono text-xs font-bold px-2 py-0.5 rounded-lg border shrink-0 transition-colors ${
                                selected
                                  ? 'bg-primary text-primary-fg border-primary'
                                  : 'bg-inset border-line text-fg'
                              }`}
                            >
                              {w.label}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                                <span className="text-xs font-semibold text-fg truncate">
                                  {unitTypeLabel(w.unit_type, w.door_subtype)}
                                </span>
                              </div>
                              {isDoor && w.threshold_type && (
                                <div className="text-[11px] text-fg-muted truncate">
                                  {thresholdTypeLabel(w.threshold_type)}
                                </div>
                              )}
                            </div>
                          </div>
                          <div onClick={(e) => e.stopPropagation()}>{deleteButton}</div>
                        </div>

                        {/* Row 2: Dimensions/Color & Measurements Box */}
                        <div className="rounded-xl bg-inset/60 border border-line/70 px-3 py-2 flex items-center justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-mono text-xs font-semibold text-fg tabular-nums whitespace-nowrap">
                              {w.opening_width_mm} × {w.opening_height_mm} mm
                            </div>
                            <div className="inline-flex items-center gap-1.5 text-[11px] text-fg-muted">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: col.hex }}
                              />
                              <span className="truncate">{col.label}</span>
                            </div>
                          </div>

                          <div className="text-right font-mono tabular-nums space-y-0.5 shrink-0">
                            <div className="text-xs font-medium text-fg whitespace-nowrap">
                              {fmtNumber(w.calculation.total_profile_mtul)}{' '}
                              <span className="text-[11px] text-fg-muted font-sans font-normal">mtül</span>
                            </div>
                            <div className="text-[11px] text-fg-muted whitespace-nowrap">
                              {w.calculation.total_glass_m2 > 0 && (
                                <span>{fmtM2(w.calculation.total_glass_m2)} m² cam</span>
                              )}
                              {w.calculation.total_glass_m2 > 0 && (w.calculation.total_panel_m2 ?? 0) > 0 && ' · '}
                              {(w.calculation.total_panel_m2 ?? 0) > 0 && (
                                <span>{fmtM2(w.calculation.total_panel_m2 ?? 0)} m² panel</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Row 3: Accessories Button + Quantity Stepper */}
                        <div
                          className="flex items-center justify-between gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {accessoryButton}
                          {qtyStepper}
                        </div>
                      </div>

                      {/* Desktop Table Row Layout */}
                      <div
                        className={`hidden md:grid items-center gap-3 px-4 py-3 ${
                          bulkMode
                            ? 'md:grid-cols-[24px_minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.05fr)_116px_124px]'
                            : 'md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.05fr)_116px_124px]'
                        }`}
                      >
                        {/* 0. Checkbox (only visible in bulk delete mode) */}
                        {bulkMode && (
                          <div onClick={(e) => e.stopPropagation()} className="flex items-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleRowCheck(w.id, idx, e.shiftKey);
                              }}
                              onChange={() => {}}
                              aria-label={`${w.label} seç`}
                              className="w-4 h-4 rounded border-line-strong text-red-600 cursor-pointer accent-red-600"
                            />
                          </div>
                        )}

                        {/* 1. Poz & Tip */}
                        <div className="min-w-0 flex items-center gap-2.5">
                          <span
                            className={`font-mono text-xs font-bold px-2 py-1 rounded-lg border shrink-0 transition-colors ${
                              selected
                                ? 'bg-primary text-primary-fg border-primary'
                                : 'bg-inset border-line text-fg'
                            }`}
                          >
                            {w.label}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                              <span className="text-xs font-semibold text-fg truncate">
                                {unitTypeLabel(w.unit_type, w.door_subtype)}
                              </span>
                            </div>
                            {isDoor && w.threshold_type && (
                              <div className="text-[11px] text-fg-muted truncate mt-0.5">
                                {thresholdTypeLabel(w.threshold_type)}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 2. Ölçü & Renk */}
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-fg tabular-nums whitespace-nowrap">
                            {w.opening_width_mm} × {w.opening_height_mm} mm
                          </div>
                          <div className="inline-flex items-center gap-1.5 text-[11px] text-fg-muted mt-0.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                              style={{ backgroundColor: col.hex }}
                            />
                            <span className="truncate">{col.label}</span>
                          </div>
                        </div>

                        {/* 3. Metraj */}
                        <div className="min-w-0 font-mono tabular-nums">
                          <div className="text-xs text-fg whitespace-nowrap">
                            {fmtNumber(w.calculation.total_profile_mtul)}{' '}
                            <span className="text-[11px] text-fg-muted font-sans">mtül</span>
                          </div>
                          <div className="text-[11px] text-fg-muted flex flex-wrap items-center gap-x-2 mt-0.5">
                            {w.calculation.total_glass_m2 > 0 && (
                              <span className="whitespace-nowrap">
                                {fmtM2(w.calculation.total_glass_m2)} m² cam
                              </span>
                            )}
                            {(w.calculation.total_panel_m2 ?? 0) > 0 && (
                              <span className="whitespace-nowrap">
                                {fmtM2(w.calculation.total_panel_m2 ?? 0)} m² panel
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 4. Aksesuar */}
                        <div onClick={(e) => e.stopPropagation()}>{accessoryButton}</div>

                        {/* 5. Adet & Sil */}
                        <div
                          className="flex items-center justify-end gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {qtyStepper}
                          {deleteButton}
                        </div>
                      </div>

                      {/* Selected row inline accessory summary */}
                      {selected && accs.length > 0 && (
                        <div
                          className="px-3.5 md:px-4 pb-3 pt-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="rounded-lg bg-surface/80 border border-line/70 px-3 py-2 md:bg-transparent md:border-0 md:p-0">
                            <div className="text-[10px] font-semibold text-fg-subtle uppercase tracking-wider mb-1 md:hidden">
                              Bağlı Aksesuarlar
                            </div>
                            {/* Mobile stacked list */}
                            <ul className="space-y-1 md:hidden">
                              {accs.map((a, idx) => (
                                <li
                                  key={`${a.code}-${idx}`}
                                  className="flex items-baseline justify-between gap-2 text-[11px]"
                                >
                                  <span className="text-fg truncate">{a.name}</span>
                                  <span className="font-mono text-fg-muted whitespace-nowrap shrink-0">
                                    {a.quantity} {a.unit}
                                  </span>
                                </li>
                              ))}
                            </ul>
                            {/* Desktop inline summary */}
                            <div className="hidden md:flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-fg-muted">
                              <span className="font-semibold text-fg-subtle uppercase tracking-wide text-[10px]">
                                Bağlı Aksesuarlar:
                              </span>
                              {accs.map((a, idx) => (
                                <span key={`${a.code}-${idx}`} className="inline-flex items-center gap-1">
                                  {idx > 0 && <span className="text-line-strong mr-1">·</span>}
                                  <span className="text-fg">{a.name}</span>
                                  <span className="font-mono text-fg-subtle">
                                    ({a.quantity} {a.unit})
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        );
      })()}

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
                setAccError(null);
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

      {/* Quick Window Add Modal */}
      {quickWinPreset && (
        <div
          className={modal.backdrop}
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setQuickWinPreset(null);
          }}
        >
          <form
            onSubmit={handleSaveQuickWindow}
            className={`${modal.panel} max-w-xl`}
          >
            <div className={modal.header}>
              <div className="flex items-center gap-3 min-w-0">
                <span className={modal.iconBadge}>
                  <LayoutGrid className="w-4.5 h-4.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-fg leading-tight">Pencere Ekle</h3>
                  <p className="text-xs text-fg-muted mt-0.5 truncate">
                    Pencere türünü seçin veya Tasarım Yap ile özelleştirin
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickWinPreset(null)}
                aria-label="Kapat"
                className={modal.closeBtn}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={modal.body}>
              {winError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                  {winError}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle mb-2">
                  Pencere Türü
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'double', label: '2’li Kanat', sub: '140×150 Orta kayıt' },
                      { id: 'triple', label: '3’lü Salon', sub: '210×150 S+ÇA+S' },
                      { id: 'french_double', label: 'Fransız', sub: '160×220 Alt sabitli' },
                      { id: 'empty', label: 'Tek Göz', sub: '120×140 Sabit' },
                    ] as { id: StarterPresetId; label: string; sub: string }[]
                  ).map((p) => {
                    const active = quickWinPreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyWindowPreset(p.id, true)}
                        className={`relative px-3 py-2.5 rounded-2xl border text-left cursor-pointer transition-all ${
                          active
                            ? 'bg-accent-soft/80 border-accent text-fg ring-2 ring-accent/20 shadow-xs'
                            : 'bg-inset/40 border-line text-fg-muted hover:text-fg hover:bg-hover/70 hover:border-line-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold leading-tight">{p.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                        </div>
                        <div className="text-[10px] font-mono text-fg-muted mt-1">{p.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-inset/45 border border-line/70 space-y-3.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">Poz Kodu</label>
                    <input
                      type="text"
                      required
                      value={winLabel}
                      onChange={(e) => setWinLabel(e.target.value)}
                      className={`${fieldSm} h-9 font-mono font-semibold`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">En (mm)</label>
                    <input
                      type="number"
                      min={350}
                      max={6000}
                      value={winWidth}
                      onChange={(e) => setWinWidth(Number(e.target.value))}
                      className={`${fieldSm} h-9 font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">Boy (mm)</label>
                    <input
                      type="number"
                      min={350}
                      max={4000}
                      value={winHeight}
                      onChange={(e) => setWinHeight(Number(e.target.value))}
                      className={`${fieldSm} h-9 font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">Adet</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={winQty}
                      onChange={(e) => setWinQty(Number(e.target.value))}
                      className={`${fieldSm} h-9 font-mono tabular-nums`}
                      title="Adet"
                    />
                  </div>
                </div>

                <div className="pt-2.5 border-t border-line/60">
                  <div className="text-[11px] font-medium text-fg-muted mb-2">
                    Profil Rengi: <span className="font-semibold text-fg">{profileColor(winColor).label}</span>
                  </div>
                  <ColorSwatches value={winColor} onChange={setWinColor} size="sm" />
                </div>
              </div>

              {/* Window Accessories Selector */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle">
                    Pencere Aksesuarları
                  </span>
                  {winAccessories.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold">
                      {winAccessories.length} seçili
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {accessoryCatalog
                    .filter((c) => c.recommended_for !== 'wc_bath' && c.recommended_for !== 'door')
                    .map((c) => {
                      const active = winAccessories.some((a) => a.code === c.code);
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() =>
                            toggleCatalogItemOnDraft(
                              c,
                              winWidth,
                              winHeight,
                              winAccessories,
                              setWinAccessories
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-accent-soft border-accent text-fg shadow-2xs'
                              : 'bg-surface border-line text-fg-muted hover:text-fg hover:border-line-strong hover:bg-hover/60'
                          }`}
                        >
                          <span className={active ? 'text-accent font-bold' : 'text-fg-subtle'}>
                            {active ? '✓' : '+'}
                          </span>
                          <span>{c.name}</span>
                          <span className="font-mono text-[10px] text-fg-subtle">
                            {fmtTL(c.default_price)} ₺
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className={modal.footer}>
              <button
                type="button"
                onClick={() => {
                  const draft: WindowStudioDraft = {
                    label: winLabel.trim() || nextCode(summary.windows, 'P'),
                    width: winWidth,
                    height: winHeight,
                    preset: quickWinPreset,
                    color: winColor,
                    quantity: Math.max(1, winQty),
                    accessories: winAccessories,
                  };
                  setQuickWinPreset(null);
                  onOpenPozStudio(draft);
                }}
                className={`${btn.secondary} h-9.5 px-4`}
              >
                <PenTool className="w-3.5 h-3.5" /> Tasarım Yap
              </button>
              <button type="submit" disabled={winSaving} className={`${btn.primary} h-9.5 px-5`}>
                <Check className="w-4 h-4" /> Listeye Ekle
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Door Add Modal */}
      {quickDoorType && (
        <div
          className={modal.backdrop}
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setQuickDoorType(null);
          }}
        >
          <form
            onSubmit={handleSaveQuickDoor}
            className={`${modal.panel} max-w-xl`}
          >
            <div className={modal.header}>
              <div className="flex items-center gap-3 min-w-0">
                <span className={modal.iconBadge}>
                  <DoorOpen className="w-4.5 h-4.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-fg leading-tight">PVC Kapı Ekle</h3>
                  <p className="text-xs text-fg-muted mt-0.5 truncate">
                    Kapı türünü seçin; standart ölçü ve aksesuarlar otomatik dolar
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickDoorType(null)}
                aria-label="Kapat"
                className={modal.closeBtn}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={modal.body}>
              {doorError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                  {doorError}
                </div>
              )}

              {/* Door Subtype Picker inside Modal */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle mb-2">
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
                        className={`relative px-3 py-2.5 rounded-2xl border text-left cursor-pointer transition-all ${
                          active
                            ? 'bg-accent-soft/80 border-accent text-fg ring-2 ring-accent/20 shadow-xs'
                            : 'bg-inset/40 border-line text-fg-muted hover:text-fg hover:bg-hover/70 hover:border-line-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold leading-tight">{d.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                        </div>
                        <div className="text-[10px] font-mono text-fg-muted mt-1">{d.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-inset/45 border border-line/70 space-y-3.5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">Poz Kodu</label>
                    <input
                      type="text"
                      required
                      value={doorLabel}
                      onChange={(e) => setDoorLabel(e.target.value)}
                      className={`${fieldSm} h-9 font-mono font-semibold`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">En (mm)</label>
                    <input
                      type="number"
                      min={500}
                      max={2400}
                      value={doorWidth}
                      onChange={(e) => setDoorWidth(Number(e.target.value))}
                      className={`${fieldSm} h-9 font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">Boy (mm)</label>
                    <input
                      type="number"
                      min={1600}
                      max={2800}
                      value={doorHeight}
                      onChange={(e) => setDoorHeight(Number(e.target.value))}
                      className={`${fieldSm} h-9 font-mono tabular-nums`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">Eşik Tipi</label>
                    <CustomSelect<ThresholdType>
                      size="sm"
                      value={doorThreshold}
                      onChange={(nextTh) => {
                        setDoorThreshold(nextTh);
                        setDoorAccessories((prev) => {
                          const withoutEsik = prev.filter((a) => a.code !== 'aluminyum_esik');
                          if (nextTh !== 'aluminum') return withoutEsik;
                          const esik = accessoryCatalog.find((c) => c.code === 'aluminyum_esik');
                          if (!esik) return withoutEsik;
                          return [
                            ...withoutEsik,
                            {
                              code: esik.code,
                              name: esik.name,
                              category: esik.category,
                              unit: esik.unit,
                              quantity: Math.round((doorWidth / 1000) * 100) / 100,
                              unit_price: esik.default_price,
                            },
                          ];
                        });
                      }}
                      className="h-9"
                      options={[
                        { value: 'aluminum', label: 'Alüminyum Alçak Eşik' },
                        { value: 'frame', label: '4 Taraf PVC Kasa' },
                        { value: 'none', label: 'Eşiksiz' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-fg-muted mb-1">Adet</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={doorQty}
                      onChange={(e) => setDoorQty(Number(e.target.value))}
                      className={`${fieldSm} h-9 font-mono tabular-nums`}
                      title="Adet"
                    />
                  </div>
                </div>

                <div className="pt-2.5 border-t border-line/60">
                  <div className="text-[11px] font-medium text-fg-muted mb-2">
                    Profil Rengi: <span className="font-semibold text-fg">{profileColor(doorColor).label}</span>
                  </div>
                  <ColorSwatches value={doorColor} onChange={setDoorColor} size="sm" />
                </div>
              </div>

              {/* Door Accessories Selector */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle">
                    Kapı Aksesuarları
                  </span>
                  {doorAccessories.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-accent-soft text-accent text-[10px] font-semibold">
                      {doorAccessories.length} seçili
                    </span>
                  )}
                </div>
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
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-accent-soft border-accent text-fg shadow-2xs'
                              : 'bg-surface border-line text-fg-muted hover:text-fg hover:border-line-strong hover:bg-hover/60'
                          }`}
                        >
                          <span className={active ? 'text-accent font-bold' : 'text-fg-subtle'}>
                            {active ? '✓' : '+'}
                          </span>
                          <span>{c.name}</span>
                          <span className="font-mono text-[10px] text-fg-subtle">
                            {fmtTL(c.default_price)} ₺
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className={modal.footer}>
              <button
                type="button"
                onClick={() => {
                  const draft: DoorStudioDraft = {
                    label: doorLabel.trim() || nextCode(summary.windows, 'K'),
                    width: doorWidth,
                    height: doorHeight,
                    doorSubtype: quickDoorType,
                    thresholdType: doorThreshold,
                    color: doorColor,
                    quantity: Math.max(1, doorQty),
                    accessories: doorAccessories,
                  };
                  setQuickDoorType(null);
                  onOpenDoorStudio(draft);
                }}
                className={`${btn.secondary} h-9.5 px-4`}
              >
                <PenTool className="w-3.5 h-3.5" /> Tasarım Yap
              </button>
              <button type="submit" disabled={doorSaving} className={`${btn.primary} h-9.5 px-5`}>
                <Check className="w-4 h-4" /> Listeye Ekle
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Window / Door Accessory Picker Modal */}
      {accModalWindow && (
        <div
          className={modal.backdrop}
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAccModalWindow(null);
          }}
        >
          <div className={`${modal.panel} max-w-lg`}>
            <div className={modal.header}>
              <div className="flex items-center gap-3 min-w-0">
                <span className={modal.iconBadge}>
                  <Wrench className="w-4.5 h-4.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-fg leading-tight truncate">
                    {accModalWindow.label} — Bağlı Aksesuarlar
                  </h3>
                  <p className="text-xs text-fg-muted mt-0.5 truncate">
                    Seçilenler poz adediyle ({accModalWindow.quantity} adet) otomatik çarpılır
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAccModalWindow(null)}
                aria-label="Kapat"
                className={modal.closeBtn}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={modal.body}>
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
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-accent-soft border-accent text-fg shadow-2xs'
                          : 'bg-surface border-line text-fg-muted hover:text-fg hover:border-line-strong hover:bg-hover/60'
                      }`}
                    >
                      <span className={active ? 'text-accent font-bold' : 'text-fg-subtle'}>
                        {active ? '✓' : '+'}
                      </span>
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>

              {winAccDraft.length > 0 && (
                <div className="p-3 rounded-2xl bg-inset/45 border border-line/70 space-y-2">
                  <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-subtle px-0.5">
                    <span className="col-span-5">Aksesuar</span>
                    <span className="col-span-3">Miktar</span>
                    <span className="col-span-3 text-right">Birim Fiyat</span>
                    <span className="col-span-1" />
                  </div>
                  {winAccDraft.map((item, idx) => (
                    <div
                      key={`${item.code}-${idx}`}
                      className="grid grid-cols-12 gap-2 items-center text-xs"
                    >
                      <span className="col-span-5 font-medium text-fg truncate">{item.name}</span>
                      <input
                        type="number"
                        min={0}
                        step={item.unit === 'adet' ? 1 : 'any'}
                        value={item.quantity}
                        onChange={(e) =>
                          setWinAccDraft((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, quantity: Number(e.target.value) || 0 } : x
                            )
                          )
                        }
                        className={`${fieldSm} col-span-2 font-mono tabular-nums`}
                      />
                      <span className="col-span-1 text-fg-muted text-[11px]">
                        {item.unit === 'mtul' ? 'mtül' : item.unit === 'm2' ? 'm²' : item.unit}
                      </span>
                      <span className="col-span-3 text-right font-mono tabular-nums text-fg-muted">
                        {fmtTL(item.unit_price)} ₺
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setWinAccDraft((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Kaldır"
                        className="col-span-1 w-7 h-7 rounded-lg text-fg-subtle hover:text-red-600 hover:bg-red-500/10 cursor-pointer flex items-center justify-center transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`${modal.footer} justify-end`}>
              <button
                type="button"
                onClick={() => setAccModalWindow(null)}
                className={`${btn.secondary} h-9 px-4`}
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={winAccSaving}
                onClick={() => void handleSaveWindowAcc()}
                className={`${btn.primary} h-9 px-5`}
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
