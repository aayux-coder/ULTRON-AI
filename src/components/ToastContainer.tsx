import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../types/ultron';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 top-20 z-50 flex w-full max-w-sm flex-col gap-2.5">
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-[#f3b8d0]" />
          ) : toast.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-300" />
          ) : (
            <Info className="h-4 w-4 text-neutral-700 dark:text-[#c8b6ff]" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto glass-panel flex items-start gap-3 rounded-xl p-3.5 shadow-xl"
          >
            <div className="mt-0.5 shrink-0">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-neutral-900 dark:text-white">
                {toast.title}
              </div>
              {toast.message && (
                <div className="mt-0.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                  {toast.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-1 text-neutral-500 transition hover:bg-black/10 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
