'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

export interface IssuedCredentials {
  title: string;
  email: string;
  password: string;
  /** Where the account signs in, e.g. /admin/login or /dashboard/login. */
  loginPath: string;
}

/**
 * Shows a one-time password exactly once, with a copy button (design.md D16). The password is never
 * stored in clear and never sent anywhere from here; the operator hands it over themselves.
 */
export function CredentialsHandoff({ issued, onClose }: { issued: IssuedCredentials | null; onClose: () => void }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(`البريد: ${issued.email}\nكلمة المرور المؤقتة: ${issued.password}\nالدخول: ${window.location.origin}${issued.loginPath}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('تعذر النسخ', 'انسخ كلمة المرور يدويًا.');
    }
  }

  return (
    <Modal
      open={Boolean(issued)}
      onClose={onClose}
      title={issued?.title ?? ''}
      description="سلّم هذه البيانات لصاحبها بنفسك. لن تُعرض كلمة المرور مرة أخرى؛ إن ضاعت أعد تعيينها."
      footer={
        <>
          <Button variant="outline" onClick={copy}>
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'تم النسخ' : 'نسخ بيانات الدخول'}
          </Button>
          <Button onClick={onClose}>تم</Button>
        </>
      }
    >
      {issued && (
        <div className="space-y-3">
          <dl className="rounded-md border bg-subtle p-4 space-y-2">
            <div className="flex items-center justify-between gap-3 text-small">
              <dt className="text-muted-foreground">البريد</dt>
              <dd>
                <bdi className="font-medium" dir="ltr">
                  {issued.email}
                </bdi>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 text-small">
              <dt className="text-muted-foreground">كلمة المرور المؤقتة</dt>
              <dd>
                <bdi className="font-bold tracking-widest tabular-nums text-h3" dir="ltr">
                  {issued.password}
                </bdi>
              </dd>
            </div>
          </dl>
          <Alert tone="warning" compact>
            يطلب النظام اختيار كلمة مرور جديدة عند أول دخول.
          </Alert>
        </div>
      )}
    </Modal>
  );
}
