/**
 * Browser calls of the website editor. Like adminFetch (401 → sign-in page), but keeps the
 * validator's path → message map and the error code (stale_revision), which the editor needs.
 */
import { adminErrorMessage } from '@/lib/platform/client';
import type { EditorState } from '@/lib/site/http';

export type SiteCallResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string | null; field?: string; errors?: Record<string, string>; code?: string };

export type EditorAnswer = EditorState & { section_id?: string; page_id?: string };

export async function siteCall<T = EditorAnswer>(url: string, method: string, body?: unknown): Promise<SiteCallResult<T>> {
  try {
    const res = await fetch(url, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (res.ok) return { ok: true, data: (await res.json()) as T };
    const payload = (await res
      .clone()
      .json()
      .catch(() => ({}))) as { field?: string; errors?: Record<string, string>; code?: string };
    return { ok: false, status: res.status, error: await adminErrorMessage(res), field: payload.field, errors: payload.errors, code: payload.code };
  } catch {
    return { ok: false, status: 0, error: 'تعذر الاتصال بالخادم. حاول مرة أخرى.' };
  }
}

/** Uploads one image; PNG and WebP go as they are (logos keep their transparency). */
export async function uploadSiteImage(file: File): Promise<{ ok: true; id: string } | { ok: false; error: string | null }> {
  const form = new FormData();
  form.append('file', file, file.name);
  try {
    const res = await fetch('/api/admin/site/media', { method: 'POST', body: form });
    if (res.ok) return { ok: true, id: ((await res.json()) as { id: string }).id };
    return { ok: false, error: await adminErrorMessage(res, 'تعذر رفع الصورة') };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم. حاول مرة أخرى.' };
  }
}
