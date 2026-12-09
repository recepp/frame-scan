import React, { useState } from 'react';
import {
  LogIn,
  UserPlus,
  Mail,
  Lock,
  User as UserIcon,
  Layers,
  Scissors,
  FileText,
  Sparkles,
} from 'lucide-react';
import { LogoMark, ThemeToggle } from './Brand';
import { btn, field, label } from '../ui';
import { api, setAuthToken } from '../api/client';
import type { User } from '../types';
import { Footer } from './Footer';

interface LoginViewProps {
  onAuthenticated: (user: User) => void;
}

const FEATURES = [
  {
    icon: Layers,
    title: '2D Cephe & 3D Bina Modeli',
    desc: 'Kat ve akslara sürükle-bırak ile poz yerleştirin, cepheyi anında 3D inceleyin.',
  },
  {
    icon: Scissors,
    title: 'Milimetrik Net Cam Kesimi',
    desc: 'PVC ve alüminyum seri düşümlerine göre otomatik cam kesim listesi ve metraj.',
  },
  {
    icon: FileText,
    title: 'PDF Teklif & Canlı Müşteri Linki',
    desc: 'Teknik kesim şemalı PDF raporu ve giriş gerektirmeyen salt-okunur paylaşım.',
  },
];

export const LoginView: React.FC<LoginViewProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem başarısız');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setMode('login');
    setEmail('admin@framescan.local');
    setPassword('framescan123');
    setError(null);
  };

  return (
    <div className="min-h-dvh bg-canvas flex flex-col relative overflow-x-hidden">
      {/* Top right theme toggle */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20">
        <ThemeToggle />
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 relative z-10">
        {/* Left Architectural Showcase (Desktop) */}
        <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between p-12 xl:p-16 border-r border-line bg-surface overflow-hidden">
          <div className="absolute inset-0 bg-blueprint opacity-60 pointer-events-none" />
          <div
            className="absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl pointer-events-none opacity-25 dark:opacity-15"
            style={{ background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)' }}
          />
          <div
            className="absolute -bottom-32 right-0 w-[440px] h-[440px] rounded-full blur-3xl pointer-events-none opacity-15 dark:opacity-10"
            style={{ background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)' }}
          />

          <div className="relative z-10 flex items-center gap-3">
            <LogoMark className="w-10 h-10" />
            <div>
              <div className="font-bold text-lg tracking-tight text-fg leading-none">FrameScan</div>
              <div className="text-xs text-fg-subtle mt-1">Pencere &amp; Cam Kesim Mühendisliği</div>
            </div>
          </div>

          <div className="relative z-10 max-w-xl my-auto py-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent-soft border border-accent/20 text-accent text-xs font-medium mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              Şantiye cephesinden net cam kesim listesine
            </div>
            <h1 className="text-3xl xl:text-4xl font-bold tracking-tight text-fg leading-[1.15]">
              Pencere boşluklarını girin,{' '}
              <span className="text-accent">net cam ölçülerini</span> ve teklifi saniyeler içinde hazırlayın.
            </h1>
            <p className="text-sm xl:text-[15px] text-fg-muted mt-4 leading-relaxed max-w-lg">
              PVC ve alüminyum profil serilerine özel düşüm parametreleriyle hatasız üretim listeleri,
              2D/3D cephe modelleri ve paylaşılabilir müşteri raporları oluşturun.
            </p>

            <div className="mt-9 grid gap-3.5">
              {FEATURES.map(({ icon: Icon, title, desc }) => (
                <div
                  key={title}
                  className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-canvas/70 border border-line/90 backdrop-blur-xs"
                >
                  <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-fg">{title}</div>
                    <div className="text-xs text-fg-muted mt-0.5 leading-relaxed">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-6 text-xs text-fg-subtle">
            <span className="font-mono">mm hassasiyet</span>
            <span>·</span>
            <span>PVC &amp; Alüminyum katalog</span>
            <span>·</span>
            <span>Otomatik PDF &amp; KDV hesabı</span>
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-5 sm:p-8">
          <div className="w-full max-w-[400px] animate-[fs-slide-up_260ms_ease-out]">
            {/* Mobile Brand Header */}
            <div className="pb-6 text-center lg:text-left">
              <div className="flex items-center justify-center lg:hidden gap-2.5 mb-4">
                <LogoMark className="w-10 h-10" />
              </div>
              <h2 className="text-2xl font-bold text-fg tracking-tight">
                {mode === 'login' ? 'Tekrar hoş geldiniz' : 'Yeni hesap oluşturun'}
              </h2>
              <p className="text-sm text-fg-muted mt-1.5">
                {mode === 'login'
                  ? 'Şantiyelerinize ve kesim raporlarınıza erişmek için giriş yapın.'
                  : 'FrameScan ile projelerinizi hemen yönetmeye başlayın.'}
              </p>
            </div>

            <div className="bg-surface border border-line rounded-2xl shadow-[0_8px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.4)] overflow-hidden">
              {/* Mode Tabs */}
              <div className="px-6 pt-5">
                <div className="grid grid-cols-2 bg-inset p-1 rounded-xl border border-line/80">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className={`h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      mode === 'login'
                        ? 'bg-surface text-fg shadow-xs ring-1 ring-line/60'
                        : 'text-fg-muted hover:text-fg'
                    }`}
                  >
                    Giriş Yap
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className={`h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      mode === 'register'
                        ? 'bg-surface text-fg shadow-xs ring-1 ring-line/60'
                        : 'text-fg-muted hover:text-fg'
                    }`}
                  >
                    Kayıt Ol
                  </button>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {error && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs leading-relaxed">
                    {error}
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label className={label}>Ad Soyad</label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-fg-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        placeholder="Örn: Recep Yılmaz"
                        className={`${field} pl-10`}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className={label}>E-posta</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-fg-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="ornek@firma.com"
                      className={`${field} pl-10`}
                    />
                  </div>
                </div>

                <div>
                  <label className={label}>Şifre</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-fg-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      placeholder="••••••••"
                      className={`${field} pl-10`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`${btn.accent} w-full h-10.5 text-sm font-semibold mt-1`}
                >
                  {mode === 'login' ? (
                    <>
                      <LogIn className="w-4 h-4" />
                      {loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      {loading ? 'Hesap oluşturuluyor...' : 'Hesap Oluştur'}
                    </>
                  )}
                </button>

                {/* The demo account exists only in local development; production builds hide this shortcut. */}
                {import.meta.env.DEV && mode === 'login' && (
                  <button
                    type="button"
                    onClick={fillDemo}
                    className={`${btn.secondary} w-full h-9 text-xs text-fg-muted`}
                  >
                    Demo Hesabı Doldur (admin@framescan.local)
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};
