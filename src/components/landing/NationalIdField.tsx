'use client';

import { useId, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Cake, CalendarDays, CheckCircle2, MapPin, ScanLine, TriangleAlert, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DURATION, EASE_OUT } from '@/lib/motion';
import { digitsOnly } from '@/lib/egypt/digits';
import { ageOn, cairoToday, governorateName, NATIONAL_ID_LENGTH, previewNationalId } from '@/lib/egypt/national-id';
import { formatAge, formatIsoDate, GENDER_LABELS, MIN_APPLICANT_AGE, NATIONAL_ID_MESSAGES } from '@/lib/applicant-rules';
import { Input, Label } from '@/components/ui/Input';

/** The ID's anatomy, left to right as the digits are typed. Colors match the tiles below. */
const SEGMENTS = [
  { size: 1, color: 'bg-navy', label: 'القرن' },
  { size: 6, color: 'bg-info', label: 'تاريخ الميلاد' },
  { size: 2, color: 'bg-teal', label: 'المحافظة' },
  { size: 3, color: 'bg-muted-foreground', label: 'مسلسل' },
  { size: 1, color: 'bg-warning', label: 'النوع' },
  { size: 1, color: 'bg-success', label: 'التحقق' },
] as const;

type Tone = 'info' | 'teal' | 'warning';

const TONES: Record<Tone, string> = {
  info: 'bg-info-soft text-info-strong',
  teal: 'bg-teal-soft text-teal-strong',
  warning: 'bg-warning-soft text-warning-strong',
};

/**
 * National ID input that reads the card while the applicant types (Couriers System "national ID helper"):
 * birth date and age from the 7th digit, governorate from the 9th, gender from the 13th, and the check
 * digit at the 14th. Impossible dates, future dates and under-age IDs are flagged as soon as they show.
 */
export function NationalIdField({
  value,
  onChange,
  error,
}: {
  /** Western digits only, at most 14. */
  value: string;
  onChange: (digits: string) => void;
  /** A submit-time error from the form; live problems take precedence. */
  error?: string;
}) {
  const id = useId();
  const preview = useMemo(() => previewNationalId(value), [value]);
  const age = preview.birthDate ? ageOn(preview.birthDate, cairoToday()) : null;
  const liveError = preview.error
    ? NATIONAL_ID_MESSAGES[preview.error]
    : age !== null && age < MIN_APPLICANT_AGE
      ? NATIONAL_ID_MESSAGES.underage
      : null;
  const shownError = liveError ?? error ?? null;
  const governorate = governorateName(preview.governorateCode);
  const count = preview.digits.length;
  const showPanel = Boolean(shownError) || Boolean(preview.birthDate);

  const spoken = preview.birthDate
    ? [
        `تاريخ الميلاد ${formatIsoDate(preview.birthDate)}`,
        age !== null ? `السن ${formatAge(age)}` : null,
        preview.governorateCode ? `المحافظة ${governorate ?? 'غير معروفة'}` : null,
        preview.gender ? `النوع ${GENDER_LABELS[preview.gender]}` : null,
      ]
        .filter(Boolean)
        .join('، ')
    : '';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="flex items-center gap-1">
          الرقم القومي
          <span className="text-danger-strong" aria-hidden>
            *
          </span>
        </Label>
        <span className="text-caption tabular-nums text-muted-foreground" aria-hidden>
          {count}/{NATIONAL_ID_LENGTH}
        </span>
      </div>

      <div className="relative">
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(digitsOnly(event.target.value).slice(0, NATIONAL_ID_LENGTH))}
          inputMode="numeric"
          autoComplete="off"
          dir="ltr"
          placeholder="14 رقمًا"
          aria-invalid={shownError ? true : undefined}
          aria-describedby={`${id}-help`}
          className="h-12 pe-12 text-h3 font-bold tabular-nums tracking-[0.18em] placeholder:tracking-normal placeholder:font-normal placeholder:text-small"
        />
        <AnimatePresence>
          {/* Teal: a complete, well-formed ID reads as verified. */}
          {preview.complete && !shownError && (
            <motion.span
              className="absolute end-4 top-1/2 -translate-y-1/2 text-teal-strong"
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
              aria-hidden
            >
              <CheckCircle2 size={20} />
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <SegmentBar count={count} error={Boolean(shownError)} />
      <p id={`${id}-help`} className="text-caption font-normal text-muted-foreground">
        يُقرأ منه تاريخ ميلادك وسنك ومحافظتك تلقائيًا. يقبل الأرقام العربية والإنجليزية.
      </p>

      <AnimatePresence initial={false}>
        {showPanel && (
          <motion.div
            key="panel"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <AnimatePresence mode="wait" initial={false}>
              {shownError ? (
                <motion.p
                  key="error"
                  role="alert"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-1 flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-small font-medium text-danger-strong"
                >
                  <span className="flex h-[1.55em] shrink-0 items-center" aria-hidden>
                    <AlertCircle size={16} />
                  </span>
                  {shownError}
                </motion.p>
              ) : (
                <motion.div
                  key="derived"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-1 rounded-md border bg-subtle p-4"
                >
                  <p className="mb-3 flex items-center gap-2 text-caption text-muted-foreground">
                    <ScanLine size={14} aria-hidden /> بيانات قرأناها من رقمك القومي
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <Tile tone="info" icon={<CalendarDays size={16} />} label="تاريخ الميلاد" value={preview.birthDate ? formatIsoDate(preview.birthDate) : null} />
                    <Tile tone="info" icon={<Cake size={16} />} label="السن" value={age !== null ? formatAge(age) : null} />
                    <Tile
                      tone="teal"
                      icon={<MapPin size={16} />}
                      label="محافظة الميلاد"
                      value={preview.governorateCode ? (governorate ?? `كود غير معروف (${preview.governorateCode})`) : null}
                      pending="بعد الرقم التاسع"
                      muted={Boolean(preview.governorateCode) && !governorate}
                    />
                    <Tile
                      tone="warning"
                      icon={<UserRound size={16} />}
                      label="النوع"
                      value={preview.gender ? GENDER_LABELS[preview.gender] : null}
                      pending="بعد الرقم 13"
                    />
                  </div>
                  <AnimatePresence initial={false}>
                    {preview.complete && preview.checkDigitMismatch && (
                      <motion.p
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <span className="mt-3 flex items-start gap-2 rounded-sm border border-warning/40 bg-warning-soft p-3 text-caption font-medium text-warning-strong">
                          <TriangleAlert size={14} className="shrink-0 translate-y-px" aria-hidden />
                          آخر رقم لا يطابق التحقق المعتاد. راجع الرقم من البطاقة، ويمكنك المتابعة لو كان صحيحًا.
                        </span>
                      </motion.p>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
    </div>
  );
}

function SegmentBar({ count, error }: { count: number; error: boolean }) {
  let offset = 0;
  return (
    <div className="space-y-2" aria-hidden>
      <div className="flex items-center gap-1" dir="ltr">
        {SEGMENTS.map((segment) => {
          const start = offset;
          offset += segment.size;
          return (
            <div key={segment.label} className="flex gap-px" style={{ flexGrow: segment.size, flexBasis: 0 }}>
              {Array.from({ length: segment.size }, (_, index) => (
                <span key={index} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <motion.span
                    className={cn('absolute inset-0 origin-left rounded-full', error ? 'bg-danger' : segment.color)}
                    initial={false}
                    animate={{ scaleX: start + index < count ? 1 : 0 }}
                    transition={{ duration: DURATION.base, ease: EASE_OUT }}
                  />
                </span>
              ))}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-caption font-normal text-muted-foreground" dir="ltr">
        {SEGMENTS.map((segment) => (
          <span key={segment.label} className="inline-flex items-center gap-1">
            <span className={cn('size-1.5 rounded-full', segment.color)} />
            {segment.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function Tile({
  tone,
  icon,
  label,
  value,
  pending,
  muted = false,
}: {
  tone: Tone;
  icon: React.ReactNode;
  label: string;
  value: string | null;
  pending?: string;
  muted?: boolean;
}) {
  return (
    <div className="rounded-sm border bg-card p-3 min-w-0">
      <div className="flex items-center gap-2 mb-2">
        <span className={cn('size-6 rounded-xs flex items-center justify-center shrink-0', TONES[tone])} aria-hidden>
          {icon}
        </span>
        <span className="text-caption font-normal text-muted-foreground truncate">{label}</span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {value ? (
          <motion.p
            key={value}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
            className={cn('text-small font-bold truncate', muted && 'text-warning-strong')}
          >
            {value}
          </motion.p>
        ) : (
          <motion.p
            key="pending"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-caption font-normal text-muted-foreground"
          >
            <span className="skeleton inline-block h-3 w-16 rounded-xs align-middle" /> {pending}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
