import React, { useState } from 'react';
import { LogIn, UserPlus } from 'lucide-react';
import { LogoMark, ThemeToggle } from './Brand';
import { btn, field, label } from '../ui';
import { api, setAuthToken } from '../api/client';
import type { User } from '../types';
import { Footer } from './Footer';

interface LoginViewProps {
  onAuthenticated: (user: User) => void;
}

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
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      <div className="flex-1 flex items-center justify-center p-4 relative z-10">
        <div className="w-full max-w-sm">
        <div className="pb-6 text-center">
          <LogoMark className="w-10 h-10 mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-fg tracking-tight">FrameScan</h1>
          <p className="text-sm text-fg-muted mt-1">Pencere ölçüsünden net cam kesim listesine</p>
        </div>
        <div className="bg-surface border border-line rounded-2xl shadow-sm overflow-hidden">

        {/* Mode Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 bg-hover p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`h-7 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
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
              className={`h-7 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
              }`}
            >
              Kayıt Ol
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-700 dark:text-red-300 text-xs">
              {error}
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className={label}>Ad Soyad</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Örn: Recep Yılmaz"
                className={field}
              />
            </div>
          )}

          <div>
            <label className={label}>E-posta</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="ornek@firma.com"
              className={field}
            />
          </div>

          <div>
            <label className={label}>Şifre</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="••••••••"
              className={field}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`${btn.primary} w-full h-10 text-sm`}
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
              className={`${btn.ghost} w-full`}
            >
              Demo Hesabı Doldur (admin@framescan.local)
            </button>
          )}
        </form>
        </div>
        </div>
      </div>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
};

