import React, { useEffect, useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import {
  Plus,
  FileDown,
  Share2,
  Check,
  Trash2,
  FolderPlus,
  ExternalLink,
  LogOut,
  Box,
  Layers,
  Shield,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
} from 'lucide-react';
import { api, getAuthToken, setAuthToken } from './api/client';
import type {
  Facade,
  OpeningType,
  Project,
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
import { Footer } from './components/Footer';
import { LogoMark, ThemeToggle } from './components/Brand';
import { ColorSwatches, ProfileSelect } from './components/ProfileFields';
import { ProjectDefaultsBar } from './components/ProjectDefaultsBar';
import { ConfirmProvider, useConfirm } from './components/ConfirmDialog';
import { fmtM2 } from './utils/format';
import { btn, card, caption, fieldSm } from './ui';

const WorkspacePage: React.FC = () => {
  const confirm = useConfirm();
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [profiles, setProfiles] = useState<PVCProfile[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
  const [summary, setSummary] = useState<ProjectSummary | null>(null);
  const [activeFacade, setActiveFacade] = useState<Facade>('Güney');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('2d');
  const [activeTab, setActiveTab] = useState<'workspace' | 'admin'>('workspace');
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [projectsSectionOpen, setProjectsSectionOpen] = useState(true);
  const [profilesSectionOpen, setProfilesSectionOpen] = useState(true);
  const [selectedWindow, setSelectedWindow] = useState<WindowWithCalc | null>(null);

  const [showNewProject, setShowNewProject] = useState(false);
  const [showWindowModal, setShowWindowModal] = useState(false);
  const [copySource, setCopySource] = useState<WindowWithCalc | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New project form state
  const [projName, setProjName] = useState('');
  const [projCustomer, setProjCustomer] = useState('');
  const [projAddress, setProjAddress] = useState('');
  const [projFloors, setProjFloors] = useState(3);
  const [projProfilePrice, setProjProfilePrice] = useState(550);
  const [projGlassPrice, setProjGlassPrice] = useState(1200);
  const [projProfileId, setProjProfileId] = useState<number | null>(null);
  const [projColor, setProjColor] = useState(DEFAULT_COLOR_CODE);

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
      if (projs.length > 0 && activeProjectId === null) {
        setActiveProjectId(projs[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Veriler yüklenemedi');
    }
  }, [activeProjectId, user]);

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

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await api.createProject({
        name: projName,
        customer: projCustomer,
        address: projAddress,
        floor_count: projFloors,
        profile_price_per_mtul: projProfilePrice,
        glass_price_per_m2: projGlassPrice,
        vat_rate: 20,
        default_profile_id: projProfileId,
        default_color: projColor,
      });
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      setProjName('');
      setProjCustomer('');
      setProjAddress('');
      setProjFloors(3);
      setProjProfileId(null);
      setProjColor(DEFAULT_COLOR_CODE);
      setShowNewProject(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje oluşturulamadı');
    }
  };

  const handleDeleteProject = async (id: number) => {
    try {
      await api.deleteProject(id);
      const remaining = projects.filter((p) => p.id !== id);
      setProjects(remaining);
      if (activeProjectId === id) {
        setActiveProjectId(remaining[0]?.id ?? null);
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

  // Places a copy of a poz from the 2D palette; the facade view stays where it is.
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

  const handleUpdateDefaults = async (payload: { default_profile_id: number | null; default_color: string }) => {
    if (!activeProjectId) return;
    const updated = await api.updateProjectDefaults(activeProjectId, payload);
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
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
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center text-fg-muted text-sm">
        Oturum kontrol ediliyor...
      </div>
    );
  }

  if (!user) {
    return <LoginView onAuthenticated={(u) => setUser(u)} />;
  }

  // Next free poz code: one above the highest P-NN in use (copies share codes, so the count is not enough).
  const nextWindowLabel = (() => {
    const maxNo = (summary?.windows ?? []).reduce((max, w) => {
      const m = /^P-(\d+)$/i.exec(w.label.trim());
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    return `P-${String(maxNo + 1).padStart(2, '0')}`;
  })();

  return (
    <div className="min-h-dvh bg-canvas text-fg flex flex-col overflow-x-hidden">
      {/* Top Navbar */}
      <header className="border-b border-line bg-canvas/85 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 min-h-14 py-2 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            {activeTab === 'workspace' && (
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                title={sidebarOpen ? 'Sol Menüyü Gizle' : 'Şantiyeler ve Profilleri Aç'}
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line text-fg-muted hover:text-fg hover:bg-hover cursor-pointer shrink-0 transition-colors"
              >
                {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
              </button>
            )}
            <LogoMark />
            <div className="min-w-0 flex items-baseline gap-2">
              <span className="font-semibold text-[15px] tracking-tight text-fg">FrameScan</span>
              <span className="hidden md:inline text-xs text-fg-subtle">
                Pencere ve net cam kesim hesabı
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop Action Buttons */}
            {activeTab === 'workspace' && summary && (
              <div className="hidden sm:flex items-center gap-2">
                <a
                  href={api.getProjectPDFUrl(summary.project.id)}
                  target="_blank"
                  rel="noreferrer"
                  className={btn.secondary}
                >
                  <FileDown className="w-3.5 h-3.5" /> PDF
                </a>
                <button type="button" onClick={handleShare} className={btn.secondary}>
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Kopyalandı
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" /> Paylaş
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Admin Dashboard Toggle (admin role only) */}
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => setActiveTab((t) => (t === 'admin' ? 'workspace' : 'admin'))}
                className={activeTab === 'admin' ? btn.primary : btn.ghost}
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{activeTab === 'admin' ? 'Şantiyeler' : 'Yönetim'}</span>
              </button>
            )}

            <div className="flex items-center gap-1.5 sm:pl-2 sm:ml-1 sm:border-l border-line">
              <span className="hidden lg:inline text-xs text-fg-muted px-1">{user.name}</span>
              <ThemeToggle />
              <button type="button" onClick={handleLogout} title="Çıkış Yap" className={btn.icon}>
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Action Bar */}
        {activeTab === 'workspace' && summary && (
          <div className="sm:hidden border-t border-line px-3 py-2 grid grid-cols-2 gap-2">
            <a
              href={api.getProjectPDFUrl(summary.project.id)}
              target="_blank"
              rel="noreferrer"
              className={btn.secondary}
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">PDF İndir</span>
            </a>
            <button type="button" onClick={handleShare} className={btn.secondary}>
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate">Kopyalandı</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Raporu Paylaş</span>
                </>
              )}
            </button>
          </div>
        )}
      </header>

      {/* Main Layout */}
      {activeTab === 'admin' && user.role === 'admin' ? (
        <div className="max-w-[1600px] w-full mx-auto flex-1 p-4 sm:p-6">
          <AdminDashboard
            currentUser={user}
            onOpenProject={(projId) => {
              setActiveProjectId(projId);
              setActiveTab('workspace');
              loadInitial();
            }}
          />
        </div>
      ) : (
      <div className="max-w-[1600px] w-full mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-4 sm:p-6">
        {/* Left Sidebar: Projects & Profile Catalog (collapsible via top-left button) */}
        {sidebarOpen && (
        <aside className="lg:col-span-3 xl:col-span-2 flex flex-col gap-6">
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setProjectsSectionOpen((v) => !v)}
                className={`${caption} flex items-center gap-1 hover:text-fg cursor-pointer`}
              >
                {projectsSectionOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                Şantiyeler
                <span className="ml-1 tabular-nums">{projects.length}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProjectsSectionOpen(true);
                  setShowNewProject((v) => !v);
                }}
                className={`${btn.ghost} h-7 px-2`}
                title="Yeni şantiye"
              >
                <Plus className="w-3.5 h-3.5" /> Yeni
              </button>
            </div>

            {projectsSectionOpen && showNewProject && (
              <form onSubmit={handleCreateProject} className={`${card} p-3 space-y-3 shadow-sm`}>
                <input
                  type="text"
                  placeholder="Şantiye / proje adı"
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  required
                  autoFocus
                  className={fieldSm}
                />
                <input
                  type="text"
                  placeholder="Müşteri / firma"
                  value={projCustomer}
                  onChange={(e) => setProjCustomer(e.target.value)}
                  className={fieldSm}
                />
                <input
                  type="text"
                  placeholder="Adres / ilçe"
                  value={projAddress}
                  onChange={(e) => setProjAddress(e.target.value)}
                  className={fieldSm}
                />
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-fg-subtle mb-1">Kat</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={projFloors}
                      onChange={(e) => setProjFloors(Number(e.target.value))}
                      className={`${fieldSm} text-center tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-fg-subtle mb-1">Profil ₺/mtül</label>
                    <input
                      type="number"
                      min={0}
                      step="10"
                      value={projProfilePrice}
                      onChange={(e) => setProjProfilePrice(Number(e.target.value))}
                      className={`${fieldSm} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-fg-subtle mb-1">Cam ₺/m²</label>
                    <input
                      type="number"
                      min={0}
                      step="10"
                      value={projGlassPrice}
                      onChange={(e) => setProjGlassPrice(Number(e.target.value))}
                      className={`${fieldSm} tabular-nums`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-fg-subtle mb-1">Profil serisi (tüm pencereler için)</label>
                  <ProfileSelect
                    profiles={profiles}
                    value={projProfileId}
                    onChange={setProjProfileId}
                    allowEmpty
                    className={fieldSm}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-fg-subtle mb-1">Profil rengi</label>
                  <ColorSwatches value={projColor} onChange={setProjColor} size="sm" />
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="button" onClick={() => setShowNewProject(false)} className={`${btn.ghost} flex-1`}>
                    Vazgeç
                  </button>
                  <button type="submit" className={`${btn.primary} flex-1`}>
                    Oluştur
                  </button>
                </div>
              </form>
            )}

            {projectsSectionOpen && (
            <div className="space-y-0.5 max-h-[420px] overflow-y-auto -mx-1 px-1">
              {projects.length === 0 ? (
                <p className="text-xs text-fg-subtle py-4">
                  Henüz şantiye yok.
                </p>
              ) : (
                projects.map((p) => {
                  const active = p.id === activeProjectId;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setActiveProjectId(p.id)}
                      className={`group px-2.5 py-2 rounded-lg cursor-pointer flex items-center justify-between transition-colors ${
                        active ? 'bg-surface shadow-sm ring-1 ring-line' : 'hover:bg-hover'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-[13px] truncate ${active ? 'font-semibold text-fg' : 'font-medium text-fg'}`}>
                          {p.name}
                        </div>
                        <div className="text-[11px] text-fg-subtle truncate">
                          {p.floor_count} kat · {p.customer || 'Genel'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void confirm({
                            title: 'Şantiye silinsin mi?',
                            message: (
                              <>
                                <b className="text-fg">{p.name}</b> ve içindeki tüm pencereler silinecek. Bu işlem geri alınamaz.
                              </>
                            ),
                            confirmText: 'Sil',
                            danger: true,
                          }).then((ok) => {
                            if (ok) void handleDeleteProject(p.id);
                          });
                        }}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-fg-subtle hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        title="Projeyi sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
            )}
          </section>

          {/* Profile Catalog Mini Reference */}
          <section className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setProfilesSectionOpen((v) => !v)}
              className={`${caption} flex items-center gap-1 hover:text-fg cursor-pointer`}
            >
              {profilesSectionOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              Profil serileri
              <span className="ml-1 tabular-nums">{profiles.length}</span>
            </button>
            {profilesSectionOpen && (
            <div className={`${card} divide-y divide-line`}>
              {profiles.map((prof) => {
                const isAlu = prof.material === 'Alüminyum';
                return (
                  <div key={prof.id} className="px-3 py-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-medium text-fg truncate">
                        {prof.brand} {prof.model}
                      </span>
                      <span className="text-[10px] font-medium text-fg-subtle shrink-0">
                        {isAlu ? 'ALU' : 'PVC'}
                      </span>
                    </div>
                    <div className="text-[11px] text-fg-subtle tabular-nums">
                      {prof.system_depth_mm} mm · kasa {prof.frame_width_mm} · kanat {prof.sash_width_mm}
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </section>
        </aside>
        )}

        {/* Main Workspace */}
        <main className={`${sidebarOpen ? 'lg:col-span-9 xl:col-span-10' : 'lg:col-span-12'} space-y-6 min-w-0`}>
          {error && (
            <div className="px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs flex justify-between items-center gap-3">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="font-medium underline cursor-pointer">
                Kapat
              </button>
            </div>
          )}

          {!summary ? (
            <div className={`${card} px-6 py-16 flex flex-col items-center justify-center text-center`}>
              <LogoMark className="w-10 h-10 mb-4" />
              <h2 className="text-lg font-semibold text-fg tracking-tight">İlk şantiyenizi oluşturun</h2>
              <p className="text-sm text-fg-muted max-w-md mt-1.5">
                Kat ve cephelere pencere boşluklarını girin; seçtiğiniz profil serisine göre net cam ölçüleri, cephe modeli ve PDF raporu hazırlanır.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(true);
                  setProjectsSectionOpen(true);
                  setShowNewProject(true);
                }}
                className={`${btn.primary} mt-6`}
              >
                <FolderPlus className="w-4 h-4" /> Yeni şantiye
              </button>
            </div>
          ) : (
            <>
              {/* Project heading */}
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-fg truncate">
                      {summary.project.name}
                    </h1>
                    <p className="text-sm text-fg-muted mt-0.5">
                      {[summary.project.customer || 'Genel', summary.project.address, `${summary.project.floor_count} kat`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <button type="button" onClick={() => setShowWindowModal(true)} className={btn.primary}>
                    <Plus className="w-3.5 h-3.5" /> Pencere ekle
                  </button>
                </div>
                <div className="border-y border-line py-3">
                  <ProjectDefaultsBar
                    key={summary.project.id}
                    project={summary.project}
                    profiles={profiles}
                    onSave={handleUpdateDefaults}
                  />
                </div>
              </div>

              {/* Share URL Banner when generated */}
              {shareUrl && (
                <div className={`${card} p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs`}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Share2 className="w-4 h-4 shrink-0 text-fg-subtle" />
                    <span className="text-fg-muted shrink-0 hidden sm:inline">Paylaşım linki</span>
                    <code className="block min-w-0 flex-1 truncate bg-inset px-2.5 py-1.5 rounded-md text-fg font-mono text-[11px]">
                      {shareUrl}
                    </code>
                  </div>
                  <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                    <button type="button" onClick={handleShare} className={btn.secondary}>
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Kopyalandı
                        </>
                      ) : (
                        'Kopyala'
                      )}
                    </button>
                    <a href={shareUrl} target="_blank" rel="noreferrer" className={btn.secondary}>
                      Aç <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {/* KPI strip */}
              <div className={`${card} grid grid-cols-2 md:grid-cols-4 divide-line max-md:[&>*:nth-child(n+3)]:border-t md:divide-x [&>*:nth-child(even)]:border-l md:[&>*:nth-child(even)]:border-l-0 border-line`}>
                {[
                  { label: 'Pencere', value: summary.total_window_units, unit: 'adet' },
                  { label: 'Poz', value: new Set(summary.windows.map((w) => w.label)).size, unit: 'çeşit' },
                  { label: 'Cam parçası', value: summary.total_glass_panes, unit: 'adet' },
                  { label: 'Net cam alanı', value: fmtM2(summary.total_glass_area_m2), unit: 'm²' },
                ].map((kpi) => (
                  <div key={kpi.label} className="px-4 py-3.5 border-line">
                    <div className="text-xs text-fg-muted">{kpi.label}</div>
                    <div className="mt-1 text-xl font-semibold text-fg tabular-nums tracking-tight">
                      {kpi.value} <span className="text-xs font-normal text-fg-subtle">{kpi.unit}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Full-width 3D/2D Visualizer + Window Detail Panel Below */}
              <div className="space-y-4">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-0.5 bg-hover p-0.5 rounded-lg">
                    {([
                      { mode: '2d', icon: Layers, text: 'Teknik cephe' },
                      { mode: '3d', icon: Box, text: '3D önizleme' },
                    ] as const).map(({ mode, icon: Icon, text }) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setViewMode(mode)}
                        className={`px-3 h-7 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                          viewMode === mode ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" /> {text}
                      </button>
                    ))}
                  </div>

                  {viewMode === '3d' ? (
                    <Building3DViewer
                      floorCount={summary.project.floor_count}
                      windows={summary.windows}
                      selectedWindowId={selectedWindow?.id ?? null}
                      onSelectWindow={(w) => {
                        setActiveFacade(w.facade);
                        setSelectedWindow(w);
                      }}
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

                <WindowDetailPanel
                  windowItem={selectedWindow}
                  onDelete={async (id) => {
                    const w = summary.windows.find((x) => x.id === id);
                    const where = w ? `${w.facade} · ${w.floor === 0 ? 'Zemin' : `${w.floor}. Kat`} · A${w.axis_index}` : '';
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

              {/* Pricing / Offer Summary Card */}
              <PricingSummaryCard
                summary={summary}
                onUpdatePricing={handleUpdatePricing}
              />

              {/* Cutting List & Window Schedule */}
              <GlassSummaryTable
                summary={summary}
                selectedWindowId={selectedWindow?.id ?? null}
                onSelectWindow={(w) => {
                  setActiveFacade(w.facade);
                  setSelectedWindow(w);
                }}
              />
            </>
          )}
        </main>
      </div>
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

