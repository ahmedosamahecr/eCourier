/**
 * Browser-side handling of the two answers every protected dashboard request may get: 401 when the
 * session is gone (expired, signed out elsewhere, account deactivated) and 403 when the role lacks
 * the permission. Importable from client components (no server imports).
 */

export const STAFF_LOGIN_PATH = '/dashboard/login';

/** The server's error message, or a fallback when the body is not JSON. */
export async function readErrorMessage(res: Response, fallback = 'حدث خطأ. حاول مرة أخرى.'): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    return typeof body?.error === 'string' && body.error ? body.error : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Call on every non-OK dashboard response. On 401 it sends the browser to the login page with the
 * current page as the return path and returns null (the caller should stop). Otherwise it returns
 * the error message to show (403: the permission message from the server).
 */
export async function staffErrorMessage(res: Response, fallback?: string): Promise<string | null> {
  if (res.status === 401 && typeof window !== 'undefined') {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.assign(`${STAFF_LOGIN_PATH}?next=${next}`);
    return null;
  }
  return readErrorMessage(res, fallback);
}

/** Signs out and returns to the login page. */
export async function signOutStaff(): Promise<void> {
  try {
    await fetch('/api/staff/logout', { method: 'POST' });
  } finally {
    window.location.assign(STAFF_LOGIN_PATH);
  }
}
