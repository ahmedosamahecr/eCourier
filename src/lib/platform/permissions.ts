/**
 * Platform operator roles → permissions. Pure module without imports (like staff/permissions.ts) so
 * the browser, the server and `node --test` share one copy. /api/admin routes and /admin pages ask
 * for a permission, never a role name. The matrix is documented in
 * .kiro/specs/platform-admin-panel/design.md §4.5.
 */

/** Kept in sync with PlatformRole in src/types/index.ts (duplicated to stay import-free). */
export type PlatformRole = 'super_admin' | 'support';

export type PlatformPermission =
  /** Read every section: overview, tenants, plans, coupons, billing, tenant staff, audit log. */
  | 'platform.view'
  /** Open a read-only support session on a tenant's dashboard. */
  | 'tenants.impersonate'
  /** Create tenants; edit their profile; suspend, reactivate, mark expired. */
  | 'tenants.manage'
  /** Plan changes, trials, periods, payments and failures, coupons on a subscription. */
  | 'billing.manage'
  /** Per-tenant entitlement overrides. */
  | 'entitlements.manage'
  /** Plans and coupons. */
  | 'catalog.manage'
  /** Reset a tenant staff member's password; deactivate or reactivate them. */
  | 'staff.emergency'
  /** Emergency edit of a tenant's landing content. */
  | 'content.override'
  /** Platform operators (Settings). */
  | 'operators.manage'
  /** The platform website: edit the draft, upload images, publish, handle contact requests. */
  | 'site.manage';

export const ALL_PLATFORM_PERMISSIONS: readonly PlatformPermission[] = [
  'platform.view',
  'tenants.impersonate',
  'tenants.manage',
  'billing.manage',
  'entitlements.manage',
  'catalog.manage',
  'staff.emergency',
  'content.override',
  'operators.manage',
  'site.manage',
];

export const PLATFORM_ROLES: readonly PlatformRole[] = ['super_admin', 'support'];

export const PLATFORM_ROLE_PERMISSIONS: Record<PlatformRole, readonly PlatformPermission[]> = {
  super_admin: ALL_PLATFORM_PERMISSIONS,
  support: ['platform.view', 'tenants.impersonate'],
};

export function isPlatformRole(value: unknown): value is PlatformRole {
  return typeof value === 'string' && (PLATFORM_ROLES as readonly string[]).includes(value);
}

export function platformPermissionsOf(role: PlatformRole): ReadonlySet<PlatformPermission> {
  return new Set(PLATFORM_ROLE_PERMISSIONS[role]);
}

export function platformCan(role: PlatformRole, permission: PlatformPermission): boolean {
  return PLATFORM_ROLE_PERMISSIONS[role].includes(permission);
}

/** True when the list (a session's permissions, serialized for the browser) or set contains it. */
export function hasPlatformPermission(
  permissions: readonly PlatformPermission[] | ReadonlySet<PlatformPermission>,
  permission: PlatformPermission
): boolean {
  return permissions instanceof Set ? permissions.has(permission) : (permissions as readonly PlatformPermission[]).includes(permission);
}

/** Arabic labels for the operators page and the sidebar badge. */
export const PLATFORM_ROLE_META: Record<PlatformRole, { label: string; description: string }> = {
  super_admin: {
    label: 'مدير المنصة',
    description: 'كل شيء: الشركات والباقات والكوبونات والفوترة والمزايا والموقع والمشغّلين.',
  },
  support: {
    label: 'الدعم',
    description: 'قراءة كل الأقسام وفتح جلسة دعم للعرض فقط على لوحة شركة. بلا أي تعديل.',
  },
};
