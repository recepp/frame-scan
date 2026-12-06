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
    if (!window.confirm('Bu kullanıcıyı silmek istediğinize emin misiniz?')) return;
    try {
      await api.adminDeleteUser(id);
      if (selectedUserId === id) setSelectedUserId('all');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kullanıcı silinemedi');
    }
  };

  const handleDeleteProject = async (id: number) => {
    if (!window.confirm('Bu projeyi silmek istediğinize emin misiniz?')) return;
    try {
      await api.deleteProject(id);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proje silinemedi');
    }
  };

  if (loading && !data) {
    return (
      <div className="p-10 text-center text-slate-400 text-sm">
        Admin paneli yükleniyor...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 text-sm">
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
            <Shield className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">
              Admin Yönetim Dashboard&apos;u
            </h1>
            <p className="text-xs text-slate-400">
              Tüm kullanıcılar, şantiye verileri, metraj ve teklif hacmi özeti
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Yenile
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <KpiBox label="Toplam Kullanıcı" value={String(data.total_users)} />
        <KpiBox label="Toplam Şantiye" value={String(data.total_projects)} />
        <KpiBox label="Toplam Doğrama" value={`${data.total_windows} Adet`} />
        <KpiBox label="Toplam Net Cam" value={`${fmtTL(data.total_glass_m2)} m²`} tone="sky" />
        <KpiBox label="Toplam Teklif Hacmi" value={`${fmtTL(data.total_revenue_tl)} TL`} tone="emerald" />
      </div>

      {/* Users Management Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Kullanıcı Yönetimi ({data.users.length})
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowNewUser((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" /> Yeni Kullanıcı Ekle
          </button>
        </div>

        {showNewUser && (
          <form
            onSubmit={handleCreateUser}
            className="p-4 bg-slate-950/70 border-b border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
          >
            <input
              type="text"
              placeholder="Ad Soyad"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
            />
            <input
              type="email"
              placeholder="E-posta"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
            />
            <input
              type="password"
              placeholder="Şifre (min 6)"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'user' | 'admin')}
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
            >
              <option value="user">Kullanıcı (User)</option>
              <option value="admin">Yönetici (Admin)</option>
            </select>
            <button
              type="submit"
              className="py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
            >
              Kaydet
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">Kullanıcı</th>
                <th className="px-4 py-2.5 font-medium">E-posta</th>
                <th className="px-4 py-2.5 font-medium text-center">Rol</th>
                <th className="px-4 py-2.5 font-medium text-center">Proje Sayısı</th>
                <th className="px-4 py-2.5 font-medium text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.users.map((u) => {
                const isSelf = u.id === currentUser.id;
                const isSelected = selectedUserId === u.id;
                return (
                  <tr key={u.id} className={isSelected ? 'bg-blue-600/15' : 'hover:bg-slate-800/40'}>
                    <td className="px-4 py-2.5 font-semibold text-slate-100">
                      {u.name} {isSelf && <span className="text-[10px] text-sky-400">(Siz)</span>}
                    </td>
                    <td className="px-4 py-2.5 text-slate-300 font-mono text-[11px]">{u.email}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          u.role === 'admin'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {u.role.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono font-semibold text-slate-200">
                      {u.project_count}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedUserId(isSelected ? 'all' : u.id)}
                          className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer border ${
                            isSelected
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                          }`}
                        >
                          {isSelected ? 'Filtreyi Kaldır' : 'Projelerini Gör'}
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleRole(u)}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-amber-500/20 border border-slate-700 text-slate-300 hover:text-amber-300 text-[11px] cursor-pointer"
                            >
                              {u.role === 'admin' ? 'User Yap' : 'Admin Yap'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u.id)}
                              title="Kullanıcıyı Sil"
                              className="p-1 rounded hover:bg-red-500/20 text-slate-400 hover:text-red-400 cursor-pointer"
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
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Tüm Proje Dataları ({filteredProjects.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder="Proje, müşteri veya kullanıcı ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={selectedUserId}
              onChange={(e) =>
                setSelectedUserId(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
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
            <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">Şantiye / Proje</th>
                <th className="px-4 py-2.5 font-medium">Sahibi (Kullanıcı)</th>
                <th className="px-3 py-2.5 font-medium text-center">Kat / Adet</th>
                <th className="px-3 py-2.5 font-medium text-right">Profil / Cam</th>
                <th className="px-4 py-2.5 font-medium text-right">Genel Toplam</th>
                <th className="px-4 py-2.5 font-medium text-right">Yönet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Filtreye uygun proje bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredProjects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-100">{p.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {p.customer || 'Genel'} · {p.created_at}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="text-slate-200 font-medium">{p.owner_name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{p.owner_email}</div>
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-300">
                      {p.floor_count} Kat · {p.total_window_units} ad
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                      <div>{fmtTL(p.total_profile_mtul)} mtül</div>
                      <div className="text-sky-400 text-[11px]">{fmtTL(p.total_glass_m2)} m²</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-400">
                      {fmtTL(p.grand_total_tl)} TL
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenProject(p.id)}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" /> Aç &amp; Yönet
                        </button>
                        <a
                          href={api.getProjectPDFUrl(p.id)}
                          target="_blank"
                          rel="noreferrer"
                          title="PDF İndir"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(p.id)}
                          title="Projeyi Sil"
                          className="p-1.5 rounded-lg hover:bg-red-500/20 text-slate-400 hover:text-red-400 cursor-pointer"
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
  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
    <div className="text-[11px] text-slate-400">{label}</div>
    <div
      className={`text-base sm:text-lg font-bold font-mono mt-0.5 truncate ${
        tone === 'sky'
          ? 'text-sky-400'
          : tone === 'emerald'
          ? 'text-emerald-400'
          : 'text-slate-100'
      }`}
    >
      {value}
    </div>
  </div>
);
