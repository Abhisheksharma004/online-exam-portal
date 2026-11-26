"use client";

import React, { createContext, useContext, useState, useCallback, useEffect } from "react";

export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType, duration?: number) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

// Global event bus for calling toast outside React hooks
type ToastListener = (toast: ToastItem) => void;
const listeners = new Set<ToastListener>();

export const toast = {
  success: (message: string, duration?: number) => {
    emitToast({ id: `toast-${Date.now()}-${Math.random()}`, message, type: "success", duration });
  },
  error: (message: string, duration?: number) => {
    emitToast({ id: `toast-${Date.now()}-${Math.random()}`, message, type: "error", duration });
  },
  info: (message: string, duration?: number) => {
    emitToast({ id: `toast-${Date.now()}-${Math.random()}`, message, type: "info", duration });
  },
  warning: (message: string, duration?: number) => {
    emitToast({ id: `toast-${Date.now()}-${Math.random()}`, message, type: "warning", duration });
  },
};

function emitToast(item: ToastItem) {
  listeners.forEach((listener) => listener(item));
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "info", duration = 3800) => {
      const id = `toast-${Date.now()}-${Math.random()}`;
      const newToast: ToastItem = { id, message, type, duration };

      setToasts((prev) => [...prev.slice(-4), newToast]); // Keep max 5 visible toasts

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  useEffect(() => {
    const handleGlobalToast = (item: ToastItem) => {
      setToasts((prev) => [...prev.slice(-4), item]);
      const duration = item.duration || 3800;
      if (duration > 0) {
        setTimeout(() => {
          removeToast(item.id);
        }, duration);
      }
    };

    listeners.add(handleGlobalToast);
    return () => {
      listeners.delete(handleGlobalToast);
    };
  }, [removeToast]);

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}

      {/* Global Toast Floating Container */}
      <div
        aria-live="polite"
        className="fixed top-5 right-5 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border bg-white shadow-lg transition-all duration-200 transform translate-y-0 opacity-100 ${
              t.type === "success"
                ? "border-emerald-200 shadow-emerald-500/10"
                : t.type === "error"
                ? "border-red-200 shadow-red-500/10"
                : t.type === "warning"
                ? "border-amber-200 shadow-amber-500/10"
                : "border-slate-200 shadow-slate-500/10"
            }`}
          >
            {/* Left Status Icon */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                  t.type === "success"
                    ? "bg-emerald-100 text-emerald-600"
                    : t.type === "error"
                    ? "bg-red-100 text-red-600"
                    : t.type === "warning"
                    ? "bg-amber-100 text-amber-700"
                    : "bg-blue-100 text-blue-600"
                }`}
              >
                {t.type === "success" && (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                )}
                {t.type === "error" && (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                )}
                {t.type === "warning" && (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                )}
                {t.type === "info" && (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
              </div>

              {/* Toast Message */}
              <p className="text-xs font-semibold text-slate-800 leading-tight select-none">
                {t.message}
              </p>
            </div>

            {/* Dismiss Close Button */}
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer shrink-0"
              aria-label="Dismiss Notification"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    return {
      showToast: (msg: string, type?: ToastType, duration?: number) => {
        if (type === "success") toast.success(msg, duration);
        else if (type === "error") toast.error(msg, duration);
        else if (type === "warning") toast.warning(msg, duration);
        else toast.info(msg, duration);
      },
      removeToast: () => {},
      toast,
    };
  }
  return {
    ...context,
    toast,
  };
}
