/**
 * Field schemas of the website's section library and global settings (design.md D3, §3, §4).
 * The validator (validate.ts) and the admin editor both read these definitions; each section type
 * also has a public renderer in src/components/site/. Labels are Arabic (UI). Pure.
 */
import type { SectionType } from './types.ts';

interface FieldBase {
  key: string;
  label: string;
  hint?: string;
}

export type Field =
  | (FieldBase & { kind: 'text'; max: number; required?: boolean; placeholder?: string; dir?: 'ltr'; pattern?: 'email' | 'phone' })
  | (FieldBase & { kind: 'textarea'; max: number; rows?: number; required?: boolean; placeholder?: string })
  | (FieldBase & { kind: 'link'; required?: boolean })
  | (FieldBase & { kind: 'url' })
  | (FieldBase & { kind: 'image' })
  | (FieldBase & { kind: 'toggle' })
  | (FieldBase & { kind: 'select'; options: readonly { value: string; label: string }[] })
  | (FieldBase & { kind: 'icon' })
  | (FieldBase & { kind: 'plan' })
  | (FieldBase & { kind: 'list'; itemLabel: string; titleKey: string; min: number; max: number; fields: readonly Field[] });

export type FieldKind = Field['kind'];

/** Icons a feature card can show; the renderer maps each value to a lucide icon. */
export const SITE_ICONS = [
  { value: 'kanban', label: 'لوحة كانبان' },
  { value: 'users', label: 'فريق' },
  { value: 'id-card', label: 'بطاقة هوية' },
  { value: 'file-check', label: 'مستند معتمد' },
  { value: 'calculator', label: 'حاسبة' },
  { value: 'wallet', label: 'محفظة' },
  { value: 'smartphone', label: 'موبايل' },
  { value: 'shield', label: 'حماية' },
  { value: 'bell', label: 'تنبيه' },
  { value: 'chart', label: 'رسم بياني' },
  { value: 'clock', label: 'وقت' },
  { value: 'map-pin', label: 'موقع' },
  { value: 'message', label: 'رسالة' },
  { value: 'zap', label: 'سرعة' },
  { value: 'layers', label: 'طبقات' },
  { value: 'truck', label: 'توصيل' },
  { value: 'badge-check', label: 'توثيق' },
  { value: 'calendar', label: 'تقويم' },
  { value: 'search', label: 'بحث' },
  { value: 'settings', label: 'إعدادات' },
  { value: 'star', label: 'نجمة' },
  { value: 'globe', label: 'ويب' },
  { value: 'headset', label: 'دعم' },
  { value: 'receipt', label: 'إيصال' },
] as const;
export type SiteIcon = (typeof SITE_ICONS)[number]['value'];

const eyebrow: Field = { kind: 'text', key: 'eyebrow', label: 'عنوان صغير فوق العنوان', max: 60 };
const title = (max = 100): Field => ({ kind: 'text', key: 'title', label: 'العنوان', max, required: true });
const optionalTitle: Field = { kind: 'text', key: 'title', label: 'العنوان', max: 100 };
const subtitle: Field = { kind: 'textarea', key: 'subtitle', label: 'النص التعريفي', max: 320, rows: 3 };

export interface SectionDefinition {
  type: SectionType;
  label: string;
  description: string;
  icon: SiteIcon;
  fields: readonly Field[];
}

export const SECTION_DEFINITIONS: readonly SectionDefinition[] = [
  {
    type: 'hero',
    label: 'الواجهة الرئيسية',
    description: 'أول ما يراه الزائر: عنوان كبير، نص، زرّان، ومعاينة حية من المنتج أو صورة.',
    icon: 'zap',
    fields: [
      eyebrow,
      title(80),
      { kind: 'text', key: 'highlight', label: 'سطر مميز باللون', max: 80 },
      subtitle,
      { kind: 'link', key: 'primary', label: 'الزر الأساسي' },
      { kind: 'link', key: 'secondary', label: 'الزر الثانوي' },
      {
        kind: 'select',
        key: 'visual',
        label: 'العنصر المرئي',
        options: [
          { value: 'product', label: 'معاينة حية من لوحة المتقدمين' },
          { value: 'image', label: 'صورة' },
        ],
      },
      { kind: 'image', key: 'image', label: 'الصورة', hint: 'تظهر عند اختيار «صورة». يُفضّل 1200×900 أو أكبر.' },
      { kind: 'toggle', key: 'show_stats', label: 'إظهار الأرقام الحية من المنصة' },
      { kind: 'text', key: 'stat_vendors_label', label: 'عنوان رقم الشركات', max: 40 },
      { kind: 'text', key: 'stat_applicants_label', label: 'عنوان رقم المتقدمين', max: 40 },
      { kind: 'text', key: 'stat_activated_label', label: 'عنوان رقم المناديب المفعّلين', max: 40 },
    ],
  },
  {
    type: 'page_header',
    label: 'رأس صفحة',
    description: 'عنوان الصفحة الداخلية ونص قصير تحته.',
    icon: 'layers',
    fields: [eyebrow, title(100), subtitle],
  },
  {
    type: 'logos',
    label: 'شعارات العملاء',
    description: 'شريط بشعارات الشركات التي تعمل على المنصة.',
    icon: 'badge-check',
    fields: [
      eyebrow,
      optionalTitle,
      {
        kind: 'list',
        key: 'items',
        label: 'الشركات',
        itemLabel: 'شركة',
        titleKey: 'name',
        min: 0,
        max: 30,
        fields: [
          { kind: 'text', key: 'name', label: 'اسم الشركة', max: 60, required: true },
          { kind: 'image', key: 'logo', label: 'الشعار', hint: 'PNG بخلفية شفافة أو WebP. يظهر الاسم بدلًا منه لو لم يُرفع.' },
          { kind: 'url', key: 'href', label: 'رابط موقع الشركة (اختياري)' },
        ],
      },
    ],
  },
  {
    type: 'features',
    label: 'المميزات',
    description: 'كروت بأيقونة وعنوان ووصف ورابط اختياري.',
    icon: 'star',
    fields: [
      eyebrow,
      title(100),
      subtitle,
      {
        kind: 'select',
        key: 'columns',
        label: 'عدد الأعمدة',
        options: [
          { value: '3', label: '3 أعمدة' },
          { value: '2', label: 'عمودان' },
          { value: '4', label: '4 أعمدة' },
        ],
      },
      {
        kind: 'list',
        key: 'items',
        label: 'الكروت',
        itemLabel: 'كارت',
        titleKey: 'title',
        min: 1,
        max: 12,
        fields: [
          { kind: 'icon', key: 'icon', label: 'الأيقونة' },
          { kind: 'text', key: 'title', label: 'العنوان', max: 60, required: true },
          { kind: 'textarea', key: 'description', label: 'الوصف', max: 240, rows: 3 },
          { kind: 'link', key: 'link', label: 'رابط (اختياري)' },
        ],
      },
    ],
  },
  {
    type: 'steps',
    label: 'الخطوات',
    description: 'مراحل مرقّمة تشرح كيف يعمل المنتج.',
    icon: 'calendar',
    fields: [
      eyebrow,
      title(100),
      subtitle,
      {
        kind: 'select',
        key: 'style',
        label: 'الخلفية',
        options: [
          { value: 'dark', label: 'داكنة' },
          { value: 'light', label: 'فاتحة' },
        ],
      },
      {
        kind: 'list',
        key: 'items',
        label: 'الخطوات',
        itemLabel: 'خطوة',
        titleKey: 'title',
        min: 1,
        max: 8,
        fields: [
          { kind: 'text', key: 'title', label: 'العنوان', max: 60, required: true },
          { kind: 'textarea', key: 'description', label: 'الوصف', max: 240, rows: 3 },
        ],
      },
    ],
  },
  {
    type: 'showcase',
    label: 'عرض المنتج',
    description: 'صفوف متبادلة: صورة من المنتج بجانب شرح ونقاط.',
    icon: 'smartphone',
    fields: [
      eyebrow,
      optionalTitle,
      {
        kind: 'list',
        key: 'items',
        label: 'الصفوف',
        itemLabel: 'صف',
        titleKey: 'title',
        min: 1,
        max: 6,
        fields: [
          { kind: 'icon', key: 'icon', label: 'أيقونة (تظهر عند غياب الصورة)' },
          { kind: 'text', key: 'title', label: 'العنوان', max: 80, required: true },
          { kind: 'textarea', key: 'description', label: 'الشرح', max: 400, rows: 3 },
          { kind: 'textarea', key: 'bullets', label: 'النقاط', max: 500, rows: 4, hint: 'نقطة في كل سطر.' },
          { kind: 'image', key: 'image', label: 'الصورة' },
          { kind: 'link', key: 'link', label: 'رابط (اختياري)' },
        ],
      },
    ],
  },
  {
    type: 'stats',
    label: 'أرقام',
    description: 'أرقام قصيرة بارزة مع عنوان لكل رقم.',
    icon: 'chart',
    fields: [
      eyebrow,
      optionalTitle,
      {
        kind: 'select',
        key: 'style',
        label: 'الخلفية',
        options: [
          { value: 'light', label: 'فاتحة' },
          { value: 'brand', label: 'برتقالية' },
        ],
      },
      {
        kind: 'list',
        key: 'items',
        label: 'الأرقام',
        itemLabel: 'رقم',
        titleKey: 'label',
        min: 1,
        max: 6,
        fields: [
          { kind: 'text', key: 'value', label: 'الرقم', max: 20, required: true, placeholder: 'مثل: 3 دقائق' },
          { kind: 'text', key: 'label', label: 'العنوان', max: 60, required: true },
        ],
      },
    ],
  },
  {
    type: 'pricing',
    label: 'الأسعار',
    description: 'الباقات وأسعارها كما في إدارة الباقات، مع تبديل شهري/سنوي.',
    icon: 'receipt',
    fields: [
      eyebrow,
      title(100),
      subtitle,
      {
        kind: 'select',
        key: 'default_interval',
        label: 'الفترة المعروضة أولًا',
        options: [
          { value: 'monthly', label: 'شهري' },
          { value: 'annual', label: 'سنوي' },
        ],
      },
      { kind: 'plan', key: 'highlight_plan', label: 'الباقة المميزة', hint: 'تظهر بإطار و«الأكثر اختيارًا».' },
      { kind: 'toggle', key: 'show_entitlements', label: 'إظهار حدود ومزايا كل باقة' },
      { kind: 'link', key: 'button', label: 'زر كل باقة', required: true },
      { kind: 'textarea', key: 'note', label: 'ملاحظة أسفل الأسعار', max: 240, rows: 2 },
    ],
  },
  {
    type: 'testimonials',
    label: 'آراء العملاء',
    description: 'اقتباسات من عملائنا مع الاسم والوظيفة والصورة.',
    icon: 'message',
    fields: [
      eyebrow,
      optionalTitle,
      {
        kind: 'list',
        key: 'items',
        label: 'الآراء',
        itemLabel: 'رأي',
        titleKey: 'name',
        min: 1,
        max: 9,
        fields: [
          { kind: 'textarea', key: 'quote', label: 'الاقتباس', max: 400, rows: 4, required: true },
          { kind: 'text', key: 'name', label: 'الاسم', max: 60, required: true },
          { kind: 'text', key: 'role', label: 'الوظيفة', max: 60 },
          { kind: 'text', key: 'company', label: 'الشركة', max: 60 },
          { kind: 'image', key: 'photo', label: 'الصورة الشخصية' },
        ],
      },
    ],
  },
  {
    type: 'faq',
    label: 'الأسئلة الشائعة',
    description: 'أسئلة وأجوبة قابلة للفتح والإغلاق.',
    icon: 'search',
    fields: [
      eyebrow,
      title(100),
      {
        kind: 'list',
        key: 'items',
        label: 'الأسئلة',
        itemLabel: 'سؤال',
        titleKey: 'question',
        min: 1,
        max: 40,
        fields: [
          { kind: 'text', key: 'question', label: 'السؤال', max: 160, required: true },
          { kind: 'textarea', key: 'answer', label: 'الإجابة', max: 800, rows: 4, required: true },
        ],
      },
    ],
  },
  {
    type: 'cta',
    label: 'دعوة لاتخاذ إجراء',
    description: 'شريط بارز بعنوان وزرّين، عادةً في آخر الصفحة.',
    icon: 'zap',
    fields: [
      title(100),
      subtitle,
      { kind: 'link', key: 'primary', label: 'الزر الأساسي' },
      { kind: 'link', key: 'secondary', label: 'الزر الثانوي' },
      {
        kind: 'select',
        key: 'style',
        label: 'اللون',
        options: [
          { value: 'navy', label: 'كحلي' },
          { value: 'brand', label: 'برتقالي' },
        ],
      },
    ],
  },
  {
    type: 'contact',
    label: 'تواصل وطلب عرض',
    description: 'نموذج طلب عرض يصل إلى «طلبات التواصل» في الإدارة، مع بيانات التواصل.',
    icon: 'headset',
    fields: [
      eyebrow,
      title(100),
      subtitle,
      { kind: 'toggle', key: 'show_form', label: 'إظهار نموذج طلب العرض' },
      { kind: 'text', key: 'form_title', label: 'عنوان النموذج', max: 80 },
      { kind: 'text', key: 'button_label', label: 'نص زر الإرسال', max: 30 },
      { kind: 'text', key: 'success_message', label: 'رسالة بعد الإرسال', max: 160 },
      { kind: 'toggle', key: 'show_details', label: 'إظهار بيانات التواصل من الإعدادات العامة' },
    ],
  },
  {
    type: 'rich_text',
    label: 'نص طويل',
    description: 'فقرات وعناوين ونقاط، للصفحات مثل «من نحن» والشروط والخصوصية.',
    icon: 'file-check',
    fields: [
      optionalTitle,
      {
        kind: 'textarea',
        key: 'body',
        label: 'النص',
        max: 20000,
        rows: 14,
        required: true,
        hint: 'سطر فارغ يبدأ فقرة جديدة. ابدأ السطر بـ «## » لعنوان، وبـ «- » لنقطة.',
      },
    ],
  },
  {
    type: 'image_text',
    label: 'صورة ونص',
    description: 'صورة بجانب عنوان ونص وزر.',
    icon: 'globe',
    fields: [
      eyebrow,
      title(100),
      { kind: 'textarea', key: 'body', label: 'النص', max: 1200, rows: 6 },
      { kind: 'image', key: 'image', label: 'الصورة' },
      {
        kind: 'select',
        key: 'image_side',
        label: 'مكان الصورة',
        options: [
          { value: 'end', label: 'بجانب النص (يسار)' },
          { value: 'start', label: 'قبل النص (يمين)' },
        ],
      },
      { kind: 'link', key: 'button', label: 'زر (اختياري)' },
    ],
  },
];

const BY_TYPE = new Map(SECTION_DEFINITIONS.map((d) => [d.type, d]));

export function sectionDefinition(type: SectionType): SectionDefinition {
  return BY_TYPE.get(type) as SectionDefinition;
}

/** Global settings (design.md §4): brand, header, announcement, footer, contact, social, SEO. */
export const SETTINGS_GROUPS: readonly { title: string; fields: readonly Field[] }[] = [
  {
    title: 'الهوية',
    fields: [
      { kind: 'text', key: 'brand_name', label: 'اسم الموقع', max: 40, required: true },
      { kind: 'text', key: 'tagline', label: 'الشعار النصي', max: 80 },
      { kind: 'image', key: 'logo', label: 'شعار الموقع', hint: 'اتركه فارغًا لعرض شعار eCourier النصي.' },
    ],
  },
  {
    title: 'الشريط العلوي',
    fields: [
      { kind: 'link', key: 'header_primary', label: 'الزر الأساسي في القائمة' },
      { kind: 'link', key: 'header_secondary', label: 'الرابط الثانوي في القائمة' },
    ],
  },
  {
    title: 'شريط الإعلان',
    fields: [
      { kind: 'toggle', key: 'announcement_visible', label: 'إظهار شريط الإعلان أعلى الموقع' },
      { kind: 'text', key: 'announcement_text', label: 'نص الإعلان', max: 120 },
      { kind: 'link', key: 'announcement_link', label: 'رابط الإعلان' },
    ],
  },
  {
    title: 'التذييل',
    fields: [
      { kind: 'textarea', key: 'footer_about', label: 'نبذة في التذييل', max: 300, rows: 3 },
      {
        kind: 'list',
        key: 'footer_columns',
        label: 'أعمدة الروابط',
        itemLabel: 'عمود',
        titleKey: 'title',
        min: 0,
        max: 4,
        fields: [
          { kind: 'text', key: 'title', label: 'عنوان العمود', max: 30, required: true },
          {
            kind: 'list',
            key: 'links',
            label: 'الروابط',
            itemLabel: 'رابط',
            titleKey: 'link',
            min: 0,
            max: 8,
            fields: [{ kind: 'link', key: 'link', label: 'الرابط', required: true }],
          },
        ],
      },
      { kind: 'text', key: 'footer_copyright', label: 'سطر الحقوق', max: 80 },
    ],
  },
  {
    title: 'بيانات التواصل',
    fields: [
      { kind: 'text', key: 'contact_phone', label: 'الهاتف', max: 20, dir: 'ltr', pattern: 'phone' },
      { kind: 'text', key: 'contact_whatsapp', label: 'واتساب', max: 20, dir: 'ltr', pattern: 'phone' },
      { kind: 'text', key: 'contact_email', label: 'البريد', max: 80, dir: 'ltr', pattern: 'email' },
      { kind: 'text', key: 'contact_address', label: 'العنوان', max: 120 },
      { kind: 'text', key: 'contact_hours', label: 'مواعيد العمل', max: 80 },
    ],
  },
  {
    title: 'التواصل الاجتماعي',
    fields: [
      { kind: 'url', key: 'social_facebook', label: 'فيسبوك' },
      { kind: 'url', key: 'social_instagram', label: 'إنستجرام' },
      { kind: 'url', key: 'social_linkedin', label: 'لينكدإن' },
      { kind: 'url', key: 'social_x', label: 'X' },
      { kind: 'url', key: 'social_youtube', label: 'يوتيوب' },
      { kind: 'url', key: 'social_tiktok', label: 'تيك توك' },
    ],
  },
  {
    title: 'محركات البحث والمشاركة',
    fields: [
      { kind: 'text', key: 'seo_title', label: 'العنوان الافتراضي', max: 70 },
      { kind: 'textarea', key: 'seo_description', label: 'الوصف الافتراضي', max: 160, rows: 2 },
      { kind: 'image', key: 'seo_image', label: 'صورة المشاركة', hint: '1200×630 تظهر عند مشاركة رابط الموقع.' },
    ],
  },
];

export const SETTINGS_FIELDS: readonly Field[] = SETTINGS_GROUPS.flatMap((g) => g.fields);
