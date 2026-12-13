import type {
  AccessoryCatalogItem,
  AdminOverview,
  AuthResponse,
  DoorSubtype,
  Facade,
  OpeningType,
  PozTemplateWithCalc,
  PricingDefaults,
  Project,
  ProjectAccessory,
  ProjectStatus,
  ProjectSummary,
  PVCProfile,
  ShareResponse,
  ThresholdType,
  UnitType,
  UpsertPozTemplatePayload,
  UpsertProjectAccessoryPayload,
  User,
  WindowWithCalc,
} from '../types';

const TOKEN_KEY = 'framescan_token';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(
  url: string,
  options?: RequestInit,
  includeAuth = true
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (includeAuth) {
    const token = getAuthToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (res.status === 401 && includeAuth) {
    setAuthToken(null);
    window.dispatchEvent(new CustomEvent('framescan:unauthorized'));
  }

  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      false
    ),

  register: (payload: { name: string; email: string; password: string }) =>
    request<AuthResponse>(
      '/api/auth/register',
      { method: 'POST', body: JSON.stringify(payload) },
      false
    ),

  me: () => request<User>('/api/auth/me'),

  // Catalog & Settings & Projects
  listProfiles: () => request<PVCProfile[]>('/api/profiles'),
  listAccessoryCatalog: () => request<AccessoryCatalogItem[]>('/api/accessories/catalog'),
  getPricingDefaults: () => request<PricingDefaults>('/api/settings/pricing'),
  updatePricingDefaults: (payload: PricingDefaults) =>
    request<PricingDefaults>('/api/settings/pricing', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listProjects: () => request<Project[]>('/api/projects'),

  createProject: (payload: {
    name: string;
    customer: string;
    address: string;
    floor_count?: number;
    glass_price_per_m2?: number;
    panel_price_per_m2?: number;
    profile_price_per_mtul?: number;
    vat_rate?: number;
    notes?: string;
    default_profile_id?: number | null;
    default_color?: string;
  }) =>
    request<Project>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProject: (
    projectId: number,
    payload: {
      name: string;
      customer: string;
      address: string;
      glass_price_per_m2: number;
      panel_price_per_m2: number;
      profile_price_per_mtul: number;
      vat_rate: number;
      default_profile_id: number | null;
      default_color: string;
    }
  ) =>
    request<Project>(`/api/projects/${projectId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateProjectPricing: (
    projectId: number,
    payload: {
      glass_price_per_m2: number;
      panel_price_per_m2?: number;
      profile_price_per_mtul: number;
      vat_rate: number;
      accessory_prices?: { name: string; unit: string; unit_price: number }[];
    }
  ) =>
    request<Project>(`/api/projects/${projectId}/pricing`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateProjectDefaults: (
    projectId: number,
    payload: { default_profile_id: number | null; default_color: string }
  ) =>
    request<Project>(`/api/projects/${projectId}/defaults`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateProjectStatus: (projectId: number, status: ProjectStatus) =>
    request<Project>(`/api/projects/${projectId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),

  getProject: (id: number) => request<ProjectSummary>(`/api/projects/${id}`),

  deleteProject: (id: number) =>
    request<void>(`/api/projects/${id}`, { method: 'DELETE' }),

  addWindow: (
    projectId: number,
    payload: {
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
      hinge_side?: string;
      color?: string;
      unit_type?: UnitType;
      door_subtype?: DoorSubtype;
      threshold_type?: ThresholdType;
      sash_types?: string;
      layout_json?: string;
      accessories_json?: string;
      poz_template_id?: number;
      quantity: number;
    }
  ) =>
    request<WindowWithCalc>(`/api/projects/${projectId}/windows`, {
      method: 'POST',
      body: JSON.stringify({
        floor: 0,
        facade: 'Güney',
        axis_index: 1,
        ...payload,
      }),
    }),

  updateWindow: (
    projectId: number,
    windowId: number,
    payload: {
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
      hinge_side?: string;
      color?: string;
      unit_type?: UnitType;
      door_subtype?: DoorSubtype;
      threshold_type?: ThresholdType;
      sash_types?: string;
      layout_json?: string;
      accessories_json?: string;
      poz_template_id?: number;
      quantity: number;
    }
  ) =>
    request<WindowWithCalc>(`/api/projects/${projectId}/windows/${windowId}`, {
      method: 'PUT',
      body: JSON.stringify({
        floor: 0,
        facade: 'Güney',
        axis_index: 1,
        ...payload,
      }),
    }),

  deleteWindow: (projectId: number, windowId: number) =>
    request<void>(`/api/projects/${projectId}/windows/${windowId}`, {
      method: 'DELETE',
    }),

  bulkDeleteWindows: (projectId: number, windowIds: number[]) =>
    request<{ deleted: number }>(`/api/projects/${projectId}/windows/bulk-delete`, {
      method: 'POST',
      body: JSON.stringify({ window_ids: windowIds }),
    }),

  createPozTemplate: (projectId: number, payload: UpsertPozTemplatePayload) =>
    request<PozTemplateWithCalc>(`/api/projects/${projectId}/poz-templates`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePozTemplate: (projectId: number, templateId: number, payload: UpsertPozTemplatePayload) =>
    request<PozTemplateWithCalc>(`/api/projects/${projectId}/poz-templates/${templateId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deletePozTemplate: (projectId: number, templateId: number) =>
    request<void>(`/api/projects/${projectId}/poz-templates/${templateId}`, {
      method: 'DELETE',
    }),

  addProjectAccessory: (projectId: number, payload: UpsertProjectAccessoryPayload) =>
    request<ProjectAccessory>(`/api/projects/${projectId}/accessories`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProjectAccessory: (projectId: number, accId: number, payload: UpsertProjectAccessoryPayload) =>
    request<ProjectAccessory>(`/api/projects/${projectId}/accessories/${accId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteProjectAccessory: (projectId: number, accId: number) =>
    request<void>(`/api/projects/${projectId}/accessories/${accId}`, {
      method: 'DELETE',
    }),

  shareProject: (projectId: number) =>
    request<ShareResponse>(`/api/projects/${projectId}/share`, {
      method: 'POST',
    }),

  // Admin Dashboard & User Management
  adminOverview: () => request<AdminOverview>('/api/admin/overview'),

  adminCreateUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: 'user' | 'admin';
  }) =>
    request<User>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateUser: (id: number, payload: { name?: string; role?: 'user' | 'admin' }) =>
    request<User>(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminDeleteUser: (id: number) =>
    request<void>(`/api/admin/users/${id}`, { method: 'DELETE' }),

  // Public read-only endpoints (no auth)
  getSharedReport: (token: string) =>
    request<ProjectSummary>(`/api/share/${token}`, undefined, false),

  getProjectPDFUrl: (projectId: number) => {
    const token = getAuthToken();
    return token
      ? `/api/projects/${projectId}/pdf?token=${encodeURIComponent(token)}`
      : `/api/projects/${projectId}/pdf`;
  },

  getSharedPDFUrl: (token: string) => `/api/share/${token}/pdf`,
};
