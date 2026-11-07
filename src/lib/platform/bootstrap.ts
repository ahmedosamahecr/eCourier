/**
 * The first platform operator (design.md §4.2, D4). No credential is written in code: when no
 * operator exists, a super_admin is created from PLATFORM_BOOTSTRAP_EMAIL and
 * PLATFORM_BOOTSTRAP_PASSWORD (in .env). Every other operator is created from /admin/settings.
 * Remove both variables once real operators exist.
 */
import { createSuperAdmin, getSuperAdmins } from '@/lib/repository';
import { hashPassword } from '@/lib/security/password';
import { adminPasswordProblem, operatorEmailProblem } from './rules';

export const BOOTSTRAP_EMAIL_VAR = 'PLATFORM_BOOTSTRAP_EMAIL';
export const BOOTSTRAP_PASSWORD_VAR = 'PLATFORM_BOOTSTRAP_PASSWORD';

export type BootstrapState =
  /** At least one operator exists: the variables are no longer read. */
  | { kind: 'ready' }
  /** No operator yet, and the variables are missing. */
  | { kind: 'missing' }
  /** No operator yet, and a variable is set but unusable (bad email or weak password). */
  | { kind: 'invalid'; variable: typeof BOOTSTRAP_EMAIL_VAR | typeof BOOTSTRAP_PASSWORD_VAR }
  /** No operator yet; the next sign-in creates the first one. */
  | { kind: 'pending' };

function readVariables(): { email: string; password: string } | BootstrapState {
  const email = process.env[BOOTSTRAP_EMAIL_VAR]?.trim() ?? '';
  const password = process.env[BOOTSTRAP_PASSWORD_VAR] ?? '';
  if (!email || !password) return { kind: 'missing' };
  if (operatorEmailProblem(email)) return { kind: 'invalid', variable: BOOTSTRAP_EMAIL_VAR };
  if (adminPasswordProblem(password)) return { kind: 'invalid', variable: BOOTSTRAP_PASSWORD_VAR };
  return { email: email.toLowerCase(), password };
}

export async function bootstrapState(): Promise<BootstrapState> {
  if ((await getSuperAdmins()).length > 0) return { kind: 'ready' };
  const vars = readVariables();
  return 'kind' in vars ? vars : { kind: 'pending' };
}

// Serializes concurrent first sign-ins; createSuperAdmin also refuses a duplicate email.
const globalBootstrap = globalThis as typeof globalThis & { __deliveryflowBootstrapV1?: Promise<void> | null };

/** Creates the first super_admin when none exists and the variables are usable. Safe to call often. */
export async function ensureBootstrapAdmin(): Promise<void> {
  if (globalBootstrap.__deliveryflowBootstrapV1) return globalBootstrap.__deliveryflowBootstrapV1;
  const run = (async () => {
    if ((await getSuperAdmins()).length > 0) return;
    const vars = readVariables();
    if ('kind' in vars) return;
    await createSuperAdmin({ email: vars.email, name: 'مدير المنصة', role: 'super_admin', password_hash: hashPassword(vars.password), must_change_password: false });
  })();
  globalBootstrap.__deliveryflowBootstrapV1 = run;
  try {
    await run;
  } finally {
    globalBootstrap.__deliveryflowBootstrapV1 = null;
  }
}
