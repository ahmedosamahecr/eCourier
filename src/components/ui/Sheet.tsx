'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DURATION, EASE_OUT } from '@/lib/motion';

/**
 * Side sheet anchored to the inline-end edge (left in RTL).
 * Closes on backdrop click or Escape, locks body scroll, moves focus in and restores it on close.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  header,
  footer,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  /** Custom header content; replaces title/description when provided. */
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  // Keep the latest onClose without re-running the open/close effect on every parent render.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 60);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            className="fixed inset-0 z-50 bg-navy/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.base }}
            onClick={onClose}
          />
          <motion.aside
            key="panel"
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            className={cn(
              'fixed inset-y-0 end-0 z-50 w-full max-w-xl bg-card shadow-lg flex flex-col border-s outline-none',
              className
            )}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.32, ease: EASE_OUT }}
          >
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b">
              {header ?? (
                <div>
                  {title && (
                    <h2 id={titleId} className="text-h3">
                      {title}
                    </h2>
                  )}
                  {description && <p className="text-small text-muted-foreground mt-1">{description}</p>}
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="size-10 shrink-0 rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground flex items-center justify-center transition-colors duration-150"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-6">{children}</div>
            {footer && <div className="border-t px-6 py-4 bg-subtle">{footer}</div>}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
