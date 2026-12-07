import React, { useEffect, useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import {
  Building2,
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
  ChevronLeft,
  ChevronRight,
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
import { fmtM2 } from './utils/format';

const WorkspacePage: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [profiles, setProfiles] = useState<PVCProfile[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
  const [summary, setSummary] = useState<ProjectSummary | null>(null);
  const [activeFacade, setActiveFacade] = useState<Facade>('Güney');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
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
      });
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      setProjName('');
      setProjCustomer('');
      setProjAddress('');
      setProjFloors(3);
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
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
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
    <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col overflow-x-hidden">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/95 sticky top-0 z-30 backdrop-blur-xs">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 min-h-14 py-2 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            {activeTab === 'workspace' && (
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                title={sidebarOpen ? 'Sol Menüyü Gizle' : 'Şantiyeler ve Profilleri Aç'}
                className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
              >
                {sidebarOpen ? (
                  <ChevronLeft className="w-4 h-4 text-sky-400" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-sky-400" />
                )}
              </button>
            )}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-sky-400 flex items-center justify-center shadow-sm shrink-0">
              <Building2 className="w-4.5 h-4.5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-sm tracking-tight text-white block sm:inline">
                FrameScan
              </span>
              <span className="hidden md:inline-block ml-2 text-[11px] text-slate-400 border-l border-slate-700 pl-2">
                PVC Pencere & Net Cam Kesim Hesaplama
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Admin Dashboard Toggle (admin role only) */}
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() =>
                  setActiveTab((t) => (t === 'admin' ? 'workspace' : 'admin'))
                }
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                  activeTab === 'admin'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{activeTab === 'admin' ? 'Şantiyeler' : 'Admin Panel'}</span>
              </button>
            )}

            {/* Desktop Action Buttons */}
            {activeTab === 'workspace' && summary && (
              <div className="hidden sm:flex items-center gap-2">
                <a
                  href={api.getProjectPDFUrl(summary.project.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-medium flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5 text-sky-400" /> PDF İndir
                </a>

                <button
                  type="button"
                  onClick={handleShare}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Kopyalandı
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" /> Raporu Paylaş
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 sm:pl-2 sm:ml-1 sm:border-l border-slate-800">
              <span className="hidden lg:inline text-xs text-slate-300 font-medium">
                {user.name}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                title="Çıkış Yap"
                className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-red-500/20 hover:text-red-300 border border-slate-700 text-slate-300 text-xs flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Çıkış</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Action Bar */}
        {activeTab === 'workspace' && summary && (
          <div className="sm:hidden border-t border-slate-800/80 px-3 py-2 grid grid-cols-2 gap-2 bg-slate-900/95">
            <a
              href={api.getProjectPDFUrl(summary.project.id)}
              target="_blank"
              rel="noreferrer"
              className="py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-medium flex items-center justify-center gap-1.5"
            >
              <FileDown className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">PDF İndir</span>
            </a>

            <button
              type="button"
              onClick={handleShare}
              className="py-2 px-2 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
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
      <div className="max-w-[1600px] w-full mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 sm:p-6">
        {/* Left Sidebar: Projects & Profile Catalog (collapsible via top-left arrow) */}
        {sidebarOpen && (
        <aside className="lg:col-span-3 xl:col-span-2 flex flex-col gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={() => setProjectsSectionOpen((v) => !v)}
                className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
              >
                {projectsSectionOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400" />
                )}
                <span>Şantiyeler ({projects.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProjectsSectionOpen(true);
                  setShowNewProject((v) => !v);
                }}
                className="px-2 py-1 rounded-md bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" /> Yeni
              </button>
            </div>

            {projectsSectionOpen && showNewProject && (
              <form
                onSubmit={handleCreateProject}
                className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2.5"
              >
                <input
                  type="text"
                  placeholder="Şantiye / Proje Adı"
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  required
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  placeholder="Müşteri / Firma"
                  value={projCustomer}
                  onChange={(e) => setProjCustomer(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  placeholder="Adres / İlçe"
                  value={projAddress}
                  onChange={(e) => setProjAddress(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] text-slate-400">Kat Sayısı:</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={projFloors}
                    onChange={(e) => setProjFloors(Number(e.target.value))}
                    className="w-20 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 text-center"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">
                      Profil (TL/mtül)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="10"
                      value={projProfilePrice}
                      onChange={(e) => setProjProfilePrice(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-0.5">
                      Cam (TL/m²)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="10"
                      value={projGlassPrice}
                      onChange={(e) => setProjGlassPrice(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-mono"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Proje Oluştur
                </button>
              </form>
            )}

            {projectsSectionOpen && (
            <div className="space-y-1 max-h-[420px] overflow-y-auto">
              {projects.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Başlamak için yeni bir inşaat projesi oluşturun.
                </p>
              ) : (
                projects.map((p) => {
                  const active = p.id === activeProjectId;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setActiveProjectId(p.id)}
                      className={`group px-2.5 py-2 rounded-lg cursor-pointer flex items-center justify-between transition-colors ${
                        active
                          ? 'bg-blue-600/20 border border-blue-500/40 text-white'
                          : 'hover:bg-slate-800/70 text-slate-300 border border-transparent'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {p.floor_count} Kat · {p.customer || 'Genel'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteProject(p.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                        title="Projeyi Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
            )}
          </div>

          {/* Profile Catalog Mini Reference */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <button
              type="button"
              onClick={() => setProfilesSectionOpen((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300 hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-1">
                {profilesSectionOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-sky-400" />
                )}
                Kayıtlı Profil Serileri ({profiles.length})
              </span>
            </button>
            {profilesSectionOpen && (
            <div className="space-y-1.5 mt-2">
              {profiles.map((prof) => {
                const isAlu = prof.material === 'Alüminyum';
                return (
                  <div
                    key={prof.id}
                    className="bg-slate-950/70 border border-slate-800/80 rounded-lg px-2.5 py-1.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-200 truncate">
                        {prof.brand} {prof.model}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-semibold shrink-0 ${
                          isAlu
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {isAlu ? 'ALU' : 'PVC'}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {prof.system_depth_mm}mm · Kasa {prof.frame_width_mm} · Kanat {prof.sash_width_mm}
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        </aside>
        )}

        {/* Main Workspace */}
        <main className={`${sidebarOpen ? 'lg:col-span-9 xl:col-span-10' : 'lg:col-span-12'} space-y-5`}>
          {error && (
            <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex justify-between items-center">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="underline text-red-200 cursor-pointer"
              >
                Kapat
              </button>
            </div>
          )}

          {!summary ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 flex flex-col items-center justify-center text-center">
              <Building2 className="w-12 h-12 text-blue-500/70 mb-3" />
              <h2 className="text-lg font-bold text-slate-100">
                FrameScan Şantiye Çalışma Alanı
              </h2>
              <p className="text-sm text-slate-400 max-w-md mt-1">
                Yeni bir şantiye oluşturun, kat ve cephelere pencere boşluklarını ekleyin. Seçilen PVC profil serisine göre net cam kesim ölçüleri, cephe modeli ve PDF raporu otomatik hazırlansın.
              </p>
              <button
                type="button"
                onClick={() => setShowNewProject(true)}
                className="mt-5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FolderPlus className="w-4 h-4" /> İlk Şantiyeyi Oluştur
              </button>
            </div>
          ) : (
            <>
              {/* Share URL Banner when generated */}
              {shareUrl && (
                <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 text-emerald-300 min-w-0 flex-1">
                    <Share2 className="w-4 h-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[11px] text-emerald-300/90 sm:hidden mb-1">
                        Paylaşılabilir Rapor Linki
                      </div>
                      <code className="block w-full truncate bg-slate-950 px-2.5 py-1.5 rounded-lg text-emerald-200 border border-emerald-500/20 text-[11px]">
                        {shareUrl}
                      </code>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleShare}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Kopyalandı
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5" /> Kopyala
                        </>
                      )}
                    </button>
                    <a
                      href={shareUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/30 text-emerald-300 hover:text-emerald-200 font-semibold flex items-center justify-center gap-1.5"
                    >
                      Raporu Aç <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {/* KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-400">Aktif Şantiye</div>
                  <div className="text-sm font-bold text-white truncate mt-0.5">
                    {summary.project.name}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {summary.project.floor_count} Kat · {summary.project.customer || 'Genel'}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-400">Toplam Pencere</div>
                  <div className="text-lg font-bold font-mono text-slate-100 mt-0.5">
                    {summary.total_window_units} <span className="text-xs font-normal text-slate-400">Adet</span>
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-400">Toplam Cam Parçası</div>
                  <div className="text-lg font-bold font-mono text-slate-100 mt-0.5">
                    {summary.total_glass_panes} <span className="text-xs font-normal text-slate-400">Cam</span>
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-400">Toplam Net Cam Alanı</div>
                  <div className="text-lg font-bold font-mono text-sky-400 mt-0.5">
                    {fmtM2(summary.total_glass_area_m2)} <span className="text-xs font-normal text-sky-300">m²</span>
                  </div>
                </div>
              </div>

              {/* Full-width 3D/2D Visualizer + Window Detail Panel Below */}
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center gap-1 bg-slate-900 border border-slate-800 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setViewMode('3d')}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          viewMode === '3d'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Box className="w-3.5 h-3.5" /> 3D İnşaat Önizleme
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('2d')}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          viewMode === '2d'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" /> 2D Teknik Cephe
                      </button>
                    </div>
                  </div>

                  {viewMode === '3d' ? (
                    <Building3DViewer
                      floorCount={summary.project.floor_count}
                      windows={summary.windows}
                      selectedWindowId={selectedWindow?.id ?? null}
                      onAddWindow={() => setShowWindowModal(true)}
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
                      onAddWindow={() => setShowWindowModal(true)}
                      onSelectWindow={(w) => setSelectedWindow(w)}
                    />
                  )}
                </div>

                <WindowDetailPanel
                  windowItem={selectedWindow}
                  onDelete={handleDeleteWindow}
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
        <Route path="/" element={<WorkspacePage />} />
        <Route path="/share/:token" element={<ShareReportView />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

