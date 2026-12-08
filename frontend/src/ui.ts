// Shared class strings so buttons, fields and cards look the same everywhere.

const btnBase =
  'inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export const btn = {
  primary: `${btnBase} px-3 h-8 bg-primary text-primary-fg hover:bg-primary-hover`,
  secondary: `${btnBase} px-3 h-8 bg-surface text-fg border border-line hover:bg-hover`,
  ghost: `${btnBase} px-2.5 h-8 text-fg-muted hover:text-fg hover:bg-hover`,
  icon: `${btnBase} w-8 h-8 text-fg-muted hover:text-fg hover:bg-hover border border-line`,
};

export const field =
  'w-full bg-surface border border-line-strong rounded-lg px-3 h-9 text-sm text-fg placeholder:text-fg-subtle focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-colors';

export const fieldSm =
  'w-full bg-surface border border-line-strong rounded-md px-2.5 h-8 text-xs text-fg placeholder:text-fg-subtle focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition-colors';

export const label = 'block text-xs font-medium text-fg-muted mb-1.5';

export const card = 'bg-surface border border-line rounded-xl';

/** Small uppercase section caption. */
export const caption = 'text-[11px] font-medium uppercase tracking-[0.06em] text-fg-subtle';
