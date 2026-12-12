import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { btn } from '../ui';

export interface ConfirmOptions {
  title: string;
  message?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  /** Red confirm button and warning icon, for deletions. */
  danger?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/** Asks the user to confirm in a centred dialog; resolves true on confirm, false on cancel. */
export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext);
  if (!fn) throw new Error('useConfirm must be used inside <ConfirmProvider>');
  return fn;
}

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((next) => {
    resolver.current?.(false);
    setOpts(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpts(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {opts && <Dialog opts={opts} onClose={close} />}
    </ConfirmContext.Provider>
  );
};

const Dialog: React.FC<{ opts: ConfirmOptions; onClose: (ok: boolean) => void }> = ({ opts, onClose }) => {
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  const confirmCls = opts.danger
    ? `${btn.primary} !bg-red-600 hover:!bg-red-700 !text-white`
    : btn.primary;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/50 dark:bg-black/70 backdrop-blur-sm animate-[fs-fade_160ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={opts.message ? 'confirm-message' : undefined}
        className="w-full max-w-sm bg-surface border border-line/90 rounded-3xl shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_64px_-15px_rgba(0,0,0,0.7)] ring-1 ring-black/[0.03] dark:ring-white/[0.06] overflow-hidden animate-[fs-pop_180ms_cubic-bezier(0.16,1,0.3,1)]"
      >
        <div className="p-5 sm:p-6 flex gap-3.5">
          {opts.danger && (
            <span className="w-10 h-10 shrink-0 rounded-2xl bg-red-500/12 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-center">
              <AlertTriangle className="w-4.5 h-4.5" />
            </span>
          )}
          <div className="min-w-0 pt-0.5">
            <h2 id="confirm-title" className="text-[15px] font-bold text-fg leading-snug">
              {opts.title}
            </h2>
            {opts.message && (
              <div id="confirm-message" className="mt-1.5 text-xs sm:text-sm text-fg-muted leading-relaxed">
                {opts.message}
              </div>
            )}
          </div>
        </div>
        <div className="px-5 sm:px-6 py-3.5 border-t border-line/80 bg-inset/45 flex justify-end gap-2">
          <button type="button" onClick={() => onClose(false)} className={`${btn.secondary} h-9 px-4`}>
            {opts.cancelText ?? 'Vazgeç'}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onClose(true)}
            className={`${confirmCls} h-9 px-4`}
          >
            {opts.confirmText ?? 'Onayla'}
          </button>
        </div>
      </div>
    </div>
  );
};
