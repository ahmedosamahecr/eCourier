/**
 * Browser-side handling of /api/admin answers: 401 sends the operator to the login page (with the
 * current page to return to), anything else yields the server's message. No server imports.
 */
import { readErrorMessage } from '@/lib/staff/client';

export const ADMIN_LOGIN_PATH = '/admin/login';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** Call on every non-OK /api/admin response. Returns null after redirecting on 401. */
export async function adminErrorMessage(res: Response, fallback?: string): Promise<string | null> {
  if (res.status === 401 && typeof window !== 'undefined') {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.assign(`${ADMIN_LOGIN_PATH}?next=${next}`);
    return null;
  }
  return readErrorMessage(res, fallback);
}

export type AdminCallResult<T> = { ok: true; data: T } | { ok: false; error: string | null; field?: string };

/** JSON request to /api/admin with the error handling above; `error: null` means "redirected, stop". */
export async function adminFetch<T>(url: string, init: { method: string; body?: unknown }): Promise<AdminCallResult<T>> {
  try {
    const res = await fetch(url, {
      method: init.method,
      headers: init.body === undefined ? undefined : JSON_HEADERS,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (res.ok) return { ok: true, data: (await res.json()) as T };
    const field = ((await res.clone().json().catch(() => ({}))) as { field?: string }).field;
    return { ok: false, error: await adminErrorMessage(res), field };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم. حاول مرة أخرى.' };
  }
}

export async function signOutAdmin(): Promise<void> {
  try {
    await fetch('/api/admin/logout', { method: 'POST' });
  } finally {
    window.location.assign(ADMIN_LOGIN_PATH);
  }
}
