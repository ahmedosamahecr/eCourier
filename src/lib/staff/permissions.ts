/**
 * Roles → permissions for the hiring company's team. Pure module without imports (like
 * payroll/engine.ts) so the browser, the server and `node --test` all share one copy.
 *
 * API routes and pages ask for a *permission*, never for a role name, so adding or reshaping a
 * role is a change to this table only. The table is the single source of truth; the matrix in
 * .kiro/specs/vendor-cms-and-rbac/design.md §2.3 documents it.
 */

/** Kept in sync with SupervisorRole in src/types/index.ts (duplicated to stay import-free). */
export type SupervisorRole = 'accounts' | 'activations' | 'recruiter' | 'supervisor_full';

export type Permission =
  /** Overview page and the applicants board, read only. */
  | 'dashboard.view'
  /** Notes, supervisor assignment, work details and moving applicants between pre-activation stages. */
  | 'applicants.manage'
  /** Viewing identity documents (signed links) and uploading on the applicant's behalf. */
  | 'applicants.documents'
  /** Moving an applicant into or out of `activated` / `rejected`, and creating their portal account. */
  | 'applicants.decide'
  /** Payroll pages, payslips and the payout CSV. */
  | 'payroll.read'
  /** Entering, publishing, paying, reopening and deleting payslips. */
  | 'payroll.write'
  /** The optional-services catalogue (fees deducted from pay). */
  | 'services.manage'
  /** Calculator, appearance, landing content, zones, projects and branches. */
  | 'vendor.settings'
  /** Team members: create, edit, roles, deactivate, reset passwords. */
  | 'team.manage';

export const ALL_PERMISSIONS: readonly Permission[] = [
  'dashboard.view',
  'applicants.manage',
  'applicants.documents',
  'applicants.decide',
  'payroll.read',
  'payroll.write',
  'services.manage',
  'vendor.settings',
  'team.manage',
];

export const SUPERVISOR_ROLES: readonly SupervisorRole[] = ['supervisor_full', 'activations', 'recruiter', 'accounts'];

export const ROLE_PERMISSIONS: Record<SupervisorRole, readonly Permission[]> = {
  accounts: ['dashboard.view', 'payroll.read', 'payroll.write', 'services.manage'],
  activations: ['dashboard.view', 'applicants.manage', 'applicants.documents', 'applicants.decide'],
  recruiter: ['dashboard.view', 'applicants.manage', 'applicants.documents'],
  supervisor_full: ALL_PERMISSIONS,
};

export function isSupervisorRole(value: unknown): value is SupervisorRole {
  return typeof value === 'string' && (SUPERVISOR_ROLES as readonly string[]).includes(value);
}

export function permissionsOf(role: SupervisorRole): ReadonlySet<Permission> {
  return new Set(ROLE_PERMISSIONS[role]);
}

export function can(role: SupervisorRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** True when the list (a session's permissions, serialized for the browser) contains the permission. */
export function hasPermission(permissions: readonly Permission[] | ReadonlySet<Permission>, permission: Permission): boolean {
  return permissions instanceof Set ? permissions.has(permission) : (permissions as readonly Permission[]).includes(permission);
}

/** Arabic labels for the team page and the sidebar badge. */
export const ROLE_META: Record<SupervisorRole, { label: string; description: string }> = {
  supervisor_full: {
    label: 'صلاحية كاملة',
    description: 'كل شيء: المتقدمون والتفعيل والمرتبات والإعدادات وإدارة الفريق.',
  },
  activations: {
    label: 'التفعيلات',
    description: 'مراجعة المستندات، تحريك المتقدمين بين المراحل، التفعيل أو الرفض، وإنشاء حساب البورتال.',
  },
  recruiter: {
    label: 'التوظيف',
    description: 'متابعة الطلبات الجديدة ومستنداتها وتحريكها حتى مرحلة التدريب، بلا تفعيل أو رفض.',
  },
  accounts: {
    label: 'الحسابات',
    description: 'المرتبات الأسبوعية وملف الدفع وكتالوج الخدمات، بلا وصول لبيانات المتقدمين.',
  },
};
