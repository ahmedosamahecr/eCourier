import { NextRequest, NextResponse } from 'next/server';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { badRequest, readJson } from '@/lib/http/json';
import { readPortalApplicant } from '@/lib/portal/session';
import { effectiveWeekFor, subscribe, unsubscribe } from '@/lib/portal/subscriptions';
import { portalServices } from '@/lib/portal/data';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';

const unauthorized = () => NextResponse.json({ error: 'انتهت جلستك. سجّل الدخول مرة أخرى.', code: 'session' }, { status: 401 });

/** GET /api/portal/subscriptions → the services with the courier's open subscriptions and the week a change would apply to. */
export async function GET(req: NextRequest) {
  const applicant = await readPortalApplicant(req);
  if (!applicant) return unauthorized();
  if (!(await getTenantEntitlements(applicant.vendor_id)).has('optional_services')) return planLimitResponse('optional_services');
  const [services, weeks] = await Promise.all([portalServices(applicant), effectiveWeekFor(applicant.id)]);
  return NextResponse.json({ services, ...weeks }, { headers: { 'Cache-Control': 'no-store' } });
}

/** POST /api/portal/subscriptions { service_id, action: "subscribe" | "cancel" } */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const applicant = await readPortalApplicant(req);
  if (!applicant) return unauthorized();
  if (!(await getTenantEntitlements(applicant.vendor_id)).has('optional_services')) return planLimitResponse('optional_services');
  const body = (await readJson(req)) as { service_id?: unknown; action?: unknown } | null;
  const serviceId = typeof body?.service_id === 'string' ? body.service_id : '';
  if (!serviceId) return badRequest('الخدمة مطلوبة', { field: 'service_id' });
  if (body?.action !== 'subscribe' && body?.action !== 'cancel') return badRequest('إجراء غير معروف');
  const outcome = body.action === 'subscribe' ? await subscribe(applicant, serviceId) : await unsubscribe(applicant, serviceId);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  return NextResponse.json({ subscription: outcome.subscription, effective_week: outcome.effective_week });
}
