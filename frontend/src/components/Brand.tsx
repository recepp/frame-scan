import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme';

/** FrameScan mark: a window frame with a mullion and transom, drawn in the current text colour. */
export const LogoMark: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <span
    className={`inline-flex items-center justify-center rounded-md bg-primary text-primary-fg shrink-0 ${className}`}
    aria-hidden="true"
  >
    <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" stroke="currentColor" strokeWidth="2.2">
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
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
      className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border border-line text-fg-muted hover:text-fg hover:bg-hover cursor-pointer transition-colors ${className}`}
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};
