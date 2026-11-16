'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Eye, FileText, Maximize2, Upload, X } from 'lucide-react';
import type { DocumentTypeCode, DocumentView, VehicleType } from '@/types';
import { cn, timeAgo } from '@/lib/utils';
import { DURATION, EASE_OUT } from '@/lib/motion';
import {
  applicableDocuments,
  DATE_LABELS,
  daysBetweenIso,
  documentDateError,
  documentRequirement,
  documentStatus,
  DOCUMENT_STATUS_META,
  formatDays,
  REQUIREMENT_LABELS,
  type DocumentRequirement,
  type DocumentStatus,
  type DocumentTypeMeta,
} from '@/lib/documents';
import { formatIsoDate } from '@/lib/applicant-rules';
import { cairoToday } from '@/lib/egypt/national-id';
import { precheckFile, prepareImage } from '@/lib/uploads/client';
import { MAX_UPLOAD_BYTES, UPLOAD_ERROR_MESSAGES } from '@/lib/uploads/limits';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { FileDrop, type FileDropFile, type FileDropStatus } from '@/components/ui/FileDrop';
import { useToast } from '@/components/ui/Toast';

export type DocumentUploadResult = { ok: true; view: DocumentView } | { ok: false; error: string };

export type UploadDocumentFn = (
  type: DocumentTypeCode,
  file: File,
  date: string,
  onProgress: (fraction: number) => void
) => Promise<DocumentUploadResult>;

export function DocumentStatusPill({ status, className }: { status: DocumentStatus; className?: string }) {
  const meta = DOCUMENT_STATUS_META[status];
  return (
    <span
      className={cn('inline-flex h-6 items-center gap-1 rounded-full px-2 text-caption whitespace-nowrap', meta.soft, meta.text, className)}
    >
      <span aria-hidden className={cn('size-1.5 rounded-full', meta.dot)} />
      {meta.label}
    </span>
  );
}

/**
 * Every document a courier with this vehicle is asked for, with its status, a preview, and (when
 * allowed) upload / replace. Used by the team's drawer and by the applicant's tracking portal.
 */
export function DocumentList({
  vehicle,
  documents,
  audience,
  canUpload,
  onUpload,
  loading = false,
}: {
  vehicle: VehicleType;
  documents: Partial<Record<DocumentTypeCode, DocumentView>>;
  audience: 'vendor' | 'applicant';
  canUpload: boolean;
  onUpload: UploadDocumentFn;
  loading?: boolean;
}) {
  const today = useMemo(() => cairoToday(), []);
  const [lightbox, setLightbox] = useState<{ url: string; label: string } | null>(null);

  return (
    <>
      <ul className="space-y-3">
        {applicableDocuments(vehicle).map((meta) => (
          <DocumentRow
            key={meta.code}
            meta={meta}
            view={documents[meta.code]}
            requirement={documentRequirement(meta.code, vehicle)}
            today={today}
            audience={audience}
            canUpload={canUpload}
            loading={loading}
            onUpload={onUpload}
            onPreview={(url) => setLightbox({ url, label: meta.label })}
          />
        ))}
      </ul>
      <DocumentLightbox item={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
}

function detailLine(
  meta: DocumentTypeMeta,
  view: DocumentView | undefined,
  requirement: DocumentRequirement,
  today: string,
  audience: 'vendor' | 'applicant'
): string {
  if (!view) {
    const need = requirement === 'hidden' ? '' : REQUIREMENT_LABELS[requirement];
    return [need, meta.hint].filter(Boolean).join(' · ');
  }
  const parts: string[] = [];
  if (view.expires_on) {
    const left = daysBetweenIso(today, view.expires_on);
    parts.push(
      left < 0
        ? `انتهت في ${formatIsoDate(view.expires_on, 'short')}`
        : `سارية حتى ${formatIsoDate(view.expires_on, 'short')}${left <= 30 ? ` · باقي ${formatDays(Math.max(left, 1))}` : ''}`
    );
  }
  if (view.issued_on) {
    const age = daysBetweenIso(view.issued_on, today);
    parts.push(`صادرة في ${formatIsoDate(view.issued_on, 'short')}${age > 0 ? ` (منذ ${formatDays(age)})` : ''}`);
  }
  if (view.sample) {
    parts.push('مستند تجريبي بدون ملف');
  } else {
    const by =
      view.uploaded_by === 'vendor' ? 'بواسطة فريق الشركة' : audience === 'applicant' ? 'بواسطتك' : 'بواسطة المتقدم';
    parts.push(`رُفع ${timeAgo(view.uploaded_at)} ${by}`);
  }
  return parts.join(' · ');
}

function DocumentRow({
  meta,
  view,
  requirement,
  today,
  audience,
  canUpload,
  loading,
  onUpload,
  onPreview,
}: {
  meta: DocumentTypeMeta;
  view: DocumentView | undefined;
  requirement: DocumentRequirement;
  today: string;
  audience: 'vendor' | 'applicant';
  canUpload: boolean;
  loading: boolean;
  onUpload: UploadDocumentFn;
  onPreview: (url: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const status = documentStatus(requirement, view, today);
  const isImage = Boolean(view?.mime_type?.startsWith('image/'));
  const url = view?.url ?? null;

  return (
    <motion.li layout="position" className="rounded-md border bg-card p-4">
      <div className="flex items-start gap-4">
        <DocumentThumb view={view} loading={loading} label={meta.label} onPreview={isImage && url ? () => onPreview(url) : undefined} />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="text-small font-bold">{meta.label}</p>
            {loading ? <span className="skeleton h-6 w-16 rounded-full" /> : <DocumentStatusPill status={status} />}
          </div>
          <p className="mt-1 text-caption font-normal text-muted-foreground">
            {loading ? <span className="skeleton inline-block h-3 w-40 rounded-xs" /> : detailLine(meta, view, requirement, today, audience)}
          </p>
          {!loading && (url || (canUpload && !open)) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {url &&
                (isImage ? (
                  <Button size="sm" variant="outline" onClick={() => onPreview(url)}>
                    <Eye size={16} /> معاينة
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" asChild>
                    <a href={url} target="_blank" rel="noreferrer">
                      <ExternalLink size={16} /> فتح الملف
                    </a>
                  </Button>
                ))}
              {canUpload && !open && (
                <Button
                  size="sm"
                  variant={view ? 'ghost' : status === 'missing' ? 'primary' : 'outline'}
                  onClick={() => setOpen(true)}
                  aria-label={`${view ? 'استبدال' : 'رفع'}: ${meta.label}`}
                >
                  <Upload size={16} /> {view ? 'استبدال' : 'رفع الملف'}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && <UploadPanel meta={meta} today={today} onUpload={onUpload} onClose={() => setOpen(false)} />}
      </AnimatePresence>
    </motion.li>
  );
}

function DocumentThumb({
  view,
  loading,
  label,
  onPreview,
}: {
  view: DocumentView | undefined;
  loading: boolean;
  label: string;
  onPreview?: () => void;
}) {
  const base = 'relative size-14 shrink-0 overflow-hidden rounded-sm border';
  if (loading) return <div className={cn(base, 'skeleton border-transparent')} aria-hidden />;
  if (!view) {
    return (
      <div className={cn(base, 'border-dashed border-border-strong bg-subtle flex items-center justify-center text-muted-foreground')} aria-hidden>
        <Upload size={18} />
      </div>
    );
  }
  if (view.sample) {
    // A stylized card for seeded demo documents, which have no file.
    return (
      <div className={cn(base, 'bg-gradient-to-br from-muted to-border-strong p-1')} title="مستند تجريبي" aria-hidden>
        <div className="h-full rounded-xs bg-card/90 p-1 flex gap-1">
          <span className="w-3 h-4 rounded-xs bg-border-strong" />
          <span className="flex-1 space-y-1 pt-px">
            <span className="block h-0.5 rounded-full bg-border-strong" />
            <span className="block h-0.5 w-2/3 rounded-full bg-border-strong" />
            <span className="block h-0.5 w-1/2 rounded-full bg-border" />
          </span>
        </div>
        <span className="absolute bottom-0 inset-x-0 bg-navy/75 text-center text-caption leading-5 text-on-navy">تجريبي</span>
      </div>
    );
  }
  if (onPreview && view.url) {
    return (
      <button type="button" onClick={onPreview} className={cn(base, 'group')} aria-label={`معاينة ${label}`}>
        {/* A signed, short-lived link to a private file; next/image cannot optimize it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={view.url} alt="" className="w-full h-full object-cover transition-transform duration-200 ease-out group-hover:scale-110" />
        <span className="absolute inset-0 flex items-center justify-center bg-navy/0 text-on-navy opacity-0 transition duration-150 group-hover:bg-navy/30 group-hover:opacity-100">
          <Maximize2 size={16} />
        </span>
      </button>
    );
  }
  return (
    <a
      href={view.url ?? undefined}
      target="_blank"
      rel="noreferrer"
      className={cn(base, 'flex flex-col items-center justify-center gap-1 bg-muted text-foreground')}
      aria-label={`فتح ${label}`}
    >
      <FileText size={18} />
      <span className="text-caption font-bold leading-none">PDF</span>
    </a>
  );
}

function UploadPanel({
  meta,
  today,
  onUpload,
  onClose,
}: {
  meta: DocumentTypeMeta;
  today: string;
  onUpload: UploadDocumentFn;
  onClose: () => void;
}) {
  const toast = useToast();
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<FileDropFile | null>(null);
  const [status, setStatus] = useState<FileDropStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string>();
  const [date, setDate] = useState('');
  const [dateError, setDateError] = useState<string>();

  // Revokes the previous preview whenever it changes, and the last one on close.
  useEffect(() => {
    const url = preview?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [preview]);

  async function choose(picked: File) {
    setError(undefined);
    const problem = precheckFile(picked);
    if (problem) {
      setError(UPLOAD_ERROR_MESSAGES[problem]);
      return;
    }
    setStatus('preparing');
    const prepared = await prepareImage(picked);
    setStatus('idle');
    if (prepared.size > MAX_UPLOAD_BYTES) {
      setError(UPLOAD_ERROR_MESSAGES.tooLarge);
      return;
    }
    setFile(prepared);
    setPreview({
      name: picked.name,
      size: prepared.size,
      mimeType: prepared.type,
      previewUrl: prepared.type.startsWith('image/') ? URL.createObjectURL(prepared) : null,
    });
  }

  async function save() {
    if (!file) {
      setError('اختر الملف أولًا');
      return;
    }
    const problem = documentDateError(meta.dateKind, date, today);
    setDateError(problem ?? undefined);
    if (problem) return;

    setStatus('uploading');
    setProgress(0);
    const result = await onUpload(meta.code, file, date, setProgress);
    if (!result.ok) {
      setStatus('idle');
      setError(result.error);
      return;
    }
    setStatus('done');
    toast.success(`تم رفع ${meta.label}`, 'يظهر الآن في ملف المتقدم لدى فريق التوظيف.');
    onClose();
  }

  const uploading = status === 'uploading';

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: DURATION.base, ease: EASE_OUT }}
      className="overflow-hidden"
    >
      <div className="mt-4 space-y-3 border-t pt-4">
        <FileDrop
          id={`${id}-file`}
          label={meta.label}
          file={preview}
          status={status}
          progress={progress}
          error={error}
          emptyHint={meta.hint}
          onFile={(picked) => void choose(picked)}
          onClear={() => {
            setFile(null);
            setPreview(null);
          }}
        />
        {meta.dateKind !== 'none' && (
          <Field label={DATE_LABELS[meta.dateKind]} required error={dateError}>
            {(a11y) => (
              <Input
                {...a11y}
                type="date"
                dir="ltr"
                value={date}
                max={meta.dateKind === 'issue' ? today : undefined}
                onChange={(event) => setDate(event.target.value)}
                className="sm:max-w-[220px]"
              />
            )}
          </Field>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={uploading}>
            إلغاء
          </Button>
          <Button size="sm" onClick={() => void save()} loading={uploading} disabled={!file || status === 'preparing'}>
            حفظ المستند
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

/** Full-screen image preview; Escape, the close button or a click outside the image closes it. */
export function DocumentLightbox({ item, onClose }: { item: { url: string; label: string } | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!item) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Keep the drawer underneath open.
        event.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKey, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 40);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [item]);

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={item.label}
          className="fixed inset-0 z-[70] flex flex-col bg-navy/90 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.base }}
          onClick={onClose}
        >
          <div className="flex items-center justify-between gap-3 px-5 py-4 text-on-navy" onClick={(event) => event.stopPropagation()}>
            <p className="text-body font-bold truncate">{item.label}</p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-sm px-3 h-11 text-small font-semibold text-on-navy/80 hover:bg-on-navy/10 hover:text-on-navy transition-colors duration-150"
              >
                <ExternalLink size={16} /> فتح في نافذة
              </a>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="إغلاق المعاينة"
                className="size-11 rounded-sm bg-on-navy/10 hover:bg-on-navy/20 flex items-center justify-center transition-colors duration-150"
              >
                <X size={18} />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 flex items-center justify-center p-4 pb-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <motion.img
              src={item.url}
              alt={item.label}
              onClick={(event) => event.stopPropagation()}
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="max-h-full max-w-full rounded-md bg-white object-contain shadow-lg"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
