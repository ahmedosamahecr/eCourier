'use client';

import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Field, Textarea } from '@/components/ui/Input';
import { REASON_MAX, reasonProblem } from '@/lib/platform/rules';

/**
 * The existing ConfirmDialog with a mandatory reason (design.md D15). Every high-impact console
 * action goes through it; the reason is stored on the audit event by the server.
 */
export function ReasonDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  loading,
  tone = 'primary',
  placeholder = 'مثال: طلب من مالك الشركة عبر الهاتف',
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  loading?: boolean;
  tone?: 'destructive' | 'primary';
  placeholder?: string;
  /** Extra content above the reason field (warnings, option controls). */
  children?: React.ReactNode;
}) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setReason('');
      setTouched(false);
    }
  }, [open]);

  const problem = reasonProblem(reason);

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => {
        setTouched(true);
        if (!problem) onConfirm(reason);
      }}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      loading={loading}
      tone={tone}
    >
      <div className="space-y-4">
        {children}
        <Field label="سبب الإجراء" required hint="يُحفظ في سجل المنصة مع اسمك ووقت التنفيذ." error={touched ? problem ?? undefined : undefined}>
          {(a11y) => (
            <Textarea
              {...a11y}
              value={reason}
              maxLength={REASON_MAX}
              onChange={(e) => setReason(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder={placeholder}
              className="min-h-[88px]"
            />
          )}
        </Field>
      </div>
    </ConfirmDialog>
  );
}
