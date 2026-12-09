import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Building2,
  CheckCircle2,
  Clock,
  LayoutGrid,
  MapPin,
  User as UserIcon,
  ArrowRight,
  Trash2,
  FileDown,
  RotateCcw,
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
} from 'lucide-react';
import type { Project, ProjectStatus, PVCProfile, User } from '../types';
import { profileColor } from '../types';
import { api } from '../api/client';
import { btn, card, fieldSm } from '../ui';

interface HomeDashboardProps {
  user: User;
  projects: Project[];
  profiles: PVCProfile[];
  onOpenProject: (projectId: number) => void;
  onNewProject: () => void;
  onToggleStatus: (project: Project, nextStatus: ProjectStatus) => Promise<void>;
  onDeleteProject: (project: Project) => void;
}

type StatusFilter = 'all' | 'active' | 'completed';

const isCompleted = (p: Project) => p.status === 'completed';

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  projects,
  profiles,
  onOpenProject,
  onNewProject,
  onToggleStatus,
  onDeleteProject,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const stats = useMemo(() => {
    let active = 0;
    let completed = 0;
    let totalWindows = 0;
    for (const p of projects) {
      if (isCompleted(p)) completed++;
      else active++;
      totalWindows += (p.windows ?? []).reduce((sum, w) => sum + (w.quantity || 1), 0);
    }
    return { total: projects.length, active, completed, totalWindows };
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === 'active' && isCompleted(p)) return false;
      if (filter === 'completed' && !isCompleted(p)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.customer || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q)
      );
    });
  }, [projects, filter, search]);

  const handleStatusClick = async (e: React.MouseEvent, p: Project) => {
    e.stopPropagation();
    const next: ProjectStatus = isCompleted(p) ? 'active' : 'completed';
    setBusyId(p.id);
    try {
      await onToggleStatus(p, next);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 animate-[fs-fade_180ms_ease-out]">
      {/* Hero Banner */}
      <section className={`${card} p-5 sm:p-6 relative overflow-hidden`}>
        <div className="absolute inset-0 bg-blueprint opacity-35 pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.08em] text-accent">
              Ana Sayfa · Şantiye Yönetimi
            </div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-fg mt-1">
              Hoş geldiniz, {user.name.split(' ')[0]}
            </h1>
            <p className="text-sm text-fg-muted mt-1 max-w-xl">
              Devam eden ve tamamlanan tüm projelerinizi buradan takip edin; bir projeye tıklayarak cephe tasarımı, cam kesim listesi ve teklif akışına geçin.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewProject}
            className={`${btn.accent} h-10.5 px-5 text-sm font-semibold shrink-0`}
          >
            <Plus className="w-4 h-4" /> Yeni Şantiye
          </button>
        </div>
      </section>

      {/* Overview KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: 'Toplam Proje',
            value: stats.total,
            unit: 'şantiye',
            icon: Building2,
            tone: 'default' as const,
            onClick: () => setFilter('all'),
          },
          {
            label: 'Devam Eden',
            value: stats.active,
            unit: 'aktif',
            icon: Clock,
            tone: 'accent' as const,
            onClick: () => setFilter('active'),
          },
          {
            label: 'Tamamlanan',
            value: stats.completed,
            unit: 'biten',
            icon: CheckCircle2,
            tone: 'emerald' as const,
            onClick: () => setFilter('completed'),
          },
          {
            label: 'Toplam Pencere',
            value: stats.totalWindows,
            unit: 'adet',
            icon: LayoutGrid,
            tone: 'default' as const,
            onClick: undefined,
          },
        ].map(({ label: kpiLabel, value, unit, icon: Icon, tone, onClick }) => (
          <div
            key={kpiLabel}
            onClick={onClick}
            className={`${card} p-4 transition-all ${
              onClick ? 'cursor-pointer hover:border-line-strong hover:-translate-y-0.5' : ''
            } ${
              tone === 'accent'
                ? 'bg-gradient-to-br from-accent-soft/75 to-surface border-accent/25'
                : tone === 'emerald'
                ? 'bg-gradient-to-br from-emerald-500/8 to-surface border-emerald-500/25'
                : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-fg-muted">{kpiLabel}</span>
              <span
                className={`w-7.5 h-7.5 rounded-lg inline-flex items-center justify-center ${
                  tone === 'accent'
                    ? 'bg-accent text-white'
                    : tone === 'emerald'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-inset text-fg-subtle border border-line'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-1.5">
              <span
                className={`text-2xl font-bold tabular-nums tracking-tight ${
                  tone === 'accent'
                    ? 'text-accent'
                    : tone === 'emerald'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-fg'
                }`}
              >
                {value}
              </span>
              <span className="text-xs font-medium text-fg-subtle">{unit}</span>
            </div>
          </div>
        ))}
      </section>

      {/* Filter & Search Toolbar */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 bg-surface border border-line p-1 rounded-xl shadow-2xs self-start">
            {([
              { key: 'all', label: 'Tümü', count: stats.total },
              { key: 'active', label: 'Devam Eden', count: stats.active },
              { key: 'completed', label: 'Tamamlanan', count: stats.completed },
            ] as const).map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`px-3 h-8 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                    active
                      ? 'bg-primary text-primary-fg shadow-xs'
                      : 'text-fg-muted hover:text-fg hover:bg-hover'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                      active ? 'bg-white/15 text-primary-fg' : 'bg-inset border border-line text-fg-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Proje, müşteri veya ilçe ara..."
              className={`${fieldSm} pl-9 h-9.5 rounded-xl`}
            />
          </div>
        </div>

        {/* Project Cards Grid */}
        {filtered.length === 0 ? (
          <div className={`${card} px-6 py-16 text-center flex flex-col items-center`}>
            <span className="w-12 h-12 rounded-2xl bg-inset border border-line text-fg-subtle flex items-center justify-center mb-3.5">
              <Building2 className="w-6 h-6" />
            </span>
            <h3 className="text-base font-bold text-fg">
              {projects.length === 0
                ? 'Henüz şantiye oluşturmadınız'
                : filter === 'completed'
                ? 'Tamamlanan proje yok'
                : filter === 'active'
                ? 'Devam eden proje yok'
                : 'Aramayla eşleşen proje bulunamadı'}
            </h3>
            <p className="text-xs text-fg-muted mt-1 max-w-sm">
              {projects.length === 0
                ? 'İlk şantiyenizi oluşturarak pencere ölçülerini girmeye ve net cam kesim listesini çıkarmaya başlayın.'
                : 'Farklı bir durum sekmesi seçebilir veya yeni bir şantiye başlatabilirsiniz.'}
            </p>
            {projects.length === 0 && (
              <button type="button" onClick={onNewProject} className={`${btn.accent} mt-5 h-9.5 px-4`}>
                <Plus className="w-4 h-4" /> Yeni Şantiye Oluştur
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((p) => {
              const done = isCompleted(p);
              const winCount = (p.windows ?? []).reduce((s, w) => s + (w.quantity || 1), 0);
              const pozCount = new Set((p.windows ?? []).map((w) => w.label)).size;
              const defProf = profiles.find((pr) => pr.id === p.default_profile_id);
              const color = profileColor(p.default_color);
              const isBusy = busyId === p.id;

              return (
                <article
                  key={p.id}
                  onClick={() => onOpenProject(p.id)}
                  className={`${card} group p-4 sm:p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all hover:border-accent/45 hover:shadow-md`}
                >
                  <div className="space-y-3">
                    {/* Top row: Status badge + quick tools */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          done
                            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-accent-soft border-accent/25 text-accent'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            done ? 'bg-emerald-500' : 'bg-accent animate-pulse'
                          }`}
                        />
                        {done ? 'Tamamlanan' : 'Devam Eden'}
                      </span>

                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <a
                          href={api.getProjectPDFUrl(p.id)}
                          target="_blank"
                          rel="noreferrer"
                          title="PDF Raporu İndir"
                          className="w-7.5 h-7.5 rounded-lg inline-flex items-center justify-center text-fg-subtle hover:text-accent hover:bg-accent-soft transition-colors"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(p)}
                          title="Projeyi Sil"
                          className="w-7.5 h-7.5 rounded-lg inline-flex items-center justify-center text-fg-subtle hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Title & Customer */}
                    <div>
                      <h3 className="text-base font-bold text-fg group-hover:text-accent transition-colors truncate">
                        {p.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted mt-1">
                        <span className="inline-flex items-center gap-1 truncate">
                          <UserIcon className="w-3.5 h-3.5 text-fg-subtle shrink-0" />
                          <span className="truncate">{p.customer || 'Genel Müşteri'}</span>
                        </span>
                        {p.address && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 text-fg-subtle shrink-0" />
                            <span className="truncate">{p.address}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Specs chips */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-inset border border-line font-mono text-fg-muted">
                        {p.floor_count} kat
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-inset border border-line font-mono text-fg-muted">
                        {winCount} pencere · {pozCount} poz
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-inset border border-line text-fg-muted">
                        <span
                          className="w-2.5 h-2.5 rounded-xs border border-line-strong"
                          style={{ backgroundColor: color.hex }}
                        />
                        {defProf ? `${defProf.brand} ${defProf.model}` : color.label}
                      </span>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div className="pt-3 border-t border-line flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={(e) => handleStatusClick(e, p)}
                      className={`px-2.5 h-7.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                        done
                          ? 'bg-inset border-line text-fg-muted hover:text-fg hover:bg-hover'
                          : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                      }`}
                    >
                      {done ? (
                        <>
                          <RotateCcw className="w-3 h-3" /> Devam Edene Al
                        </>
                      ) : (
                        <>
                          <Check className="w-3 h-3" /> Tamamlandı İşaretle
                        </>
                      )}
                    </button>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent group-hover:translate-x-0.5 transition-transform">
                      Projeyi Aç <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Collapsible Profile Catalog Reference */}
      <section className={`${card} overflow-hidden`}>
        <button
          type="button"
          onClick={() => setCatalogOpen((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-hover/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-inset border border-line text-fg-muted inline-flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            <div className="text-left">
              <div className="text-sm font-bold text-fg">
                Sistem Profil Serileri Kataloğu ({profiles.length} seri)
              </div>
              <div className="text-xs text-fg-muted">
                Tanımlı PVC ve Alüminyum profillerin kasa, kanat ve derinlik parametreleri
              </div>
            </div>
          </div>
          {catalogOpen ? (
            <ChevronDown className="w-4 h-4 text-fg-muted shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-fg-muted shrink-0" />
          )}
        </button>

        {catalogOpen && (
          <div className="p-4 sm:p-5 border-t border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 bg-inset/40">
            {profiles.map((prof) => {
              const isAlu = prof.material === 'Alüminyum';
              return (
                <div key={prof.id} className="p-3 rounded-xl bg-surface border border-line">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-fg truncate">
                      {prof.brand} {prof.model}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${
                        isAlu
                          ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                          : 'bg-accent-soft text-accent border border-accent/20'
                      }`}
                    >
                      {isAlu ? 'ALU' : 'PVC'}
                    </span>
                  </div>
                  <div className="text-[11px] text-fg-muted font-mono mt-1.5">
                    {prof.system_depth_mm}mm · kasa {prof.frame_width_mm} · kanat {prof.sash_width_mm}
                  </div>
                  <div className="text-[10px] text-fg-subtle mt-0.5">{prof.glass_thickness}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
