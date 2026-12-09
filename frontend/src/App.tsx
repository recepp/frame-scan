import React, { useEffect, useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import {
  FileDown,
  Share2,
  Check,
  ExternalLink,
  LogOut,
  Box,
  Layers,
  Shield,
  Home,
  ArrowLeft,
  ArrowRight,
  Scissors,
  Receipt,
  CheckCircle2,
  Clock,
  RotateCcw,
  User as UserIcon,
  MapPin,
  Send,
} from 'lucide-react';
import { api, getAuthToken, setAuthToken } from './api/client';
import type {
  Facade,
  OpeningType,
  Project,
  ProjectStatus,
  ProjectSummary,
  PVCProfile,
  User,
  WindowWithCalc,
} from './types';
import { DEFAULT_COLOR_CODE, payloadFromTemplate } from './types';
import type { FacadeCell } from './types';
import { FacadeVisualizer } from './components/FacadeVisualizer';
import { Building3DViewer } from './components/Building3DViewer';
import { WindowDetailPanel } from './components/WindowDetailPanel';
import { WindowFormModal } from './components/WindowFormModal';
import { GlassSummaryTable } from './components/GlassSummaryTable';
import { PricingSummaryCard } from './components/PricingSummaryCard';
import { ShareReportView } from './components/ShareReportView';
import { LoginView } from './components/LoginView';
import { AdminDashboard } from './components/AdminDashboard';
import { HomeDashboard } from './components/HomeDashboard';
import { NewProjectModal } from './components/NewProjectModal';
import { Footer } from './components/Footer';
import { LogoMark, ThemeToggle } from './components/Brand';
import { ConfirmProvider, useConfirm } from './components/ConfirmDialog';
import { fmtM2 } from './utils/format';
import { btn, card } from './ui';

type AppView = 'home' | 'project' | 'admin';
type ProjectTab = 'design' | 'cutting' | 'pricing' | 'delivery';

const PROJECT_TABS: {
  id: ProjectTab;
  step: number;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'design', step: 1, label: 'Cephe & 3D Model', shortLabel: 'Cephe & 3D', icon: Layers },
  { id: 'cutting', step: 2, label: 'Cam Kesim & Pozlar', shortLabel: 'Kesim & Poz', icon: Scissors },
  { id: 'pricing', step: 3, label: 'Fiyat & Teklif', shortLabel: 'Teklif', icon: Receipt },
  { id: 'delivery', step: 4, label: 'Paylaşım & Teslim', shortLabel: 'Teslim', icon: Send },
];

function userInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const fmtTL = (v: number) =>
  new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

const WorkspacePage: React.FC = () => {
  const confirm = useConfirm();
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [profiles, setProfiles] = useState<PVCProfile[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  // Navigation flow state: Home Dashboard -> Project (with 4 workflow tabs) | Admin
  const [view, setView] = useState<AppView>('home');
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
  const [projectTab, setProjectTab] = useState<ProjectTab>('design');

  const [summary, setSummary] = useState<ProjectSummary | null>(null);
  const [activeFacade, setActiveFacade] = useState<Facade>('Güney');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('2d');
  const [selectedWindow, setSelectedWindow] = useState<WindowWithCalc | null>(null);

  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [showWindowModal, setShowWindowModal] = useState(false);
  const [copySource, setCopySource] = useState<WindowWithCalc | null>(null);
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
      const [profs, projs] = await Promise.all([
        api.listProfiles(),
        api.listProjects(),
      ]);
      setProfiles(profs);
      setProjects(projs);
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
    }
  }, []);

  useEffect(() => {
    if (activeProjectId !== null) {
      loadProjectSummary(activeProjectId);
    } else {
      setSummary(null);
      setSelectedWindow(null);
      setShareUrl(null);
    }
  }, [activeProjectId, loadProjectSummary]);

  const openProject = (projectId: number, tab: ProjectTab = 'design') => {
    setActiveProjectId(projectId);
    setProjectTab(tab);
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
    floor_count: number;
    profile_price_per_mtul: number;
    glass_price_per_m2: number;
    vat_rate: number;
    default_profile_id: number | null;
    default_color: string;
  }) => {
    const created = await api.createProject(payload);
    setProjects((prev) => [created, ...prev]);
    openProject(created.id, 'design');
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

  const handleDeleteProject = async (project: Project) => {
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
    if (!ok) return;
    try {
      await api.deleteProject(project.id);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      if (activeProjectId === project.id) {
        setActiveProjectId(null);
        setView('home');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje silinemedi');
    }
  };

  const handleAddWindow = async (payload: {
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
  }) => {
    if (!activeProjectId) return;
    const created = await api.addWindow(activeProjectId, payload);
    setActiveFacade(created.facade);
    await loadProjectSummary(activeProjectId);
    setSelectedWindow(created);
  };

  const handlePlaceWindow = async (template: WindowWithCalc, cell: FacadeCell) => {
    if (!activeProjectId) throw new Error('Proje seçilmedi');
    const created = await api.addWindow(activeProjectId, payloadFromTemplate(template, cell));
    await loadProjectSummary(activeProjectId);
    setSelectedWindow(created);
    return created;
  };

  const handleDeleteWindow = async (windowId: number) => {
    if (!activeProjectId) return;
    await api.deleteWindow(activeProjectId, windowId);
    await loadProjectSummary(activeProjectId);
  };

  const handleUpdatePricing = async (payload: {
    glass_price_per_m2: number;
    profile_price_per_mtul: number;
    vat_rate: number;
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
    const maxNo = (summary?.windows ?? []).reduce((max, w) => {
      const m = /^P-(\d+)$/i.exec(w.label.trim());
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    return `P-${String(maxNo + 1).padStart(2, '0')}`;
  })();

  const pozVarietyCount = summary ? new Set(summary.windows.map((w) => w.label)).size : 0;
  const projectCompleted = summary?.project.status === 'completed';

  const activeProjects = projects.filter((p) => p.status !== 'completed');
  const completedProjects = projects.filter((p) => p.status === 'completed');

  const currentTabIdx = PROJECT_TABS.findIndex((t) => t.id === projectTab);
  const prevTab = currentTabIdx > 0 ? PROJECT_TABS[currentTabIdx - 1] : null;
  const nextTab = currentTabIdx < PROJECT_TABS.length - 1 ? PROJECT_TABS[currentTabIdx + 1] : null;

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
              <span className="font-bold text-[15px] tracking-tight text-fg">FrameScan</span>
            </button>

            <span className="text-line-strong hidden sm:inline">/</span>

            {/* Navigation Breadcrumb / Project Switcher */}
            {view === 'home' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent-soft text-accent text-xs font-semibold">
                <Home className="w-3.5 h-3.5" /> Ana Sayfa
              </span>
            )}

            {view === 'project' && (
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <button
                  type="button"
                  onClick={goHome}
                  className={`${btn.ghost} h-8 px-2 text-xs shrink-0`}
                  title="Tüm Projelere Dön"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Projeler</span>
                </button>
                {projects.length > 0 && (
                  <select
                    aria-label="Aktif proje seç"
                    value={activeProjectId ?? ''}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      if (nextId) openProject(nextId, projectTab);
                    }}
                    className="bg-inset border border-line rounded-xl px-2.5 h-8 text-xs font-semibold text-fg max-w-[170px] sm:max-w-[260px] truncate focus:outline-none focus:border-accent cursor-pointer"
                  >
                    {activeProjects.length > 0 && (
                      <optgroup label="Devam Eden Projeler">
                        {activeProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {completedProjects.length > 0 && (
                      <optgroup label="Tamamlanan Projeler">
                        {completedProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            ✓ {p.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                )}
              </div>
            )}

            {view === 'admin' && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent-soft text-accent text-xs font-semibold">
                <Shield className="w-3.5 h-3.5" /> Yönetim Paneli
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Quick Home Button when not on Home */}
            {view !== 'home' && (
              <button type="button" onClick={goHome} className={`${btn.ghost} hidden sm:inline-flex`}>
                <Home className="w-3.5 h-3.5" /> Ana Sayfa
              </button>
            )}

            {/* Quick PDF & Share when inside a project */}
            {view === 'project' && summary && (
              <div className="hidden md:flex items-center gap-1.5">
                <a
                  href={api.getProjectPDFUrl(summary.project.id)}
                  target="_blank"
                  rel="noreferrer"
                  className={btn.secondary}
                >
                  <FileDown className="w-3.5 h-3.5 text-accent" /> PDF
                </a>
                <button type="button" onClick={handleShare} className={btn.secondary}>
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Kopyalandı
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5 text-fg-muted" /> Paylaş
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Admin Toggle */}
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => setView((v) => (v === 'admin' ? 'home' : 'admin'))}
                className={view === 'admin' ? btn.accent : btn.ghost}
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{view === 'admin' ? 'Ana Sayfa' : 'Yönetim'}</span>
              </button>
            )}

            <div className="flex items-center gap-1.5 sm:pl-2.5 sm:ml-1 sm:border-l border-line">
              <div
                className="hidden lg:flex items-center gap-2 pr-1"
                title={`${user.name} (${user.email})`}
              >
                <span className="w-7 h-7 rounded-full bg-accent-soft text-accent border border-accent/20 text-[11px] font-bold inline-flex items-center justify-center">
                  {userInitials(user.name)}
                </span>
                <span className="text-xs font-medium text-fg-muted max-w-[120px] truncate">{user.name}</span>
              </div>
              <ThemeToggle />
              <button type="button" onClick={handleLogout} title="Çıkış Yap" className={btn.icon}>
                <LogOut className="w-3.5 h-3.5" />
              </button>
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
            onDeleteProject={handleDeleteProject}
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
                <div className="p-4 sm:p-5 flex flex-wrap items-start sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-fg truncate">
                        {summary.project.name}
                      </h1>

                      <button
                        type="button"
                        disabled={statusBusy}
                        onClick={() =>
                          void handleToggleProjectStatus(
                            summary.project,
                            projectCompleted ? 'active' : 'completed'
                          )
                        }
                        title={projectCompleted ? 'Devam Edene Al' : 'Tamamlandı Olarak İşaretle'}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer transition-all ${
                          projectCompleted
                            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                            : 'bg-accent-soft border-accent/25 text-accent hover:bg-accent/15'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            projectCompleted ? 'bg-emerald-500' : 'bg-accent animate-pulse'
                          }`}
                        />
                        {projectCompleted ? 'Tamamlanan' : 'Devam Eden'}
                      </button>

                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-inset border border-line text-[11px] font-mono text-fg-muted">
                        {summary.project.floor_count} Kat
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted mt-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <UserIcon className="w-3.5 h-3.5 text-fg-subtle" />
                        {summary.project.customer || 'Genel Müşteri'}
                      </span>
                      {summary.project.address && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-fg-subtle" />
                          {summary.project.address}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Project Flow Tab Bar */}
              <nav
                aria-label="Proje akış sekmeleri"
                className={`${card} p-1.5 flex items-center gap-1.5 overflow-x-auto`}
              >
                {PROJECT_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = projectTab === tab.id;
                  const badge =
                    tab.id === 'cutting'
                      ? `${pozVarietyCount}`
                      : tab.id === 'pricing' && summary.pricing.grand_total_tl > 0
                      ? `${fmtTL(summary.pricing.grand_total_tl)} ₺`
                      : null;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setProjectTab(tab.id)}
                      className={`flex-1 min-w-[140px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
                        active
                          ? 'bg-primary text-primary-fg shadow-xs'
                          : 'text-fg-muted hover:text-fg hover:bg-hover'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-white/20 text-primary-fg'
                            : 'bg-inset border border-line text-fg-subtle'
                        }`}
                      >
                        {tab.step}
                      </span>
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">{tab.label}</span>
                      <span className="sm:hidden">{tab.shortLabel}</span>
                      {badge && (
                        <span
                          className={`hidden xl:inline-block px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                            active ? 'bg-white/15 text-primary-fg' : 'bg-inset border border-line text-fg-muted'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* TAB 1: CEPHE & 3D MODEL */}
              {projectTab === 'design' && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1 bg-surface border border-line p-1 rounded-xl shadow-2xs">
                      {([
                        { mode: '2d', icon: Layers, text: '2D Teknik Cephe' },
                        { mode: '3d', icon: Box, text: '3D Bina Önizleme' },
                      ] as const).map(({ mode, icon: Icon, text }) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setViewMode(mode)}
                          className={`px-3.5 h-8 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                            viewMode === mode
                              ? 'bg-primary text-primary-fg shadow-xs'
                              : 'text-fg-muted hover:text-fg hover:bg-hover'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" /> {text}
                        </button>
                      ))}
                    </div>

                    <div className="text-xs text-fg-subtle hidden sm:flex items-center gap-2">
                      <span>Aktif cephe:</span>
                      <span className="font-semibold text-fg">{activeFacade}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                    <div className="xl:col-span-8 min-w-0">
                      {viewMode === '3d' ? (
                        <Building3DViewer
                          floorCount={summary.project.floor_count}
                          windows={summary.windows}
                          selectedWindowId={selectedWindow?.id ?? null}
                          onSelectWindow={(w) => {
                            setActiveFacade(w.facade);
                            setSelectedWindow(w);
                          }}
                          onAddWindow={() => setShowWindowModal(true)}
                        />
                      ) : (
                        <FacadeVisualizer
                          floorCount={summary.project.floor_count}
                          windows={summary.windows}
                          activeFacade={activeFacade}
                          onFacadeChange={setActiveFacade}
                          selectedWindowId={selectedWindow?.id ?? null}
                          onSelectWindow={(w) => setSelectedWindow(w)}
                          onAddWindow={() => setShowWindowModal(true)}
                          onPlaceWindow={handlePlaceWindow}
                          onUndoPlace={handleDeleteWindow}
                        />
                      )}
                    </div>

                    <div className="xl:col-span-4 min-w-0">
                      <WindowDetailPanel
                        layout="stacked"
                        windowItem={selectedWindow}
                        onDelete={async (id) => {
                          const w = summary.windows.find((x) => x.id === id);
                          const where = w
                            ? `${w.facade} · ${w.floor === 0 ? 'Zemin' : `${w.floor}. Kat`} · A${w.axis_index}`
                            : '';
                          const ok = await confirm({
                            title: `${w?.label ?? 'Pencere'} silinsin mi?`,
                            message: where ? `${where} konumundaki pencere silinecek.` : undefined,
                            confirmText: 'Sil',
                            danger: true,
                          });
                          if (ok) await handleDeleteWindow(id);
                        }}
                        onCopy={(w) => {
                          setCopySource(w);
                          setShowWindowModal(true);
                        }}
                      />
                    </div>
                  </div>
                </section>
              )}

              {/* TAB 2: CAM KESİM & POZLAR */}
              {projectTab === 'cutting' && (
                <section className="space-y-4">
                  <GlassSummaryTable
                    summary={summary}
                    selectedWindowId={selectedWindow?.id ?? null}
                    onSelectWindow={(w) => {
                      setActiveFacade(w.facade);
                      setSelectedWindow(w);
                    }}
                  />
                  {selectedWindow && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-fg-muted">
                          Seçili Poz Detayı ({selectedWindow.label})
                        </span>
                        <button
                          type="button"
                          onClick={() => setProjectTab('design')}
                          className={`${btn.ghost} h-7.5 text-accent hover:bg-accent-soft`}
                        >
                          Cephede Göster <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <WindowDetailPanel
                        windowItem={selectedWindow}
                        onCopy={(w) => {
                          setCopySource(w);
                          setShowWindowModal(true);
                        }}
                      />
                    </div>
                  )}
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
                <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  {/* Status Card */}
                  <div className={`${card} p-5 flex flex-col justify-between gap-4`}>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-9 h-9 rounded-xl inline-flex items-center justify-center ${
                            projectCompleted
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-accent-soft text-accent'
                          }`}
                        >
                          {projectCompleted ? (
                            <CheckCircle2 className="w-5 h-5" />
                          ) : (
                            <Clock className="w-5 h-5" />
                          )}
                        </span>
                        <div>
                          <h3 className="text-sm font-bold text-fg">Proje Durumu</h3>
                          <p className="text-xs text-fg-muted">
                            {projectCompleted ? 'Tamamlanan olarak işaretli' : 'Şu an devam ediyor'}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-fg-muted mt-3 leading-relaxed">
                        Ölçü ve teklif süreci bittiğinde projeyi tamamlandı olarak işaretleyip ana sayfadaki{' '}
                        <b className="text-fg">Tamamlanan</b> sekmesine taşıyabilirsiniz.
                      </p>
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
                      className={projectCompleted ? btn.secondary : `${btn.accent} bg-emerald-600 hover:bg-emerald-700`}
                    >
                      {projectCompleted ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" /> Devam Edene Al
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" /> Projeyi Tamamlandı İşaretle
                        </>
                      )}
                    </button>
                  </div>

                  {/* PDF Report Card */}
                  <div className={`${card} p-5 flex flex-col justify-between gap-4`}>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-xl bg-accent-soft text-accent inline-flex items-center justify-center">
                          <FileDown className="w-5 h-5" />
                        </span>
                        <div>
                          <h3 className="text-sm font-bold text-fg">Teknik PDF Kesim Raporu</h3>
                          <p className="text-xs text-fg-muted">Üretim ve müşteri sunumu için hazır</p>
                        </div>
                      </div>
                      <div className="mt-3 p-3 rounded-xl bg-inset border border-line text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-fg-muted">Toplam PVC Profil</span>
                          <span className="font-mono font-semibold text-fg">
                            {fmtTL(summary.pricing.total_profile_mtul)} mtül
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-fg-muted">Toplam Net Cam</span>
                          <span className="font-mono font-semibold text-fg">
                            {fmtM2(summary.total_glass_area_m2)} m²
                          </span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-line">
                          <span className="text-fg-muted">Genel Toplam (KDV Dahil)</span>
                          <span className="font-mono font-bold text-accent">
                            {fmtTL(summary.pricing.grand_total_tl)} TL
                          </span>
                        </div>
                      </div>
                    </div>
                    <a
                      href={api.getProjectPDFUrl(summary.project.id)}
                      target="_blank"
                      rel="noreferrer"
                      className={btn.accent}
                    >
                      <FileDown className="w-4 h-4" /> PDF Raporu İndir
                    </a>
                  </div>

                  {/* Shareable Client Link Card */}
                  <div className={`${card} p-5 flex flex-col justify-between gap-4`}>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-xl bg-inset border border-line text-fg-muted inline-flex items-center justify-center">
                          <Share2 className="w-5 h-5" />
                        </span>
                        <div>
                          <h3 className="text-sm font-bold text-fg">Canlı Müşteri Rapor Linki</h3>
                          <p className="text-xs text-fg-muted">Giriş gerektirmeyen salt-okunur görünüm</p>
                        </div>
                      </div>
                      <p className="text-xs text-fg-muted mt-3 leading-relaxed">
                        Müşteriniz 3D bina önizlemesini, cam ölçülerini ve teklif tablosunu canlı olarak inceleyebilir.
                      </p>
                      {shareUrl && (
                        <code className="block mt-3 truncate bg-inset border border-line px-2.5 py-2 rounded-lg text-fg font-mono text-[11px]">
                          {shareUrl}
                        </code>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button type="button" onClick={handleShare} className={`${btn.secondary} flex-1`}>
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Kopyalandı
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5" /> {shareUrl ? 'Linki Kopyala' : 'Link Oluştur'}
                          </>
                        )}
                      </button>
                      {shareUrl && (
                        <a href={shareUrl} target="_blank" rel="noreferrer" className={btn.secondary}>
                          Aç <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Step Flow Footer Navigation */}
              <div className="flex items-center justify-between pt-2">
                {prevTab ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProjectTab(prevTab.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={btn.secondary}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{prevTab.step}. {prevTab.label}</span>
                  </button>
                ) : (
                  <button type="button" onClick={goHome} className={btn.ghost}>
                    <ArrowLeft className="w-3.5 h-3.5" /> Ana Sayfa
                  </button>
                )}

                {nextTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setProjectTab(nextTab.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={btn.primary}
                  >
                    <span>Sonraki: {nextTab.step}. {nextTab.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </main>

      {showNewProjectModal && (
        <NewProjectModal
          profiles={profiles}
          onClose={() => setShowNewProjectModal(false)}
          onCreate={handleCreateProject}
        />
      )}

      {showWindowModal && summary && (
        <WindowFormModal
          floorCount={summary.project.floor_count}
          profiles={profiles}
          defaultFacade={activeFacade}
          nextLabel={nextWindowLabel}
          existingWindows={summary.windows}
          defaultProfileId={summary.project.default_profile_id ?? null}
          defaultColor={summary.project.default_color || DEFAULT_COLOR_CODE}
          initialSource={copySource}
          onClose={() => {
            setShowWindowModal(false);
            setCopySource(null);
          }}
          onSubmit={handleAddWindow}
        />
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
