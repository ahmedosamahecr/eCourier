/**
 * Which hrefs the website editor accepts (design.md D11). Internal paths and anchors, http(s),
 * mailto and tel. Everything else is refused, javascript: and data: above all, and so are
 * protocol-relative or backslash paths, which browsers treat as another host. Pure.
 */

const INTERNAL_PATH = /^\/(?![/\\])[^\s\\]*$/;
const ANCHOR = /^#[^\s#]*$/;
const MAILTO = /^mailto:[^\s@/]+@[^\s@/]+\.[^\s@/]+$/i;
const TEL = /^tel:\+?[0-9][0-9\-\s]{4,18}$/i;

export const LINK_MAX = 300;

/** Null when the href is acceptable (an empty href is acceptable here; "required" is checked by the caller). */
export function linkProblem(raw: string): string | null {
  const href = raw.trim();
  if (!href) return null;
  if (href.length > LINK_MAX) return 'الرابط أطول من المسموح';
  if (INTERNAL_PATH.test(href) || ANCHOR.test(href) || MAILTO.test(href) || TEL.test(href)) return null;
  if (/^https?:\/\//i.test(href)) {
    try {
      const url = new URL(href);
      if ((url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') && !/\s/.test(href)) return null;
    } catch {
      // Falls through to the refusal below.
    }
    return 'رابط غير صالح';
  }
  return 'رابط غير مسموح: استخدم مسارًا يبدأ بـ / أو رابطًا يبدأ بـ https://';
}

export function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href.trim());
}

/** A WhatsApp chat link for a number typed in the settings (digits only, Egyptian numbers get 20). */
export function whatsappHref(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const international = digits.startsWith('0') ? `2${digits}` : digits;
  return `https://wa.me/${international}`;
}
