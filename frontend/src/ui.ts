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

/** Shared modal shell tokens for a cohesive, elevated dialog experience. */
export const modal = {
  backdrop:
    'fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-[fs-fade_160ms_ease-out]',
  panel:
    'bg-surface border border-line/90 rounded-3xl w-full shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_64px_-15px_rgba(0,0,0,0.7)] ring-1 ring-black/[0.03] dark:ring-white/[0.06] overflow-hidden my-auto flex flex-col max-h-[90dvh] animate-[fs-pop_180ms_cubic-bezier(0.16,1,0.3,1)]',
  header:
    'px-5 sm:px-6 py-4 border-b border-line/80 bg-inset/45 flex items-center justify-between gap-3 shrink-0',
  iconBadge:
    'w-10 h-10 rounded-2xl bg-accent-soft border border-accent/15 text-accent inline-flex items-center justify-center shrink-0',
  closeBtn:
    'w-8.5 h-8.5 rounded-xl inline-flex items-center justify-center text-fg-muted hover:text-fg hover:bg-hover/90 border border-transparent hover:border-line cursor-pointer transition-all shrink-0',
  body: 'px-5 sm:px-6 py-5 space-y-5 overflow-y-auto flex-1',
  footer:
    'px-5 sm:px-6 py-3.5 border-t border-line/80 bg-inset/45 flex items-center justify-between gap-3 shrink-0',
};
