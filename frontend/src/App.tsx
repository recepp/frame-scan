import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { BrowserRouter, Routes, Route, useSearchParams } from 'react-router-dom';
import {
  FileDown,
  Share2,
  Copy,
  Check,
  ExternalLink,
  ListChecks,
  Shield,
  Home,
  Scissors,
  DollarSign,
  CheckCircle2,
  Clock,
  RotateCcw,
  User as UserIcon,
  MapPin,
  Send,
  PenTool,
  X,
} from 'lucide-react';
import { api, getAuthToken, setAuthToken } from './api/client';
import type {
  AccessoryCatalogItem,
  Facade,
  NewWindowPayload,
  OpeningType,
  PricingDefaults,
  Project,
  ProjectStatus,
  ProjectSummary,
  PVCProfile,
  UpsertPozTemplatePayload,
  UpsertProjectAccessoryPayload,
  User,
  WindowWithCalc,
} from './types';
import type { StarterPresetId } from './utils/layoutEngine';
import { DEFAULT_COLOR_CODE } from './types';
import { ProjectListPanel, type FilterTab } from './components/ProjectListPanel';
import { WindowDetailPanel } from './components/WindowDetailPanel';
import { WindowFormModal } from './components/WindowFormModal';
import { PozStudio, type DoorStudioDraft, type WindowStudioDraft } from './components/PozStudio';
import { GlassSummaryTable } from './components/GlassSummaryTable';
import { PricingSummaryCard } from './components/PricingSummaryCard';
import { ShareReportView } from './components/ShareReportView';
import { LoginView } from './components/LoginView';
import { AdminDashboard } from './components/AdminDashboard';
import { HomeDashboard } from './components/HomeDashboard';
import { NewProjectModal } from './components/NewProjectModal';
import { EditProjectModal, type UpdateProjectPayload } from './components/EditProjectModal';
import { SettingsMenu } from './components/SettingsMenu';
import { DefaultPricesModal } from './components/DefaultPricesModal';
import { ProjectSwitcher } from './components/ProjectSwitcher';
import { Footer } from './components/Footer';
import { LogoMark } from './components/Brand';
import { ConfirmProvider, useConfirm } from './components/ConfirmDialog';
import { fmtM2 } from './utils/format';
import { btn, card } from './ui';

type AppView = 'home' | 'project' | 'admin';
type ProjectTab = 'design' | 'cutting' | 'pricing' | 'delivery';

const PROJECT_TABS: {
  id: ProjectTab;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'design', label: 'Doğrama & Aksesuar Listesi', shortLabel: 'Liste', icon: ListChecks },
  { id: 'cutting', label: 'Cam Kesim & Pozlar', shortLabel: 'Kesim & Poz', icon: Scissors },
  { id: 'pricing', label: 'Fiyat & Teklif', shortLabel: 'Teklif', icon: DollarSign },
  { id: 'delivery', label: 'Paylaşım & Teslim', shortLabel: 'Teslim', icon: Send },
];

const fmtTL = (v: number) =>
  new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

const VALID_TABS: ProjectTab[] = ['design', 'cutting', 'pricing', 'delivery'];

function parseInitialNav(params: URLSearchParams): {
  view: AppView;
  projectId: number | null;
  tab: ProjectTab;
} {
  const rawView = params.get('view');
  const rawProject = params.get('project');
  const rawTab = params.get('tab');

  const tab: ProjectTab = VALID_TABS.includes(rawTab as ProjectTab)
    ? (rawTab as ProjectTab)
    : 'design';

  const parsedId = rawProject ? Number(rawProject) : NaN;
  if (Number.isInteger(parsedId) && parsedId > 0) {
    return { view: 'project', projectId: parsedId, tab };
  }
  if (rawView === 'admin') {
    return { view: 'admin', projectId: null, tab };
  }
  return { view: 'home', projectId: null, tab };
}

const WorkspacePage: React.FC = () => {
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialNav = useMemo(() => parseInitialNav(searchParams), []);

  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [profiles, setProfiles] = useState<PVCProfile[]>([]);
  const [accessoryCatalog, setAccessoryCatalog] = useState<AccessoryCatalogItem[]>([]);
  const [pricingDefaults, setPricingDefaults] = useState<PricingDefaults | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);

  // Navigation flow state: Home Dashboard -> Project (with 4 workflow tabs) | Admin
  const [view, setView] = useState<AppView>(initialNav.view);
  const [activeProjectId, setActiveProjectId] = useState<number | null>(initialNav.projectId);
  const [projectTab, setProjectTab] = useState<ProjectTab>(initialNav.tab);

  const [summary, setSummary] = useState<ProjectSummary | null>(null);
  const loadedProjectIdRef = useRef<number | null>(null);
  const [selectedWindow, setSelectedWindow] = useState<WindowWithCalc | null>(null);
  const [listFilter, setListFilter] = useState<FilterTab>('all');

  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [showDefaultPricesModal, setShowDefaultPricesModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [showWindowModal, setShowWindowModal] = useState(false);
  const [showPozStudio, setShowPozStudio] = useState(false);
  const [studioMode, setStudioMode] = useState<'window' | 'door'>('window');
  const [studioWindowDraft, setStudioWindowDraft] = useState<WindowStudioDraft | null>(null);
  const [studioDoorDraft, setStudioDoorDraft] = useState<DoorStudioDraft | null>(null);
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);
  const [studioInitialPreset, setStudioInitialPreset] = useState<StarterPresetId | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener('framescan:unauthorized', onUnauthorized);

    if (!getAuthToken()) {
      setAuthChecked(true);
      return () => window.removeEventListener('framescan:unauthorized', onUnauthorized);
    }

    api
      .me()
      .then((u) => setUser(u))
      .catch(() => {
        setAuthToken(null);
        setUser(null);
      })
      .finally(() => setAuthChecked(true));

    return () => window.removeEventListener('framescan:unauthorized', onUnauthorized);
  }, []);

  const loadInitial = useCallback(async () => {
    if (!user) return;
    try {
      const [profs, projs, accCat, defaults] = await Promise.all([
        api.listProfiles(),
        api.listProjects(),
        api.listAccessoryCatalog().catch(() => [] as AccessoryCatalogItem[]),
        api.getPricingDefaults().catch(() => null),
      ]);
      setProfiles(profs);
      setProjects(projs);
      setAccessoryCatalog(accCat);
      if (defaults) setPricingDefaults(defaults);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Veriler yüklenemedi');
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadInitial();
    }
  }, [user, loadInitial]);

  const loadProjectSummary = useCallback(async (projectId: number) => {
    try {
      const data = await api.getProject(projectId);
      loadedProjectIdRef.current = projectId;
      setSummary(data);
      setShareUrl(
        data.project.share_token
          ? `${window.location.origin}/share/${data.project.share_token}`
          : null
      );
      setSelectedWindow((prev) => {
        if (!prev) return data.windows[0] ?? null;
        return data.windows.find((w) => w.id === prev.id) ?? data.windows[0] ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje detayı alınamadı');
      if (loadedProjectIdRef.current !== projectId) {
        setActiveProjectId(null);
        setView('home');
      }
    }
  }, []);

  useEffect(() => {
    if (user && view === 'admin' && user.role !== 'admin') {
      setView('home');
    }
  }, [user, view]);

  useEffect(() => {
    if (!user) return;
    if (activeProjectId !== null) {
      loadProjectSummary(activeProjectId);
    } else {
      loadedProjectIdRef.current = null;
      setSummary(null);
      setSelectedWindow(null);
      setShareUrl(null);
    }
  }, [user, activeProjectId, loadProjectSummary]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (view === 'project' && activeProjectId !== null) {
      next.set('project', String(activeProjectId));
      next.set('tab', projectTab);
    } else if (view === 'admin') {
      next.set('view', 'admin');
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [view, activeProjectId, projectTab, searchParams, setSearchParams]);

  const openProject = (projectId: number, tab: ProjectTab = 'design') => {
    setActiveProjectId(projectId);
    setProjectTab(tab);
    setListFilter('all');
    setView('project');
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goHome = () => {
    setView('home');
    setError(null);
    void loadInitial();
  };

  const handleCreateProject = async (payload: {
    name: string;
    customer: string;
    address: string;
    profile_price_per_mtul: number;
    glass_price_per_m2: number;
    panel_price_per_m2: number;
    vat_rate: number;
    default_profile_id: number | null;
    default_color: string;
  }) => {
    const created = await api.createProject(payload);
    setProjects((prev) => [created, ...prev]);
    openProject(created.id, 'design');
  };

  const handleSavePricingDefaults = async (payload: PricingDefaults) => {
    const updated = await api.updatePricingDefaults(payload);
    setPricingDefaults(updated);
    const refreshedCatalog = await api
      .listAccessoryCatalog()
      .catch(() => accessoryCatalog);
    setAccessoryCatalog(refreshedCatalog);
  };

  const handleToggleProjectStatus = async (project: Project, nextStatus: ProjectStatus) => {
    setStatusBusy(true);
    setError(null);
    try {
      const updated = await api.updateProjectStatus(project.id, nextStatus);
      setProjects((prev) =>
        prev.map((p) => (p.id === updated.id ? { ...p, status: updated.status } : p))
      );
      if (summary && summary.project.id === updated.id) {
        setSummary((prev) =>
          prev ? { ...prev, project: { ...prev.project, status: updated.status } } : prev
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje durumu güncellenemedi');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleUpdateProject = async (projectId: number, payload: UpdateProjectPayload) => {
    const updated = await api.updateProject(projectId, payload);
    setProjects((prev) =>
      prev.map((p) => (p.id === updated.id ? { ...p, ...updated, windows: p.windows } : p))
    );
    if (summary && summary.project.id === updated.id) {
      await loadProjectSummary(updated.id);
    }
  };

  const handleDeleteProject = async (project: Project): Promise<boolean> => {
    const ok = await confirm({
      title: 'Şantiye silinsin mi?',
      message: (
        <>
          <b className="text-fg">{project.name}</b> ve içindeki tüm pencereler silinecek. Bu işlem geri alınamaz.
        </>
      ),
      confirmText: 'Sil',
      danger: true,
    });
    if (!ok) return false;
    try {
      await api.deleteProject(project.id);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      if (activeProjectId === project.id) {
        setActiveProjectId(null);
        setView('home');
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje silinemedi');
      return false;
    }
  };

  const handleAddWindow = async (payload: {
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
    sash_types?: string;
    quantity: number;
  }) => {
    if (!activeProjectId) return;
    const created = await api.addWindow(activeProjectId, payload);
    await loadProjectSummary(activeProjectId);
    setSelectedWindow(created);
  };

  const handleDeleteWindow = async (windowId: number) => {
    if (!activeProjectId) return;
    await api.deleteWindow(activeProjectId, windowId);
    await loadProjectSummary(activeProjectId);
  };

  const handleQuickAddWindowOrDoor = async (payload: NewWindowPayload) => {
    if (!activeProjectId) return;
    const created = await api.addWindow(activeProjectId, payload);
    await loadProjectSummary(activeProjectId);
    setSelectedWindow(created);
  };

  const handleUpdateWindow = async (windowId: number, payload: NewWindowPayload) => {
    if (!activeProjectId) return;
    const updated = await api.updateWindow(activeProjectId, windowId, payload);
    await loadProjectSummary(activeProjectId);
    setSelectedWindow(updated);
  };

  const handleAddProjectAccessory = async (payload: UpsertProjectAccessoryPayload) => {
    if (!activeProjectId) return;
    await api.addProjectAccessory(activeProjectId, payload);
    await loadProjectSummary(activeProjectId);
  };

  const handleDeleteProjectAccessory = async (accId: number) => {
    if (!activeProjectId) return;
    await api.deleteProjectAccessory(activeProjectId, accId);
    await loadProjectSummary(activeProjectId);
  };

  const handleSavePozTemplate = async (
    payload: UpsertPozTemplatePayload,
    editId: number | null
  ) => {
    if (!activeProjectId) throw new Error('Proje seçilmedi');
    const saved = editId
      ? await api.updatePozTemplate(activeProjectId, editId, payload)
      : await api.createPozTemplate(activeProjectId, payload);
    await loadProjectSummary(activeProjectId);
    return saved;
  };

  const handleDeletePozTemplate = async (templateId: number) => {
    if (!activeProjectId) return;
    const tpl = (summary?.poz_templates ?? []).find((t) => t.id === templateId);
    const ok = await confirm({
      title: `${tpl?.label ?? 'Poz'} şablonu silinsin mi?`,
      message: 'Şablon proje poz havuzundan kaldırılacak (listeye eklenmiş mevcut pencereler korunur).',
      confirmText: 'Sil',
      danger: true,
    });
    if (!ok) return;
    await api.deletePozTemplate(activeProjectId, templateId);
    await loadProjectSummary(activeProjectId);
  };

  const handleUpdatePricing = async (payload: {
    glass_price_per_m2: number;
    panel_price_per_m2?: number;
    profile_price_per_mtul: number;
    vat_rate: number;
    accessory_prices?: { name: string; unit: string; unit_price: number }[];
  }) => {
    if (!activeProjectId) return;
    await api.updateProjectPricing(activeProjectId, payload);
    await loadProjectSummary(activeProjectId);
  };

  const handleShare = async () => {
    if (!activeProjectId) return;
    try {
      const res = await api.shareProject(activeProjectId);
      const fullUrl = `${window.location.origin}${res.share_url}`;
      setShareUrl(fullUrl);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(fullUrl).catch(() => {});
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Paylaşım linki üretilemedi');
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setProjects([]);
    setSummary(null);
    setActiveProjectId(null);
    setSelectedWindow(null);
    setView('home');
  };

  if (!authChecked) {
    return (
      <div className="min-h-dvh bg-canvas flex flex-col items-center justify-center gap-3 text-fg-muted text-sm">
        <LogoMark className="w-10 h-10 animate-pulse" />
        <span>Oturum kontrol ediliyor...</span>
      </div>
    );
  }

  if (!user) {
    return <LoginView onAuthenticated={(u) => setUser(u)} />;
  }

  const nextWindowLabel = (() => {
    const maxNo = [...(summary?.windows ?? []), ...(summary?.poz_templates ?? [])].reduce((max, w) => {
      const m = /^P-(\d+)$/i.exec(w.label.trim());
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    return `P-${String(maxNo + 1).padStart(2, '0')}`;
  })();

  const nextDoorLabel = (() => {
    const maxNo = [...(summary?.windows ?? []), ...(summary?.poz_templates ?? [])].reduce((max, w) => {
      const m = /^K-(\d+)$/i.exec(w.label.trim());
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    return `K-${String(maxNo + 1).padStart(2, '0')}`;
  })();

  const projectCompleted = summary?.project.status === 'completed';

  return (
    <div className="min-h-dvh bg-canvas text-fg flex flex-col overflow-x-hidden">
      {/* Top Navbar */}
      <header className="border-b border-line bg-surface/85 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 h-15 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={goHome}
              className="flex items-center gap-2.5 cursor-pointer group shrink-0"
              title="Ana Sayfaya Dön"
            >
              <LogoMark className="w-8 h-8 group-hover:scale-105 transition-transform" />
              <span
                className={`font-bold text-[15px] tracking-tight text-fg ${
                  view === 'project' ? 'hidden sm:inline' : ''
                }`}
              >
                FrameScan
              </span>
            </button>

            <span className="text-line-strong hidden sm:inline">/</span>

            {/* Navigation Breadcrumb / Project Switcher */}
            {view === 'home' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent-soft text-accent text-xs font-semibold">
                <Home className="w-3.5 h-3.5" /> Ana Sayfa
              </span>
            )}

            {view === 'project' && (
              <ProjectSwitcher
                projects={projects}
                activeProjectId={activeProjectId}
                onSelect={(nextId) => openProject(nextId, projectTab)}
              />
            )}

            {view === 'admin' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent-soft text-accent text-xs font-semibold">
                <Shield className="w-3.5 h-3.5" /> Yönetim Paneli
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Admin Toggle */}
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  if (view === 'admin') {
                    goHome();
                  } else {
                    setView('admin');
                  }
                }}
                className={view === 'admin' ? btn.accent : btn.ghost}
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{view === 'admin' ? 'Ana Sayfa' : 'Yönetim'}</span>
              </button>
            )}

            <div
              className={`flex items-center gap-1.5 ${
                user.role === 'admin' ? 'sm:pl-2.5 sm:ml-1 sm:border-l border-line' : ''
              }`}
            >
              <SettingsMenu
                user={user}
                onOpenDefaultPrices={() => setShowDefaultPricesModal(true)}
                onLogout={handleLogout}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-[1600px] w-full mx-auto flex-1 px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {error && (
          <div className="px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs flex justify-between items-center gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="font-semibold underline cursor-pointer shrink-0">
              Kapat
            </button>
          </div>
        )}

        {/* VIEW 1: ADMIN */}
        {view === 'admin' && user.role === 'admin' && (
          <AdminDashboard
            currentUser={user}
            onOpenProject={(projId) => {
              void loadInitial();
              openProject(projId, 'design');
            }}
          />
        )}

        {/* VIEW 2: HOME DASHBOARD */}
        {view === 'home' && (
          <HomeDashboard
            user={user}
            projects={projects}
            profiles={profiles}
            onOpenProject={(id) => openProject(id, 'design')}
            onNewProject={() => setShowNewProjectModal(true)}
            onToggleStatus={handleToggleProjectStatus}
            onEditProject={(p) => setEditingProject(p)}
          />
        )}

        {/* VIEW 3: PROJECT WORKSPACE WITH TABS FLOW */}
        {view === 'project' && (
          !summary ? (
            <div className={`${card} p-12 text-center text-sm text-fg-muted`}>
              Proje verileri yükleniyor...
            </div>
          ) : (
            <div className="space-y-5 animate-[fs-fade_160ms_ease-out]">
              {/* Project Header Card */}
              <section className={`${card} overflow-hidden`}>
                <div className="px-3 py-2.5 sm:p-5 flex flex-wrap items-start sm:items-center justify-between gap-2 sm:gap-4">
                  <div className="min-w-0 w-full sm:w-auto">
                    <div className="flex items-center justify-between sm:justify-start sm:flex-wrap gap-2 sm:gap-2.5">
                      <h1 className="text-[15px] sm:text-2xl font-bold tracking-tight text-fg truncate">
                        {summary.project.name}
                      </h1>
                      {(() => {
                        const projProf =
                          profiles.find((p) => p.id === summary.project.default_profile_id) ??
                          profiles[0];
                        return projProf ? (
                          <span className="inline-flex items-center px-1.5 sm:px-2 py-0.5 rounded-md bg-accent-soft border border-accent/20 text-[10px] sm:text-[11px] font-semibold text-accent shrink-0 max-w-[48%] sm:max-w-none truncate">
                            {projProf.brand} {projProf.model}
                          </span>
                        ) : null;
                      })()}
                    </div>

                    {(summary.project.address ||
                      (summary.project.customer &&
                        summary.project.customer !== summary.project.name)) && (
                      <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-0.5 sm:gap-y-1 text-[11px] sm:text-xs text-fg-muted mt-1 sm:mt-1.5">
                        {summary.project.customer && summary.project.customer !== summary.project.name && (
                          <span className="inline-flex items-center gap-1 sm:gap-1.5 truncate">
                            <UserIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-fg-subtle shrink-0" />
                            <span className="truncate">{summary.project.customer}</span>
                          </span>
                        )}
                        {summary.project.address && (
                          <span className="inline-flex items-center gap-1 sm:gap-1.5 truncate">
                            <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-fg-subtle shrink-0" />
                            <span className="truncate">{summary.project.address}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Project Flow Tab Bar */}
              <nav
                aria-label="Proje akış sekmeleri"
                className={`${card} p-1.5 grid grid-cols-4 sm:flex items-center gap-1.5`}
              >
                {PROJECT_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = projectTab === tab.id;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      title={tab.label}
                      aria-label={tab.label}
                      onClick={() => setProjectTab(tab.id)}
                      className={`sm:flex-1 px-2 sm:px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center sm:gap-2 cursor-pointer transition-all whitespace-nowrap ${
                        active
                          ? 'bg-primary text-primary-fg shadow-xs'
                          : 'text-fg-muted hover:text-fg hover:bg-hover'
                      }`}
                    >
                      <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                      <span className="hidden sm:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </nav>

              {/* TAB 1: DOĞRAMA & AKSESUAR LİSTESİ */}
              {projectTab === 'design' && (
                <section className="space-y-4">
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                    <div className="xl:col-span-8 min-w-0">
                      <ProjectListPanel
                        summary={summary}
                        profiles={profiles}
                        accessoryCatalog={accessoryCatalog}
                        selectedWindowId={selectedWindow?.id ?? null}
                        filter={listFilter}
                        onFilterChange={setListFilter}
                        onSelectWindow={(w) => setSelectedWindow(w)}
                        onOpenPozStudio={(draft) => {
                          setEditingTemplateId(null);
                          setStudioMode('window');
                          setStudioWindowDraft(draft ?? null);
                          setStudioDoorDraft(null);
                          setStudioInitialPreset(draft ? null : 'double');
                          setShowPozStudio(true);
                        }}
                        onOpenDoorStudio={(draft) => {
                          setEditingTemplateId(null);
                          setStudioMode('door');
                          setStudioWindowDraft(null);
                          setStudioDoorDraft(draft);
                          setStudioInitialPreset(null);
                          setShowPozStudio(true);
                        }}
                        onQuickAddWindowOrDoor={handleQuickAddWindowOrDoor}
                        onUpdateWindow={handleUpdateWindow}
                        onDeleteWindow={async (id) => {
                          const w = summary.windows.find((x) => x.id === id);
                          const unitWord = w?.unit_type === 'door' ? 'kapı' : 'pencere';
                          const dim = w ? `${w.opening_width_mm}×${w.opening_height_mm} mm` : '';
                          const ok = await confirm({
                            title: `${w?.label ?? 'Kayıt'} silinsin mi?`,
                            message: dim ? `${dim} ölçüsündeki ${unitWord} listeden silinecek.` : undefined,
                            confirmText: 'Sil',
                            danger: true,
                          });
                          if (!ok) return;
                          try {
                            await handleDeleteWindow(id);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Silme işlemi başarısız');
                          }
                        }}
                        onBulkDeleteWindows={async (windowIds) => {
                          if (!activeProjectId || windowIds.length === 0) return;
                          const ok = await confirm({
                            title: `${windowIds.length} kayıt silinsin mi?`,
                            message: `Seçilen ${windowIds.length} doğrama listeden kalıcı olarak silinecek.`,
                            confirmText: `${windowIds.length} Kaydı Sil`,
                            danger: true,
                          });
                          if (!ok) return;
                          try {
                            await api.bulkDeleteWindows(activeProjectId, windowIds);
                            if (selectedWindow && windowIds.includes(selectedWindow.id)) {
                              setSelectedWindow(null);
                            }
                            await loadProjectSummary(activeProjectId);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Toplu silme başarısız');
                          }
                        }}
                        onAddProjectAccessory={handleAddProjectAccessory}
                        onDeleteProjectAccessory={async (accId) => {
                          const acc = (summary.project_accessories ?? []).find((a) => a.id === accId);
                          const ok = await confirm({
                            title: `${acc?.name ?? 'Aksesuar'} silinsin mi?`,
                            confirmText: 'Sil',
                            danger: true,
                          });
                          if (!ok) return;
                          try {
                            await handleDeleteProjectAccessory(accId);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Aksesuar silinemedi');
                          }
                        }}
                      />
                    </div>

                    {listFilter !== 'accessory' && (
                      <div className="xl:col-span-4 min-w-0">
                        <WindowDetailPanel
                          layout="stacked"
                          windowItem={selectedWindow}
                          onDelete={async (id) => {
                            const w = summary.windows.find((x) => x.id === id);
                            const dim = w ? `${w.opening_width_mm}×${w.opening_height_mm} mm` : '';
                            const ok = await confirm({
                              title: `${w?.label ?? 'Pencere'} silinsin mi?`,
                              message: dim ? `${dim} ölçüsündeki pencere listeden silinecek.` : undefined,
                              confirmText: 'Sil',
                              danger: true,
                            });
                            if (ok) await handleDeleteWindow(id);
                          }}
                        />
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* TAB 2: CAM KESİM & POZLAR */}
              {projectTab === 'cutting' && (
                <section>
                  <GlassSummaryTable
                    summary={summary}
                    selectedWindowId={selectedWindow?.id ?? null}
                    onSelectWindow={(w) => setSelectedWindow(w)}
                  />
                </section>
              )}

              {/* TAB 3: FİYAT & TEKLİF */}
              {projectTab === 'pricing' && (
                <section>
                  <PricingSummaryCard
                    summary={summary}
                    onUpdatePricing={handleUpdatePricing}
                  />
                </section>
              )}

              {/* TAB 4: PAYLAŞIM & TESLİM */}
              {projectTab === 'delivery' && (
                <section className="max-w-3xl mx-auto">
                  <div className={`${card} overflow-hidden divide-y divide-line`}>
                    {/* Compact Project Totals Strip */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line bg-inset/35">
                      <div className="px-6 py-4">
                        <div className="text-[11px] font-medium text-fg-subtle">Toplam Profil</div>
                        <div className="text-base font-bold font-mono tabular-nums text-fg mt-0.5">
                          {fmtTL(summary.pricing.total_profile_mtul)}{' '}
                          <span className="text-xs font-normal text-fg-subtle">mtül</span>
                        </div>
                      </div>
                      <div className="px-6 py-4">
                        <div className="text-[11px] font-medium text-fg-subtle">Toplam Net Cam</div>
                        <div className="text-base font-bold font-mono tabular-nums text-fg mt-0.5">
                          {fmtM2(summary.total_glass_area_m2)}{' '}
                          <span className="text-xs font-normal text-fg-subtle">m²</span>
                        </div>
                      </div>
                      <div className="px-6 py-4">
                        <div className="text-[11px] font-medium text-fg-subtle">Genel Toplam (KDV Dahil)</div>
                        <div className="text-base font-bold font-mono tabular-nums text-accent mt-0.5">
                          {fmtTL(summary.pricing.grand_total_tl)}{' '}
                          <span className="text-xs font-semibold">TL</span>
                        </div>
                      </div>
                    </div>

                    {/* Row 1: PDF Report */}
                    <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span className="hidden sm:inline-flex w-9 h-9 rounded-xl bg-inset border border-line text-fg-muted items-center justify-center shrink-0 mt-0.5">
                          <FileDown className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-fg">Teknik PDF Kesim Raporu</h3>
                          <p className="text-xs text-fg-muted mt-0.5">
                            <span className="hidden sm:inline">
                              Üretim ve müşteri sunumu için cam kesim ölçüleri ve teklif özeti
                            </span>
                            <span className="sm:hidden">Kesim ölçüleri ve teklif özeti</span>
                          </p>
                        </div>
                      </div>
                      <a
                        href={api.getProjectPDFUrl(summary.project.id)}
                        target="_blank"
                        rel="noreferrer"
                        className={`${btn.primary} shrink-0`}
                      >
                        <FileDown className="w-3.5 h-3.5" /> PDF İndir
                      </a>
                    </div>

                    {/* Row 2: Shareable Client Link */}
                    <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <span className="hidden sm:inline-flex w-9 h-9 rounded-xl bg-inset border border-line text-fg-muted items-center justify-center shrink-0 mt-0.5">
                          <Share2 className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-fg">Canlı Müşteri Rapor Linki</h3>
                          <p className="text-xs text-fg-muted mt-0.5">
                            <span className="hidden sm:inline">
                              Giriş gerektirmeyen salt-okunur doğrama listesi, cam/panel ölçüleri ve teklif görünümü
                            </span>
                            <span className="sm:hidden">Girişsiz liste ve teklif paylaşımı</span>
                          </p>
                        </div>
                      </div>
                      <div
                        className={`${
                          shareUrl ? 'grid grid-cols-2' : 'flex'
                        } sm:flex items-center gap-2 w-full sm:w-auto shrink-0`}
                      >
                        {shareUrl ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(shareUrl).catch(() => {});
                                setCopied(true);
                                setTimeout(() => setCopied(false), 2000);
                              }}
                              title={copied ? 'Kopyalandı' : 'Linki Kopyala'}
                              aria-label="Linki Kopyala"
                              className={`${btn.secondary} w-full sm:w-8.5 sm:px-0 sm:shadow-none sm:bg-surface/60 sm:text-fg-muted`}
                            >
                              {copied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span className="sm:hidden">{copied ? 'Kopyalandı' : 'Kopyala'}</span>
                            </button>
                            <a
                              href={shareUrl}
                              target="_blank"
                              rel="noreferrer"
                              className={`${btn.secondary} w-full sm:w-auto`}
                            >
                              Aç <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={handleShare}
                            className={`${btn.secondary} w-full sm:w-auto`}
                          >
                            <Share2 className="w-3.5 h-3.5" /> Link Oluştur
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Row 3: Project Status */}
                    <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className={`hidden sm:inline-flex w-9 h-9 rounded-xl border items-center justify-center shrink-0 mt-0.5 ${
                            projectCompleted
                              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                              : 'bg-inset border-line text-fg-muted'
                          }`}
                        >
                          {projectCompleted ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Clock className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-fg">Proje Durumu</h3>
                          <p className="text-xs text-fg-muted mt-0.5">
                            <span className="hidden sm:inline">
                              {projectCompleted
                                ? 'Tamamlanan projeler listesinde yer alıyor'
                                : 'Şu an devam ediyor; süreç bittiğinde tamamlandı olarak işaretleyebilirsiniz'}
                            </span>
                            <span className="sm:hidden">
                              {projectCompleted
                                ? 'Tamamlandı olarak işaretli'
                                : 'Proje devam ediyor'}
                            </span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={statusBusy}
                        onClick={() =>
                          void handleToggleProjectStatus(
                            summary.project,
                            projectCompleted ? 'active' : 'completed'
                          )
                        }
                        className={`${btn.secondary} shrink-0`}
                      >
                        {projectCompleted ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" /> Devam Edene Al
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Tamamlandı İşaretle
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )
        )}
      </main>

      {showNewProjectModal && (
        <NewProjectModal
          profiles={profiles}
          pricingDefaults={pricingDefaults}
          onClose={() => setShowNewProjectModal(false)}
          onCreate={handleCreateProject}
        />
      )}

      {showDefaultPricesModal && (
        <DefaultPricesModal
          defaults={
            pricingDefaults ?? {
              profile_price_per_mtul: 550,
              glass_price_per_m2: 1200,
              panel_price_per_m2: 650,
              vat_rate: 20,
              accessory_prices: {},
            }
          }
          accessoryCatalog={accessoryCatalog}
          onClose={() => setShowDefaultPricesModal(false)}
          onSave={handleSavePricingDefaults}
        />
      )}

      {editingProject && (
        <EditProjectModal
          project={editingProject}
          profiles={profiles}
          onClose={() => setEditingProject(null)}
          onSave={handleUpdateProject}
          onDelete={handleDeleteProject}
        />
      )}

      {showWindowModal && summary && (
        <WindowFormModal
          profiles={profiles}
          nextLabel={nextWindowLabel}
          defaultProfileId={summary.project.default_profile_id ?? null}
          defaultColor={summary.project.default_color || DEFAULT_COLOR_CODE}
          onClose={() => setShowWindowModal(false)}
          onSubmit={handleAddWindow}
        />
      )}

      {showPozStudio && summary && (
        <div
          className="fixed inset-0 z-50 bg-canvas overflow-y-auto flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label={studioMode === 'door' ? 'Kapı Stüdyosu' : 'Poz Stüdyosu'}
        >
          <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur-md">
            <div className="max-w-[1600px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 inline-flex items-center justify-center shrink-0">
                  <PenTool className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-fg leading-tight truncate">
                    {studioMode === 'door' ? 'Kapı Stüdyosu' : 'Poz Stüdyosu'}
                  </h2>
                  <p className="text-[11px] text-fg-muted truncate">
                    {summary.project.name} ·{' '}
                    {studioMode === 'door' ? 'Manuel PVC Kapı Tasarım Editörü' : 'Manuel Pencere Çizim Editörü'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPozStudio(false);
                  setEditingTemplateId(null);
                  setStudioInitialPreset(null);
                  setStudioWindowDraft(null);
                  setStudioDoorDraft(null);
                }}
                className={`${btn.secondary} h-9 px-3 text-xs shrink-0`}
              >
                <X className="w-4 h-4" />
                <span>Kapat</span>
              </button>
            </div>
          </header>

          <div className="max-w-[1600px] w-full mx-auto px-3 sm:px-6 py-4 flex-1">
            <PozStudio
              mode={studioMode}
              profiles={profiles}
              pozTemplates={summary.poz_templates ?? []}
              accessoryCatalog={accessoryCatalog}
              defaultProfileId={summary.project.default_profile_id}
              defaultColor={summary.project.default_color}
              nextLabel={studioMode === 'door' ? nextDoorLabel : nextWindowLabel}
              initialEditTemplateId={editingTemplateId}
              initialPreset={studioInitialPreset}
              initialWindowDraft={studioWindowDraft}
              initialDoorDraft={studioDoorDraft}
              onClearInitialEdit={() => setEditingTemplateId(null)}
              onSaveTemplate={handleSavePozTemplate}
              onAddDirectToList={handleQuickAddWindowOrDoor}
              onDeleteTemplate={handleDeletePozTemplate}
              onGoToFacade={() => {
                setShowPozStudio(false);
                setEditingTemplateId(null);
                setStudioInitialPreset(null);
                setStudioWindowDraft(null);
                setStudioDoorDraft(null);
                setProjectTab('design');
              }}
            />
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <ConfirmProvider>
              <WorkspacePage />
            </ConfirmProvider>
          }
        />
        <Route path="/share/:token" element={<ShareReportView />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
