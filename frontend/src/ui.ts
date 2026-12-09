// Shared design-system class strings so buttons, fields, badges, and cards feel cohesive everywhere.

const btnBase =
  'inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100';

export const btn = {
  primary: `${btnBase} px-3.5 h-8.5 bg-primary text-primary-fg hover:bg-primary-hover shadow-xs`,
  accent: `${btnBase} px-3.5 h-8.5 bg-accent text-accent-fg hover:bg-accent-hover shadow-xs shadow-accent/15`,
  secondary: `${btnBase} px-3 h-8.5 bg-surface text-fg border border-line hover:bg-hover hover:border-line-strong shadow-2xs`,
  ghost: `${btnBase} px-2.5 h-8.5 text-fg-muted hover:text-fg hover:bg-hover`,
  icon: `${btnBase} w-8.5 h-8.5 text-fg-muted hover:text-fg hover:bg-hover border border-line bg-surface/60`,
};

export const field =
  'w-full bg-surface border border-line-strong/80 rounded-xl px-3.5 h-10 text-sm text-fg placeholder:text-fg-subtle focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/15 transition-all';

export const fieldSm =
  'w-full bg-surface border border-line-strong/80 rounded-lg px-2.5 h-8.5 text-xs text-fg placeholder:text-fg-subtle focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/15 transition-all';

export const label = 'block text-xs font-medium text-fg-muted mb-1.5';

export const card =
  'bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.28)]';

/** Small uppercase section caption. */
export const caption = 'text-[11px] font-semibold uppercase tracking-[0.07em] text-fg-subtle';
