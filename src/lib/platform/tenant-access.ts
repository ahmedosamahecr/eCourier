import type { Vendor } from '@/types';
import { effectiveStatus } from './billing.ts';

export const TENANT_INACTIVE_ERROR = 'حساب الشركة موقوف أو انتهى اشتراكه. تواصل مع إدارة المنصة.';

/** Trials and paid periods work until their effective end; expired and suspended tenants do not. */
export function tenantCanOperate(vendor: Vendor, now = Date.now()): boolean {
  const status = effectiveStatus(vendor, now).status;
  return status === 'trial' || status === 'active';
}
