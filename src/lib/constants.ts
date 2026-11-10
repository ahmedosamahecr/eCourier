import type { ApplicantStatus, SubscriptionStatus, VehicleType } from '@/types';

export const BRAND_NAME = 'eCourier';
export const DEFAULT_TENANT_THEME_COLOR = '#FF7A1A';

/**
 * Single source of truth for how a pipeline stage is named and colored.
 * Colors follow the eCourier semantic states: info = new request, warning = in review,
 * urgent = action needed, teal = verification, success = accepted, danger = rejected.
 * Class names are written out literally so Tailwind can see them.
 */
export interface StatusMeta {
  label: string;
  short: string;
  /** What the applicant should expect or do next (shown in the tracking portal). */
  applicantHint: string;
  dot: string;
  soft: string;
  text: string;
  border: string;
  hex: string;
}

export const STATUS_META: Record<ApplicantStatus, StatusMeta> = {
  new: {
    label: 'جديد',
    short: 'تم الاستلام',
    applicantHint: 'استلمنا طلبك، وسيراجعه فريق التوظيف خلال 24 ساعة.',
    dot: 'bg-info',
    soft: 'bg-info-soft',
    text: 'text-info-strong',
    border: 'border-info',
    hex: '#2F6FEB',
  },
  screening: {
    label: 'قيد المراجعة',
    short: 'المراجعة',
    applicantHint: 'نراجع بياناتك الآن، وسيتم تعيين مشرف مختص لك قريبًا.',
    dot: 'bg-warning',
    soft: 'bg-warning-soft',
    text: 'text-warning-strong',
    border: 'border-warning',
    hex: '#B77900',
  },
  documents_pending: {
    label: 'مستندات مطلوبة',
    short: 'المستندات',
    applicantHint: 'ارفع المستندات الناقصة من قسم «مستنداتك» في هذه الصفحة حتى نستكمل طلبك.',
    dot: 'bg-urgent',
    soft: 'bg-urgent-soft',
    text: 'text-urgent-strong',
    border: 'border-urgent',
    hex: '#FF7A1A',
  },
  onboarding: {
    label: 'التدريب والمقابلة',
    short: 'التدريب',
    applicantHint: 'تم قبولك مبدئيًا. مشرفك سيحدد معك موعد التدريب والمقابلة.',
    dot: 'bg-teal',
    soft: 'bg-teal-soft',
    text: 'text-teal-strong',
    border: 'border-teal',
    hex: '#0FA594',
  },
  activated: {
    label: 'تم التفعيل',
    short: 'التفعيل',
    applicantHint: 'مبروك! حسابك مفعّل وتقدر تبدأ شيفتاتك مع مشرفك.',
    dot: 'bg-success',
    soft: 'bg-success-soft',
    text: 'text-success-strong',
    border: 'border-success',
    hex: '#12935F',
  },
  rejected: {
    label: 'مرفوض',
    short: 'مرفوض',
    applicantHint: 'نأسف، لم يتم قبول طلبك هذه المرة. تواصل مع الشركة لمعرفة التفاصيل.',
    dot: 'bg-danger',
    soft: 'bg-danger-soft',
    text: 'text-danger-strong',
    border: 'border-danger',
    hex: '#D9363E',
  },
};

/** Stage order on the Kanban board and in funnels. */
export const PIPELINE_ORDER: ApplicantStatus[] = [
  'new',
  'screening',
  'documents_pending',
  'onboarding',
  'activated',
  'rejected',
];

/** Linear journey shown to applicants (rejection is a terminal branch, not a step). */
export const JOURNEY_STEPS: ApplicantStatus[] = [
  'new',
  'screening',
  'documents_pending',
  'onboarding',
  'activated',
];

export const VEHICLE_META: Record<VehicleType, { label: string; glyph: string }> = {
  motorcycle: { label: 'موتوسيكل', glyph: '🏍️' },
  scooter: { label: 'سكوتر', glyph: '🛵' },
  bicycle: { label: 'دراجة', glyph: '🚲' },
};

// Document types, requirements and statuses live in src/lib/documents.ts.

export const SUBSCRIPTION_META: Record<
  SubscriptionStatus,
  { label: string; soft: string; text: string; dot: string }
> = {
  trial: { label: 'تجريبي', soft: 'bg-info-soft', text: 'text-info-strong', dot: 'bg-info' },
  active: { label: 'نشط', soft: 'bg-success-soft', text: 'text-success-strong', dot: 'bg-success' },
  expired: { label: 'منتهي', soft: 'bg-danger-soft', text: 'text-danger-strong', dot: 'bg-danger' },
  suspended: { label: 'موقوف', soft: 'bg-muted', text: 'text-muted-foreground', dot: 'bg-muted-foreground' },
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستاباي',
  card: 'بطاقة بنكية',
  bank_transfer: 'تحويل بنكي',
  cash: 'نقدًا',
};

/**
 * Preset colors for vendor landing pages; eCourier's approved orange first.
 * Button text switches through the WCAG foreground chooser in src/lib/utils.ts.
 */
export const THEME_PRESETS = [DEFAULT_TENANT_THEME_COLOR, '#FF9900', '#2563EB', '#047857', '#7C3AED', '#0F766E'];

export const DEMO_VENDOR_ID = 'v-001';
