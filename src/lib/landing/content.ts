import type {
  LandingContent,
  LandingCustomSection,
  LandingFeature,
  LandingIcon,
  LandingSectionKey,
  LandingStep,
} from '@/types';
import { DEFAULT_LANDING_CONTENT } from './defaults.ts';

export const TITLE_MAX = 90;
export const TEXT_MAX = 320;
export const ANSWER_MAX = 600;
export const LANDING_ICONS: readonly LandingIcon[] = [
  'wallet', 'calendar-clock', 'user-check', 'radar', 'graduation-cap', 'map-pinned',
  'clipboard-check', 'shield-check', 'truck', 'phone', 'star', 'heart-handshake', 'clock', 'bike',
];
const FIXED_SECTIONS: readonly LandingSectionKey[] = ['calculator', 'why', 'how', 'apply', 'faq'];
const CUSTOM_ID = /^[a-z0-9-]{4,32}$/;

export type LandingContentResult = { ok: true; value: LandingContent } | { ok: false; error: { field: string; message: string } };
const fail = (field: string, message: string): LandingContentResult => ({ ok: false, error: { field, message } });
const clean = (value: unknown, multiline = false) => {
  if (typeof value !== 'string') return null;
  const withoutControls = value.replace(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, '');
  return multiline
    ? withoutControls.split('\n').map((line) => line.replace(/[ \t]+/g, ' ').trim()).join('\n').trim()
    : withoutControls.replace(/\s+/g, ' ').trim();
};

function text(value: unknown, field: string, max: number, multiline = false): { ok: true; value: string } | { ok: false; error: { field: string; message: string } } {
  const result = clean(value, multiline);
  if (!result) return { ok: false, error: { field, message: 'هذا الحقل مطلوب' } };
  if (result.length > max) return { ok: false, error: { field, message: `الحد الأقصى ${max} حرفًا` } };
  return { ok: true, value: result };
}

function icon(value: unknown, field: string): { ok: true; value: LandingIcon } | { ok: false; error: { field: string; message: string } } {
  return typeof value === 'string' && (LANDING_ICONS as readonly string[]).includes(value)
    ? { ok: true, value: value as LandingIcon }
    : { ok: false, error: { field, message: 'أيقونة غير صالحة' } };
}

function cards<T extends LandingFeature | LandingStep>(value: unknown, field: string, min: number, max: number): { ok: true; value: T[] } | { ok: false; error: { field: string; message: string } } {
  if (!Array.isArray(value) || value.length < min || value.length > max) return { ok: false, error: { field, message: `اختر من ${min} إلى ${max} عناصر` } };
  const result: T[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const item = value[index] as Record<string, unknown>;
    const readIcon = icon(item?.icon, `${field}.${index}.icon`); if (!readIcon.ok) return readIcon;
    const title = text(item?.title, `${field}.${index}.title`, 60); if (!title.ok) return title;
    const description = text(item?.description, `${field}.${index}.description`, TEXT_MAX, true); if (!description.ok) return description;
    result.push({ icon: readIcon.value, title: title.value, description: description.value } as T);
  }
  return { ok: true, value: result };
}

export function parseLandingContent(input: unknown): LandingContentResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return fail('landing_content', 'محتوى الصفحة غير صالح');
  const raw = input as Record<string, unknown>;
  const hero = raw.hero as Record<string, unknown> | null; const heroTitle = text(hero?.title, 'landing_content.hero.title', TITLE_MAX); if (!heroTitle.ok) return heroTitle;
  const heroSubtitle = text(hero?.subtitle, 'landing_content.hero.subtitle', TEXT_MAX, true); if (!heroSubtitle.ok) return heroSubtitle;
  const why = raw.why_join_us as Record<string, unknown> | null; const whyTitle = text(why?.title, 'landing_content.why_join_us.title', TITLE_MAX); if (!whyTitle.ok) return whyTitle;
  const whyItems = cards<LandingFeature>(why?.items, 'landing_content.why_join_us.items', 1, 9); if (!whyItems.ok) return whyItems;
  const how = raw.how_it_works as Record<string, unknown> | null; const howTitle = text(how?.title, 'landing_content.how_it_works.title', TITLE_MAX); if (!howTitle.ok) return howTitle;
  const howDescription = text(how?.description, 'landing_content.how_it_works.description', TEXT_MAX, true); if (!howDescription.ok) return howDescription;
  const steps = cards<LandingStep>(how?.steps, 'landing_content.how_it_works.steps', 2, 6); if (!steps.ok) return steps;
  const faq = raw.faq as Record<string, unknown> | null; const faqTitle = text(faq?.title, 'landing_content.faq.title', TITLE_MAX); if (!faqTitle.ok) return faqTitle;
  if (!Array.isArray(faq?.items) || faq.items.length < 1 || faq.items.length > 12) return fail('landing_content.faq.items', 'اختر من 1 إلى 12 سؤالًا');
  const faqItems: LandingContent['faq']['items'] = [];
  for (let index = 0; index < faq.items.length; index += 1) { const item = faq.items[index] as Record<string, unknown>; const q = text(item?.question, `landing_content.faq.items.${index}.question`, 160); if (!q.ok) return q; const a = text(item?.answer, `landing_content.faq.items.${index}.answer`, ANSWER_MAX, true); if (!a.ok) return a; faqItems.push({ question: q.value, answer: a.value }); }
  if (!Array.isArray(raw.custom_sections) || raw.custom_sections.length > 3) return fail('landing_content.custom_sections', 'الحد الأقصى 3 أقسام مخصصة');
  const custom: LandingCustomSection[] = []; const ids = new Set<string>();
  for (let index = 0; index < raw.custom_sections.length; index += 1) { const item = raw.custom_sections[index] as Record<string, unknown>; const id = clean(item?.id); if (!id || !CUSTOM_ID.test(id) || ids.has(id)) return fail(`landing_content.custom_sections.${index}.id`, 'معرّف القسم غير صالح أو مكرر'); ids.add(id); const title = text(item?.title, `landing_content.custom_sections.${index}.title`, TITLE_MAX); if (!title.ok) return title; const description = text(item?.description, `landing_content.custom_sections.${index}.description`, TEXT_MAX, true); if (!description.ok) return description; if (!Array.isArray(item?.items) || item.items.length > 8) return fail(`landing_content.custom_sections.${index}.items`, 'الحد الأقصى 8 عناصر'); const items=[]; for(let i=0;i<item.items.length;i++){const entry=item.items[i] as Record<string,unknown>;const t=text(entry?.title,`landing_content.custom_sections.${index}.items.${i}.title`,60);if(!t.ok)return t;const d=text(entry?.description,`landing_content.custom_sections.${index}.items.${i}.description`,TEXT_MAX,true);if(!d.ok)return d;items.push({title:t.value,description:d.value})} custom.push({id,title:title.value,description:description.value,items}); }
  if (!Array.isArray(raw.sections_order)) return fail('landing_content.sections_order', 'ترتيب الأقسام غير صالح');
  const order = raw.sections_order.filter((entry): entry is string => typeof entry === 'string');
  if (order.length !== raw.sections_order.length || new Set(order).size !== order.length || !order.includes('apply')) return fail('landing_content.sections_order', 'قسم التقديم مطلوب ولا يُسمح بتكرار الأقسام');
  for (const key of order) { if ((FIXED_SECTIONS as readonly string[]).includes(key)) continue; if (!key.startsWith('custom:') || !ids.has(key.slice(7))) return fail('landing_content.sections_order', 'الترتيب يحتوي قسمًا غير معروف'); }
  return { ok: true, value: { version: 1, hero: { title: heroTitle.value, subtitle: heroSubtitle.value }, why_join_us: { title: whyTitle.value, items: whyItems.value }, how_it_works: { title: howTitle.value, description: howDescription.value, steps: steps.value }, faq: { title: faqTitle.value, items: faqItems }, custom_sections: custom, sections_order: order as LandingSectionKey[] } };
}

export function resolveLandingContent(stored: unknown): LandingContent {
  const parsed = parseLandingContent(stored);
  return parsed.ok ? parsed.value : structuredClone(DEFAULT_LANDING_CONTENT);
}

export function companyText(textValue: string, company: string): string {
  return textValue.replaceAll('{company}', company);
}

export function navLinksFor(content: LandingContent): { href: string; label: string }[] {
  const labels: Record<string, string> = { calculator: 'حاسبة الدخل', why: 'لماذا نحن', how: 'كيف تبدأ', apply: 'التقديم', faq: 'الأسئلة الشائعة' };
  return content.sections_order.flatMap((key) => key.startsWith('custom:') ? [{ href: `#custom-${key.slice(7)}`, label: content.custom_sections.find((section) => section.id === key.slice(7))?.title ?? 'قسم' }] : labels[key] ? [{ href: `#${key}`, label: labels[key] }] : []);
}
