import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme';

/** FrameScan architectural mark: window frame with mullion & transom inside a refined emblem. */
export const LogoMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <span
    className={`inline-flex items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-hover text-primary-fg shadow-xs ring-1 ring-inset ring-white/15 shrink-0 ${className}`}
    aria-hidden="true"
  >
    <svg viewBox="0 0 24 24" className="w-[58%] h-[58%]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M12 3v18M3 13h18" />
    </svg>
  </span>
);

export const ThemeToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      title={dark ? 'Açık temaya geç' : 'Koyu temaya geç'}
      aria-label={dark ? 'Açık temaya geç' : 'Koyu temaya geç'}
      className={`w-8.5 h-8.5 inline-flex items-center justify-center rounded-xl border border-line bg-surface/70 text-fg-muted hover:text-fg hover:bg-hover hover:border-line-strong cursor-pointer transition-all duration-150 active:scale-[0.96] ${className}`}
    >
      {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};
