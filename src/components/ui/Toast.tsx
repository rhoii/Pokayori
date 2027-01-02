'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { X } from 'lucide-react';

export type ToastTone = 'default' | 'success' | 'error';

export interface ToastPayload {
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastContextValue {
  toast: ToastPayload | null;
  showToast: (payload: ToastPayload | string) => void;
  clearToast: () => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);
const NO_TOAST: ToastContextValue = {
  toast: null,
  showToast: () => {},
  clearToast: () => {},
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastPayload | null>(null);

  const clearToast = useCallback(() => setToast(null), []);

  const showToast = useCallback((payload: ToastPayload | string) => {
    setToast(typeof payload === 'string' ? { message: payload, tone: 'default' } : payload);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.durationMs ?? 4500;
    const timer = window.setTimeout(() => setToast(null), ms);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const toneBorder =
    toast?.tone === 'error'
      ? 'border-rose/45'
      : toast?.tone === 'success'
        ? 'border-sage/45'
        : 'border-border';

  return (
    <ToastContext.Provider value={{ toast, showToast, clearToast }}>
      {children}
      {toast && (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
          className={`animate-pk-popover-up fixed inset-x-4 bottom-20 z-[180] mx-auto flex w-fit max-w-[min(calc(100vw-2rem),28rem)] items-center gap-2.5 rounded-full border ${toneBorder} bg-elevated py-2 pl-4 pr-2.5 text-[13px] text-ink shadow-[var(--shadow-lg)] sm:inset-x-auto sm:bottom-6 sm:right-6 sm:mx-0 sm:gap-3 sm:py-2.5 sm:text-sm`}
        >
          <span className="min-w-0 flex-1 truncate">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                clearToast();
                toast.onAction?.();
              }}
              className="shrink-0 font-semibold text-accent hover:text-accent-hover hover:underline"
            >
              {toast.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={clearToast}
            aria-label="Dismiss notification"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface/70 hover:text-ink"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  return ctx ?? NO_TOAST;
}
