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
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 dark:bg-black/60 backdrop-blur-[2px] animate-[fs-fade_120ms_ease-out]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={opts.message ? 'confirm-message' : undefined}
        className="w-full max-w-sm bg-surface border border-line rounded-2xl shadow-2xl p-5 animate-[fs-pop_140ms_ease-out]"
      >
        <div className="flex gap-3.5">
          {opts.danger && (
            <span className="w-9 h-9 shrink-0 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
              <AlertTriangle className="w-4.5 h-4.5" />
            </span>
          )}
          <div className="min-w-0 pt-0.5">
            <h2 id="confirm-title" className="text-[15px] font-semibold text-fg">
              {opts.title}
            </h2>
            {opts.message && (
              <div id="confirm-message" className="mt-1.5 text-sm text-fg-muted leading-relaxed">
                {opts.message}
              </div>
            )}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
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
