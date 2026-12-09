import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  Building2,
  Shield,
  UserPlus,
  Trash2,
  FileDown,
  FolderOpen,
  Search,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api/client';
import { btn } from '../ui';
import { useConfirm } from './ConfirmDialog';
import type { AdminOverview, User } from '../types';

interface AdminDashboardProps {
  currentUser: User;
  onOpenProject: (projectId: number) => void;
}

const fmtTL = (v: number) =>
  new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  onOpenProject,
}) => {
  const confirm = useConfirm();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // New user form
  const [showNewUser, setShowNewUser] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.adminOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin verileri alınamadı');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.adminCreateUser({
        name: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
      });
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('user');
      setShowNewUser(false);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kullanıcı oluşturulamadı');
    }
  };

  const handleToggleRole = async (u: User) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    try {
      await api.adminUpdateUser(u.id, { role: nextRole });
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rol güncellenemedi');
    }
  };

  const handleDeleteUser = async (id: number) => {
    const user = data?.users.find((u) => u.id === id);
    const ok = await confirm({
      title: 'Kullanıcı silinsin mi?',
      message: user ? `${user.name} (${user.email}) kalıcı olarak silinecek.` : 'Kullanıcı kalıcı olarak silinecek.',
      confirmText: 'Sil',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.adminDeleteUser(id);
      if (selectedUserId === id) setSelectedUserId('all');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kullanıcı silinemedi');
    }
  };

  const handleDeleteProject = async (id: number) => {
    const project = data?.projects.find((p) => p.id === id);
    const ok = await confirm({
      title: 'Proje silinsin mi?',
      message: `${project ? `"${project.name}" ve ` : ''}içindeki tüm pencereler silinecek. Bu işlem geri alınamaz.`,
      confirmText: 'Sil',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteProject(id);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje silinemedi');
    }
  };

  if (loading && !data) {
    return (
      <div className="p-10 text-center text-fg-muted text-sm">
        Admin paneli yükleniyor...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 bg-red-500/10 border border-red-500/30 rounded-xl text-red-700 dark:text-red-300 text-sm">
        {error || 'Veri yüklenemedi'}
      </div>
    );
  }

  const filteredProjects = data.projects.filter((p) => {
    if (selectedUserId !== 'all' && p.user_id !== selectedUserId) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.customer.toLowerCase().includes(q) ||
        p.owner_name.toLowerCase().includes(q) ||
        p.owner_email.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-surface border border-line rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent border border-accent/20 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-fg tracking-tight">
              Admin Yönetim Paneli
            </h1>
            <p className="text-xs text-fg-muted mt-0.5">
              Tüm kullanıcılar, şantiye verileri, metraj ve teklif hacmi özeti
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          className={btn.secondary}
        >
          <RefreshCw className="w-3.5 h-3.5" /> Yenile
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
        <KpiBox label="Toplam Kullanıcı" value={String(data.total_users)} />
        <KpiBox label="Toplam Şantiye" value={String(data.total_projects)} />
        <KpiBox label="Toplam Doğrama" value={`${data.total_windows} Adet`} />
        <KpiBox label="Toplam Net Cam" value={`${fmtTL(data.total_glass_m2)} m²`} tone="sky" />
        <KpiBox label="Toplam Teklif Hacmi" value={`${fmtTL(data.total_revenue_tl)} TL`} tone="emerald" />
      </div>

      {/* Users Management Card */}
      <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-inset border border-line text-fg-muted inline-flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-bold text-fg">
              Kullanıcı Yönetimi ({data.users.length})
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowNewUser((v) => !v)}
            className={btn.accent}
          >
            <UserPlus className="w-3.5 h-3.5" /> Yeni Kullanıcı Ekle
          </button>
        </div>

        {showNewUser && (
          <form
            onSubmit={handleCreateUser}
            className="p-4 bg-inset/70 border-b border-line grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <input
              type="text"
              placeholder="Ad Soyad"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
              className="bg-surface border border-line-strong rounded-lg px-3 py-1.5 text-xs text-fg"
            />
            <input
              type="email"
              placeholder="E-posta"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
              className="bg-surface border border-line-strong rounded-lg px-3 py-1.5 text-xs text-fg"
            />
            <input
              type="password"
              placeholder="Şifre (min 6)"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="bg-surface border border-line-strong rounded-lg px-3 py-1.5 text-xs text-fg"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'user' | 'admin')}
              className="bg-surface border border-line-strong rounded-lg px-3 py-1.5 text-xs text-fg"
            >
              <option value="user">Kullanıcı (User)</option>
              <option value="admin">Yönetici (Admin)</option>
            </select>
            <button
              type="submit"
              className={btn.primary}
            >
              Kaydet
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-inset/70 text-fg-muted border-b border-line">
              <tr>
                <th className="px-4 py-2.5 font-medium">Kullanıcı</th>
                <th className="px-4 py-2.5 font-medium">E-posta</th>
                <th className="px-4 py-2.5 font-medium text-center">Rol</th>
                <th className="px-4 py-2.5 font-medium text-center">Proje Sayısı</th>
                <th className="px-4 py-2.5 font-medium text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {data.users.map((u) => {
                const isSelf = u.id === currentUser.id;
                const isSelected = selectedUserId === u.id;
                return (
                  <tr key={u.id} className={isSelected ? 'bg-accent/10' : 'hover:bg-hover/40'}>
                    <td className="px-4 py-2.5 font-semibold text-fg">
                      {u.name} {isSelf && <span className="text-[10px] text-accent">(Siz)</span>}
                    </td>
                    <td className="px-4 py-2.5 text-fg-muted font-mono text-[11px]">{u.email}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          u.role === 'admin'
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                            : 'bg-hover text-fg-muted'
                        }`}
                      >
                        {u.role.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono font-semibold text-fg">
                      {u.project_count}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedUserId(isSelected ? 'all' : u.id)}
                          className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer border ${
                            isSelected
                              ? 'bg-primary border-accent text-primary-fg'
                              : 'bg-hover border-line-strong text-fg-muted hover:text-fg'
                          }`}
                        >
                          {isSelected ? 'Filtreyi Kaldır' : 'Projelerini Gör'}
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleRole(u)}
                              className="px-2 py-1 rounded bg-hover hover:bg-amber-500/20 border border-line-strong text-fg-muted hover:text-amber-700 dark:hover:text-amber-300 text-[11px] cursor-pointer"
                            >
                              {u.role === 'admin' ? 'User Yap' : 'Admin Yap'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u.id)}
                              title="Kullanıcıyı Sil"
                              className="p-1 rounded hover:bg-red-500/20 text-fg-muted hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* All Projects Management Card */}
      <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-inset border border-line text-fg-muted inline-flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-bold text-fg">
              Tüm Proje Dataları ({filteredProjects.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder="Proje, müşteri veya kullanıcı ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-inset border border-line-strong rounded-lg pl-8 pr-3 py-1.5 text-xs text-fg focus:outline-none focus:border-accent"
              />
            </div>

            <select
              value={selectedUserId}
              onChange={(e) =>
                setSelectedUserId(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="bg-inset border border-line-strong rounded-lg px-2.5 py-1.5 text-xs text-fg"
            >
              <option value="all">Tüm Kullanıcılar</option>
              {data.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.project_count})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-inset/70 text-fg-muted border-b border-line">
              <tr>
                <th className="px-4 py-2.5 font-medium">Şantiye / Proje</th>
                <th className="px-4 py-2.5 font-medium">Sahibi (Kullanıcı)</th>
                <th className="px-3 py-2.5 font-medium text-center">Kat / Adet</th>
                <th className="px-3 py-2.5 font-medium text-right">Profil / Cam</th>
                <th className="px-4 py-2.5 font-medium text-right">Genel Toplam</th>
                <th className="px-4 py-2.5 font-medium text-right">Yönet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-fg-subtle">
                    Filtreye uygun proje bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredProjects.map((p) => (
                  <tr key={p.id} className="hover:bg-hover/40">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-fg">{p.name}</div>
                      <div className="text-[10px] text-fg-muted">
                        {p.customer || 'Genel'} · {p.created_at}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="text-fg font-medium">{p.owner_name}</div>
                      <div className="text-[10px] text-fg-muted font-mono">{p.owner_email}</div>
                    </td>
                    <td className="px-3 py-2.5 text-center text-fg-muted">
                      {p.floor_count} Kat · {p.total_window_units} ad
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-fg-muted">
                      <div>{fmtTL(p.total_profile_mtul)} mtül</div>
                      <div className="text-accent text-[11px]">{fmtTL(p.total_glass_m2)} m²</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-fg">
                      {fmtTL(p.grand_total_tl)} TL
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenProject(p.id)}
                          className="px-2.5 py-1 rounded-lg bg-primary hover:bg-primary-hover text-primary-fg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" /> Aç &amp; Yönet
                        </button>
                        <a
                          href={api.getProjectPDFUrl(p.id)}
                          target="_blank"
                          rel="noreferrer"
                          title="PDF İndir"
                          className="p-1.5 rounded-lg bg-hover hover:bg-line-strong border border-line-strong text-accent"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(p.id)}
                          title="Projeyi Sil"
                          className="p-1.5 rounded-lg hover:bg-red-500/20 text-fg-muted hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const KpiBox: React.FC<{
  label: string;
  value: string;
  tone?: 'default' | 'sky' | 'emerald';
}> = ({ label, value, tone = 'default' }) => (
  <div
    className={`bg-surface border rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${
      tone === 'sky'
        ? 'border-accent/25 bg-gradient-to-br from-accent-soft/70 to-surface'
        : tone === 'emerald'
        ? 'border-emerald-500/25 bg-gradient-to-br from-emerald-500/8 to-surface'
        : 'border-line'
    }`}
  >
    <div className="text-xs font-medium text-fg-muted">{label}</div>
    <div
      className={`text-lg sm:text-xl font-bold font-mono mt-1.5 truncate tabular-nums ${
        tone === 'sky'
          ? 'text-accent'
          : tone === 'emerald'
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-fg'
      }`}
    >
      {value}
    </div>
  </div>
);
