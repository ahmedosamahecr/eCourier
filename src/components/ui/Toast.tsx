'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { DURATION, springSnappy } from '@/lib/motion';

type Variant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  title: string;
  description?: string;
  variant: Variant;
}

interface ToastApi {
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

// Fixed navy toasts use the bright status roles and shared on-navy text.
const icons: Record<Variant, ReactNode> = {
  success: <CheckCircle2 size={18} className="text-success-bright" />,
  error: <AlertCircle size={18} className="text-danger-bright" />,
  info: <Info size={18} className="text-info-bright" />,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (variant: Variant, title: string, description?: string) => {
      const id = ++counter.current;
      setItems((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => dismiss(id), variant === 'error' ? 5000 : 3200);
    },
    [dismiss]
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (t, d) => push('success', t, d),
      error: (t, d) => push('error', t, d),
      info: (t, d) => push('info', t, d),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Sits above the dashboard's mobile bottom navigation on small screens. */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-20 start-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2 lg:bottom-6 lg:start-6"
      >
        <AnimatePresence initial={false}>
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              role="status"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: DURATION.fast } }}
              transition={springSnappy}
              className="pointer-events-auto flex items-start gap-3 rounded-md bg-navy p-4 text-on-navy shadow-lg"
            >
              <span className="flex h-[1.55em] shrink-0 items-center text-small">{icons[t.variant]}</span>
              <div className="flex-1 min-w-0">
                <p className="text-small font-semibold">{t.title}</p>
                {t.description && <p className="text-caption font-normal text-on-navy-muted mt-1">{t.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="إغلاق التنبيه"
                className="-m-1 size-8 shrink-0 rounded-xs flex items-center justify-center text-on-navy-subtle hover:bg-on-navy/10 hover:text-on-navy transition-colors duration-150"
              >
                <X size={16} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>');
  return ctx;
}
