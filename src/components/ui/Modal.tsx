'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { Alert } from './Alert';
import { Button } from './Button';

/** Centered dialog for short decisions (confirmations, small forms). */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Stop the Escape from also closing a sheet underneath.
        e.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKey, true);
    const focusTimer = window.setTimeout(() => dialogRef.current?.focus({ preventScroll: true }), 40);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey, true);
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-navy/40 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.fast }}
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={cn('w-full max-w-md rounded-lg border bg-card shadow-lg outline-none', className)}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-6">
              <div>
                <h3 id={titleId} className="text-h3">
                  {title}
                </h3>
                {description && <p className="text-small text-muted-foreground mt-1">{description}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="size-9 shrink-0 rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground flex items-center justify-center transition-colors duration-150"
              >
                <X size={18} />
              </button>
            </div>
            {children && <div className="px-6 py-4">{children}</div>}
            {footer && <div className="flex items-center justify-end gap-2 px-6 pb-6 pt-2">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Confirmation with a single clear action. `destructive` (default) warns that the action cannot be
 * undone and shows a red button; `primary` is for consequential but reversible steps (publish, pay,
 * subscribe) and uses the regular action color.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  loading = false,
  tone = 'destructive',
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  loading?: boolean;
  tone?: 'destructive' | 'primary';
  /** Extra body content under the description (replaces the default warning for `destructive`). */
  children?: ReactNode;
}) {
  const destructive = tone === 'destructive';
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            إلغاء
          </Button>
          <Button variant={destructive ? 'destructive' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel ?? (destructive ? 'تأكيد الحذف' : 'تأكيد')}
          </Button>
        </>
      }
    >
      {children ?? (destructive ? <Alert tone="danger">هذا الإجراء لا يمكن التراجع عنه.</Alert> : null)}
    </Modal>
  );
}
