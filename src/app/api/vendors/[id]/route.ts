import { NextRequest, NextResponse } from 'next/server';
import { updateVendor } from '@/lib/repository';
import { badRequest, fieldError, notFound, readJson } from '@/lib/http/json';
import { requireStaff } from '@/lib/staff/session';
import type { CalculatorSettings, Vendor } from '@/types';
import { parseLandingContent } from '@/lib/landing/content';
import { getTenantEntitlements, planLimitResponse } from '@/lib/platform/entitlements-server';

const COMPANY_NAME_MIN = 3;
const COMPANY_NAME_MAX = 60;
const CALCULATOR_KEYS: (keyof CalculatorSettings)[] = ['base_shift_rate', 'avg_orders_per_shift', 'per_order_bonus', 'peak_hour_bonus'];
const CALCULATOR_MAX = 100_000;

/** The fields the dashboard may change. Everything else (slug, subscription, email, …) is refused. */
type VendorPatch = Partial<Pick<Vendor, 'company_name' | 'theme_color' | 'calculator_settings' | 'landing_content'>>;

function readVendorPatch(body: unknown): { ok: true; value: VendorPatch } | { ok: false; field: string; message: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false, field: 'body', message: 'طلب غير صالح' };
  const record = body as Record<string, unknown>;
  const patch: VendorPatch = {};

  for (const key of Object.keys(record)) {
    switch (key) {
      case 'company_name': {
        const name = typeof record.company_name === 'string' ? record.company_name.trim().replace(/\s+/g, ' ') : '';
        if (name.length < COMPANY_NAME_MIN) return { ok: false, field: key, message: 'اكتب اسم الشركة (3 أحرف على الأقل)' };
        if (name.length > COMPANY_NAME_MAX) return { ok: false, field: key, message: 'اسم الشركة أطول من المسموح' };
        patch.company_name = name;
        break;
      }
      case 'theme_color': {
        const color = typeof record.theme_color === 'string' ? record.theme_color.trim() : '';
        if (!/^#[0-9a-fA-F]{6}$/.test(color)) return { ok: false, field: key, message: 'لون غير صالح' };
        patch.theme_color = color.toUpperCase();
        break;
      }
      case 'calculator_settings': {
        const raw = record.calculator_settings;
        if (typeof raw !== 'object' || raw === null) return { ok: false, field: key, message: 'إعدادات الحاسبة غير صالحة' };
        const settings = {} as CalculatorSettings;
        for (const field of CALCULATOR_KEYS) {
          const value = (raw as Record<string, unknown>)[field];
          if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > CALCULATOR_MAX) {
            return { ok: false, field: `calculator_settings.${field}`, message: 'اكتب رقمًا صحيحًا من 0 إلى 100000' };
          }
          settings[field] = value;
        }
        patch.calculator_settings = settings;
        break;
      }
      case 'landing_content': {
        const content = parseLandingContent(record.landing_content);
        if (!content.ok) return { ok: false, field: content.error.field, message: content.error.message };
        patch.landing_content = content.value;
        break;
      }
      default:
        return { ok: false, field: key, message: 'هذا الحقل لا يُعدَّل من هنا' };
    }
  }
  if (Object.keys(patch).length === 0) return { ok: false, field: 'body', message: 'لا يوجد ما يُحدَّث' };
  return { ok: true, value: patch };
}

/**
 * PATCH /api/vendors/[id] (vendor.settings) — the signed-in member's own company only; the id must
 * match the session's company (another company's id does not exist here). Whitelisted fields:
 * company_name, theme_color, calculator_settings.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireStaff(req, 'vendor.settings');
  if (!auth.ok) return auth.response;
  if (params.id !== auth.session.vendor.id) return notFound('الشركة غير موجودة');

  const read = readVendorPatch(await readJson(req));
  if (!read.ok) return read.field === 'body' ? badRequest(read.message) : fieldError({ field: read.field, message: read.message });
  if (read.value.landing_content && !(await getTenantEntitlements(auth.session.vendor.id)).has('landing_cms')) return planLimitResponse('landing_cms');

  const updated = await updateVendor(auth.session.vendor.id, read.value);
  if (!updated) return notFound('الشركة غير موجودة');
  return NextResponse.json(updated);
}
