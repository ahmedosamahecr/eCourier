/**
 * Tenant-level platform writes (design.md §7.3, §7.4, §7.6, §7.7, §8, §9): each validates, writes
 * through the repository, then appends its audit event via audit() — the only write path for /admin.
 */
import type { BillingInterval, EntitlementKey, EntitlementValue, PaymentLog, Supervisor, Vendor, VendorSubscription } from '@/types';
import {
  addCouponRedemption,
  addPayment,
  addSupervisor,
  clearEntitlementOverride,
  createVendor,
  getCouponByCode,
  getCouponRedemptions,
  getPaymentsByVendor,
  getPlanById,
  getVendorSubscription,
  isSlugTaken,
  isSupervisorEmailTaken,
  isVendorEmailTaken,
  saveVendorSubscription,
  setEntitlementOverride,
  setSupervisorPassword,
  updateSupervisor,
  updateVendor,
} from '@/lib/repository';
import { generateInitialPassword, hashPassword } from '@/lib/security/password';
import { normalizeEgyptianMobile } from '@/lib/egypt/mobile';
import { formatPiasters } from '@/lib/money';
import { PAYMENT_METHOD_LABELS, SUBSCRIPTION_META } from '@/lib/constants';
import { ROLE_META } from '@/lib/staff/permissions';
import { audit, changeTenantStatus, type AuditActor, type ServiceResult } from './service';
import {
  addBillingInterval,
  extendedPeriodEnd,
  extendedTrialEnd,
  listPriceFor,
  subscriptionActionProblem,
  type TenantStatusAction,
} from './billing';
import { COUPON_PROBLEM_MESSAGES, couponProblem, discountFor, normalizeCouponCode } from './coupons';
import { entitlementDefinition, isEntitlementKey, parseOverrideValue } from './entitlements';
import {
  THEME_COLOR_PATTERN,
  companyNameProblem,
  normalizeOperatorEmail,
  normalizeOperatorName,
  normalizeSlug,
  operatorEmailProblem,
  operatorNameProblem,
  slugProblem,
  type PaymentInput,
} from './rules';

const refuse = (status: 400 | 404 | 409, error: string, field?: string) => ({ ok: false as const, status, error, field });

function describeValue(key: EntitlementKey, value: EntitlementValue): string {
  if (entitlementDefinition(key).kind === 'feature') return value ? 'مفعّل' : 'غير مفعّل';
  return value === null ? 'بلا حد' : String(value);
}

// ---------------- Profile ----------------
export interface TenantProfilePatch {
  company_name?: string;
  slug?: string;
  theme_color?: string;
  owner_name?: string;
  email?: string;
  phone?: string;
}

export async function updateTenantProfile(actor: AuditActor, vendor: Vendor, raw: Record<string, unknown>, reason: string): Promise<ServiceResult<Vendor>> {
  const patch: Partial<Vendor> = {};
  if ('company_name' in raw) {
    const issue = companyNameProblem(String(raw.company_name ?? ''));
    if (issue) return refuse(400, issue, 'company_name');
    patch.company_name = normalizeOperatorName(String(raw.company_name));
  }
  if ('slug' in raw) {
    const slug = normalizeSlug(String(raw.slug ?? ''));
    const issue = slugProblem(slug);
    if (issue) return refuse(400, issue, 'slug');
    if (await isSlugTaken(slug, vendor.id)) return refuse(400, 'هذا الرابط مستخدم لشركة أخرى', 'slug');
    patch.slug = slug;
  }
  if ('theme_color' in raw) {
    const color = String(raw.theme_color ?? '').trim();
    if (!THEME_COLOR_PATTERN.test(color)) return refuse(400, 'لون غير صالح', 'theme_color');
    patch.theme_color = color.toUpperCase();
  }
  if ('owner_name' in raw) {
    const issue = operatorNameProblem(String(raw.owner_name ?? ''));
    if (issue) return refuse(400, issue, 'owner_name');
    patch.owner_name = normalizeOperatorName(String(raw.owner_name));
  }
  if ('email' in raw) {
    const issue = operatorEmailProblem(String(raw.email ?? ''));
    if (issue) return refuse(400, issue, 'email');
    const email = normalizeOperatorEmail(String(raw.email));
    if (await isVendorEmailTaken(email, vendor.id)) return refuse(400, 'هذا البريد مستخدم لشركة أخرى', 'email');
    patch.email = email;
  }
  if ('phone' in raw) {
    const phone = normalizeEgyptianMobile(String(raw.phone ?? ''));
    if (!phone) return refuse(400, 'رقم موبايل مصري غير صحيح', 'phone');
    patch.phone = phone;
  }
  const changed = (Object.keys(patch) as (keyof Vendor)[]).filter((key) => patch[key] !== vendor[key]);
  if (changed.length === 0) return { ok: true, value: vendor };
  const updated = await updateVendor(vendor.id, Object.fromEntries(changed.map((k) => [k, patch[k]])));
  if (!updated) return refuse(404, 'الشركة غير موجودة');
  await audit(actor, 'tenant.profile_updated', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${updated.company_name}: تعديل ${changed.join('، ')}`,
    reason,
    details: Object.fromEntries(changed.map((k) => [k, { before: vendor[k], after: updated[k] }])),
  });
  return { ok: true, value: updated };
}

export async function recordLogoChange(actor: AuditActor, before: Vendor, after: Vendor, reason: string | null): Promise<void> {
  await audit(actor, 'tenant.profile_updated', {
    vendorId: after.id,
    targetType: 'tenant',
    targetId: after.id,
    summary: `${after.company_name}: ${after.logo_url ? 'رفع شعار جديد' : 'إزالة الشعار'}`,
    reason,
    details: { logo: { before: Boolean(before.logo_file_id), after: Boolean(after.logo_file_id) } },
  });
}

// ---------------- Subscription ----------------
async function paidBefore(vendor: Vendor, sub: VendorSubscription | null): Promise<boolean> {
  if (sub?.current_period_start) return true;
  return (await getPaymentsByVendor(vendor.id)).some((p) => p.status === 'completed');
}

export async function changePlan(
  actor: AuditActor,
  vendor: Vendor,
  input: { plan_id: string; interval: BillingInterval; coupon_code?: string | null },
  reason: string,
  now = Date.now()
): Promise<ServiceResult<VendorSubscription>> {
  const problem = subscriptionActionProblem('change_plan', { ...vendor, paid_before: false });
  if (problem) return refuse(409, problem);
  const plan = await getPlanById(input.plan_id);
  if (!plan) return refuse(400, 'الباقة غير موجودة', 'plan_id');
  const current = await getVendorSubscription(vendor.id);
  if (plan.is_archived && current?.plan_id !== plan.id) return refuse(400, 'هذه الباقة مؤرشفة', 'plan_id');
  const list = listPriceFor(plan, input.interval);
  let discount = 0;
  let couponId: string | null = null;
  let couponCode: string | null = null;
  if (input.coupon_code) {
    const coupon = await getCouponByCode(normalizeCouponCode(input.coupon_code));
    if (!coupon) return refuse(400, 'الكوبون غير موجود', 'coupon_code');
    const redemptions = await getCouponRedemptions({ couponId: coupon.id });
    const issue = couponProblem(coupon, { planId: plan.id, interval: input.interval, vendorId: vendor.id, now, redemptions });
    if (issue) return refuse(400, COUPON_PROBLEM_MESSAGES[issue], 'coupon_code');
    discount = discountFor(coupon.discount, list);
    couponId = coupon.id;
    couponCode = coupon.code;
  }
  let redemptionId: string | null = null;
  if (couponId) {
    const redemption = await addCouponRedemption({ coupon_id: couponId, vendor_id: vendor.id, plan_id: plan.id, billing_interval: input.interval, discount_piasters: discount, redeemed_by: actor.id ?? 'system' });
    redemptionId = redemption.id;
    await audit(actor, 'coupon.redeemed', {
      vendorId: vendor.id,
      targetType: 'coupon',
      targetId: couponId,
      summary: `${vendor.company_name}: استخدام الكوبون ${couponCode} (خصم ${formatPiasters(discount)})`,
      reason,
    });
  }
  const sub = await saveVendorSubscription({
    vendor_id: vendor.id,
    plan_id: plan.id,
    billing_interval: input.interval,
    list_price_piasters: list,
    discount_piasters: discount,
    price_piasters: list - discount,
    coupon_redemption_id: redemptionId,
    started_at: new Date(now).toISOString(),
    current_period_start: current?.current_period_start ?? null,
    external_provider: current?.external_provider ?? null,
    external_subscription_id: current?.external_subscription_id ?? null,
    updated_at: new Date(now).toISOString(),
  });
  await audit(actor, 'tenant.plan_changed', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: باقة ${plan.name} (${input.interval === 'monthly' ? 'شهري' : 'سنوي'}) بسعر ${formatPiasters(sub.price_piasters)}`,
    reason,
    details: { plan_id: { before: current?.plan_id ?? null, after: plan.id }, billing_interval: { before: current?.billing_interval ?? null, after: input.interval }, price_piasters: { before: current?.price_piasters ?? null, after: sub.price_piasters } },
  });
  return { ok: true, value: sub };
}

export async function extendTrial(actor: AuditActor, vendor: Vendor, days: number, reason: string, now = Date.now()): Promise<ServiceResult<Vendor>> {
  if (!Number.isInteger(days) || days < 1 || days > 90) return refuse(400, 'عدد الأيام من 1 إلى 90', 'days');
  const sub = await getVendorSubscription(vendor.id);
  const problem = subscriptionActionProblem('extend_trial', { ...vendor, paid_before: await paidBefore(vendor, sub) });
  if (problem) return refuse(409, problem);
  const ends = extendedTrialEnd(vendor, days, now);
  const updated = await updateVendor(vendor.id, { subscription_status: 'trial', trial_ends_at: ends });
  if (!updated) return refuse(404, 'الشركة غير موجودة');
  await audit(actor, 'tenant.trial_extended', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: تمديد التجربة ${days} يومًا`,
    reason,
    details: { trial_ends_at: { before: vendor.trial_ends_at, after: ends }, subscription_status: { before: vendor.subscription_status, after: 'trial' } },
  });
  return { ok: true, value: updated };
}

export async function endTrial(actor: AuditActor, vendor: Vendor, convert: boolean, reason: string, now = Date.now()): Promise<ServiceResult<Vendor>> {
  const problem = subscriptionActionProblem('end_trial', { ...vendor, paid_before: false });
  if (problem) return refuse(409, problem);
  const sub = await getVendorSubscription(vendor.id);
  const nowIso = new Date(now).toISOString();
  const patch: Partial<Vendor> = convert
    ? { subscription_status: 'active', trial_ends_at: nowIso, subscription_ends_at: addBillingInterval(nowIso, sub?.billing_interval ?? 'monthly') }
    : { subscription_status: 'expired', trial_ends_at: nowIso };
  const updated = await updateVendor(vendor.id, patch);
  if (!updated) return refuse(404, 'الشركة غير موجودة');
  if (convert && sub) await saveVendorSubscription({ ...sub, current_period_start: nowIso });
  await audit(actor, 'tenant.trial_ended', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: إنهاء التجربة ${convert ? 'والتحويل لاشتراك مدفوع' : 'بدون تحويل'}`,
    reason,
    details: { subscription_status: { before: vendor.subscription_status, after: updated.subscription_status } },
  });
  return { ok: true, value: updated };
}

export async function adjustPeriod(actor: AuditActor, vendor: Vendor, endsAt: string, reason: string): Promise<ServiceResult<Vendor>> {
  const sub = await getVendorSubscription(vendor.id);
  const problem = subscriptionActionProblem('adjust_period', { ...vendor, paid_before: await paidBefore(vendor, sub) });
  if (problem) return refuse(409, problem);
  const updated = await updateVendor(vendor.id, { subscription_ends_at: endsAt });
  if (!updated) return refuse(404, 'الشركة غير موجودة');
  await audit(actor, 'tenant.period_adjusted', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: نهاية الاشتراك ${endsAt.slice(0, 10)}`,
    reason,
    details: { subscription_ends_at: { before: vendor.subscription_ends_at ?? null, after: endsAt } },
  });
  return { ok: true, value: updated };
}

// ---------------- Payments ----------------
/**
 * Manual entry today; a future gateway webhook calls this same function with source 'gateway' and
 * its transaction id, so the screen, the audit log and the status behave identically.
 */
export async function applyPayment(
  actor: AuditActor,
  vendor: Vendor,
  input: PaymentInput,
  options: { source?: PaymentLog['source']; external_id?: string | null } = {},
  now = Date.now()
): Promise<ServiceResult<PaymentLog>> {
  const sub = await getVendorSubscription(vendor.id);
  const method = PAYMENT_METHOD_LABELS[input.payment_method] ?? input.payment_method;
  if (input.kind === 'failure') {
    const failed = await addPayment({
      vendor_id: vendor.id, amount_piasters: input.amount_piasters, payment_method: input.payment_method, status: 'failed', paid_at: input.paid_at,
      plan_id: sub?.plan_id ?? null, billing_interval: sub?.billing_interval ?? null, period_start: null, period_end: null,
      reference: input.reference, note: input.note, source: options.source ?? 'manual', external_id: options.external_id ?? null, recorded_by: actor.id,
    });
    if (!failed) return refuse(409, 'هذه المعاملة مسجّلة بالفعل');
    await audit(actor, 'payment.failed', { vendorId: vendor.id, targetType: 'payment', targetId: failed.id, summary: `${vendor.company_name}: تعذر تحصيل ${formatPiasters(input.amount_piasters)} عبر ${method}`, reason: input.note });
    return { ok: true, value: failed };
  }
  if (input.extend && vendor.subscription_status === 'suspended') return refuse(409, 'الشركة موقوفة؛ أعد تفعيلها قبل تمديد الاشتراك');
  let periodStart: string | null = null;
  let periodEnd: string | null = null;
  if (input.extend) {
    const interval = sub?.billing_interval ?? 'monthly';
    const currentEnd = vendor.subscription_ends_at ? Date.parse(vendor.subscription_ends_at) : Number.NaN;
    periodStart = new Date(Number.isFinite(currentEnd) && currentEnd > now ? currentEnd : now).toISOString();
    periodEnd = extendedPeriodEnd(vendor, interval, now);
  }
  const payment = await addPayment({
    vendor_id: vendor.id, amount_piasters: input.amount_piasters, payment_method: input.payment_method, status: 'completed', paid_at: input.paid_at,
    plan_id: sub?.plan_id ?? null, billing_interval: sub?.billing_interval ?? null, period_start: periodStart, period_end: periodEnd,
    reference: input.reference, note: input.note, source: options.source ?? 'manual', external_id: options.external_id ?? null, recorded_by: actor.id,
  });
  if (!payment) return refuse(409, 'هذه المعاملة مسجّلة بالفعل');
  if (input.extend && periodEnd) {
    const patch: Partial<Vendor> = { subscription_status: 'active', subscription_ends_at: periodEnd };
    if (vendor.subscription_status === 'trial') patch.trial_ends_at = new Date(now).toISOString();
    await updateVendor(vendor.id, patch);
    if (sub) await saveVendorSubscription({ ...sub, current_period_start: periodStart });
  }
  await audit(actor, 'payment.recorded', {
    vendorId: vendor.id,
    targetType: 'payment',
    targetId: payment.id,
    summary: `${vendor.company_name}: دفعة ${formatPiasters(input.amount_piasters)} عبر ${method}${periodEnd ? ` حتى ${periodEnd.slice(0, 10)}` : ''}`,
    reason: input.note,
    details: periodEnd ? { subscription_ends_at: { before: vendor.subscription_ends_at ?? null, after: periodEnd } } : {},
  });
  return { ok: true, value: payment };
}

// ---------------- Entitlement overrides ----------------
export async function setTenantOverride(actor: AuditActor, vendor: Vendor, key: EntitlementKey, rawValue: unknown, reason: string, expiresAt: string | null): Promise<ServiceResult<null>> {
  const read = parseOverrideValue(key, rawValue);
  if (!read.ok) return refuse(400, read.error.message, 'value');
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) return refuse(400, 'تاريخ الانتهاء يجب أن يكون في المستقبل', 'expires_on');
  await setEntitlementOverride({ vendor_id: vendor.id, key, value: read.value, reason, expires_at: expiresAt, created_by: actor.id ?? 'system', created_at: new Date().toISOString() });
  await audit(actor, 'tenant.entitlement_set', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: ${entitlementDefinition(key).label} = ${describeValue(key, read.value)}${expiresAt ? ` حتى ${expiresAt.slice(0, 10)}` : ''}`,
    reason,
    details: { key, value: read.value, expires_at: expiresAt },
  });
  return { ok: true, value: null };
}

export async function clearTenantOverride(actor: AuditActor, vendor: Vendor, key: EntitlementKey, reason: string): Promise<ServiceResult<null>> {
  const cleared = await clearEntitlementOverride(vendor.id, key);
  if (!cleared) return refuse(404, 'لا يوجد تجاوز لهذه الميزة');
  await audit(actor, 'tenant.entitlement_cleared', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `${vendor.company_name}: ${entitlementDefinition(key).label} يعود لقيمة الباقة`,
    reason,
    details: { key, value: { before: cleared.value, after: 'inherited' } },
  });
  return { ok: true, value: null };
}

// ---------------- Tenant staff emergency actions ----------------
export async function resetStaffPassword(actor: AuditActor, vendor: Vendor, member: Supervisor, reason: string): Promise<ServiceResult<{ member: Supervisor; password: string }>> {
  const password = generateInitialPassword();
  const updated = await setSupervisorPassword(member.id, hashPassword(password), true);
  if (!updated) return refuse(404, 'العضو غير موجود');
  await audit(actor, 'staff.password_reset', { vendorId: vendor.id, targetType: 'staff', targetId: member.id, summary: `${vendor.company_name}: كلمة مرور مؤقتة جديدة لـ ${member.name}${member.is_owner ? ' (المالك)' : ''}`, reason });
  return { ok: true, value: { member: updated, password } };
}

export async function setStaffActive(actor: AuditActor, vendor: Vendor, member: Supervisor, active: boolean, reason: string): Promise<ServiceResult<Supervisor>> {
  if (member.is_active === active) return refuse(409, active ? 'الحساب مفعّل بالفعل' : 'الحساب معطَّل بالفعل');
  const updated = await updateSupervisor(member.id, { is_active: active });
  if (!updated) return refuse(404, 'العضو غير موجود');
  await audit(actor, active ? 'staff.reactivated' : 'staff.deactivated', {
    vendorId: vendor.id,
    targetType: 'staff',
    targetId: member.id,
    summary: `${vendor.company_name}: ${active ? 'تفعيل' : 'تعطيل'} ${member.name} (${member.is_owner ? 'المالك' : ROLE_META[member.role].label})`,
    reason,
  });
  return { ok: true, value: updated };
}

// ---------------- Bulk ----------------
export type BulkAction = TenantStatusAction | 'extend_trial';

export async function bulkTenantAction(actor: AuditActor, vendors: Vendor[], action: BulkAction, reason: string, days = 7) {
  const done: string[] = [];
  const skipped: { id: string; name: string; error: string }[] = [];
  for (const vendor of vendors) {
    const outcome = action === 'extend_trial' ? await extendTrial(actor, vendor, days, reason) : await changeTenantStatus(actor, vendor, action, reason);
    if (outcome.ok) done.push(vendor.id);
    else skipped.push({ id: vendor.id, name: vendor.company_name, error: outcome.error });
  }
  return { done, skipped };
}

// ---------------- Provisioning (onboarding wizard; a future self-signup passes SYSTEM_ACTOR) ----------------
export interface ProvisionInput {
  company_name: string;
  slug: string;
  email: string;
  phone: string;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  plan_id: string;
  interval: BillingInterval;
  start: 'trial' | 'paid';
  trial_days: number;
  coupon_code: string | null;
  theme_color: string;
  /** Deviations from the plan only. */
  overrides: Partial<Record<EntitlementKey, EntitlementValue>>;
  overrides_reason: string | null;
}

export async function provisionTenant(actor: AuditActor, raw: Record<string, unknown>, now = Date.now()): Promise<ServiceResult<{ vendor: Vendor; owner: Supervisor; password: string }>> {
  const str = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string) : '');
  // Validate everything before any write: a refused request leaves no partial tenant.
  const nameIssue = companyNameProblem(str('company_name'));
  if (nameIssue) return refuse(400, nameIssue, 'company_name');
  const slug = normalizeSlug(str('slug'));
  const slugIssue = slugProblem(slug);
  if (slugIssue) return refuse(400, slugIssue, 'slug');
  if (await isSlugTaken(slug)) return refuse(400, 'هذا الرابط مستخدم لشركة أخرى', 'slug');
  const emailIssue = operatorEmailProblem(str('email'));
  if (emailIssue) return refuse(400, emailIssue, 'email');
  const email = normalizeOperatorEmail(str('email'));
  if (await isVendorEmailTaken(email)) return refuse(400, 'هذا البريد مستخدم لشركة أخرى', 'email');
  const phone = normalizeEgyptianMobile(str('phone'));
  if (!phone) return refuse(400, 'رقم موبايل مصري غير صحيح', 'phone');
  const ownerIssue = operatorNameProblem(str('owner_name'));
  if (ownerIssue) return refuse(400, ownerIssue, 'owner_name');
  const ownerEmailIssue = operatorEmailProblem(str('owner_email'));
  if (ownerEmailIssue) return refuse(400, ownerEmailIssue, 'owner_email');
  const ownerEmail = normalizeOperatorEmail(str('owner_email'));
  if (await isSupervisorEmailTaken(ownerEmail)) return refuse(400, 'بريد المالك مستخدم لحساب آخر', 'owner_email');
  const ownerPhone = normalizeEgyptianMobile(str('owner_phone') || str('phone'));
  if (!ownerPhone) return refuse(400, 'رقم موبايل المالك غير صحيح', 'owner_phone');
  const color = str('theme_color').trim() || '#FF5A1F';
  if (!THEME_COLOR_PATTERN.test(color)) return refuse(400, 'لون غير صالح', 'theme_color');
  const interval = raw.interval === 'annual' ? 'annual' : raw.interval === 'monthly' ? 'monthly' : null;
  if (!interval) return refuse(400, 'اختر فترة الدفع', 'interval');
  const plan = await getPlanById(str('plan_id'));
  if (!plan || plan.is_archived) return refuse(400, 'اختر باقة متاحة', 'plan_id');
  const start = raw.start === 'paid' ? 'paid' : 'trial';
  const trialDays = typeof raw.trial_days === 'number' ? raw.trial_days : plan.trial_days;
  if (start === 'trial' && (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 90)) return refuse(400, 'أيام التجربة من 1 إلى 90', 'trial_days');
  const overridesRaw = (typeof raw.overrides === 'object' && raw.overrides !== null ? raw.overrides : {}) as Record<string, unknown>;
  const overrides: [EntitlementKey, EntitlementValue][] = [];
  for (const [key, value] of Object.entries(overridesRaw)) {
    if (!isEntitlementKey(key)) return refuse(400, 'ميزة غير معروفة', `overrides.${key}`);
    const read = parseOverrideValue(key, value);
    if (!read.ok) return refuse(400, read.error.message, `overrides.${key}`);
    overrides.push([key, read.value]);
  }
  const overridesReason = typeof raw.overrides_reason === 'string' ? raw.overrides_reason.trim() : '';
  if (overrides.length > 0 && overridesReason.length < 5) return refuse(400, 'اكتب سبب تعديل المزايا عن الباقة', 'overrides_reason');
  const list = listPriceFor(plan, interval);
  let coupon = null;
  let discount = 0;
  const couponCode = str('coupon_code').trim();
  if (couponCode) {
    coupon = await getCouponByCode(normalizeCouponCode(couponCode));
    if (!coupon) return refuse(400, 'الكوبون غير موجود', 'coupon_code');
    const issue = couponProblem(coupon, { planId: plan.id, interval, vendorId: '__new__', now, redemptions: await getCouponRedemptions({ couponId: coupon.id }) });
    if (issue) return refuse(400, COUPON_PROBLEM_MESSAGES[issue], 'coupon_code');
    discount = discountFor(coupon.discount, list);
  }

  const nowIso = new Date(now).toISOString();
  const vendor = await createVendor({
    company_name: normalizeOperatorName(str('company_name')),
    owner_name: normalizeOperatorName(str('owner_name')),
    email,
    phone,
    logo_url: null,
    logo_file_id: null,
    slug,
    theme_color: color.toUpperCase(),
    font_family: 'Cairo',
    calculator_settings: { base_shift_rate: 200, avg_orders_per_shift: 15, per_order_bonus: 10, peak_hour_bonus: 50 },
    subscription_status: start === 'trial' ? 'trial' : 'active',
    trial_ends_at: start === 'trial' ? new Date(now + trialDays * 24 * 60 * 60 * 1000).toISOString() : nowIso,
    subscription_ends_at: start === 'paid' ? addBillingInterval(nowIso, interval) : null,
  });
  let redemptionId: string | null = null;
  if (coupon) {
    redemptionId = (await addCouponRedemption({ coupon_id: coupon.id, vendor_id: vendor.id, plan_id: plan.id, billing_interval: interval, discount_piasters: discount, redeemed_by: actor.id ?? 'system' })).id;
  }
  await saveVendorSubscription({
    vendor_id: vendor.id, plan_id: plan.id, billing_interval: interval, list_price_piasters: list, discount_piasters: discount, price_piasters: list - discount,
    coupon_redemption_id: redemptionId, started_at: nowIso, current_period_start: start === 'paid' ? nowIso : null, external_provider: null, external_subscription_id: null, updated_at: nowIso,
  });
  for (const [key, value] of overrides) {
    await setEntitlementOverride({ vendor_id: vendor.id, key, value, reason: overridesReason, expires_at: null, created_by: actor.id ?? 'system', created_at: nowIso });
  }
  const password = generateInitialPassword();
  const owner = await addSupervisor(vendor.id, { name: vendor.owner_name, phone: ownerPhone, email: ownerEmail, role: 'supervisor_full', password_hash: hashPassword(password), is_owner: true });

  await audit(actor, 'tenant.created', {
    vendorId: vendor.id,
    targetType: 'tenant',
    targetId: vendor.id,
    summary: `شركة جديدة: ${vendor.company_name} (باقة ${plan.name}، ${start === 'trial' ? `تجربة ${trialDays} يومًا` : 'اشتراك مدفوع'})`,
    details: { slug, plan_id: plan.id, interval, start, status: SUBSCRIPTION_META[vendor.subscription_status].label },
  });
  if (coupon) {
    await audit(actor, 'coupon.redeemed', { vendorId: vendor.id, targetType: 'coupon', targetId: coupon.id, summary: `${vendor.company_name}: استخدام الكوبون ${coupon.code} (خصم ${formatPiasters(discount)})` });
  }
  for (const [key, value] of overrides) {
    await audit(actor, 'tenant.entitlement_set', { vendorId: vendor.id, targetType: 'tenant', targetId: vendor.id, summary: `${vendor.company_name}: ${entitlementDefinition(key).label} = ${describeValue(key, value)}`, reason: overridesReason, details: { key, value } });
  }
  return { ok: true, value: { vendor, owner, password } };
}
