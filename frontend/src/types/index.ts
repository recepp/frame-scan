export type Facade = 'Kuzey' | 'Güney' | 'Doğu' | 'Batı' | 'İç Mekan';

export type UnitType = 'window' | 'door';
export type DoorSubtype = '' | 'wc' | 'bathroom' | 'balcony' | 'exterior';
export type ThresholdType = 'frame' | 'aluminum' | 'none';
export type AccessoryUnit = 'adet' | 'mtul' | 'm2';

export interface AccessoryItem {
  code: string;
  name: string;
  category: string;
  unit: AccessoryUnit;
  quantity: number;
  unit_price: number;
}

export interface AccessoryCatalogItem {
  code: string;
  name: string;
  category: string;
  category_label: string;
  unit: AccessoryUnit;
  default_price: number;
  auto_measure: 'unit' | 'width_mtul' | 'area_m2';
  recommended_for: 'all' | 'window' | 'door' | 'wc_bath';
}

export interface ProjectAccessory {
  id: number;
  project_id: number;
  code: string;
  name: string;
  category: string;
  unit: AccessoryUnit;
  quantity: number;
  unit_price: number;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface UpsertProjectAccessoryPayload {
  code?: string;
  name: string;
  category?: string;
  unit: AccessoryUnit;
  quantity: number;
  unit_price: number;
  notes?: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  created_at: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type OpeningType =
  | 'fixed'
  | 'single_casement'
  | 'tilt_turn'
  | 'vasistas'
  | 'double_casement'
  | 'fixed_plus_sash'
  | 'french_single'
  | 'french_double'
  | 'french_triple'
  | 'triple_center_sash'
  | 'sliding_double'
  | 'custom_grid'
  | 'custom_layout';

export type LeafOpeningType =
  | 'fixed'
  | 'single_casement'
  | 'tilt_turn'
  | 'vasistas'
  | 'sliding'
  | 'panel';

export interface LayoutOverrides {
  frame_top_mm?: number;
  frame_bottom_mm?: number;
  frame_left_mm?: number;
  frame_right_mm?: number;
  sash_width_mm?: number;
  mullion_mm?: number;
}

export interface LayoutNode {
  id: string;
  kind: 'split' | 'leaf';
  axis?: 'vertical' | 'horizontal';
  ratio?: number;
  split_mm?: number;
  mullion_type?: 'standard' | 'floating';
  children?: [LayoutNode, LayoutNode];
  opening_type?: LeafOpeningType;
  hinge_side?: 'left' | 'right' | 'bottom';
  glass_type?: string;
  has_flyscreen?: boolean;
  overrides?: LayoutOverrides;
}

export interface MullionBar {
  node_id: string;
  axis: 'vertical' | 'horizontal';
  mullion_type: 'standard' | 'floating';
  length_mm: number;
  width_mm: number;
  rect_x: number;
  rect_y: number;
  rect_w: number;
  rect_h: number;
}

export interface PVCProfile {
  id: number;
  code: string;
  material: 'PVC' | 'Alüminyum' | string;
  brand: string;
  model: string;
  system_depth_mm: number;
  chambers: number;
  color_hex: string;
  wall_clearance_mm: number;
  frame_width_mm: number;
  sash_width_mm: number;
  sash_overlap_mm: number;
  mullion_width_mm: number;
  glass_clearance_mm: number;
  glass_rebate_mm: number;
  glass_thickness: string;
}

export type ProjectStatus = 'active' | 'completed';

export interface Project {
  id: number;
  name: string;
  customer: string;
  address: string;
  floor_count: number;
  glass_price_per_m2: number;
  panel_price_per_m2?: number;
  profile_price_per_mtul: number;
  vat_rate: number;
  notes: string;
  /** Profile series new windows start with; the user can still change it per window. */
  default_profile_id?: number | null;
  /** Profile colour code new windows start with. */
  default_color?: string;
  /** Workflow status: 'active' (Devam Eden) or 'completed' (Tamamlanan). */
  status?: ProjectStatus;
  share_token?: string;
  windows?: WindowItem[];
  created_at: string;
  updated_at: string;
}

export interface GlassPane {
  index: number;
  node_id?: string;
  role: string;
  width_mm: number;
  height_mm: number;
  area_m2: number;
  operable: boolean;
  bay_type?: string;
  hinge_side?: string;
  glass_type?: string;
  rect_x?: number;
  rect_y?: number;
  rect_w?: number;
  rect_h?: number;
  bay_x_mm?: number;
  bay_y_mm?: number;
  bay_w_mm?: number;
  bay_h_mm?: number;
}

export interface FormulaStep {
  label: string;
  expression: string;
  result_mm: number;
}

export interface CalculationResult {
  opening_width_mm: number;
  opening_height_mm: number;
  frame_outer_w_mm: number;
  frame_outer_h_mm: number;
  frame_inner_w_mm: number;
  frame_inner_h_mm: number;
  has_mullion: boolean;
  mullion_count: number;
  has_transom: boolean;
  lower_bay_height_mm: number;
  columns: number;
  mullion_width_mm: number;
  frame_mtul: number;
  mullion_mtul: number;
  sash_mtul: number;
  threshold_mtul?: number;
  total_profile_mtul: number;
  panes: GlassPane[];
  mullions?: MullionBar[];
  has_custom_layout?: boolean;
  single_window_m2: number;
  total_glass_m2: number;
  single_panel_m2?: number;
  total_panel_m2?: number;
  total_pane_count: number;
  formula_steps: FormulaStep[];
  opening_type_label: string;
}

export interface PricingLineItem {
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  total_price: number;
}

export interface PricingSummary {
  items: PricingLineItem[];
  accessory_items?: PricingLineItem[];
  total_frame_mtul: number;
  total_mullion_mtul: number;
  total_sash_mtul: number;
  total_profile_mtul: number;
  total_panel_area_m2?: number;
  profile_total_tl: number;
  glass_total_tl: number;
  panel_total_tl?: number;
  accessory_total_tl?: number;
  subtotal_tl: number;
  vat_rate: number;
  vat_amount_tl: number;
  grand_total_tl: number;
  without_glass_total_tl: number;
}

export interface WindowItem {
  id: number;
  project_id: number;
  label: string;
  floor: number;
  facade: Facade;
  axis_index: number;
  opening_width_mm: number;
  opening_height_mm: number;
  profile_id: number;
  profile?: PVCProfile;
  opening_type: OpeningType;
  column_count?: number;
  lower_transom_mm?: number;
  bay_config?: string;
  hinge_side: string;
  /** Profile colour code, see PROFILE_COLORS. */
  color?: string;
  unit_type?: UnitType;
  door_subtype?: DoorSubtype;
  threshold_type?: ThresholdType;
  /** CSV opening per operable sash of a preset, e.g. "single_casement,tilt_turn". */
  sash_types?: string;
  /** Custom Draw.io-style recursive layout tree JSON. */
  layout_json?: string;
  /** Attached accessories JSON array (AccessoryItem[]). */
  accessories_json?: string;
  /** Linked project poz template ID, if placed from the project poz pool. */
  poz_template_id?: number;
  quantity: number;
}

export interface PozTemplate {
  id: number;
  project_id: number;
  label: string;
  opening_width_mm: number;
  opening_height_mm: number;
  profile_id: number;
  profile?: PVCProfile;
  opening_type: OpeningType;
  column_count?: number;
  lower_transom_mm?: number;
  bay_config?: string;
  hinge_side: string;
  color?: string;
  unit_type?: UnitType;
  door_subtype?: DoorSubtype;
  threshold_type?: ThresholdType;
  sash_types?: string;
  layout_json?: string;
  accessories_json?: string;
}

export interface PozTemplateWithCalc extends PozTemplate {
  calculation: CalculationResult;
  placed_count: number;
}

export interface UpsertPozTemplatePayload {
  label: string;
  opening_width_mm: number;
  opening_height_mm: number;
  profile_id: number;
  opening_type: OpeningType;
  column_count?: number;
  lower_transom_mm?: number;
  bay_config?: string;
  hinge_side: string;
  color: string;
  unit_type?: UnitType;
  door_subtype?: DoorSubtype;
  threshold_type?: ThresholdType;
  sash_types?: string;
  layout_json?: string;
  accessories_json?: string;
  sync_windows?: boolean;
}

export interface WindowWithCalc extends WindowItem {
  calculation: CalculationResult;
}

export interface GlassCuttingGroup {
  width_mm: number;
  height_mm: number;
  count: number;
  unit_area_m2: number;
  total_area_m2: number;
  profile_name: string;
}

export interface ProjectSummary {
  project: Project;
  windows: WindowWithCalc[];
  poz_templates?: PozTemplateWithCalc[];
  project_accessories?: ProjectAccessory[];
  cutting_list: GlassCuttingGroup[];
  panel_cutting_list?: GlassCuttingGroup[];
  pricing: PricingSummary;
  total_window_units: number;
  total_door_units?: number;
  total_glass_panes: number;
  total_glass_area_m2: number;
  total_panel_area_m2?: number;
  total_opening_area_m2: number;
}

export interface ShareResponse {
  token: string;
  share_url: string;
  short_url: string;
}

export interface PricingDefaults {
  profile_price_per_mtul: number;
  glass_price_per_m2: number;
  panel_price_per_m2: number;
  vat_rate: number;
  accessory_prices: Record<string, number>;
}

export interface AdminUserRow extends User {
  project_count: number;
}

export interface AdminProjectRow {
  id: number;
  name: string;
  customer: string;
  address: string;
  floor_count: number;
  user_id?: number;
  owner_name: string;
  owner_email: string;
  window_count: number;
  total_window_units: number;
  total_glass_m2: number;
  total_profile_mtul: number;
  grand_total_tl: number;
  created_at: string;
}

export interface AdminOverview {
  total_users: number;
  total_projects: number;
  total_windows: number;
  total_glass_m2: number;
  total_revenue_tl: number;
  users: AdminUserRow[];
  projects: AdminProjectRow[];
}

export const FACADES: Facade[] = ['Güney', 'Kuzey', 'Doğu', 'Batı', 'İç Mekan'];

export function unitTypeLabel(unitType?: UnitType | string, doorSubtype?: DoorSubtype | string): string {
  if (unitType !== 'door') return 'Pencere';
  switch (doorSubtype) {
    case 'wc':
      return 'Tuvalet (WC) Kapısı';
    case 'bathroom':
      return 'Banyo Kapısı';
    case 'balcony':
      return 'Balkon Kapısı';
    case 'exterior':
      return 'PVC Dış Kapı';
    default:
      return 'PVC Kapı';
  }
}

export function thresholdTypeLabel(t?: ThresholdType | string): string {
  switch (t) {
    case 'aluminum':
      return 'Alüminyum Eşik';
    case 'none':
      return 'Eşiksiz';
    default:
      return '4 Taraf PVC Kasa';
  }
}

export function parseAccessories(raw?: string | null): AccessoryItem[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const OPENING_OPTIONS: { value: OpeningType; label: string }[] = [
  { value: 'fixed', label: 'Sabit Pencere' },
  { value: 'single_casement', label: 'Tek Açılım (Tek Kanat)' },
  { value: 'tilt_turn', label: 'Çift Açılım (Tek Kanat)' },
  { value: 'vasistas', label: 'Vasistas (Üstten Açılım)' },
  { value: 'double_casement', label: 'Çift Kanat + Orta Kayıt' },
  { value: 'fixed_plus_sash', label: 'Sabit + Açılır Kanat' },
  { value: 'triple_center_sash', label: 'Üç Gözlü (Sabit + Açılır + Sabit)' },
  { value: 'french_single', label: 'Fransız Balkon (Tek Kanat + Alt Sabit)' },
  { value: 'french_double', label: 'Fransız Balkon (Çift Kanat + Alt Sabit)' },
  { value: 'french_triple', label: 'Fransız Balkon (3 Göz + Alt Sabit)' },
  { value: 'custom_grid', label: 'Özel Çok Bölmeli / Fransız (1–6 Göz)' },
  { value: 'sliding_double', label: 'Sürme Sistem (Çift Kanat)' },
  { value: 'custom_layout', label: 'Özel Çizim (Poz Stüdyosu)' },
];


export interface ProfileColor {
  code: string;
  label: string;
  ral?: string;
  hex: string;
}

// Keep in sync with ProfileColors in backend/internal/domain/colors.go.
export const PROFILE_COLORS: ProfileColor[] = [
  { code: 'beyaz', label: 'Beyaz', ral: '9016', hex: '#F4F4F1' },
  { code: 'krem', label: 'Krem', ral: '9001', hex: '#E9E0D2' },
  { code: 'gri', label: 'Gri', ral: '7040', hex: '#9AA0A5' },
  { code: 'antrasit', label: 'Antrasit', ral: '7016', hex: '#383E42' },
  { code: 'siyah', label: 'Siyah', ral: '9005', hex: '#1C1C1C' },
  { code: 'eloksal', label: 'Eloksal (Gümüş)', ral: '9006', hex: '#A5A8A6' },
  { code: 'altin_mese', label: 'Altın Meşe', hex: '#B07A3A' },
  { code: 'ceviz', label: 'Ceviz', hex: '#5C3A21' },
];

export const DEFAULT_COLOR_CODE = 'beyaz';

/** Returns the colour for a code, falling back to white for unknown or missing codes. */
export function profileColor(code?: string | null): ProfileColor {
  return PROFILE_COLORS.find((c) => c.code === code) ?? PROFILE_COLORS[0];
}

export type SashType = 'single_casement' | 'tilt_turn' | 'vasistas';

export const SASH_TYPE_OPTIONS: { value: SashType; label: string }[] = [
  { value: 'single_casement', label: 'Tek Açılım' },
  { value: 'tilt_turn', label: 'Çift Açılım' },
  { value: 'vasistas', label: 'Vasistas' },
];

/**
 * Operable sashes (left to right) of preset opening types whose opening can be chosen per sash.
 * Keep in sync with OperableSashCount / defaultSashType in backend/internal/domain/calculator.go.
 */
export const PRESET_SASHES: Partial<Record<OpeningType, { names: string[]; defaults: SashType[] }>> = {
  double_casement: { names: ['Sol Kanat', 'Sağ Kanat'], defaults: ['single_casement', 'single_casement'] },
  french_double: { names: ['Üst Sol Kanat', 'Üst Sağ Kanat'], defaults: ['single_casement', 'single_casement'] },
  fixed_plus_sash: { names: ['Açılır Kanat'], defaults: ['single_casement'] },
  triple_center_sash: { names: ['Orta Kanat'], defaults: ['single_casement'] },
  french_single: { names: ['Üst Kanat'], defaults: ['tilt_turn'] },
  french_triple: { names: ['Üst Orta Kanat'], defaults: ['single_casement'] },
};

/** Body of POST /api/projects/{id}/windows. */
export interface NewWindowPayload {
  label: string;
  floor?: number;
  facade?: Facade;
  axis_index?: number;
  opening_width_mm: number;
  opening_height_mm: number;
  profile_id: number;
  opening_type: OpeningType;
  column_count?: number;
  lower_transom_mm?: number;
  bay_config?: string;
  hinge_side: string;
  color: string;
  unit_type?: UnitType;
  door_subtype?: DoorSubtype;
  threshold_type?: ThresholdType;
  sash_types?: string;
  layout_json?: string;
  accessories_json?: string;
  poz_template_id?: number;
  quantity: number;
}

/** A spot on the building: facade, floor (0 = zemin) and axis (1-based). */
export interface FacadeCell {
  facade: Facade;
  floor: number;
  axis_index: number;
}

/** Highest axis a window can be placed on. Keep in sync with validateWindowBounds in the backend. */
export const MAX_AXIS_INDEX = 12;

/** Copies a poz (everything but its position) to a new spot. */
export function payloadFromTemplate(tpl: WindowItem, cell: FacadeCell): NewWindowPayload {
  return {
    label: tpl.label,
    facade: cell.facade,
    floor: cell.floor,
    axis_index: cell.axis_index,
    opening_width_mm: tpl.opening_width_mm,
    opening_height_mm: tpl.opening_height_mm,
    profile_id: tpl.profile_id,
    opening_type: tpl.opening_type,
    column_count: tpl.column_count,
    lower_transom_mm: tpl.lower_transom_mm,
    bay_config: tpl.bay_config,
    hinge_side: tpl.hinge_side,
    color: tpl.color || DEFAULT_COLOR_CODE,
    unit_type: tpl.unit_type || 'window',
    door_subtype: tpl.door_subtype || '',
    threshold_type: tpl.threshold_type || 'frame',
    sash_types: tpl.sash_types,
    layout_json: tpl.layout_json,
    accessories_json: tpl.accessories_json,
    poz_template_id: tpl.poz_template_id,
    quantity: 1,
  };
}

/** Converts a persistent PozTemplateWithCalc into a WindowWithCalc compatible with PozPalette / FacadeVisualizer. */
export function windowLikeFromPozTemplate(tpl: PozTemplateWithCalc): WindowWithCalc {
  return {
    id: 0,
    project_id: tpl.project_id,
    label: tpl.label,
    floor: 0,
    facade: tpl.unit_type === 'door' && (tpl.door_subtype === 'wc' || tpl.door_subtype === 'bathroom') ? 'İç Mekan' : 'Güney',
    axis_index: 1,
    opening_width_mm: tpl.opening_width_mm,
    opening_height_mm: tpl.opening_height_mm,
    profile_id: tpl.profile_id,
    profile: tpl.profile,
    opening_type: tpl.opening_type,
    column_count: tpl.column_count,
    lower_transom_mm: tpl.lower_transom_mm,
    bay_config: tpl.bay_config,
    hinge_side: tpl.hinge_side,
    color: tpl.color || DEFAULT_COLOR_CODE,
    unit_type: tpl.unit_type || 'window',
    door_subtype: tpl.door_subtype || '',
    threshold_type: tpl.threshold_type || 'frame',
    sash_types: tpl.sash_types,
    layout_json: tpl.layout_json,
    accessories_json: tpl.accessories_json,
    poz_template_id: tpl.id,
    quantity: 1,
    calculation: tpl.calculation,
  };
}

/** One template window per poz code (the first window using it), sorted by code. */
export function pozTemplatesOf<T extends WindowItem>(windows: T[]): T[] {
  const seen = new Map<string, T>();
  for (const w of windows) {
    if (!seen.has(w.label)) seen.set(w.label, w);
  }
  return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label, 'tr', { numeric: true }));
}

/** Builds a local unplaced poz template for the palette until placed onto a facade cell. */
export function createDraftPozTemplate(
  projectId: number,
  payload: NewWindowPayload,
  profile?: PVCProfile
): WindowWithCalc {
  const isCustom = payload.opening_type === 'custom_grid' || (payload.column_count ?? 0) > 0;
  const hasTransom =
    payload.opening_type === 'french_single' ||
    payload.opening_type === 'french_double' ||
    payload.opening_type === 'french_triple' ||
    (isCustom && (payload.lower_transom_mm ?? 0) > 0);
  const cols = isCustom
    ? Math.max(1, payload.column_count || 4)
    : payload.opening_type === 'triple_center_sash' || payload.opening_type === 'french_triple'
    ? 3
    : payload.opening_type === 'double_casement' ||
      payload.opening_type === 'fixed_plus_sash' ||
      payload.opening_type === 'sliding_double' ||
      payload.opening_type === 'french_double'
    ? 2
    : 1;
  const paneCount = cols + (hasTransom ? 1 : 0);
  const panes: GlassPane[] = Array.from({ length: paneCount }, (_, idx) => ({
    index: idx + 1,
    role: hasTransom && idx === paneCount - 1 ? 'Alt Sabit' : 'Cam',
    width_mm: Math.round(payload.opening_width_mm / cols),
    height_mm: payload.opening_height_mm,
    area_m2: 0,
    operable: payload.opening_type !== 'fixed',
  }));
  const openingLabel =
    OPENING_OPTIONS.find((o) => o.value === payload.opening_type)?.label ?? payload.opening_type;

  return {
    id: 0,
    project_id: projectId,
    label: payload.label,
    floor: payload.floor ?? 0,
    facade: payload.facade ?? 'Güney',
    axis_index: payload.axis_index ?? 1,
    opening_width_mm: payload.opening_width_mm,
    opening_height_mm: payload.opening_height_mm,
    profile_id: payload.profile_id,
    profile,
    opening_type: payload.opening_type,
    column_count: payload.column_count,
    lower_transom_mm: payload.lower_transom_mm,
    bay_config: payload.bay_config,
    hinge_side: payload.hinge_side,
    color: payload.color,
    sash_types: payload.sash_types,
    quantity: 1,
    calculation: {
      opening_width_mm: payload.opening_width_mm,
      opening_height_mm: payload.opening_height_mm,
      frame_outer_w_mm: payload.opening_width_mm,
      frame_outer_h_mm: payload.opening_height_mm,
      frame_inner_w_mm: payload.opening_width_mm,
      frame_inner_h_mm: payload.opening_height_mm,
      has_mullion: cols > 1,
      mullion_count: Math.max(0, cols - 1),
      has_transom: hasTransom,
      lower_bay_height_mm: payload.lower_transom_mm ?? 0,
      columns: cols,
      mullion_width_mm: profile?.mullion_width_mm ?? 78,
      frame_mtul: 0,
      mullion_mtul: 0,
      sash_mtul: 0,
      total_profile_mtul: 0,
      panes,
      single_window_m2: 0,
      total_glass_m2: 0,
      total_pane_count: paneCount,
      formula_steps: [],
      opening_type_label: openingLabel,
    },
  };
}
