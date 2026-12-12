import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MousePointer2,
  Columns2,
  Rows2,
  SeparatorVertical,
  Undo2,
  Redo2,
  Save,
  Plus,
  Copy,
  Trash2,
  Check,
  AlertTriangle,
  FlipHorizontal2,
  Layers,
  Grid2x2,
  Sparkles,
} from 'lucide-react';
import type {
  AccessoryCatalogItem,
  AccessoryItem,
  DoorSubtype,
  Facade,
  LayoutNode,
  LeafOpeningType,
  NewWindowPayload,
  PozTemplateWithCalc,
  PVCProfile,
  ThresholdType,
  UnitType,
  UpsertPozTemplatePayload,
} from '../types';
import { DEFAULT_COLOR_CODE, FACADES, parseAccessories, profileColor } from '../types';
import {
  computeLayout,
  createStarterLayout,
  findNode,
  GLASS_TYPE_OPTIONS,
  layoutFromWindow,
  LEAF_OPENING_META,
  removeSplitNode,
  splitLeafNode,
  updateLeafNode,
  updateSplitNode,
  type ComputedMullion,
  type ComputedPane,
  type StarterPresetId,
} from '../utils/layoutEngine';
import { ColorSwatches } from './ProfileFields';
import { fmtM2 } from '../utils/format';
import { btn, card, fieldSm } from '../ui';

type ToolMode = 'select' | 'split_v' | 'split_h' | 'split_floating';

interface PozStudioProps {
  profiles: PVCProfile[];
  pozTemplates: PozTemplateWithCalc[];
  accessoryCatalog?: AccessoryCatalogItem[];
  floorCount?: number;
  defaultProfileId?: number | null;
  defaultColor?: string;
  nextLabel: string;
  /** Optional template ID to open for editing (e.g. clicked from PozPalette). */
  initialEditTemplateId?: number | null;
  initialPreset?: StarterPresetId | null;
  onClearInitialEdit?: () => void;
  onSaveTemplate: (
    payload: UpsertPozTemplatePayload,
    editingTemplateId: number | null
  ) => Promise<PozTemplateWithCalc>;
  onAddDirectToList?: (payload: NewWindowPayload) => Promise<void>;
  onDeleteTemplate: (templateId: number) => Promise<void>;
  onGoToFacade: (pozLabel?: string) => void;
}

const STARTERS: { id: StarterPresetId; label: string; desc: string }[] = [
  { id: 'empty', label: 'Boş Kasa', desc: 'Tek göz' },
  { id: 'double', label: '2’li Kanat', desc: 'Orta kayıtlı' },
  { id: 'triple', label: '3’lü Salon', desc: 'S + ÇA + S' },
  { id: 'french_double', label: 'Fransız', desc: 'Alt sabitli' },
  { id: 'door_window', label: 'Kapı + Pencere', desc: 'Asimetrik' },
  { id: 'top_vasistas', label: 'Üst Vasistas', desc: 'Yatay bölmeli' },
  { id: 'wc_door', label: 'WC Kapısı', desc: '80×205 Lambri' },
  { id: 'bathroom_door', label: 'Banyo Kapısı', desc: 'Buzlu + Panel' },
  { id: 'balcony_door', label: 'Balkon Kapısı', desc: '90×215 Eşikli' },
];

const OPENING_BUTTONS: { id: LeafOpeningType; label: string; short: string }[] = [
  { id: 'fixed', label: 'Sabit', short: 'S' },
  { id: 'single_casement', label: 'Tek Açılım', short: 'TA' },
  { id: 'tilt_turn', label: 'Çift Açılım', short: 'ÇA' },
  { id: 'vasistas', label: 'Vasistas', short: 'V' },
  { id: 'sliding', label: 'Sürme', short: 'SR' },
  { id: 'panel', label: 'Panel', short: 'P' },
];

export const PozStudio: React.FC<PozStudioProps> = ({
  profiles,
  pozTemplates,
  accessoryCatalog = [],
  floorCount = 3,
  defaultProfileId = null,
  defaultColor = DEFAULT_COLOR_CODE,
  nextLabel,
  initialEditTemplateId = null,
  initialPreset = null,
  onClearInitialEdit,
  onSaveTemplate,
  onAddDirectToList,
  onDeleteTemplate,
  onGoToFacade,
}) => {
  const defaultProfId = useMemo(() => {
    if (defaultProfileId && profiles.some((p) => p.id === defaultProfileId)) {
      return defaultProfileId;
    }
    return profiles[0]?.id ?? 1;
  }, [defaultProfileId, profiles]);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [pozLabel, setPozLabel] = useState<string>(nextLabel);
  const [openingWidth, setOpeningWidth] = useState<number>(1400);
  const [openingHeight, setOpeningHeight] = useState<number>(1500);
  const [profileId, setProfileId] = useState<number>(defaultProfId);
  const [colorCode, setColorCode] = useState<string>(defaultColor || DEFAULT_COLOR_CODE);
  const [unitType, setUnitType] = useState<UnitType>('window');
  const [doorSubtype, setDoorSubtype] = useState<DoorSubtype>('');
  const [thresholdType, setThresholdType] = useState<ThresholdType>('frame');
  const [accessories, setAccessories] = useState<AccessoryItem[]>([]);
  const [directQty, setDirectQty] = useState<number>(1);
  const [directFloor, setDirectFloor] = useState<number>(0);
  const [directFacade, setDirectFacade] = useState<Facade>('Güney');
  const [syncWindows, setSyncWindows] = useState<boolean>(true);

  const [layout, setLayout] = useState<LayoutNode>(() => createStarterLayout('double').layout);
  const [history, setHistory] = useState<LayoutNode[]>([]);
  const [future, setFuture] = useState<LayoutNode[]>([]);

  const [tool, setTool] = useState<ToolMode>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverSplit, setHoverSplit] = useState<{
    paneId: string;
    axis: 'vertical' | 'horizontal';
    ratio: number;
    previewMM: number;
  } | null>(null);

  const [draggingMullion, setDraggingMullion] = useState<{
    nodeId: string;
    axis: 'vertical' | 'horizontal';
    parentStartPx: number;
    parentSpanPx: number;
    usableSpanMM: number;
    deductMM: number;
    snappedCenter: boolean;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === profileId) ?? profiles[0],
    [profiles, profileId]
  );

  // Sync default profile when profiles finish loading
  useEffect(() => {
    if (!profiles.some((p) => p.id === profileId) && profiles[0]) {
      setProfileId(defaultProfId);
    }
  }, [profiles, profileId, defaultProfId]);

  const commitLayout = useCallback(
    (next: LayoutNode) => {
      setHistory((h) => [...h.slice(-39), layout]);
      setFuture([]);
      setLayout(next);
    },
    [layout]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setFuture((f) => [layout, ...f]);
    setHistory((h) => h.slice(0, -1));
    setLayout(prev);
  }, [history, layout]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h, layout]);
    setFuture((f) => f.slice(1));
    setLayout(next);
  }, [future, layout]);

  const loadTemplateForEdit = useCallback(
    (tpl: PozTemplateWithCalc) => {
      setEditingId(tpl.id);
      setPozLabel(tpl.label);
      setOpeningWidth(tpl.opening_width_mm);
      setOpeningHeight(tpl.opening_height_mm);
      setProfileId(defaultProfId);
      setColorCode(tpl.color || DEFAULT_COLOR_CODE);
      setUnitType(tpl.unit_type || 'window');
      setDoorSubtype(tpl.door_subtype || '');
      setThresholdType(tpl.threshold_type || 'frame');
      setAccessories(parseAccessories(tpl.accessories_json));
      setLayout(layoutFromWindow(tpl));
      setHistory([]);
      setFuture([]);
      setSelectedId(null);
      setTool('select');
      setSyncWindows(true);
      setError(null);
    },
    [defaultProfId]
  );

  const startNewPoz = useCallback(
    (preset: StarterPresetId = 'empty') => {
      const starter = createStarterLayout(preset);
      setEditingId(null);
      setPozLabel(nextLabel);
      setOpeningWidth(starter.width);
      setOpeningHeight(starter.height);
      setProfileId(defaultProfId);
      setColorCode(defaultColor || DEFAULT_COLOR_CODE);
      const nextUnitType: UnitType = starter.unitType ?? 'window';
      const nextDoorSub: DoorSubtype = starter.doorSubtype ?? '';
      const nextThresh: ThresholdType = starter.thresholdType ?? 'frame';
      setUnitType(nextUnitType);
      setDoorSubtype(nextDoorSub);
      setThresholdType(nextThresh);
      setDirectFacade(
        nextUnitType === 'door' && (nextDoorSub === 'wc' || nextDoorSub === 'bathroom')
          ? 'İç Mekan'
          : 'Güney'
      );
      setAccessories([]);
      setLayout(starter.layout);
      setHistory([]);
      setFuture([]);
      setSelectedId(null);
      setTool('select');
      setError(null);
    },
    [nextLabel, defaultProfId, defaultColor]
  );

  // If opened from PozPalette "edit" action
  useEffect(() => {
    if (!initialEditTemplateId) return;
    const tpl = pozTemplates.find((t) => t.id === initialEditTemplateId);
    if (tpl) {
      loadTemplateForEdit(tpl);
    }
    onClearInitialEdit?.();
  }, [initialEditTemplateId, pozTemplates, loadTemplateForEdit, onClearInitialEdit]);

  // Keyboard shortcuts: Ctrl/Cmd+Z, Ctrl/Cmd+Y, Escape, Delete selected mullion
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape') {
        setTool('select');
        setHoverSplit(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        const node = findNode(layout, selectedId);
        if (node?.kind === 'split') {
          e.preventDefault();
          commitLayout(removeSplitNode(layout, selectedId, 0));
          setSelectedId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, selectedId, layout, commitLayout]);

  // If opened with an explicit starter preset
  useEffect(() => {
    if (!initialPreset || initialEditTemplateId) return;
    startNewPoz(initialPreset);
  }, [initialPreset, initialEditTemplateId, startNewPoz]);

  const computed = useMemo(() => {
    if (!activeProfile) return null;
    return computeLayout(layout, openingWidth, openingHeight, activeProfile, thresholdType);
  }, [layout, openingWidth, openingHeight, activeProfile, thresholdType]);

  const selectedNode = useMemo(
    () => (selectedId ? findNode(layout, selectedId) : null),
    [layout, selectedId]
  );
  const selectedPane: ComputedPane | null = useMemo(
    () => (selectedId && computed ? computed.panes.find((p) => p.nodeId === selectedId) ?? null : null),
    [selectedId, computed]
  );
  const selectedMullion: ComputedMullion | null = useMemo(
    () =>
      selectedId && computed
        ? computed.mullions.find((m) => m.nodeId === selectedId) ?? null
        : null,
    [selectedId, computed]
  );

  // Dynamic tight SVG viewBox so the window fills mobile and desktop screens without wasted side margins
  const padLeft = 54;
  const padRight = 20;
  const padTop = 38;
  const padBottom = 36;
  const maxDrawW = 480;
  const maxDrawH = 420;

  const safeW = Math.max(350, openingWidth || 1000);
  const safeH = Math.max(350, openingHeight || 1000);
  const scale = Math.min(maxDrawW / safeW, maxDrawH / safeH);
  const wallW = safeW * scale;
  const wallH = safeH * scale;
  const wallX = padLeft;
  const wallY = padTop;
  const svgW = Math.ceil(padLeft + wallW + padRight);
  const svgH = Math.ceil(padTop + wallH + padBottom);

  const wallClearPx = activeProfile ? Math.max(3, activeProfile.wall_clearance_mm * scale) : 4;
  const frameX = wallX + wallClearPx;
  const frameY = wallY + wallClearPx;
  const frameW = Math.max(40, wallW - wallClearPx * 2);
  const frameH = Math.max(40, wallH - wallClearPx * 2);

  const frameThickPx = activeProfile
    ? Math.max(8, Math.min(28, activeProfile.frame_width_mm * scale))
    : 14;
  const ix = frameX + frameThickPx;
  const iy = frameY + frameThickPx;
  const iw = Math.max(24, frameW - frameThickPx * 2);
  const ih = Math.max(24, frameH - frameThickPx * 2);

  // Convert client pointer to SVG coordinates
  const toSvgCoords = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(ctm.inverse());
  }, []);

  // Dragging mullion handlers
  useEffect(() => {
    if (!draggingMullion) return;
    const onMove = (e: PointerEvent) => {
      const p = toSvgCoords(e.clientX, e.clientY);
      if (!p) return;
      const posPx = draggingMullion.axis === 'vertical' ? p.x : p.y;
      const rel = (posPx - draggingMullion.parentStartPx) / Math.max(1, draggingMullion.parentSpanPx);
      const clampedRatio = Math.max(0.1, Math.min(0.9, rel));
      let mm = Math.round(clampedRatio * draggingMullion.usableSpanMM);

      // Snap: hold Shift for 1mm precision, otherwise 10mm grid + magnetic 50% center snap
      const half = Math.round(draggingMullion.usableSpanMM / 2);
      let snappedCenter = false;
      if (!e.shiftKey) {
        if (Math.abs(mm - half) <= Math.max(15, draggingMullion.usableSpanMM * 0.025)) {
          mm = half;
          snappedCenter = true;
        } else {
          mm = Math.round(mm / 10) * 10;
        }
      }
      mm = Math.max(120, Math.min(draggingMullion.usableSpanMM - 120, mm));
      setDraggingMullion((prev) => (prev ? { ...prev, snappedCenter } : null));
      setLayout((prev) =>
        updateSplitNode(prev, draggingMullion.nodeId, {
          split_mm: snappedCenter ? 0 : mm,
          ratio: snappedCenter ? 0.5 : mm / draggingMullion.usableSpanMM,
        })
      );
    };
    const onUp = () => {
      setDraggingMullion(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingMullion, toSvgCoords]);

  const handlePanePointerMove = (e: React.PointerEvent, pane: ComputedPane) => {
    if (tool === 'select' || !activeProfile) {
      if (hoverSplit) setHoverSplit(null);
      return;
    }
    const p = toSvgCoords(e.clientX, e.clientY);
    if (!p) return;
    const axis: 'vertical' | 'horizontal' = tool === 'split_h' ? 'horizontal' : 'vertical';
    const px = ix + pane.rectX * iw;
    const py = iy + pane.rectY * ih;
    const pw = pane.rectW * iw;
    const ph = pane.rectH * ih;

    let ratio = axis === 'vertical' ? (p.x - px) / Math.max(1, pw) : (p.y - py) / Math.max(1, ph);
    ratio = Math.max(0.15, Math.min(0.85, ratio));
    if (Math.abs(ratio - 0.5) < 0.04) ratio = 0.5;
    const deduct = tool === 'split_floating' ? 0 : activeProfile.mullion_width_mm;
    const span = (axis === 'vertical' ? pane.bayWMM : pane.bayHMM) - deduct;
    const previewMM = Math.round((span * ratio) / 10) * 10;
    setHoverSplit({ paneId: pane.nodeId, axis, ratio, previewMM });
  };

  const handlePaneClick = (pane: ComputedPane) => {
    if (tool === 'select') {
      setSelectedId(pane.nodeId);
      return;
    }
    const axis: 'vertical' | 'horizontal' = tool === 'split_h' ? 'horizontal' : 'vertical';
    const mType: 'standard' | 'floating' = tool === 'split_floating' ? 'floating' : 'standard';
    const ratio = hoverSplit?.paneId === pane.nodeId ? hoverSplit.ratio : 0.5;
    const next = splitLeafNode(layout, pane.nodeId, axis, mType, ratio);
    commitLayout(next);
    setHoverSplit(null);
  };

  const handleSave = async () => {
    if (!activeProfile) return;
    if (computed?.error) {
      setError(computed.error);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload: UpsertPozTemplatePayload = {
        label: pozLabel.trim() || nextLabel,
        opening_width_mm: openingWidth,
        opening_height_mm: openingHeight,
        profile_id: activeProfile.id,
        opening_type: 'custom_layout',
        hinge_side: 'left',
        color: colorCode,
        unit_type: unitType,
        door_subtype: unitType === 'door' ? doorSubtype : '',
        threshold_type: thresholdType,
        layout_json: JSON.stringify(layout),
        accessories_json: accessories.length > 0 ? JSON.stringify(accessories) : '',
        sync_windows: editingId !== null ? syncWindows : false,
      };
      const saved = await onSaveTemplate(payload, editingId);
      setEditingId(saved.id);
      setPozLabel(saved.label);
      setSavedToast(
        editingId
          ? syncWindows
            ? `${saved.label} güncellendi ve yerleşimlere uygulandı.`
            : `${saved.label} şablonu güncellendi.`
          : `${saved.label} proje poz havuzuna kaydedildi.`
      );
      window.setTimeout(() => setSavedToast(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Poz kaydedilemedi');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = (tpl: PozTemplateWithCalc) => {
    setEditingId(null);
    setPozLabel(nextLabel);
    setOpeningWidth(tpl.opening_width_mm);
    setOpeningHeight(tpl.opening_height_mm);
    setProfileId(tpl.profile_id);
    setColorCode(tpl.color || DEFAULT_COLOR_CODE);
    setUnitType(tpl.unit_type || 'window');
    setDoorSubtype(tpl.door_subtype || '');
    setThresholdType(tpl.threshold_type || 'frame');
    setAccessories(parseAccessories(tpl.accessories_json));
    setLayout(layoutFromWindow(tpl));
    setHistory([]);
    setFuture([]);
    setSelectedId(null);
  };

  const editingTemplate = useMemo(
    () => (editingId ? pozTemplates.find((t) => t.id === editingId) ?? null : null),
    [editingId, pozTemplates]
  );

  const frameHex = profileColor(colorCode).hex;

  return (
    <div className="space-y-4">
      {/* TOP BAR: Poz Metadata + Dimensions + Profile + Save */}
      <div className={`${card} p-3.5 sm:p-4`}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid grid-cols-3 gap-2 w-full sm:w-auto sm:flex sm:items-end sm:gap-3">
            <div className="min-w-0 sm:w-28">
              <label className="block text-[11px] font-semibold text-fg-subtle mb-1 truncate">Poz Kodu</label>
              <input
                type="text"
                value={pozLabel}
                onChange={(e) => setPozLabel(e.target.value)}
                placeholder="P-01"
                className={`${fieldSm} font-bold`}
              />
            </div>

            <div className="min-w-0 sm:w-28">
              <label className="block text-[11px] font-semibold text-fg-subtle mb-1 truncate">
                <span className="sm:hidden">En (mm)</span>
                <span className="hidden sm:inline">Boşluk En (mm)</span>
              </label>
              <input
                type="number"
                min={350}
                max={6000}
                step={10}
                value={openingWidth}
                onChange={(e) => setOpeningWidth(Number(e.target.value))}
                className={`${fieldSm} font-mono tabular-nums`}
              />
            </div>

            <div className="min-w-0 sm:w-28">
              <label className="block text-[11px] font-semibold text-fg-subtle mb-1 truncate">
                <span className="sm:hidden">Boy (mm)</span>
                <span className="hidden sm:inline">Boşluk Boy (mm)</span>
              </label>
              <input
                type="number"
                min={350}
                max={4000}
                step={10}
                value={openingHeight}
                onChange={(e) => setOpeningHeight(Number(e.target.value))}
                className={`${fieldSm} font-mono tabular-nums`}
              />
            </div>
          </div>

          {activeProfile && (
            <div className="min-w-[160px]">
              <label className="block text-[11px] font-semibold text-fg-subtle mb-1">Proje Markası</label>
              <div className="h-9 px-3 rounded-xl bg-inset border border-line inline-flex items-center text-xs font-semibold text-fg whitespace-nowrap">
                {activeProfile.brand} {activeProfile.model}
              </div>
            </div>
          )}

          <div className="min-w-[180px]">
            <label className="block text-[11px] font-semibold text-fg-subtle mb-1">
              Renk: <span className="text-fg">{profileColor(colorCode).label}</span>
            </label>
            <ColorSwatches value={colorCode} onChange={setColorCode} size="sm" />
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              title="Geri Al (Ctrl+Z)"
              className={`${btn.ghost} h-9 w-9 p-0 border border-line disabled:opacity-35`}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              title="İleri Al (Ctrl+Y)"
              className={`${btn.ghost} h-9 w-9 p-0 border border-line disabled:opacity-35`}
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !!computed?.error}
              className={`${btn.secondary} h-9 px-3 text-xs`}
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Kaydediliyor...' : editingId ? 'Şablonu Güncelle' : 'Şablon Kaydet'}
            </button>
            {onAddDirectToList && (
              <button
                type="button"
                disabled={saving || !!computed?.error || !activeProfile}
                onClick={async () => {
                  if (!activeProfile || computed?.error) return;
                  setError(null);
                  setSaving(true);
                  try {
                    const tplPayload: UpsertPozTemplatePayload = {
                      label: pozLabel.trim() || nextLabel,
                      opening_width_mm: openingWidth,
                      opening_height_mm: openingHeight,
                      profile_id: activeProfile.id,
                      opening_type: 'custom_layout',
                      hinge_side: 'left',
                      color: colorCode,
                      unit_type: unitType,
                      door_subtype: unitType === 'door' ? doorSubtype : '',
                      threshold_type: thresholdType,
                      layout_json: JSON.stringify(layout),
                      accessories_json: accessories.length > 0 ? JSON.stringify(accessories) : '',
                      sync_windows: false,
                    };
                    const savedTpl = await onSaveTemplate(tplPayload, editingId);
                    await onAddDirectToList({
                      label: savedTpl.label,
                      floor: directFloor,
                      facade: directFacade,
                      axis_index: 1,
                      opening_width_mm: openingWidth,
                      opening_height_mm: openingHeight,
                      profile_id: activeProfile.id,
                      opening_type: 'custom_layout',
                      hinge_side: 'left',
                      color: colorCode,
                      unit_type: unitType,
                      door_subtype: unitType === 'door' ? doorSubtype : '',
                      threshold_type: thresholdType,
                      layout_json: JSON.stringify(layout),
                      accessories_json: accessories.length > 0 ? JSON.stringify(accessories) : '',
                      poz_template_id: savedTpl.id,
                      quantity: Math.max(1, directQty),
                    });
                    onGoToFacade(savedTpl.label);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Listeye eklenemedi');
                  } finally {
                    setSaving(false);
                  }
                }}
                className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                Listeye Ekle ({directQty} ad.)
              </button>
            )}
          </div>
        </div>

        {/* Unit Type, Door Subtype, Threshold & Direct List Placement Bar */}
        <div className="mt-3 pt-2.5 border-t border-line/70 flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-semibold text-fg-subtle mb-1">Ürün Türü</label>
            <div className="inline-flex rounded-lg border border-line bg-inset/50 p-0.5">
              {(
                [
                  { id: 'window', label: 'Pencere' },
                  { id: 'door', label: 'PVC Kapı' },
                ] as const
              ).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setUnitType(u.id);
                    if (u.id === 'door' && !doorSubtype) {
                      setDoorSubtype('wc');
                      setThresholdType('aluminum');
                      setDirectFacade('İç Mekan');
                    } else if (u.id === 'window') {
                      setDoorSubtype('');
                      setThresholdType('frame');
                      if (directFacade === 'İç Mekan') setDirectFacade('Güney');
                    }
                  }}
                  className={`px-2.5 h-7 rounded-md text-[11px] font-semibold cursor-pointer transition-all ${
                    unitType === u.id
                      ? 'bg-primary text-primary-fg shadow-2xs'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>

          {unitType === 'door' && (
            <>
              <div>
                <label className="block text-[10px] font-semibold text-fg-subtle mb-1">Kapı Tipi</label>
                <select
                  value={doorSubtype}
                  onChange={(e) => {
                    const val = e.target.value as DoorSubtype;
                    setDoorSubtype(val);
                    if (val === 'wc' || val === 'bathroom') {
                      setDirectFacade('İç Mekan');
                      setThresholdType('aluminum');
                    } else if (val === 'balcony') {
                      setDirectFacade('Güney');
                    }
                  }}
                  className={`${fieldSm} h-8 text-xs`}
                >
                  <option value="wc">Tuvalet (WC) Kapısı</option>
                  <option value="bathroom">Banyo Kapısı</option>
                  <option value="balcony">Balkon Kapısı</option>
                  <option value="exterior">PVC Dış Kapı</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-fg-subtle mb-1">Eşik Tipi</label>
                <select
                  value={thresholdType}
                  onChange={(e) => setThresholdType(e.target.value as ThresholdType)}
                  className={`${fieldSm} h-8 text-xs`}
                >
                  <option value="aluminum">Alüminyum Alçak Eşik</option>
                  <option value="frame">4 Taraf PVC Kasa</option>
                  <option value="none">Eşiksiz</option>
                </select>
              </div>
            </>
          )}

          {onAddDirectToList && (
            <div className="flex flex-wrap items-end gap-2 ml-auto">
              <div>
                <label className="block text-[10px] font-semibold text-fg-subtle mb-1">Konum</label>
                <select
                  value={directFacade}
                  onChange={(e) => setDirectFacade(e.target.value as Facade)}
                  className={`${fieldSm} h-8 text-xs`}
                >
                  {FACADES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-fg-subtle mb-1">Kat</label>
                <select
                  value={directFloor}
                  onChange={(e) => setDirectFloor(Number(e.target.value))}
                  className={`${fieldSm} h-8 text-xs`}
                >
                  {Array.from({ length: Math.max(1, floorCount) }, (_, i) => (
                    <option key={i} value={i}>
                      {i === 0 ? 'Zemin' : `${i}. Kat`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-20">
                <label className="block text-[10px] font-semibold text-fg-subtle mb-1">Adet</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={directQty}
                  onChange={(e) => setDirectQty(Math.max(1, Number(e.target.value) || 1))}
                  className={`${fieldSm} h-8 text-xs tabular-nums`}
                />
              </div>
            </div>
          )}
        </div>

        {/* Sync toggle when editing an already-placed template */}
        {editingTemplate && editingTemplate.placed_count > 0 && (
          <div className="mt-3 pt-2.5 border-t border-line/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-fg-muted">
              <input
                type="checkbox"
                checked={syncWindows}
                onChange={(e) => setSyncWindows(e.target.checked)}
                className="rounded border-line-strong text-blue-600"
              />
              <span>
                Güncellerken binada yerleştirilmiş{' '}
                <b className="text-fg">{editingTemplate.placed_count} adet {editingTemplate.label}</b>{' '}
                penceresini de otomatik güncelle
              </span>
            </label>
            <span className="text-[11px] text-fg-subtle">
              Düzenleme modu ·{' '}
              <button
                type="button"
                onClick={() => startNewPoz('empty')}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
              >
                + Yeni poz başlat
              </button>
            </span>
          </div>
        )}

        {savedToast && (
          <div className="mt-2.5 px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{savedToast}</span>
          </div>
        )}
        {error && (
          <div className="mt-2.5 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* 3-COLUMN DRAW.IO WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)_270px] gap-4 items-start">
        {/* LEFT PALETTE: Tools + Starters + Saved Poz Pool */}
        <div className="space-y-3">
          {/* Drawing Tools */}
          <div className={`${card} p-2.5 lg:p-3`}>
            <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-fg-subtle mb-2">
              Çizim Araçları
            </div>
            <div className="grid grid-cols-4 lg:grid-cols-2 gap-1 lg:gap-1.5">
              {(
                [
                  { id: 'select', label: 'Seç / Taşı', shortLabel: 'Seç', icon: MousePointer2 },
                  { id: 'split_v', label: 'Dikey Kayıt', shortLabel: 'Dikey', icon: Columns2 },
                  { id: 'split_h', label: 'Yatay Kayıt', shortLabel: 'Yatay', icon: Rows2 },
                  { id: 'split_floating', label: 'Bini Kayıt', shortLabel: 'Bini', icon: SeparatorVertical },
                ] as { id: ToolMode; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }[]
              ).map(({ id, label, shortLabel, icon: Icon }) => {
                const active = tool === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTool(id);
                      setHoverSplit(null);
                    }}
                    className={`min-w-0 flex flex-col items-center justify-center gap-0.5 lg:gap-1 py-1.5 px-1 lg:py-2.5 lg:px-2 rounded-lg lg:rounded-xl border text-[10px] lg:text-[11px] font-semibold cursor-pointer transition-all ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-surface border-line text-fg-muted hover:text-fg hover:bg-hover'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 lg:w-4 lg:h-4 shrink-0" />
                    <span className="lg:hidden truncate">{shortLabel}</span>
                    <span className="hidden lg:inline">{label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-fg-subtle mt-2 leading-relaxed">
              {tool === 'select'
                ? 'Göze tıklayıp açılım/cam seçin; kayıtları sürükleyerek ölçüyü değiştirin.'
                : 'Bölmek istediğiniz gözün içine tıklayın (Esc ile çıkış).'}
            </p>
          </div>

          {/* Starter Templates */}
          <div className={`${card} p-3`}>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-fg-subtle mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Hızlı Başlangıç</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {STARTERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    const st = createStarterLayout(s.id);
                    commitLayout(st.layout);
                    setSelectedId(null);
                    setTool('select');
                  }}
                  className="text-left px-2.5 py-2 rounded-xl border border-line bg-inset/50 hover:bg-hover hover:border-line-strong cursor-pointer transition-all"
                >
                  <div className="text-[11px] font-semibold text-fg leading-tight">{s.label}</div>
                  <div className="text-[10px] text-fg-subtle mt-0.5">{s.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Saved Project Poz Pool */}
          <div className={`${card} p-3`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-fg-subtle">
                <Grid2x2 className="w-3.5 h-3.5" />
                <span>Proje Poz Havuzu</span>
              </div>
              <button
                type="button"
                onClick={() => startNewPoz('empty')}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Yeni
              </button>
            </div>

            {pozTemplates.length === 0 ? (
              <p className="text-xs text-fg-subtle py-3 text-center">
                Henüz kayıtlı poz yok. Sağdaki tuvalde çizip <b>Pozu Kaydet</b>’e basın.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-0.5">
                {pozTemplates.map((tpl) => {
                  const isActive = editingId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-all ${
                        isActive
                          ? 'border-blue-600 bg-blue-600/8 ring-1 ring-blue-600/20'
                          : 'border-line bg-surface hover:border-line-strong'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => loadTemplateForEdit(tpl)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-xs border border-line-strong shrink-0"
                            style={{ backgroundColor: profileColor(tpl.color).hex }}
                          />
                          <span className="text-xs font-bold text-fg truncate">{tpl.label}</span>
                          <span className="text-[10px] font-mono text-fg-subtle">
                            {tpl.placed_count}×
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-fg-muted mt-0.5">
                          {tpl.opening_width_mm}×{tpl.opening_height_mm} mm
                        </div>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDuplicate(tpl)}
                          title="Kopyala (yeni poz olarak)"
                          className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-fg-subtle hover:text-fg hover:bg-hover cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTemplate(tpl.id)}
                          title="Şablonu Sil"
                          className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-fg-subtle hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* CENTER CANVAS: Interactive Draw.io SVG Studio */}
        <div className={`${card} overflow-hidden flex flex-col`}>
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-line flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-fg whitespace-nowrap">{pozLabel || 'Yeni Poz'}</span>
              <span className="text-fg-subtle">·</span>
              <span className="font-mono text-fg-muted whitespace-nowrap">
                {openingWidth}×{openingHeight} mm
              </span>
              {activeProfile && (
                <span className="hidden sm:inline text-fg-subtle truncate">
                  · {activeProfile.brand} {activeProfile.model}
                </span>
              )}
            </div>
            <div className="hidden sm:block text-[11px] text-fg-subtle whitespace-nowrap">
              Kayıtları sürükle · <kbd className="px-1 py-0.5 rounded bg-inset border border-line font-mono text-[10px]">Shift</kbd> 1 mm hassas
            </div>
          </div>

          <div
            className="relative flex-1 min-h-[280px] sm:min-h-[460px] flex items-center justify-center p-2 sm:p-4 select-none"
            style={{
              backgroundColor: 'var(--draw-bg)',
              backgroundImage:
                'radial-gradient(circle, rgba(148, 163, 184, 0.28) 1px, transparent 1px)',
              backgroundSize: '18px 18px',
            }}
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full max-h-[68vh] sm:max-h-[540px] max-w-[680px] h-auto touch-none"
              onClick={(e) => {
                if (e.target === svgRef.current) setSelectedId(null);
              }}
            >
              {/* Top & Left Outer Dimension Lines */}
              <g>
                <line x1={wallX} y1={wallY - 18} x2={wallX + wallW} y2={wallY - 18} stroke="var(--draw-line)" strokeWidth="1" />
                <line x1={wallX} y1={wallY - 23} x2={wallX} y2={wallY - 13} stroke="var(--draw-line)" strokeWidth="1" />
                <line x1={wallX + wallW} y1={wallY - 23} x2={wallX + wallW} y2={wallY - 13} stroke="var(--draw-line)" strokeWidth="1" />
                <text
                  x={wallX + wallW / 2}
                  y={wallY - 24}
                  textAnchor="middle"
                  fill="var(--draw-text-strong)"
                  fontSize="11"
                  fontWeight="700"
                >
                  {openingWidth} mm {computed ? `(Kasa: ${computed.frameOuterW} mm)` : ''}
                </text>

                <line x1={wallX - 18} y1={wallY} x2={wallX - 18} y2={wallY + wallH} stroke="var(--draw-line)" strokeWidth="1" />
                <line x1={wallX - 23} y1={wallY} x2={wallX - 13} y2={wallY} stroke="var(--draw-line)" strokeWidth="1" />
                <line x1={wallX - 23} y1={wallY + wallH} x2={wallX - 13} y2={wallY + wallH} stroke="var(--draw-line)" strokeWidth="1" />
                <text
                  x={wallX - 26}
                  y={wallY + wallH / 2}
                  textAnchor="middle"
                  fill="var(--draw-text-strong)"
                  fontSize="11"
                  fontWeight="700"
                  transform={`rotate(-90 ${wallX - 26} ${wallY + wallH / 2})`}
                >
                  {openingHeight} mm
                </text>
              </g>

              {/* Wall Rough Opening (dashed) */}
              <rect
                x={wallX}
                y={wallY}
                width={wallW}
                height={wallH}
                fill="none"
                stroke="var(--draw-line)"
                strokeDasharray="5 3"
                strokeWidth="1"
              />

              {/* Outer PVC/Aluminum Frame */}
              <rect
                x={frameX}
                y={frameY}
                width={frameW}
                height={frameH}
                rx="2"
                fill={frameHex}
                stroke="var(--draw-wall-edge)"
                strokeWidth="1.6"
              />

              {/* Inner Opening Background */}
              <rect
                x={ix}
                y={iy}
                width={iw}
                height={ih}
                fill="var(--draw-bg)"
                stroke="var(--draw-wall-edge)"
                strokeWidth="1"
              />

              {/* Computed Leaf Panes */}
              {computed?.panes.map((pane) => {
                const px = ix + pane.rectX * iw;
                const py = iy + pane.rectY * ih;
                const pw = Math.max(4, pane.rectW * iw);
                const ph = Math.max(4, pane.rectH * ih);
                const isSelected = selectedId === pane.nodeId;
                const sashPad = pane.operable ? Math.max(5, Math.min(14, pw * 0.12, ph * 0.12)) : 0;
                const gx = px + sashPad;
                const gy = py + sashPad;
                const gw = Math.max(4, pw - sashPad * 2);
                const gh = Math.max(4, ph - sashPad * 2);
                const isPanel = pane.openingType === 'panel';

                const dimFont = Math.max(8, Math.min(13, gw / 6.8, gh / 3.4));
                const subFont = Math.max(7, Math.min(9.5, gw / 9.5, gh / 5));

                return (
                  <g
                    key={pane.nodeId}
                    onPointerMove={(e) => handlePanePointerMove(e, pane)}
                    onPointerLeave={() => {
                      if (hoverSplit?.paneId === pane.nodeId) setHoverSplit(null);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePaneClick(pane);
                    }}
                    className={
                      tool === 'select'
                        ? 'cursor-pointer'
                        : tool === 'split_h'
                        ? 'cursor-row-resize'
                        : 'cursor-col-resize'
                    }
                  >
                    {/* Operable Sash Frame */}
                    {pane.operable && (
                      <rect
                        x={px + 1}
                        y={py + 1}
                        width={Math.max(2, pw - 2)}
                        height={Math.max(2, ph - 2)}
                        fill={frameHex}
                        stroke="var(--draw-wall-edge)"
                        strokeWidth="1"
                      />
                    )}

                    {/* Glass or Sandwich Panel */}
                    <rect
                      x={gx}
                      y={gy}
                      width={gw}
                      height={gh}
                      fill={isPanel ? frameHex : 'var(--draw-glass-a)'}
                      fillOpacity={isPanel ? 0.85 : 0.48}
                      stroke={isSelected ? '#2563eb' : 'var(--draw-glass-edge)'}
                      strokeWidth={isSelected ? 2.2 : 1}
                    />

                    {/* Panel horizontal ribs */}
                    {isPanel &&
                      Array.from({ length: Math.max(2, Math.floor(gh / 14)) }, (_, idx) => {
                        const ly = gy + ((idx + 1) * gh) / (Math.floor(gh / 14) + 1);
                        return (
                          <line
                            key={idx}
                            x1={gx + 3}
                            y1={ly}
                            x2={gx + gw - 3}
                            y2={ly}
                            stroke="var(--draw-wall-edge)"
                            strokeOpacity="0.25"
                            strokeWidth="1"
                          />
                        );
                      })}

                    {/* Architectural Opening Symbols */}
                    {pane.operable && (
                      <g pointerEvents="none" stroke="var(--draw-text)" strokeOpacity="0.65" fill="none">
                        {(pane.openingType === 'single_casement' || pane.openingType === 'tilt_turn') &&
                          (pane.hingeSide === 'right' ? (
                            <polyline
                              points={`${gx + gw},${gy} ${gx},${gy + gh / 2} ${gx + gw},${gy + gh}`}
                              strokeWidth="1.1"
                            />
                          ) : (
                            <polyline
                              points={`${gx},${gy} ${gx + gw},${gy + gh / 2} ${gx},${gy + gh}`}
                              strokeWidth="1.1"
                            />
                          ))}
                        {(pane.openingType === 'tilt_turn' || pane.openingType === 'vasistas') && (
                          <polyline
                            points={`${gx},${gy + gh} ${gx + gw / 2},${gy} ${gx + gw},${gy + gh}`}
                            strokeWidth="1"
                            strokeDasharray="4 3"
                          />
                        )}
                        {pane.openingType === 'sliding' && (
                          <g strokeWidth="1.2">
                            <line x1={gx + gw * 0.25} y1={gy + gh / 2} x2={gx + gw * 0.75} y2={gy + gh / 2} />
                            <polyline
                              points={`${gx + gw * 0.65},${gy + gh / 2 - 5} ${gx + gw * 0.75},${gy + gh / 2} ${gx + gw * 0.65},${gy + gh / 2 + 5}`}
                            />
                          </g>
                        )}
                        {/* Handle */}
                        {pane.openingType !== 'vasistas' && (
                          <rect
                            x={pane.hingeSide === 'right' ? px + 2 : px + pw - Math.max(5, sashPad - 2)}
                            y={py + ph / 2 - 8}
                            width={Math.max(3, sashPad - 4)}
                            height={16}
                            rx="1"
                            fill="var(--draw-text-strong)"
                            stroke="none"
                          />
                        )}
                      </g>
                    )}

                    {/* Selection Halo */}
                    {isSelected && (
                      <rect
                        x={px + 1}
                        y={py + 1}
                        width={Math.max(2, pw - 2)}
                        height={Math.max(2, ph - 2)}
                        fill="#2563eb"
                        fillOpacity="0.08"
                        stroke="#2563eb"
                        strokeWidth="2"
                        pointerEvents="none"
                      />
                    )}

                    {/* Net Glass Dimensions Label */}
                    {gw >= 36 && gh >= 26 && (
                      <g pointerEvents="none">
                        <text
                          x={gx + gw / 2}
                          y={gy + gh / 2 - (gh >= 46 ? 2 : -dimFont * 0.35)}
                          textAnchor="middle"
                          fill="var(--draw-text-strong)"
                          fontSize={dimFont}
                          fontWeight="700"
                        >
                          {pane.glassWMM}×{pane.glassHMM}
                        </text>
                        {gh >= 46 && (
                          <text
                            x={gx + gw / 2}
                            y={gy + gh / 2 + subFont + 3}
                            textAnchor="middle"
                            fill="var(--draw-text)"
                            fontSize={subFont}
                            fontWeight="600"
                          >
                            {LEAF_OPENING_META[pane.openingType].label}
                          </text>
                        )}
                      </g>
                    )}

                    {/* Live Split Tool Hover Preview Line */}
                    {hoverSplit?.paneId === pane.nodeId && (
                      <g pointerEvents="none">
                        {hoverSplit.axis === 'vertical' ? (
                          <>
                            <line
                              x1={px + pw * hoverSplit.ratio}
                              y1={py}
                              x2={px + pw * hoverSplit.ratio}
                              y2={py + ph}
                              stroke="#2563eb"
                              strokeWidth="2.5"
                              strokeDasharray="6 4"
                            />
                            <rect
                              x={px + pw * hoverSplit.ratio - 26}
                              y={py + ph / 2 - 10}
                              width="52"
                              height="20"
                              rx="6"
                              fill="#2563eb"
                            />
                            <text
                              x={px + pw * hoverSplit.ratio}
                              y={py + ph / 2 + 4}
                              textAnchor="middle"
                              fill="#fff"
                              fontSize="10"
                              fontWeight="700"
                            >
                              {hoverSplit.previewMM}
                            </text>
                          </>
                        ) : (
                          <>
                            <line
                              x1={px}
                              y1={py + ph * hoverSplit.ratio}
                              x2={px + pw}
                              y2={py + ph * hoverSplit.ratio}
                              stroke="#2563eb"
                              strokeWidth="2.5"
                              strokeDasharray="6 4"
                            />
                            <rect
                              x={px + pw / 2 - 26}
                              y={py + ph * hoverSplit.ratio - 10}
                              width="52"
                              height="20"
                              rx="6"
                              fill="#2563eb"
                            />
                            <text
                              x={px + pw / 2}
                              y={py + ph * hoverSplit.ratio + 4}
                              textAnchor="middle"
                              fill="#fff"
                              fontSize="10"
                              fontWeight="700"
                            >
                              {hoverSplit.previewMM}
                            </text>
                          </>
                        )}
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Interactive Draggable Mullions & Transoms */}
              {computed?.mullions.map((m) => {
                const mx = ix + m.rectX * iw;
                const my = iy + m.rectY * ih;
                const mw = m.axis === 'vertical' ? Math.max(6, m.rectW * iw) : m.rectW * iw;
                const mh = m.axis === 'horizontal' ? Math.max(6, m.rectH * ih) : m.rectH * ih;
                const isSelected = selectedId === m.nodeId;
                const isDragging = draggingMullion?.nodeId === m.nodeId;

                return (
                  <g
                    key={m.nodeId}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(m.nodeId);
                      setHistory((h) => [...h.slice(-39), layout]);
                      setFuture([]);
                      const parentStartPx =
                        m.axis === 'vertical'
                          ? ix + (m.parentXMM / computed.frameInnerW) * iw
                          : iy + (m.parentYMM / computed.frameInnerH) * ih;
                      const parentSpanPx =
                        m.axis === 'vertical'
                          ? (m.parentWMM / computed.frameInnerW) * iw
                          : (m.parentHMM / computed.frameInnerH) * ih;
                      setDraggingMullion({
                        nodeId: m.nodeId,
                        axis: m.axis,
                        parentStartPx,
                        parentSpanPx,
                        usableSpanMM: m.usableSpanMM,
                        deductMM: m.deductMM,
                        snappedCenter: false,
                      });
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(m.nodeId);
                    }}
                    className={m.axis === 'vertical' ? 'cursor-col-resize' : 'cursor-row-resize'}
                  >
                    {m.mullionType === 'floating' ? (
                      <>
                        {/* Wider invisible hit area */}
                        <rect
                          x={mx - 6}
                          y={my}
                          width={12}
                          height={mh}
                          fill="transparent"
                        />
                        <line
                          x1={mx}
                          y1={my}
                          x2={mx}
                          y2={my + mh}
                          stroke={isSelected || isDragging ? '#2563eb' : 'var(--draw-wall-edge)'}
                          strokeWidth={isSelected || isDragging ? 2.5 : 1.8}
                          strokeDasharray="5 3"
                        />
                      </>
                    ) : (
                      <rect
                        x={mx}
                        y={my}
                        width={mw}
                        height={mh}
                        fill={frameHex}
                        stroke={isSelected || isDragging ? '#2563eb' : 'var(--draw-wall-edge)'}
                        strokeWidth={isSelected || isDragging ? 2 : 1.2}
                      />
                    )}

                    {/* Center Drag Grip Pill */}
                    <rect
                      x={m.axis === 'vertical' ? mx + mw / 2 - 4 : mx + mw / 2 - 14}
                      y={m.axis === 'vertical' ? my + mh / 2 - 14 : my + mh / 2 - 4}
                      width={m.axis === 'vertical' ? 8 : 28}
                      height={m.axis === 'vertical' ? 28 : 8}
                      rx="4"
                      fill={isSelected || isDragging ? '#2563eb' : 'var(--draw-wall-edge)'}
                      fillOpacity={isSelected || isDragging ? 1 : 0.45}
                    />

                    {/* Live Drag Dimension Callout */}
                    {isDragging && (
                      <g pointerEvents="none">
                        <rect
                          x={mx + mw / 2 - 34}
                          y={my + mh / 2 - 26}
                          width="68"
                          height="20"
                          rx="6"
                          fill={draggingMullion?.snappedCenter ? '#059669' : '#2563eb'}
                        />
                        <text
                          x={mx + mw / 2}
                          y={my + mh / 2 - 12}
                          textAnchor="middle"
                          fill="#fff"
                          fontSize="10"
                          fontWeight="700"
                        >
                          {m.firstSizeMM} mm
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Bottom Summary Caption */}
              {computed && !computed.error && (
                <text
                  x={wallX + wallW / 2}
                  y={wallY + wallH + 26}
                  textAnchor="middle"
                  fill="var(--draw-dim)"
                  fontSize="11"
                  fontWeight="700"
                >
                  Toplam Net Cam: {fmtM2(computed.totalGlassM2, 3)} m² · {computed.panes.length} Göz ·{' '}
                  {computed.totalProfileMtul.toFixed(2)} mtül
                </text>
              )}
            </svg>
          </div>
        </div>

        {/* RIGHT INSPECTOR PANEL */}
        <div className="space-y-3">
          {selectedNode?.kind === 'leaf' && selectedPane ? (
            <div className={`${card} p-3.5 space-y-3`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-fg">Göz #{selectedPane.index} Özellikleri</span>
                <span className="text-[11px] font-mono text-fg-muted">
                  {selectedPane.bayWMM}×{selectedPane.bayHMM} mm
                </span>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-fg-subtle mb-1.5">Açılım / Dolgu Tipi</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {OPENING_BUTTONS.map((ob) => {
                    const active = selectedPane.openingType === ob.id;
                    return (
                      <button
                        key={ob.id}
                        type="button"
                        onClick={() =>
                          commitLayout(
                            updateLeafNode(layout, selectedNode.id, {
                              opening_type: ob.id,
                              hinge_side: ob.id === 'vasistas' ? 'bottom' : selectedPane.hingeSide === 'bottom' ? 'left' : selectedPane.hingeSide,
                            })
                          )
                        }
                        className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-surface border-line text-fg-muted hover:text-fg hover:bg-hover'
                        }`}
                      >
                        {ob.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(selectedPane.openingType === 'single_casement' ||
                selectedPane.openingType === 'tilt_turn') && (
                <div>
                  <div className="text-[11px] font-semibold text-fg-subtle mb-1.5">Menteşe Yönü</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['left', 'right'] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() =>
                          commitLayout(updateLeafNode(layout, selectedNode.id, { hinge_side: side }))
                        }
                        className={`py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          selectedPane.hingeSide === side
                            ? 'bg-primary text-primary-fg border-primary'
                            : 'bg-surface border-line text-fg-muted hover:text-fg'
                        }`}
                      >
                        <FlipHorizontal2 className="w-3 h-3" />
                        {side === 'left' ? 'Sol Menteşe' : 'Sağ Menteşe'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-fg-subtle mb-1">Cam / Panel Tipi</label>
                <select
                  value={selectedNode.glass_type || ''}
                  onChange={(e) =>
                    commitLayout(
                      updateLeafNode(layout, selectedNode.id, { glass_type: e.target.value })
                    )
                  }
                  className={fieldSm}
                >
                  <option value="">Seri Varsayılanı ({activeProfile?.glass_thickness})</option>
                  {GLASS_TYPE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 border-t border-line/70">
                <div className="text-[11px] font-semibold text-fg-subtle mb-1.5">Bu Gözü Böl</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      commitLayout(splitLeafNode(layout, selectedNode.id, 'vertical', 'standard', 0.5))
                    }
                    className={`${btn.secondary} h-8 text-[11px]`}
                  >
                    <Columns2 className="w-3.5 h-3.5" /> Dikey Böl
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commitLayout(splitLeafNode(layout, selectedNode.id, 'horizontal', 'standard', 0.5))
                    }
                    className={`${btn.secondary} h-8 text-[11px]`}
                  >
                    <Rows2 className="w-3.5 h-3.5" /> Yatay Böl
                  </button>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-inset border border-line text-[11px] space-y-1 font-mono">
                <div className="flex justify-between">
                  <span className="text-fg-subtle">Net Cam:</span>
                  <span className="font-bold text-fg">
                    {selectedPane.glassWMM} × {selectedPane.glassHMM} mm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-fg-subtle">Alan:</span>
                  <span className="font-semibold text-fg">{fmtM2(selectedPane.areaM2, 3)} m²</span>
                </div>
              </div>
            </div>
          ) : selectedNode?.kind === 'split' && selectedMullion ? (
            <div className={`${card} p-3.5 space-y-3`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-fg">
                  {selectedMullion.axis === 'vertical' ? 'Dikey Kayıt' : 'Yatay Kayıt'}
                </span>
                <span className="text-[11px] font-mono text-fg-muted">
                  {selectedMullion.deductMM > 0 ? `${selectedMullion.deductMM} mm` : 'Bini (0 mm)'}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-fg-subtle mb-1">
                  {selectedMullion.axis === 'vertical' ? 'Sol Göz Net Eni (mm)' : 'Üst Göz Net Boyu (mm)'}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={120}
                    max={selectedMullion.usableSpanMM - 120}
                    step={10}
                    value={selectedMullion.firstSizeMM}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      const clamped = Math.max(120, Math.min(selectedMullion.usableSpanMM - 120, val));
                      commitLayout(
                        updateSplitNode(layout, selectedNode.id, {
                          split_mm: clamped,
                          ratio: clamped / selectedMullion.usableSpanMM,
                        })
                      );
                    }}
                    className={`${fieldSm} font-mono tabular-nums`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      commitLayout(
                        updateSplitNode(layout, selectedNode.id, { split_mm: 0, ratio: 0.5 })
                      )
                    }
                    className={`${btn.secondary} h-9 px-2.5 text-[11px] whitespace-nowrap`}
                  >
                    %50 Eşitle
                  </button>
                </div>
                <div className="text-[10px] text-fg-subtle mt-1 font-mono">
                  Diğer taraf: {selectedMullion.usableSpanMM - selectedMullion.firstSizeMM} mm
                </div>
              </div>

              {selectedMullion.axis === 'vertical' && (
                <div>
                  <div className="text-[11px] font-semibold text-fg-subtle mb-1.5">Kayıt Tipi</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['standard', 'floating'] as const).map((mt) => (
                      <button
                        key={mt}
                        type="button"
                        onClick={() =>
                          commitLayout(updateSplitNode(layout, selectedNode.id, { mullion_type: mt }))
                        }
                        className={`py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          selectedMullion.mullionType === mt
                            ? 'bg-primary text-primary-fg border-primary'
                            : 'bg-surface border-line text-fg-muted hover:text-fg'
                        }`}
                      >
                        {mt === 'standard' ? 'Sabit Orta Kayıt' : 'Bini (Hareketli)'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  commitLayout(removeSplitNode(layout, selectedNode.id, 0));
                  setSelectedId(null);
                }}
                className="w-full h-9 rounded-xl border border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" /> Kaydı Sil (Birleştir)
              </button>
            </div>
          ) : (
            <div className={`${card} p-3.5 text-xs text-fg-muted space-y-2`}>
              <div className="font-bold text-fg">Nasıl Çizilir?</div>
              <ul className="space-y-1.5 text-[11px] leading-relaxed list-disc pl-4">
                <li>
                  Soldan <b>Dikey</b> veya <b>Yatay Kayıt</b> aracını seçip tuvalde bölmek istediğiniz
                  göze tıklayın.
                </li>
                <li>
                  Herhangi bir <b>kaydı fareyle sürükleyerek</b> ölçüsünü değiştirin veya kayda tıklayıp
                  net <b>mm</b> girin.
                </li>
                <li>
                  Bir <b>göze tıklayıp</b> açılım tipini, menteşe yönünü ve cam türünü belirleyin.
                </li>
                <li>
                  <b>Pozu Kaydet</b> dediğinizde proje havuzuna eklenir ve binanın her cephesinde
                  kullanılır.
                </li>
              </ul>
            </div>
          )}

          {/* Live Engineering Summary */}
          {computed && (
            <div className={`${card} p-3.5 space-y-2`}>
              <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-fg-subtle">
                Anlık Mühendislik Özeti
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded-xl bg-inset border border-line">
                  <div className="text-[10px] text-fg-subtle">Kasa Dış</div>
                  <div className="font-mono font-bold text-fg mt-0.5">
                    {computed.frameOuterW}×{computed.frameOuterH}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-inset border border-line">
                  <div className="text-[10px] text-fg-subtle">Kasa İç</div>
                  <div className="font-mono font-bold text-fg mt-0.5">
                    {computed.frameInnerW}×{computed.frameInnerH}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-inset border border-line">
                  <div className="text-[10px] text-fg-subtle">Net Cam</div>
                  <div className="font-mono font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                    {fmtM2(computed.totalGlassM2, 3)} m²
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-inset border border-line">
                  <div className="text-[10px] text-fg-subtle">Profil Metraj</div>
                  <div className="font-mono font-bold text-fg mt-0.5">
                    {computed.totalProfileMtul.toFixed(2)} mtül
                  </div>
                </div>
              </div>

              {computed.totalPanelM2 > 0 && (
                <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between text-xs">
                  <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    Sandviç Panel / Lambri
                  </span>
                  <span className="font-mono font-bold text-amber-800 dark:text-amber-200">
                    {fmtM2(computed.totalPanelM2, 3)} m²
                  </span>
                </div>
              )}

              {computed.warnings.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] space-y-1">
                  <div className="font-semibold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    İmalat Uyarıları
                  </div>
                  {computed.warnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Poz Accessories Quick Picker */}
          {accessoryCatalog.length > 0 && (
            <div className={`${card} p-3.5 space-y-2`}>
              <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-fg-subtle">
                Bağlı Aksesuarlar ({accessories.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {accessoryCatalog
                  .filter((c) =>
                    unitType === 'door'
                      ? c.recommended_for !== 'window'
                      : c.recommended_for !== 'wc_bath'
                  )
                  .slice(0, 10)
                  .map((c) => {
                    const active = accessories.some((a) => a.code === c.code);
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          if (active) {
                            setAccessories((prev) => prev.filter((a) => a.code !== c.code));
                          } else {
                            let qty = 1;
                            if (c.auto_measure === 'width_mtul') {
                              qty = Math.round((openingWidth / 1000) * 100) / 100;
                            } else if (c.auto_measure === 'area_m2') {
                              qty = Math.round(((openingWidth * openingHeight) / 1_000_000) * 100) / 100;
                            }
                            setAccessories((prev) => [
                              ...prev,
                              {
                                code: c.code,
                                name: c.name,
                                category: c.category,
                                unit: c.unit,
                                quantity: Math.max(0.1, qty),
                                unit_price: c.default_price,
                              },
                            ]);
                          }
                        }}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-all ${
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
