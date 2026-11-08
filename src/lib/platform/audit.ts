/**
 * The closed list of platform audit actions and their Arabic labels (design.md §10). Pure module
 * without imports so src/types/index.ts can import the type. Events are appended by
 * src/lib/platform/service.ts only, after the write they describe succeeded.
 */

export const PLATFORM_AUDIT_ACTIONS = [
  'operator.signed_in',
  'operator.created',
  'operator.updated',
  'operator.password_reset',
  'operator.password_changed',
  'tenant.created',
  'tenant.profile_updated',
  'tenant.suspended',
  'tenant.reactivated',
  'tenant.marked_expired',
  'tenant.plan_changed',
  'tenant.trial_extended',
  'tenant.trial_ended',
  'tenant.period_adjusted',
  'tenant.entitlement_set',
  'tenant.entitlement_cleared',
  'tenant.content_overridden',
  'tenant.impersonation_started',
  'tenant.impersonation_ended',
  'staff.password_reset',
  'staff.deactivated',
  'staff.reactivated',
  'payment.recorded',
  'payment.failed',
  'coupon.redeemed',
  'plan.created',
  'plan.updated',
  'plan.archived',
  'plan.unarchived',
  'plan.deleted',
  'coupon.created',
  'coupon.updated',
  'coupon.deactivated',
  'site.published',
  'site.draft_discarded',
  'site.version_restored',
  'site.lead_updated',
] as const;

export type PlatformAuditAction = (typeof PLATFORM_AUDIT_ACTIONS)[number];

export type AuditGroup = 'operator' | 'tenant' | 'staff' | 'billing' | 'catalog' | 'site';

export function auditGroupOf(action: PlatformAuditAction): AuditGroup {
  const prefix = action.split('.')[0];
  if (prefix === 'operator' || prefix === 'tenant' || prefix === 'staff' || prefix === 'site') return prefix;
  if (prefix === 'payment' || action === 'coupon.redeemed') return 'billing';
  return 'catalog';
}

export function isAuditAction(value: unknown): value is PlatformAuditAction {
  return typeof value === 'string' && (PLATFORM_AUDIT_ACTIONS as readonly string[]).includes(value);
}

export const AUDIT_ACTION_LABELS: Record<PlatformAuditAction, string> = {
  'operator.signed_in': 'تسجيل دخول مشغّل',
  'operator.created': 'إضافة مشغّل',
  'operator.updated': 'تعديل مشغّل',
  'operator.password_reset': 'إعادة تعيين كلمة مرور مشغّل',
  'operator.password_changed': 'تغيير كلمة مرور مشغّل',
  'tenant.created': 'إنشاء شركة',
  'tenant.profile_updated': 'تعديل ملف شركة',
  'tenant.suspended': 'إيقاف شركة',
  'tenant.reactivated': 'إعادة تفعيل شركة',
  'tenant.marked_expired': 'تحويل اشتراك إلى منتهٍ',
  'tenant.plan_changed': 'تغيير باقة',
  'tenant.trial_extended': 'تمديد فترة تجريبية',
  'tenant.trial_ended': 'إنهاء فترة تجريبية',
  'tenant.period_adjusted': 'تعديل فترة الاشتراك',
  'tenant.entitlement_set': 'تجاوز ميزة أو حد',
  'tenant.entitlement_cleared': 'إلغاء تجاوز',
  'tenant.content_overridden': 'تعديل طارئ لمحتوى الصفحة',
  'tenant.impersonation_started': 'بدء جلسة دعم',
  'tenant.impersonation_ended': 'إنهاء جلسة دعم',
  'staff.password_reset': 'إعادة تعيين كلمة مرور عضو فريق',
  'staff.deactivated': 'تعطيل عضو فريق',
  'staff.reactivated': 'تفعيل عضو فريق',
  'payment.recorded': 'تسجيل دفعة',
  'payment.failed': 'تسجيل إخفاق دفع',
  'coupon.redeemed': 'استخدام كوبون',
  'plan.created': 'إنشاء باقة',
  'plan.updated': 'تعديل باقة',
  'plan.archived': 'أرشفة باقة',
  'plan.unarchived': 'إلغاء أرشفة باقة',
  'plan.deleted': 'حذف باقة',
  'coupon.created': 'إنشاء كوبون',
  'coupon.updated': 'تعديل كوبون',
  'coupon.deactivated': 'إيقاف كوبون',
  'site.published': 'نشر الموقع',
  'site.draft_discarded': 'تجاهل تعديلات الموقع',
  'site.version_restored': 'استرجاع نسخة من الموقع',
  'site.lead_updated': 'تحديث طلب تواصل',
};
