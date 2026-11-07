/**
 * One validator for every section and for the global settings (design.md D3): reads raw input
 * against a field schema and returns the normalized value plus errors keyed by path
 * ("items.2.title"), which the editor shows under the matching field. Unknown keys are dropped, so
 * stored content always matches its schema. Messages are Arabic (UI). Pure.
 */
import type { FieldRecord, SiteImage, SiteLink } from './types.ts';
import { SITE_ICONS, type Field } from './schema.ts';
import { linkProblem } from './links.ts';

export const MEDIA_ID_PATTERN = /^m-[a-f0-9]{16}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9][0-9\s-]{5,18}$/;
const PLAN_CODE = /^[a-z0-9-]{2,32}$/;
export const LINK_LABEL_MAX = 40;
export const ALT_MAX = 160;

export interface Validation {
  value: FieldRecord;
  errors: Record<string, string>;
}

const join = (path: string, key: string) => (path ? `${path}.${key}` : key);
const asString = (raw: unknown): string => (typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : '');
const asRecord = (raw: unknown): Record<string, unknown> => (typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});
const oneLine = (raw: unknown) => asString(raw).replace(/\s+/g, ' ').trim();

export function defaultValue(field: Field): unknown {
  switch (field.kind) {
    case 'text':
    case 'textarea':
    case 'url':
    case 'plan':
      return '';
    case 'link':
      return { label: '', href: '' } satisfies SiteLink;
    case 'image':
      return { media_id: null, alt: '' } satisfies SiteImage;
    case 'toggle':
      return false;
    case 'select':
      return field.options[0]?.value ?? '';
    case 'icon':
      return SITE_ICONS[0].value;
    case 'list':
      return [];
  }
}

export function defaultsOf(fields: readonly Field[]): FieldRecord {
  return Object.fromEntries(fields.map((f) => [f.key, defaultValue(f)]));
}

export function validateFields(fields: readonly Field[], raw: unknown, path = ''): Validation {
  const input = asRecord(raw);
  const value: FieldRecord = {};
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const result = validateField(field, input[field.key], join(path, field.key));
    value[field.key] = result.value;
    Object.assign(errors, result.errors);
  }
  return { value, errors };
}

function validateField(field: Field, raw: unknown, at: string): { value: unknown; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const fail = (message: string) => {
    errors[at] ??= message;
  };
  switch (field.kind) {
    case 'text': {
      const value = oneLine(raw);
      if (field.required && !value) fail('هذا الحقل مطلوب');
      else if (value.length > field.max) fail(`أقصى طول ${field.max} حرفًا`);
      else if (value && field.pattern === 'email' && !EMAIL.test(value)) fail('بريد إلكتروني غير صحيح');
      else if (value && field.pattern === 'phone' && !PHONE.test(value)) fail('رقم غير صحيح');
      return { value, errors };
    }
    case 'textarea': {
      const value = asString(raw)
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (field.required && !value) fail('هذا الحقل مطلوب');
      else if (value.length > field.max) fail(`أقصى طول ${field.max} حرفًا`);
      return { value, errors };
    }
    case 'url': {
      const value = asString(raw).trim();
      const problem = linkProblem(value);
      if (problem) fail(problem);
      return { value, errors };
    }
    case 'link': {
      const input = asRecord(raw);
      const label = oneLine(input.label);
      const href = asString(input.href).trim();
      if (field.required && (!label || !href)) fail('اكتب نص الزر ورابطه');
      else if (Boolean(label) !== Boolean(href)) fail('اكتب نص الزر ورابطه معًا، أو امسحهما');
      else if (label.length > LINK_LABEL_MAX) fail(`أقصى طول للنص ${LINK_LABEL_MAX} حرفًا`);
      else {
        const problem = linkProblem(href);
        if (problem) fail(problem);
      }
      return { value: { label, href } satisfies SiteLink, errors };
    }
    case 'image': {
      const input = asRecord(raw);
      const id = asString(input.media_id).trim();
      const alt = oneLine(input.alt);
      if (id && !MEDIA_ID_PATTERN.test(id)) fail('صورة غير صالحة');
      else if (alt.length > ALT_MAX) fail(`أقصى طول لوصف الصورة ${ALT_MAX} حرفًا`);
      return { value: { media_id: id && MEDIA_ID_PATTERN.test(id) ? id : null, alt } satisfies SiteImage, errors };
    }
    case 'toggle':
      return { value: raw === true, errors };
    case 'select': {
      const value = asString(raw);
      const fallback = field.options[0]?.value ?? '';
      if (!value) return { value: fallback, errors };
      if (!field.options.some((o) => o.value === value)) {
        fail('اختيار غير صالح');
        return { value: fallback, errors };
      }
      return { value, errors };
    }
    case 'icon': {
      const value = asString(raw);
      if (!value) return { value: SITE_ICONS[0].value, errors };
      if (!SITE_ICONS.some((icon) => icon.value === value)) {
        fail('أيقونة غير معروفة');
        return { value: SITE_ICONS[0].value, errors };
      }
      return { value, errors };
    }
    case 'plan': {
      const value = asString(raw).trim().toLowerCase();
      if (value && !PLAN_CODE.test(value)) fail('باقة غير صالحة');
      return { value, errors };
    }
    case 'list': {
      if (raw !== undefined && raw !== null && !Array.isArray(raw)) fail('قائمة غير صالحة');
      const items = Array.isArray(raw) ? raw : [];
      if (items.length < field.min) fail(field.min === 1 ? 'أضف عنصرًا واحدًا على الأقل' : `أضف ${field.min} عناصر على الأقل`);
      else if (items.length > field.max) fail(`الحد الأقصى ${field.max} عنصرًا`);
      const value = items.slice(0, field.max).map((item, index) => {
        const result = validateFields(field.fields, item, `${at}.${index}`);
        Object.assign(errors, result.errors);
        return result.value;
      });
      return { value, errors };
    }
  }
}

/** The first problem, for a toast or a 400 answer's `field`. */
export function firstProblem(errors: Record<string, string>): { field: string; message: string } | null {
  const [field, message] = Object.entries(errors)[0] ?? [];
  return field && message ? { field, message } : null;
}
