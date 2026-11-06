'use client';

import { useState, type ChangeEvent, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Camera, CheckCircle2, FileText, Loader2, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { formatBytes, UPLOAD_ACCEPT } from '@/lib/uploads/limits';
import { buttonVariants } from './Button';

/** The chosen file as the drop zone shows it; the parent owns it and the upload. */
export interface FileDropFile {
  name: string;
  size: number;
  mimeType: string;
  /** A local blob: URL for images, null for PDFs. */
  previewUrl: string | null;
}

export type FileDropStatus = 'idle' | 'preparing' | 'uploading' | 'done';

/**
 * Sekka document upload: drag and drop, a file picker, and on phones a camera button; an image
 * thumbnail or a PDF tile; replace and remove. The inputs are visually hidden but stay in the tab
 * order; their labels show the focus ring.
 */
export function FileDrop({
  id,
  label,
  file,
  status = 'idle',
  progress = 0,
  error,
  disabled = false,
  accept = UPLOAD_ACCEPT,
  emptyHint = 'صورة JPEG أو PNG أو ملف PDF، حتى 8 ميجابايت',
  onFile,
  onClear,
}: {
  id: string;
  /** What the file is, e.g. the document's name; part of every accessible name. */
  label: string;
  file: FileDropFile | null;
  status?: FileDropStatus;
  /** 0–1 while uploading. */
  progress?: number;
  error?: string;
  disabled?: boolean;
  accept?: string;
  emptyHint?: string;
  onFile: (file: File) => void;
  onClear?: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  const busy = disabled || status === 'preparing' || status === 'uploading';
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    // Cleared, so choosing the same file again still fires a change.
    event.target.value = '';
    if (picked) onFile(picked);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped && !busy) onFile(dropped);
  }

  const statusLine =
    status === 'preparing'
      ? 'جارٍ تجهيز الصورة…'
      : status === 'uploading'
        ? `جارٍ الرفع… ${Math.round(progress * 100)}%`
        : status === 'done'
          ? 'تم الرفع'
          : file
            ? `${formatBytes(file.size)} · جاهز للإرسال`
            : emptyHint;

  const describedBy = [hintId, error ? errorId : null].filter(Boolean).join(' ');
  const pickerClass = cn(
    'cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background',
    busy && 'pointer-events-none opacity-50'
  );

  return (
    <motion.div
      onDragOver={(event) => {
        event.preventDefault();
        if (!busy) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
      animate={{ scale: dragging ? 1.015 : 1 }}
      transition={{ duration: DURATION.base, ease: EASE_OUT }}
      className={cn(
        'relative overflow-hidden rounded-md border-2 bg-card p-4 transition-colors duration-200 ease-out',
        dragging
          ? 'border-dashed border-primary bg-primary-soft/50'
          : error
            ? 'border-dashed border-danger/60'
            : file
              ? 'border-solid border-border'
              : 'border-dashed border-border-strong hover:border-slate-400'
      )}
    >
      <div className="flex items-center gap-4">
        <Thumb file={file} />
        <div className="flex-1 min-w-0">
          <p className="text-small font-semibold truncate" dir={file ? 'auto' : undefined}>
            {file ? file.name : dragging ? 'أفلت الملف هنا' : 'اسحب الملف إلى هنا أو اختره'}
          </p>
          <p id={hintId} className="mt-1 flex items-center gap-1 text-caption font-normal text-muted-foreground">
            {status === 'preparing' || status === 'uploading' ? (
              <Loader2 size={12} className="animate-spin shrink-0" aria-hidden />
            ) : status === 'done' ? (
              <CheckCircle2 size={12} className="text-success-strong shrink-0" aria-hidden />
            ) : null}
            <span className="tabular-nums">{statusLine}</span>
          </p>
        </div>
        {file && onClear && !busy && (
          <button
            type="button"
            onClick={onClear}
            aria-label={`إزالة ملف ${label}`}
            className="size-9 shrink-0 rounded-sm text-muted-foreground hover:bg-danger-soft hover:text-danger-strong flex items-center justify-center transition-colors duration-150"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <label className={cn(buttonVariants({ variant: file ? 'outline' : 'primary', size: 'sm' }), pickerClass)}>
          <Upload size={16} aria-hidden />
          {file ? 'استبدال الملف' : 'اختر ملفًا'}
          <input
            id={id}
            type="file"
            accept={accept}
            className="sr-only"
            disabled={busy}
            onChange={pick}
            aria-label={`${file ? 'استبدال' : 'اختيار'} ملف: ${label}`}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
          />
        </label>
        <label className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), pickerClass, 'sm:hidden')}>
          <Camera size={16} aria-hidden />
          تصوير بالكاميرا
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={busy}
            onChange={pick}
            aria-label={`تصوير: ${label}`}
            aria-describedby={describedBy}
          />
        </label>
      </div>

      <AnimatePresence>
        {status === 'uploading' && (
          <motion.div
            className="absolute inset-x-0 bottom-0 h-1 bg-muted"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="h-full bg-primary"
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(4, progress * 100)}%` }}
              transition={{ duration: DURATION.base, ease: EASE_OUT }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            id={errorId}
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            className="flex items-start gap-1 text-caption font-medium text-danger-strong overflow-hidden"
          >
            <AlertCircle size={14} className="mt-3 shrink-0" aria-hidden />
            <span className="pt-2">{error}</span>
          </motion.p>
        )}
      </AnimatePresence>

      <p aria-live="polite" className="sr-only">
        {status === 'done' ? `${label}: تم الرفع` : status === 'uploading' ? 'جارٍ الرفع' : ''}
      </p>
    </motion.div>
  );
}

function Thumb({ file }: { file: FileDropFile | null }) {
  return (
    <div className="relative size-16 shrink-0 overflow-hidden rounded-sm border bg-subtle text-muted-foreground">
      <AnimatePresence mode="wait" initial={false}>
        {file?.previewUrl ? (
          <motion.img
            key={file.previewUrl}
            src={file.previewUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
          />
        ) : file ? (
          <motion.div
            key="pdf"
            className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-muted text-slate-700"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            <FileText size={22} aria-hidden />
            <span className="text-caption font-bold leading-none">PDF</span>
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            className="absolute inset-0 flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Upload size={22} aria-hidden />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
