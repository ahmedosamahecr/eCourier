'use client';

import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Copy, FileText, KeyRound, Wallet } from 'lucide-react';
import type { ApplicantStatus, DocumentView, PayoutMethod, PortalApplicant, VehicleType } from '@/types';
import { cn } from '@/lib/utils';
import { EASE_OUT } from '@/lib/motion';
import { PAYOUT_METHOD_META } from '@/lib/payroll/rules';
import { summarizeDocuments } from '@/lib/documents';
import { cairoToday } from '@/lib/egypt/national-id';
import { Avatar } from '@/components/ui/Primitives';
import { ApplicantStatusBadge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { PayoutMethodForm, PortalDocuments } from './AccountSections';
import { ChangePasswordForm } from './ChangePasswordForm';

// ============================================================
// Identity header: who you are, in one glance
// ============================================================
export function ProfileHeader({
  name,
  status,
  code,
  username,
}: {
  name: string;
  status: ApplicantStatus;
  code: string;
  username: string | null;
}) {
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} size="xl" />
      <div className="min-w-0 flex-1">
        <h1 className="text-h2 truncate">{name}</h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <ApplicantStatusBadge status={status} size="sm" />
          <CopyableCode value={code} label="كود التقديم" />
          {username && <CopyableCode value={username} label="اسم المستخدم" prefix="@" />}
        </div>
      </div>
    </div>
  );
}

/** A code the courier may need to read out or paste; one tap copies it. */
function CopyableCode({ value, label, prefix = '' }: { value: string; label: string; prefix?: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`تم نسخ ${label}`);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('تعذر النسخ');
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`نسخ ${label}: ${value}`}
      className="inline-flex min-h-7 items-center gap-1 rounded-xs px-1 -mx-1 text-caption font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
    >
      <span dir="ltr" className="tabular-nums">
        {prefix}
        {value}
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={copied ? 'done' : 'copy'}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.6, opacity: 0 }}
          transition={{ duration: 0.15 }}
          className={cn('inline-flex', copied && 'text-success-strong')}
          aria-hidden
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

// ============================================================
// Details: one fact per row, label start / value end, like a phone settings screen
// ============================================================
export interface ProfileFact {
  label: string;
  value: string;
  /** Latin codes and digits read left-to-right inside the Arabic layout. */
  ltr?: boolean;
  icon?: ReactNode;
}

export function ProfileFacts({ facts }: { facts: ProfileFact[] }) {
  return (
    <dl className="divide-y">
      {facts.map((fact) => (
        <div key={fact.label} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 min-h-12">
          <dt className="flex items-center gap-2 text-small text-muted-foreground shrink-0">
            {fact.icon && (
              <span className="text-muted-foreground/70" aria-hidden>
                {fact.icon}
              </span>
            )}
            {fact.label}
          </dt>
          <dd className={cn('text-small font-semibold text-end truncate', fact.ltr && 'tabular-nums')} dir={fact.ltr ? 'ltr' : undefined}>
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// ============================================================
// Settings: collapsible rows with a status summary, one open at a time
// ============================================================
type SettingKey = 'payout' | 'documents' | 'password';

export function AccountSettings({
  slug,
  applicant,
  vehicle,
  documents,
  canUpload,
  initialOpen = null,
}: {
  slug: string;
  applicant: PortalApplicant;
  vehicle: VehicleType;
  documents: DocumentView[];
  canUpload: boolean;
  /** Opened on arrival (e.g. from the "add a payout method" alert). */
  initialOpen?: SettingKey | null;
}) {
  const [open, setOpen] = useState<SettingKey | null>(initialOpen);
  const toggle = (key: SettingKey) => setOpen((current) => (current === key ? null : key));

  const payout = applicant.payout_method ? PAYOUT_METHOD_META[applicant.payout_method] : null;
  const docSummary = summarizeDocuments(
    vehicle,
    Object.fromEntries(documents.map((d) => [d.type, { expires_on: d.expires_on }])),
    cairoToday()
  );

  return (
    <div className="rounded-md border bg-card shadow-sm divide-y overflow-hidden">
      <SettingRow
        icon={<Wallet size={18} />}
        title="طريقة القبض"
        summary={payout ? `${payout.label}${applicant.payout_account ? ` · ${maskAccount(applicant.payout_account, applicant.payout_method)}` : ''}` : 'لم تُحدَّد بعد'}
        tone={payout ? 'ok' : 'attention'}
        open={open === 'payout'}
        onToggle={() => toggle('payout')}
      >
        <p className="text-small text-muted-foreground mb-4">المستحقات تُرسل بهذه الطريقة بعد نشر كل تقفيلة.</p>
        <PayoutMethodForm slug={slug} applicant={applicant} />
      </SettingRow>

      <SettingRow
        icon={<FileText size={18} />}
        title="مستنداتي"
        summary={
          docSummary.expired > 0
            ? 'مستند منتهي الصلاحية'
            : docSummary.missing > 0
              ? `ناقص ${docSummary.missing} من ${docSummary.applicable}`
              : docSummary.expiring > 0
                ? 'رخصة تنتهي قريبًا'
                : `${docSummary.uploaded} من ${docSummary.applicable} مكتملة`
        }
        tone={docSummary.expired > 0 || docSummary.missing > 0 ? 'attention' : docSummary.expiring > 0 ? 'warn' : 'ok'}
        open={open === 'documents'}
        onToggle={() => toggle('documents')}
      >
        <p className="text-small text-muted-foreground mb-4">ارفع المستند المجدد من هنا عندما يقترب انتهاء صلاحيته.</p>
        <PortalDocuments slug={slug} vehicle={vehicle} documents={documents} canUpload={canUpload} />
      </SettingRow>

      <SettingRow
        icon={<KeyRound size={18} />}
        title="كلمة المرور"
        summary="تغيير كلمة مرور الدخول"
        open={open === 'password'}
        onToggle={() => toggle('password')}
      >
        <ChangePasswordForm slug={slug} firstTime={false} onDone={() => setOpen(null)} />
      </SettingRow>
    </div>
  );
}

/** "0100****567" for a wallet, "ahm***@instapay" for an address. */
function maskAccount(account: string, method: PayoutMethod | null): string {
  if (method === 'instapay' && account.includes('@')) {
    const [user, domain] = account.split('@');
    return `${user.slice(0, 3)}***@${domain}`;
  }
  if (account.length <= 6) return account;
  return `${account.slice(0, 4)}****${account.slice(-3)}`;
}

const SUMMARY_TONES = {
  ok: 'text-muted-foreground',
  warn: 'text-warning-strong',
  attention: 'text-primary-strong',
} as const;

function SettingRow({
  icon,
  title,
  summary,
  tone = 'ok',
  open,
  onToggle,
  children,
}: {
  icon: ReactNode;
  title: string;
  summary: string;
  tone?: keyof typeof SUMMARY_TONES;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const panelId = `setting-${title}`;
  return (
    <section>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn('flex w-full items-center gap-4 px-5 py-4 text-start transition-colors duration-150 hover:bg-accent', open && 'bg-subtle')}
      >
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-sm transition-colors',
            open ? 'bg-primary text-primary-foreground' : tone === 'attention' ? 'bg-primary-soft text-primary-strong' : 'bg-muted text-muted-foreground'
          )}
          aria-hidden
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-small font-bold">{title}</span>
          <span className={cn('block text-caption font-medium truncate', SUMMARY_TONES[tone])}>{summary}</span>
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }} className="text-muted-foreground shrink-0" aria-hidden>
          <ChevronDown size={18} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
