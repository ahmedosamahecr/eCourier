/**
 * The website's first content (every page filled) and the sample data a new section starts with.
 * Seeded content is Arabic (UI). Builders fill every schema default, so the seed is already in the
 * validator's normalized form; a unit test checks that each section passes its own schema. Pure.
 */
import type { FieldRecord, SectionType, SiteContent, SiteLink, SitePage, SiteSection } from './types.ts';
import { SETTINGS_FIELDS, sectionDefinition, type Field } from './schema.ts';
import { defaultsOf } from './validate.ts';

const link = (label = '', href = ''): SiteLink => ({ label, href });

/** Schema defaults overlaid with `partial`, recursively for lists. */
function fillFields(fields: readonly Field[], partial: FieldRecord): FieldRecord {
  const data = { ...defaultsOf(fields), ...partial };
  for (const field of fields) {
    if (field.kind === 'list' && Array.isArray(partial[field.key])) {
      data[field.key] = (partial[field.key] as FieldRecord[]).map((item) => fillFields(field.fields, item));
    }
  }
  return data;
}

const fill = (type: SectionType, partial: FieldRecord) => fillFields(sectionDefinition(type).fields, partial);
const section = (id: string, type: SectionType, partial: FieldRecord, visible = true): SiteSection => ({ id, type, visible, data: fill(type, partial) });

function page(input: Omit<SitePage, 'nav_label' | 'visible' | 'seo_title' | 'seo_description'> & Partial<Pick<SitePage, 'nav_label' | 'visible' | 'seo_title' | 'seo_description'>>): SitePage {
  return { nav_label: '', visible: true, seo_title: '', seo_description: '', ...input };
}

// ---------------- Shared blocks ----------------
const CLIENTS = [{ name: 'شركة التوصيل السريع' }, { name: 'توصيل النخبة' }, { name: 'مندوبين مصر' }, { name: 'سريع لاين' }];

const TESTIMONIALS = [
  {
    quote: 'كنا بنتابع المتقدمين على واتساب وإكسيل، ودلوقتي الفريق كله شايف كل متقدم في مرحلته. وقت التفعيل قلّ للنص تقريبًا.',
    name: 'أحمد الجوهري',
    role: 'مدير التشغيل',
    company: 'شركة التوصيل السريع',
  },
  {
    quote: 'حاسبة الدخل فرقت جدًا: المتقدم بيعرف هيكسب كام قبل ما يقدّم، فالطلبات بقت أجدّ والانسحاب قلّ.',
    name: 'منى عبد الحميد',
    role: 'مسؤولة التوظيف',
    company: 'توصيل النخبة',
  },
  {
    quote: 'المرتبات الأسبوعية كانت بتاخد يوم كامل. دلوقتي بندخل التقفيلات وننشرها ونطلّع كشف الدفع في ساعة.',
    name: 'كريم سامي',
    role: 'مدير الحسابات',
    company: 'مندوبين مصر',
  },
];

const CORE_FEATURES = [
  { icon: 'kanban', title: 'لوحة متقدمين بالسحب والإفلات', description: 'كل متقدم في عموده: جديد، فرز، مستندات، تدريب، تفعيل. فلاتر وبحث وملف كامل لكل متقدم.' },
  { icon: 'id-card', title: 'قراءة الرقم القومي تلقائيًا', description: 'النموذج يستخرج تاريخ الميلاد والنوع والمحافظة من الرقم القومي، ويرفض البيانات غير المنطقية قبل وصولها لفريقك.' },
  { icon: 'calculator', title: 'حاسبة دخل تقنع المندوب', description: 'المتقدم يرى دخله المتوقع حسب الشيفتات والطلبات قبل أن يقدّم، فتصلك طلبات أكثر جدية.' },
  { icon: 'file-check', title: 'مستندات بلا ورق', description: 'صور البطاقة والفيش والرخصة تُرفع من الموبايل، ولا يراها إلا المسؤول بروابط مؤقتة.' },
  { icon: 'wallet', title: 'مرتبات أسبوعية بنقرة', description: 'أدخل تقفيلة الأسبوع، راجع الحوافز والخصومات، انشرها للمناديب، وصدّر كشف الدفع.' },
  { icon: 'smartphone', title: 'بورتال للمندوب على موبايله', description: 'المندوب المفعّل يتابع تقفيلاته وخدماته وطريقة قبضه من تطبيق ويب يُثبَّت على الشاشة.' },
];

const MORE_FEATURES = [
  { icon: 'shield', title: 'صلاحيات لكل دور', description: 'التوظيف والتفعيلات والحسابات، كل عضو يرى ما يخصه فقط، وصاحب الشركة يدير الفريق.' },
  { icon: 'bell', title: 'متابعة المتقدم لطلبه', description: 'كود متابعة لكل متقدم يعرف به مرحلته ومشرفه، ويرفع المستندات الناقصة بنفسه.' },
  { icon: 'map-pin', title: 'مناطق الخدمة', description: 'حدد مناطق عملك ليختار المتقدم الأقرب له، وتوزّع الطلبات على المشرفين بسهولة.' },
  { icon: 'layers', title: 'مشاريع وفروع', description: 'شروط دفع مختلفة لكل مشروع أو عميل، وفروع لكل مشروع، في حساب واحد.' },
  { icon: 'receipt', title: 'خدمات اختيارية', description: 'خدمات يشترك فيها المندوب مثل التأمين أو الخط، وتُخصم من مرتبه تلقائيًا.' },
  { icon: 'chart', title: 'مؤشرات حية', description: 'عدد المتقدمين في كل مرحلة، ومعدل التفعيل، ومتوسط وقت التوظيف، في لوحة واحدة.' },
];

const BASE_FAQ = [
  { question: 'هل أحتاج لتثبيت أي برنامج؟', answer: 'لا. eCourier يعمل من المتصفح على الكمبيوتر والموبايل، وبورتال المندوب يُثبَّت على شاشة الموبايل كتطبيق.' },
  { question: 'كم يستغرق تجهيز حساب شركتي؟', answer: 'نجهّز حسابك وصفحة التقديم باسم شركتك في نفس اليوم، وتبدأ نشر الرابط فورًا.' },
  { question: 'هل بيانات المتقدمين آمنة؟', answer: 'الرقم القومي وصور الهوية لا يراها إلا من يملك الصلاحية، والملفات تُعرض بروابط مؤقتة موقّعة، وكل إجراء حساس مسجّل.' },
  { question: 'هل يمكن تجربة المنصة قبل الدفع؟', answer: 'نعم، كل الباقات تبدأ بتجربة مجانية بكامل المزايا، ولا نطلب بيانات دفع للتجربة.' },
  { question: 'كيف أدفع الاشتراك؟', answer: 'شهريًا أو سنويًا عبر فودافون كاش أو إنستاباي أو تحويل بنكي، ونسجّل لك كل دفعة في حسابك.' },
];

const BILLING_FAQ = [
  { question: 'هل يوجد عقد طويل؟', answer: 'لا. الاشتراك شهري أو سنوي، ويمكنك الإيقاف قبل التجديد في أي وقت.' },
  { question: 'ماذا يحدث بعد انتهاء التجربة؟', answer: 'نتواصل معك قبل انتهائها، ولا يتحول حسابك لاشتراك مدفوع إلا بعد موافقتك وتسجيل الدفعة.' },
  { question: 'هل أستطيع تغيير الباقة لاحقًا؟', answer: 'نعم، يمكنك الترقية أو تغيير الباقة في أي وقت، ويُحسب السعر الجديد من بداية الفترة التالية.' },
  { question: 'هل توجد رسوم إعداد؟', answer: 'لا توجد رسوم إعداد. نجهّز صفحة التقديم والحساب مجانًا مع كل باقة.' },
];

const MORE_FAQ = [
  { question: 'هل يمكن استخدام شعار شركتي ولونها؟', answer: 'نعم. صفحة التقديم وبوابة المتابعة وبورتال المندوب تظهر بشعار شركتك ولونها.' },
  { question: 'هل يدعم النظام أكثر من مشروع أو عميل؟', answer: 'نعم. أنشئ مشروعًا لكل عميل بشروط دفع مختلفة وفروع، وتابع مرتبات كل مشروع وحده.' },
  { question: 'كم عضوًا من فريقي يمكنه استخدام المنصة؟', answer: 'يعتمد على الباقة. كل عضو له حساب ودور يحدد ما يراه، ويمكنك إضافة أعضاء أو تعطيلهم في أي وقت.' },
  { question: 'هل يرى المندوب مرتبه قبل القبض؟', answer: 'نعم. بعد نشر التقفيلة يراها المندوب على موبايله بتفاصيل الحوافز والخصومات وطريقة القبض.' },
  { question: 'هل يمكن تصدير البيانات؟', answer: 'نعم. كشف دفع كل أسبوع يُصدَّر CSV، وبيانات المتقدمين متاحة لك في أي وقت.' },
];

const HOME_CTA = {
  title: 'جاهز توظّف أسرع؟',
  subtitle: 'احجز عرضًا مدته 20 دقيقة، ونجهّز لك صفحة تقديم باسم شركتك تجرّبها بنفسك.',
  primary: link('اطلب عرضًا', '/contact'),
  secondary: link('شاهد الأسعار', '/pricing'),
  style: 'navy',
};

const TERMS = `آخر تحديث: يناير 2026

## التعريفات
«المنصة» هي خدمة eCourier وكل واجهاتها. «الشركة» هي شركة التوصيل المشتركة في المنصة. «المستخدم» هو أي عضو في فريق الشركة. «المتقدم» هو من يقدّم طلب عمل عبر صفحة الشركة.

## الاشتراك والتجربة
- تبدأ كل باقة بفترة تجربة مجانية بالمدة المعلنة.
- بعد التجربة يستمر الاشتراك بالباقة والسعر المتفق عليهما عند تسجيل الدفعة.
- يتجدد الاشتراك شهريًا أو سنويًا حسب الفترة المختارة، ويمكن الإيقاف قبل التجديد.

## الدفع
تُدفع الاشتراكات مقدمًا بالجنيه المصري بإحدى طرق الدفع المتاحة. في حال تأخر الدفع قد يُعلَّق الحساب حتى السداد، وتبقى بياناتك محفوظة.

## مسؤوليات الشركة
- صحة البيانات التي يدخلها فريقها، والتزامه بالقوانين المصرية في التوظيف والتعاقد.
- الحفاظ على سرية كلمات المرور، وتعطيل حسابات الأعضاء الذين تركوا العمل.
- عدم استخدام المنصة لجمع بيانات لا تحتاجها عملية التوظيف.

## البيانات
بيانات الشركة والمتقدمين ملك للشركة. نعالجها لتقديم الخدمة فقط وفق سياسة الخصوصية، ولا نبيعها أو نشاركها لأغراض تسويقية.

## إيقاف الحساب
يحق لنا إيقاف الحساب عند مخالفة هذه الشروط أو إساءة استخدام المنصة، بعد إخطار الشركة متى أمكن.

## التعديلات
قد نحدّث هذه الشروط، ونُخطر الشركات بأي تغيير جوهري قبل سريانه.

## التواصل
لأي استفسار عن هذه الشروط تواصل معنا من صفحة «تواصل معنا».`;

const PRIVACY = `آخر تحديث: يناير 2026

## البيانات التي نجمعها
- بيانات الشركة وفريقها: الاسم والبريد والموبايل والدور.
- بيانات المتقدمين التي يدخلونها في نموذج التقديم: الاسم والرقم القومي والموبايل والمنطقة ونوع المركبة.
- صور المستندات: البطاقة والفيش الجنائي والرخصة، عند رفعها.
- بيانات المرتبات: التقفيلات الأسبوعية وطريقة القبض.

## لماذا نجمعها
لتشغيل التوظيف والتفعيل والمرتبات لحساب الشركة فقط. نستخرج تاريخ الميلاد والنوع والمحافظة من الرقم القومي للتحقق من صحة الطلب.

## من يرى البيانات
- فريق الشركة حسب صلاحية كل عضو؛ الرقم القومي وصور الهوية لمن يملك صلاحية المستندات فقط.
- تُعرض الملفات بروابط مؤقتة موقّعة، ولا توجد روابط عامة لها.
- فريق الدعم في eCourier لا يطّلع على صور الهوية، وأي جلسة دعم مسجّلة.

## الاحتفاظ والحذف
نحتفظ بالبيانات طوال مدة اشتراك الشركة، ويمكن للشركة طلب حذف بيانات متقدم أو كل بياناتها عند إنهاء الاشتراك.

## الأمان
كلمات المرور مخزنة مشفّرة، والجلسات موقّعة ومحدودة المدة، وكل إجراء حساس في الإدارة مسجّل مع سببه.

## حقوقك
للمتقدم أن يطلب من الشركة تصحيح بياناته أو حذفها. وللشركة أن تتواصل معنا لأي طلب يخص بياناتها.`;

const ABOUT_VALUES = `## مهمتنا
نساعد شركات التوصيل في مصر على توظيف المناديب وتشغيلهم ومحاسبتهم بشفافية، من غير ورق ولا جداول مبعثرة.

## ما نؤمن به
- المندوب يستحق أن يعرف دخله وحالة طلبه بوضوح.
- فريق التشغيل يستحق أدوات تحترم وقته.
- البيانات الشخصية أمانة، لا يراها إلا من يحتاجها.

## كيف نعمل
نبني مع شركات توصيل حقيقية، ونطلق التحسينات كل أسبوع، ونسمع لكل ملاحظة من فرق التشغيل والمناديب.`;

// ---------------- Pages ----------------
function homePage(): SitePage {
  return page({
    id: 'pg-home',
    slug: '',
    kind: 'home',
    title: 'الرئيسية',
    show_in_nav: false,
    seo_title: 'eCourier | منصة توظيف وتشغيل مناديب التوصيل',
    seo_description: 'وظّف مناديبك أسرع وتابعهم من أول طلب حتى أول قبض: صفحة تقديم باسم شركتك، لوحة متقدمين، تفعيل، ومرتبات أسبوعية.',
    sections: [
      section('sec-home-hero', 'hero', {
        eyebrow: 'منصة توظيف وتشغيل لشركات التوصيل',
        title: 'وظّف مناديبك أسرع،',
        highlight: 'من أول طلب حتى أول قبض.',
        subtitle: 'صفحة تقديم باسم شركتك، حاسبة دخل تقنع المندوب، لوحة تتابع فيها كل متقدم في مرحلته، ومرتبات أسبوعية بلا إكسيل ولا واتساب مبعثر.',
        primary: link('اطلب عرضًا مجانيًا', '/contact'),
        secondary: link('شاهد صفحة تقديم تجريبية', '/v/fast-delivery'),
        visual: 'product',
        show_stats: true,
        stat_vendors_label: 'شركة على المنصة',
        stat_applicants_label: 'متقدم في البايبلاين',
        stat_activated_label: 'مندوب مفعّل',
      }),
      section('sec-home-logos', 'logos', { title: 'شركات توصيل تدير توظيفها على eCourier', items: CLIENTS }),
      section('sec-home-features', 'features', {
        eyebrow: 'لماذا eCourier',
        title: 'كل ما تحتاجه لتوظيف المناديب وتشغيلهم في مكان واحد',
        subtitle: 'من أول إعلان حتى أول تقفيلة أسبوعية، فريقك يعمل على نظام واحد بدل الجداول والمكالمات.',
        columns: '3',
        items: CORE_FEATURES,
      }),
      section('sec-home-steps', 'steps', {
        eyebrow: 'كيف يعمل',
        title: 'من الطلب إلى أول شيفت في 4 خطوات',
        style: 'dark',
        items: [
          { title: 'المندوب يقدّم', description: 'من صفحة شركتك في أقل من 3 دقائق، ويحصل على كود يتابع به طلبه.' },
          { title: 'الفريق يراجع', description: 'الطلب يظهر فورًا في عمود «جديد» ويُعيَّن له مشرف.' },
          { title: 'المستندات والتدريب', description: 'المشرف يستلم المستندات ويحدد موعد التدريب والمقابلة.' },
          { title: 'التفعيل والقبض', description: 'المندوب يتحول إلى «مفعّل»، يبدأ أول شيفت، ويرى تقفيلته الأسبوعية على موبايله.' },
        ],
      }),
      section('sec-home-showcase', 'showcase', {
        eyebrow: 'جولة في المنتج',
        title: 'منتج واحد لكل فريقك',
        items: [
          {
            icon: 'users',
            title: 'صفحة تقديم باسم شركتك',
            description: 'رابط واحد تنشره في الإعلانات والجروبات: شعارك ولونك، حاسبة الدخل، ونموذج من 4 خطوات يقرأ الرقم القومي.',
            bullets: 'شعار الشركة ولونها\nحاسبة دخل حسب الشيفت والطلبات\nرفع صور البطاقة من الموبايل\nكود متابعة لكل متقدم',
            link: link('جرّب صفحة تقديم', '/v/fast-delivery'),
          },
          {
            icon: 'kanban',
            title: 'لوحة الفريق والصلاحيات',
            description: 'كل عضو يرى ما يخصه: التوظيف أو التفعيلات أو الحسابات، وصاحب الشركة يدير الفريق والصلاحيات.',
            bullets: 'أدوار وصلاحيات جاهزة\nتعيين مشرف لكل متقدم\nملاحظات على كل طلب\nإخفاء الرقم القومي عمّن لا يحتاجه',
          },
          {
            icon: 'wallet',
            title: 'المرتبات والخدمات',
            description: 'شروط دفع لكل مشروع، تقفيلات أسبوعية، خدمات اختيارية تُخصم من المرتب، وكشف دفع جاهز.',
            bullets: 'حساب دقيق بلا كسور\nحوافز وخصومات واضحة\nنشر التقفيلة للمندوب\nكشف دفع CSV',
          },
        ],
      }),
      section('sec-home-stats', 'stats', {
        title: 'أرقام من المنتج',
        style: 'brand',
        items: [
          { value: '3 دقائق', label: 'متوسط وقت التقديم من الموبايل' },
          { value: '14 رقمًا', label: 'يُقرأ منها الميلاد والنوع والمحافظة' },
          { value: '6 مراحل', label: 'من الطلب حتى التفعيل في لوحة واحدة' },
          { value: 'صفر إكسيل', label: 'لمتابعة المتقدمين أو حساب المرتبات' },
        ],
      }),
      section('sec-home-testimonials', 'testimonials', { eyebrow: 'عملاؤنا', title: 'شركات التوصيل تقول', items: TESTIMONIALS }),
      section('sec-home-pricing', 'pricing', {
        eyebrow: 'الأسعار',
        title: 'باقات تناسب حجم أسطولك',
        subtitle: 'ابدأ بتجربة مجانية، وادفع شهريًا أو سنويًا بخصم.',
        default_interval: 'monthly',
        highlight_plan: 'growth',
        button: link('ابدأ تجربتك المجانية', '/contact'),
        note: 'الأسعار بالجنيه المصري. يمكنك الترقية أو تغيير الباقة في أي وقت.',
      }),
      section('sec-home-faq', 'faq', { eyebrow: 'أسئلة شائعة', title: 'قبل ما تبدأ', items: BASE_FAQ }),
      section('sec-home-cta', 'cta', HOME_CTA),
    ],
  });
}

function builtinPages(): SitePage[] {
  return [
    page({
      id: 'pg-features',
      slug: 'features',
      kind: 'builtin',
      title: 'المميزات',
      show_in_nav: true,
      seo_title: 'المميزات | eCourier',
      seo_description: 'لوحة متقدمين، قراءة الرقم القومي، حاسبة دخل، مستندات، صلاحيات، ومرتبات أسبوعية لشركات التوصيل.',
      sections: [
        section('sec-features-header', 'page_header', {
          eyebrow: 'المميزات',
          title: 'كل أدوات توظيف وتشغيل المناديب',
          subtitle: 'من صفحة التقديم حتى كشف المرتبات، صُممت كل أداة لطريقة عمل شركات التوصيل في مصر.',
        }),
        section('sec-features-grid', 'features', { title: 'التوظيف والتفعيل', columns: '3', items: CORE_FEATURES }),
        section('sec-features-more', 'features', { title: 'التشغيل والإدارة', columns: '3', items: MORE_FEATURES }),
        section('sec-features-showcase', 'showcase', {
          eyebrow: 'للمندوب أيضًا',
          title: 'تجربة واضحة للمتقدم والمندوب',
          items: [
            {
              icon: 'bell',
              title: 'بوابة متابعة للمتقدم',
              description: 'بالكود الذي يصله بعد التقديم، يعرف المتقدم مرحلته ومشرفه، ويرفع المستندات الناقصة بنفسه.',
              bullets: 'مرحلة الطلب لحظة بلحظة\nاسم المشرف المسؤول\nرفع المستندات الناقصة',
              link: link('جرّب بوابة المتابعة', '/v/fast-delivery/track'),
            },
            {
              icon: 'smartphone',
              title: 'بورتال المندوب',
              description: 'المندوب المفعّل يرى تقفيلاته الأسبوعية وخدماته وطريقة قبضه من تطبيق ويب على موبايله.',
              bullets: 'التقفيلة بالتفصيل\nالاشتراك في الخدمات\nتحديث طريقة القبض',
              link: link('جرّب البورتال', '/v/fast-delivery/portal/login'),
            },
          ],
        }),
        section('sec-features-cta', 'cta', HOME_CTA),
      ],
    }),
    page({
      id: 'pg-pricing',
      slug: 'pricing',
      kind: 'builtin',
      title: 'الأسعار',
      show_in_nav: true,
      seo_title: 'الأسعار | eCourier',
      seo_description: 'باقات شهرية وسنوية لشركات التوصيل، تبدأ كلها بتجربة مجانية.',
      sections: [
        section('sec-pricing-header', 'page_header', {
          eyebrow: 'الأسعار',
          title: 'أسعار واضحة بلا مفاجآت',
          subtitle: 'كل الباقات تبدأ بتجربة مجانية بكامل المزايا. ادفع شهريًا، أو سنويًا ووفّر.',
        }),
        section('sec-pricing-plans', 'pricing', {
          title: 'اختر الباقة المناسبة',
          default_interval: 'monthly',
          highlight_plan: 'growth',
          show_entitlements: true,
          button: link('ابدأ تجربتك المجانية', '/contact'),
          note: 'الأسعار بالجنيه المصري وتشمل الإعداد والدعم.',
        }),
        section('sec-pricing-faq', 'faq', { title: 'أسئلة عن الاشتراك', items: BILLING_FAQ }),
        section('sec-pricing-cta', 'cta', { ...HOME_CTA, title: 'محتار تختار أي باقة؟', subtitle: 'كلّمنا ونساعدك تختار حسب عدد مناديبك ومشاريعك.', secondary: link() }),
      ],
    }),
    page({
      id: 'pg-customers',
      slug: 'customers',
      kind: 'builtin',
      title: 'عملاؤنا',
      show_in_nav: true,
      seo_title: 'عملاؤنا | eCourier',
      seo_description: 'شركات توصيل تدير توظيف مناديبها وتشغيلهم على eCourier.',
      sections: [
        section('sec-customers-header', 'page_header', {
          eyebrow: 'عملاؤنا',
          title: 'شركات توصيل تثق في eCourier',
          subtitle: 'من شركات ناشئة بعشرات المناديب إلى أساطيل كبيرة بمشاريع متعددة.',
        }),
        section('sec-customers-logos', 'logos', { items: CLIENTS }),
        section('sec-customers-testimonials', 'testimonials', { title: 'بكلماتهم', items: TESTIMONIALS }),
        section('sec-customers-cta', 'cta', { ...HOME_CTA, title: 'انضم إليهم', style: 'brand' }),
      ],
    }),
    page({
      id: 'pg-about',
      slug: 'about',
      kind: 'builtin',
      title: 'من نحن',
      show_in_nav: true,
      seo_title: 'من نحن | eCourier',
      seo_description: 'eCourier فريق مصري يبني أدوات التوظيف والتشغيل لشركات التوصيل.',
      sections: [
        section('sec-about-header', 'page_header', {
          eyebrow: 'من نحن',
          title: 'نبني أدوات التشغيل لشركات التوصيل المصرية',
          subtitle: 'فريق صغير يعمل يوميًا مع فرق التشغيل والمناديب ليصبح التوظيف أسرع وأوضح.',
        }),
        section('sec-about-story', 'image_text', {
          eyebrow: 'قصتنا',
          title: 'بدأنا من مشكلة حقيقية',
          body: 'رأينا فرق تشغيل تتابع مئات المتقدمين على جروبات واتساب وجداول إكسيل، ومناديب لا يعرفون حالة طلباتهم أو تفاصيل مرتباتهم.\n\nفبنينا eCourier: مكانًا واحدًا يبدأ فيه الطلب من صفحة الشركة، ويمر بالمراجعة والمستندات والتدريب، وينتهي بمندوب مفعّل يعرف دخله كل أسبوع.',
          image_side: 'end',
        }),
        section('sec-about-values', 'rich_text', { body: ABOUT_VALUES }),
        section('sec-about-cta', 'cta', HOME_CTA),
      ],
    }),
    page({
      id: 'pg-faq',
      slug: 'faq',
      kind: 'builtin',
      title: 'الأسئلة الشائعة',
      show_in_nav: true,
      seo_title: 'الأسئلة الشائعة | eCourier',
      seo_description: 'إجابات عن تجهيز الحساب، الأمان، التجربة المجانية، الدفع، والمرتبات.',
      sections: [
        section('sec-faq-header', 'page_header', { eyebrow: 'الأسئلة الشائعة', title: 'كل ما تسأل عنه قبل البدء', subtitle: 'لم تجد إجابتك؟ تواصل معنا ونرد عليك خلال يوم عمل.' }),
        section('sec-faq-list', 'faq', { title: 'الأسئلة', items: [...BASE_FAQ, ...MORE_FAQ, ...BILLING_FAQ] }),
        section('sec-faq-cta', 'cta', { ...HOME_CTA, title: 'عندك سؤال آخر؟', subtitle: 'فريقنا يرد عليك خلال يوم عمل.', primary: link('تواصل معنا', '/contact'), secondary: link() }),
      ],
    }),
    page({
      id: 'pg-contact',
      slug: 'contact',
      kind: 'builtin',
      title: 'تواصل معنا',
      show_in_nav: false,
      seo_title: 'اطلب عرضًا | eCourier',
      seo_description: 'احجز عرضًا مجانيًا ونجهّز لك صفحة تقديم باسم شركتك.',
      sections: [
        section('sec-contact-header', 'page_header', {
          eyebrow: 'تواصل معنا',
          title: 'احجز عرضًا لشركتك',
          subtitle: 'اترك بياناتك وسنتواصل معك خلال يوم عمل لنعرض لك المنصة ونجهّز صفحة التقديم باسم شركتك.',
        }),
        section('sec-contact-form', 'contact', {
          title: 'نحب نسمع منك',
          subtitle: 'اكتب لنا عن شركتك وعدد مناديبك، أو تواصل مباشرة بالهاتف أو واتساب.',
          show_form: true,
          form_title: 'اطلب عرضًا مجانيًا',
          button_label: 'أرسل الطلب',
          success_message: 'وصلنا طلبك، شكرًا لك. سنتواصل معك خلال يوم عمل.',
          show_details: true,
        }),
      ],
    }),
    page({
      id: 'pg-terms',
      slug: 'terms',
      kind: 'builtin',
      title: 'الشروط والأحكام',
      show_in_nav: false,
      seo_title: 'الشروط والأحكام | eCourier',
      sections: [section('sec-terms-header', 'page_header', { title: 'الشروط والأحكام' }), section('sec-terms-body', 'rich_text', { body: TERMS })],
    }),
    page({
      id: 'pg-privacy',
      slug: 'privacy',
      kind: 'builtin',
      title: 'سياسة الخصوصية',
      show_in_nav: false,
      seo_title: 'سياسة الخصوصية | eCourier',
      sections: [section('sec-privacy-header', 'page_header', { title: 'سياسة الخصوصية' }), section('sec-privacy-body', 'rich_text', { body: PRIVACY })],
    }),
  ];
}

export function defaultSettings(): FieldRecord {
  return fillFields(SETTINGS_FIELDS, {
    brand_name: 'eCourier',
    tagline: 'منصة توظيف وتشغيل مناديب التوصيل',
    header_primary: link('اطلب عرضًا', '/contact'),
    header_secondary: link('دخول الشركات', '/dashboard/login'),
    announcement_visible: true,
    announcement_text: 'جديد: المرتبات الأسبوعية وكشف الدفع في دقائق',
    announcement_link: link('اعرف أكثر', '/features'),
    footer_about: 'eCourier منصة مصرية تساعد شركات التوصيل على توظيف المناديب وتفعيلهم ومحاسبتهم أسبوعيًا من مكان واحد.',
    footer_columns: [
      { title: 'المنتج', links: [{ link: link('المميزات', '/features') }, { link: link('الأسعار', '/pricing') }, { link: link('عملاؤنا', '/customers') }, { link: link('الأسئلة الشائعة', '/faq') }] },
      { title: 'الشركة', links: [{ link: link('من نحن', '/about') }, { link: link('تواصل معنا', '/contact') }, { link: link('دخول الشركات', '/dashboard/login') }] },
      { title: 'قانوني', links: [{ link: link('الشروط والأحكام', '/terms') }, { link: link('سياسة الخصوصية', '/privacy') }] },
    ],
    footer_copyright: 'جميع الحقوق محفوظة.',
    contact_phone: '01000000000',
    contact_whatsapp: '01000000000',
    contact_email: 'sales@ecourier.example',
    contact_address: 'القاهرة، مصر',
    contact_hours: 'الأحد إلى الخميس، من 9 صباحًا حتى 6 مساءً',
    seo_title: 'eCourier | منصة توظيف وتشغيل مناديب التوصيل',
    seo_description: 'صفحة تقديم باسم شركتك، لوحة متقدمين، تفعيل، ومرتبات أسبوعية لشركات التوصيل في مصر.',
  });
}

export function defaultSiteContent(): SiteContent {
  return { settings: defaultSettings(), pages: [homePage(), ...builtinPages()] };
}

// ---------------- Samples for new sections ----------------
const SAMPLES: Record<SectionType, FieldRecord> = {
  hero: {
    eyebrow: 'عنوان صغير',
    title: 'عنوان رئيسي واضح',
    highlight: 'وسطر مميز باللون',
    subtitle: 'جملة أو جملتان تشرحان القيمة للزائر.',
    primary: link('اطلب عرضًا', '/contact'),
    visual: 'product',
  },
  page_header: { eyebrow: 'عنوان صغير', title: 'عنوان الصفحة', subtitle: 'جملة تعريفية قصيرة.' },
  logos: { title: 'عملاؤنا', items: CLIENTS },
  features: { title: 'عنوان المميزات', columns: '3', items: CORE_FEATURES.slice(0, 3) },
  steps: { title: 'كيف يعمل', style: 'light', items: [{ title: 'الخطوة الأولى', description: 'وصف قصير.' }, { title: 'الخطوة الثانية', description: 'وصف قصير.' }, { title: 'الخطوة الثالثة', description: 'وصف قصير.' }] },
  showcase: { title: 'عنوان العرض', items: [{ icon: 'kanban', title: 'عنوان الصف', description: 'شرح قصير.', bullets: 'نقطة أولى\nنقطة ثانية' }] },
  stats: { style: 'light', items: [{ value: '3 دقائق', label: 'عنوان الرقم' }, { value: '24/7', label: 'عنوان الرقم' }, { value: '100%', label: 'عنوان الرقم' }] },
  pricing: { title: 'الأسعار', default_interval: 'monthly', highlight_plan: 'growth', button: link('ابدأ تجربتك المجانية', '/contact') },
  testimonials: { title: 'آراء العملاء', items: TESTIMONIALS.slice(0, 1) },
  faq: { title: 'الأسئلة الشائعة', items: BASE_FAQ.slice(0, 2) },
  cta: HOME_CTA,
  contact: { title: 'تواصل معنا', show_form: true, form_title: 'اطلب عرضًا مجانيًا', button_label: 'أرسل الطلب', success_message: 'وصلنا طلبك. سنتواصل معك قريبًا.', show_details: true },
  rich_text: { title: 'عنوان', body: '## عنوان فرعي\nفقرة نصية.\n\n- نقطة أولى\n- نقطة ثانية' },
  image_text: { title: 'عنوان', body: 'نص يشرح الصورة.', image_side: 'end' },
};

export function sectionSample(type: SectionType): FieldRecord {
  return fill(type, structuredClone(SAMPLES[type]));
}
