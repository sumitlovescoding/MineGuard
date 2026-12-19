import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn, uid } from '../utils/format';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  title: string;
  message?: string;
  tone: ToastTone;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface UiContextValue {
  notify: (title: string, message?: string, tone?: ToastTone) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const UiContext = createContext<UiContextValue | null>(null);

export function UiProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<{
    options: ConfirmOptions;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (title: string, message?: string, tone: ToastTone = 'info') => {
      const id = uid('TST');
      setToasts((prev) => [...prev.slice(-3), { id, title, message, tone }]);
      window.setTimeout(() => dismiss(id), 4400);
    },
    [dismiss],
  );

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({ options, resolve });
    });
  }, []);

  const closeDialog = (result: boolean) => {
    if (dialog) {
      dialog.resolve(result);
      setDialog(null);
    }
  };

  return (
    <UiContext.Provider value={{ notify, confirm }}>
      {children}

      {/* Editorial Toast Stack */}
      <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none no-print">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              className={cn(
                'pointer-events-none border-l-4 bg-carbon text-paper px-4 py-3 shadow-panel flex items-start gap-3',
                toast.tone === 'success' && 'border-l-forest',
                toast.tone === 'error' && 'border-l-critical',
                toast.tone === 'warning' && 'border-l-ember',
                toast.tone === 'info' && 'border-l-limestone-400',
              )}
            >
              <div className="mt-0.5 shrink-0">
                {toast.tone === 'success' && <CheckCircle2 className="w-4 h-4 text-[#8BB695]" />}
                {toast.tone === 'error' && <AlertTriangle className="w-4 h-4 text-[#E67E79]" />}
                {toast.tone === 'warning' && <AlertTriangle className="w-4 h-4 text-ember" />}
                {toast.tone === 'info' && <Info className="w-4 h-4 text-limestone-300" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold tracking-wide uppercase font-mono text-paper">
                  {toast.title}
                </p>
                {toast.message && (
                  <p className="text-xs text-limestone-300 mt-0.5 leading-relaxed">{toast.message}</p>
                )}
              </div>
              <button
                onClick={() => dismiss(toast.id)}
                className="pointer-events-auto text-limestone-400 hover:text-paper transition-colors"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Confirmation Dialog */}
      <AnimatePresence>
        {dialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[10000] bg-carbon/55 flex items-center justify-center p-4 no-print"
            onClick={() => closeDialog(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-paper border border-carbon/20 shadow-panel p-6"
            >
              <div className="flex items-start justify-between gap-4 mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-limestone-600">
                  Confirmation Required
                </span>
                <button onClick={() => closeDialog(false)} className="text-limestone-600 hover:text-carbon">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h3 className="font-display text-2xl font-bold uppercase tracking-tight text-carbon">
                {dialog.options.title}
              </h3>
              <p className="mt-2 text-sm text-carbon/75 leading-relaxed">{dialog.options.message}</p>
              <div className="mt-6 flex items-center justify-end gap-2.5 pt-4 hairline-t">
                <button
                  onClick={() => closeDialog(false)}
                  className="px-4 py-2 text-xs font-semibold uppercase tracking-wider border border-carbon/20 text-carbon hover:bg-limestone-200 transition-colors"
                >
                  {dialog.options.cancelLabel || 'Cancel'}
                </button>
                <button
                  onClick={() => closeDialog(true)}
                  className={cn(
                    'px-4 py-2 text-xs font-semibold uppercase tracking-wider text-paper transition-colors',
                    dialog.options.danger ? 'bg-critical hover:bg-critical-dark' : 'bg-carbon hover:bg-ember',
                  )}
                >
                  {dialog.options.confirmLabel || 'Confirm'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </UiContext.Provider>
  );
}

export function useUi() {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error('useUi must be used inside UiProvider');
  return ctx;
}
