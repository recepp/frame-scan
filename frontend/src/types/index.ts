export type Facade = 'Kuzey' | 'Güney' | 'Doğu' | 'Batı';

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
  | 'fixed_plus_sash';

export interface PVCProfile {
  id: number;
  code: string;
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
  glass_thickness: string;
}

export interface Project {
  id: number;
  name: string;
  customer: string;
  address: string;
  floor_count: number;
  notes: string;
  share_token?: string;
  windows?: WindowItem[];
  created_at: string;
  updated_at: string;
}

export interface GlassPane {
  index: number;
  role: string;
  width_mm: number;
  height_mm: number;
  area_m2: number;
  operable: boolean;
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
  mullion_width_mm: number;
  panes: GlassPane[];
  single_window_m2: number;
  total_glass_m2: number;
  total_pane_count: number;
  formula_steps: FormulaStep[];
  opening_type_label: string;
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
  hinge_side: string;
  quantity: number;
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
  cutting_list: GlassCuttingGroup[];
  total_window_units: number;
  total_glass_panes: number;
  total_glass_area_m2: number;
  total_opening_area_m2: number;
}

export interface ShareResponse {
  token: string;
  share_url: string;
  short_url: string;
}

export const FACADES: Facade[] = ['Güney', 'Kuzey', 'Doğu', 'Batı'];

export const OPENING_OPTIONS: { value: OpeningType; label: string }[] = [
  { value: 'fixed', label: 'Sabit Pencere' },
  { value: 'single_casement', label: 'Tek Açılım (Tek Kanat)' },
  { value: 'tilt_turn', label: 'Çift Açılım (Tek Kanat)' },
  { value: 'vasistas', label: 'Vasistas (Üstten Açılım)' },
  { value: 'double_casement', label: 'Çift Kanat + Orta Kayıt' },
  { value: 'fixed_plus_sash', label: 'Sabit + Açılır Kanat' },
];

