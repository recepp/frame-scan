import React, { useEffect, useRef, useState } from 'react';
import {
  Settings,
  Sun,
  Moon,
  SlidersHorizontal,
  LogOut,
  ChevronRight,
} from 'lucide-react';
import type { User } from '../types';
import { useTheme } from '../theme';
import { btn } from '../ui';

interface SettingsMenuProps {
  user: User;
  onOpenDefaultPrices: () => void;
  onLogout: () => void;
}

export const SettingsMenu: React.FC<SettingsMenuProps> = ({
  user,
  onOpenDefaultPrices,
  onLogout,
}) => {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Ayarlar"
        aria-label="Ayarlar"
        className={`${btn.icon} ${open ? 'border-line-strong bg-hover text-fg' : ''}`}
      >
        <Settings className={`w-4 h-4 transition-transform duration-200 ${open ? 'rotate-45' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-72 rounded-2xl bg-surface border border-line/90 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.22)] dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.72)] ring-1 ring-black/[0.03] dark:ring-white/[0.05] z-50 overflow-hidden animate-[fs-fade_130ms_ease-out]"
        >
          {/* User info */}
          <div className="px-4 py-3 border-b border-line/70 bg-inset/40">
            <div className="text-xs font-semibold text-fg truncate">{user.name}</div>
            <div className="text-[11px] text-fg-muted truncate mt-0.5">{user.email}</div>
          </div>

          {/* Theme switcher */}
          <div className="px-3.5 py-3 border-b border-line/70 space-y-2">
            <div className="text-[11px] font-medium text-fg-subtle px-0.5">Görünüm</div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-inset border border-line/70">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'bg-surface text-fg shadow-xs border border-line'
                    : 'text-fg-muted hover:text-fg'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                Açık
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-surface text-fg shadow-xs border border-line'
                    : 'text-fg-muted hover:text-fg'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-blue-400" />
                Koyu
              </button>
            </div>
          </div>

          {/* Default prices & Logout */}
          <div className="p-1.5 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenDefaultPrices();
              }}
              className="w-full px-2.5 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left hover:bg-hover transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7.5 h-7.5 rounded-lg bg-accent-soft text-accent inline-flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-fg leading-tight">
                    Varsayılan Fiyatlar
                  </div>
                  <div className="text-[11px] text-fg-muted truncate mt-0.5">
                    Profil, cam, panel, KDV ve aksesuarlar
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-fg-subtle shrink-0" />
            </button>

            <div className="my-1 border-t border-line/60" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <span className="w-7.5 h-7.5 rounded-lg bg-red-500/10 inline-flex items-center justify-center shrink-0">
                <LogOut className="w-3.5 h-3.5" />
              </span>
              Çıkış Yap
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
