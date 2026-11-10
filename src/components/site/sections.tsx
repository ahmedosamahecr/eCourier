import { ArrowLeft, Check, ChevronDown, Clock, Mail, MapPin, MessageCircle, Phone, Quote } from 'lucide-react';
import type { SiteRenderContext } from '@/lib/site/render';
import { selectSitePatternOwner, type SitePatternName, type SitePatternOwner, type SitePatternSlot } from '@/lib/site/presentation';
import type { SitePage, SiteSection } from '@/lib/site/types';
import { bool, hasLink, imageOf, linkOf, listOf, str } from '@/lib/site/read';
import { linesOf, parseMarkup } from '@/lib/site/markup';
import { whatsappHref } from '@/lib/site/links';
import { cn } from '@/lib/utils';
import { Pattern } from '@/components/ui/Pattern';
import { Avatar, Reveal } from '@/components/ui/Primitives';
import { SectionIntro, SiteButton, SiteIcon, SiteImg, SiteLink } from './primitives';
import { LiveStat, ProductPreview } from './ProductPreview';
import { PricingPlans } from './PricingPlans';
import { ContactForm } from './ContactForm';

type Props = { section: SiteSection; ctx: SiteRenderContext; patternOwner?: SitePatternOwner | null };

function ownsPattern(
  owner: SitePatternOwner | null | undefined,
  sectionId: string,
  slot: SitePatternSlot,
  name: SitePatternName
): boolean {
  return owner?.sectionId === sectionId && owner.slot === slot && owner.name === name;
}

/** The visible sections of a page, in order. Each keeps its id as an anchor for the editor preview. */
export function SitePageView({ page, ctx }: { page: SitePage; ctx: SiteRenderContext }) {
  const patternOwner = selectSitePatternOwner(page);
  return (
    <>
      {page.sections
        .filter((section) => section.visible)
        .map((section) => (
          <div key={section.id} id={section.id} className="scroll-mt-20">
            <SiteSectionView section={section} ctx={ctx} patternOwner={patternOwner} />
          </div>
        ))}
    </>
  );
}

export function SiteSectionView({ section, ctx, patternOwner = null }: Props) {
  switch (section.type) {
    case 'hero':
      return <HeroSection section={section} ctx={ctx} patternOwner={patternOwner} />;
    case 'page_header':
      return <PageHeaderSection section={section} ctx={ctx} patternOwner={patternOwner} />;
    case 'logos':
      return <LogosSection section={section} ctx={ctx} />;
    case 'features':
      return <FeaturesSection section={section} ctx={ctx} />;
    case 'steps':
      return <StepsSection section={section} ctx={ctx} />;
    case 'showcase':
      return <ShowcaseSection section={section} ctx={ctx} patternOwner={patternOwner} />;
    case 'stats':
      return <StatsSection section={section} ctx={ctx} />;
    case 'pricing':
      return <PricingSection section={section} ctx={ctx} />;
    case 'testimonials':
      return <TestimonialsSection section={section} ctx={ctx} />;
    case 'faq':
      return <FaqSection section={section} ctx={ctx} />;
    case 'cta':
      return <CtaSection section={section} ctx={ctx} patternOwner={patternOwner} />;
    case 'contact':
      return <ContactSection section={section} ctx={ctx} />;
    case 'rich_text':
      return <RichTextSection section={section} ctx={ctx} />;
    case 'image_text':
      return <ImageTextSection section={section} ctx={ctx} patternOwner={patternOwner} />;
    default:
      return null;
  }
}

/** Shown where an image field is still empty. Its nested pattern is opt-in. */
function ImageFallback({ icon, pattern = false, className }: { icon: string; pattern?: boolean; className?: string }) {
  return (
    <div className={cn('relative aspect-[4/3] rounded-lg border bg-subtle overflow-hidden flex items-center justify-center', className)}>
      {pattern && <Pattern name="grid" fade="radial" className="text-navy/[0.08]" />}
      <div className="relative size-24 rounded-lg bg-card shadow-md flex items-center justify-center text-brand-strong">
        <SiteIcon name={icon} size={40} />
      </div>
    </div>
  );
}

function HeroSection({ section, ctx, patternOwner }: Props) {
  const d = section.data;
  const image = imageOf(d, 'image');
  const showImage = str(d, 'visual') === 'image' && Boolean(image.media_id);
  return (
    <section className="relative overflow-hidden bg-card border-b">
      {ownsPattern(patternOwner, section.id, 'section', 'route') && (
        <Pattern name="route" fade="radial" className="text-navy/[0.07]" />
      )}
      <div className="container relative pt-14 pb-20 lg:pt-24 lg:pb-28 grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-14 items-center">
        <Reveal y={12}>
          {str(d, 'eyebrow') && (
            <span className="inline-flex items-center h-8 rounded-full bg-brand-soft text-brand-strong px-3 text-caption mb-6">
              {str(d, 'eyebrow')}
            </span>
          )}
          <h1 className="text-h1 sm:text-display mb-6 text-balance">
            {str(d, 'title')}
            {str(d, 'highlight') && (
              <>
                <br />
                <span className="text-brand-strong">{str(d, 'highlight')}</span>
              </>
            )}
          </h1>
          {str(d, 'subtitle') && <p className="text-body text-muted-foreground max-w-lg mb-8">{str(d, 'subtitle')}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <SiteButton link={linkOf(d, 'primary')} ctx={ctx}>
              <ArrowLeft size={18} aria-hidden />
            </SiteButton>
            <SiteButton link={linkOf(d, 'secondary')} ctx={ctx} variant="outline" />
          </div>
          {bool(d, 'show_stats') && (
            <dl className="mt-12 grid grid-cols-3 gap-6 max-w-md">
              <LiveStat value={ctx.live.stats.vendors} label={str(d, 'stat_vendors_label')} />
              <LiveStat value={ctx.live.stats.applicants} label={str(d, 'stat_applicants_label')} />
              <LiveStat value={ctx.live.stats.activated} label={str(d, 'stat_activated_label')} />
            </dl>
          )}
        </Reveal>
        {showImage ? (
          <div className="relative">
            <div className="absolute -inset-6 rounded-lg bg-brand/10 blur-2xl" aria-hidden />
            <SiteImg image={image} sizes="(min-width: 1024px) 45vw, 100vw" className="relative w-full aspect-[4/3] rounded-lg border shadow-lg" />
          </div>
        ) : (
          <ProductPreview live={ctx.live} />
        )}
      </div>
    </section>
  );
}

function PageHeaderSection({ section, patternOwner }: Props) {
  const d = section.data;
  return (
    <section className="relative overflow-hidden bg-card border-b">
      {ownsPattern(patternOwner, section.id, 'section', 'route') && (
        <Pattern name="route" fade="radial" className="text-navy/[0.06]" />
      )}
      <Reveal y={12} className="container relative py-16 lg:py-20 text-center max-w-3xl">
        {str(d, 'eyebrow') && <p className="text-caption text-brand-strong mb-3">{str(d, 'eyebrow')}</p>}
        <h1 className="text-h1 lg:text-display text-balance">{str(d, 'title')}</h1>
        {str(d, 'subtitle') && <p className="mt-5 text-body text-muted-foreground">{str(d, 'subtitle')}</p>}
      </Reveal>
    </section>
  );
}

function LogosSection({ section, ctx }: Props) {
  const d = section.data;
  const items = listOf(d, 'items');
  if (items.length === 0) return null;
  return (
    <section className="container py-14 lg:py-16">
      {str(d, 'eyebrow') && <p className="text-center text-caption text-brand-strong mb-2">{str(d, 'eyebrow')}</p>}
      {str(d, 'title') && <p className="text-center text-small font-semibold text-muted-foreground mb-8">{str(d, 'title')}</p>}
      <ul className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
        {items.map((item, index) => {
          const logo = imageOf(item, 'logo');
          const name = str(item, 'name');
          const mark = logo.media_id ? (
            <SiteImg image={{ ...logo, alt: logo.alt || name }} fit="contain" className="h-10 w-auto max-w-[150px] grayscale opacity-80 transition duration-200 hover:grayscale-0 hover:opacity-100" />
          ) : (
            <span className="text-h3 font-bold text-muted-foreground">{name}</span>
          );
          const href = str(item, 'href');
          return (
            <li key={`${name}-${index}`} title={name}>
              {href ? (
                <SiteLink href={href} ctx={ctx} className="inline-flex rounded-sm">
                  {mark}
                </SiteLink>
              ) : (
                mark
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function FeaturesSection({ section, ctx }: Props) {
  const d = section.data;
  const columns = str(d, 'columns');
  return (
    <section className="container py-20 lg:py-24">
      <SectionIntro eyebrow={str(d, 'eyebrow')} title={str(d, 'title')} subtitle={str(d, 'subtitle')} />
      <div className={cn('grid grid-cols-1 sm:grid-cols-2 gap-4', columns === '4' ? 'lg:grid-cols-4' : columns === '2' ? '' : 'lg:grid-cols-3')}>
        {listOf(d, 'items').map((item, index) => {
          const link = linkOf(item, 'link');
          return (
            <Reveal key={index} delay={Math.min(index, 6) * 0.05} className="h-full">
              <div className="h-full rounded-md border bg-card p-6 shadow-sm flex flex-col">
                <div className="size-12 rounded-sm bg-brand-soft text-brand-strong flex items-center justify-center mb-4">
                  <SiteIcon name={str(item, 'icon')} />
                </div>
                <h3 className="text-h3 mb-2">{str(item, 'title')}</h3>
                {str(item, 'description') && <p className="text-small text-muted-foreground flex-1">{str(item, 'description')}</p>}
                {hasLink(link) && (
                  <SiteLink href={link.href} ctx={ctx} className="mt-4 inline-flex items-center gap-1 text-small font-semibold text-primary-strong hover:underline">
                    {link.label} <ArrowLeft size={14} aria-hidden />
                  </SiteLink>
                )}
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

function StepsSection({ section }: Props) {
  const d = section.data;
  const dark = str(d, 'style') !== 'light';
  const items = listOf(d, 'items');
  return (
    <section className={cn('relative overflow-hidden py-20 lg:py-24', dark ? 'bg-navy text-on-navy' : 'bg-subtle border-y')}>
      {dark && <div className="absolute -top-24 -end-24 size-72 rounded-full bg-brand/20 blur-3xl" aria-hidden />}
      <div className="container relative">
        <SectionIntro eyebrow={str(d, 'eyebrow')} title={str(d, 'title')} subtitle={str(d, 'subtitle')} tone={dark ? 'dark' : 'light'} />
        <ol className={cn('grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-6', items.length >= 4 ? 'lg:grid-cols-4' : items.length === 3 ? 'lg:grid-cols-3' : '')}>
          {items.map((item, index) => (
            <li key={index}>
              <Reveal delay={Math.min(index, 6) * 0.08} className="h-full">
                <div className={cn('rounded-md p-6 h-full', dark ? 'border border-on-navy/15 bg-on-navy/5' : 'border bg-card shadow-sm')}>
                  <p className={cn('text-h2 tabular-nums mb-3', dark ? 'text-brand' : 'text-brand-strong')}>
                    {String(index + 1).padStart(2, '0')}
                  </p>
                  <h3 className="text-h3 mb-2">{str(item, 'title')}</h3>
                  {str(item, 'description') && <p className={cn('text-small', dark ? 'text-on-navy-muted' : 'text-muted-foreground')}>{str(item, 'description')}</p>}
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ShowcaseSection({ section, ctx, patternOwner }: Props) {
  const d = section.data;
  return (
    <section className="container py-20 lg:py-24">
      <SectionIntro eyebrow={str(d, 'eyebrow')} title={str(d, 'title')} />
      <div className="space-y-16 lg:space-y-24">
        {listOf(d, 'items').map((item, index) => {
          const image = imageOf(item, 'image');
          const link = linkOf(item, 'link');
          const flip = index % 2 === 1;
          return (
            <div key={index} className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
              <Reveal className={cn(flip && 'lg:order-2')}>
                <div className="size-11 rounded-sm bg-brand-soft text-brand-strong flex items-center justify-center mb-4">
                  <SiteIcon name={str(item, 'icon')} />
                </div>
                <h3 className="text-h2">{str(item, 'title')}</h3>
                {str(item, 'description') && <p className="mt-4 text-body text-muted-foreground">{str(item, 'description')}</p>}
                {linesOf(str(item, 'bullets')).length > 0 && (
                  <ul className="mt-6 space-y-3">
                    {linesOf(str(item, 'bullets')).map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2 text-small">
                        <span className="mt-0.5 size-5 shrink-0 rounded-full bg-success-soft text-success-strong flex items-center justify-center">
                          <Check size={12} aria-hidden />
                        </span>
                        {bullet}
                      </li>
                    ))}
                  </ul>
                )}
                {hasLink(link) && <SiteButton link={link} ctx={ctx} variant="outline" size="md" className="mt-8" />}
              </Reveal>
              <Reveal delay={0.1} className={cn(flip && 'lg:order-1')}>
                {image.media_id ? (
                  <SiteImg image={image} sizes="(min-width: 1024px) 45vw, 100vw" className="w-full aspect-[4/3] rounded-lg border shadow-lg" />
                ) : (
                  <ImageFallback
                    icon={str(item, 'icon')}
                    pattern={ownsPattern(patternOwner, section.id, `image:${index}`, 'grid')}
                  />
                )}
              </Reveal>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function StatsSection({ section }: Props) {
  const d = section.data;
  const brand = str(d, 'style') === 'brand';
  return (
    <section className={cn('py-14 lg:py-16 border-y', brand ? 'bg-brand-soft' : 'bg-card')}>
      <div className="container">
        <SectionIntro eyebrow={str(d, 'eyebrow')} title={str(d, 'title')} className="mb-10" />
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-8 text-center">
          {listOf(d, 'items').map((item, index) => (
            <Reveal key={index} delay={Math.min(index, 6) * 0.06}>
              <dt className="sr-only">{str(item, 'label')}</dt>
              <dd className={cn('text-h1 lg:text-display tracking-tight', brand ? 'text-brand-strong' : 'text-foreground')}>{str(item, 'value')}</dd>
              <dd className="mt-2 text-small text-muted-foreground">{str(item, 'label')}</dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}

function PricingSection({ section, ctx }: Props) {
  const d = section.data;
  return (
    <section className="bg-subtle border-y py-20 lg:py-24">
      <div className="container">
        <SectionIntro eyebrow={str(d, 'eyebrow')} title={str(d, 'title')} subtitle={str(d, 'subtitle')} />
        <PricingPlans
          plans={ctx.plans}
          defaultInterval={str(d, 'default_interval') === 'annual' ? 'annual' : 'monthly'}
          highlight={str(d, 'highlight_plan')}
          showEntitlements={bool(d, 'show_entitlements')}
          button={linkOf(d, 'button')}
          ctx={ctx}
        />
        {str(d, 'note') && <p className="mt-8 text-center text-caption text-muted-foreground">{str(d, 'note')}</p>}
      </div>
    </section>
  );
}

function TestimonialsSection({ section }: Props) {
  const d = section.data;
  const items = listOf(d, 'items');
  return (
    <section className="container py-20 lg:py-24">
      <SectionIntro eyebrow={str(d, 'eyebrow')} title={str(d, 'title')} />
      <div className={cn('grid grid-cols-1 gap-5', items.length >= 3 ? 'lg:grid-cols-3 sm:grid-cols-2' : items.length === 2 ? 'sm:grid-cols-2 max-w-4xl mx-auto' : 'max-w-2xl mx-auto')}>
        {items.map((item, index) => {
          const photo = imageOf(item, 'photo');
          const name = str(item, 'name');
          const who = [str(item, 'role'), str(item, 'company')].filter(Boolean).join('، ');
          return (
            <Reveal key={index} delay={Math.min(index, 6) * 0.06} className="h-full">
              <figure className="h-full rounded-lg border bg-card p-6 shadow-sm flex flex-col">
                <Quote size={24} aria-hidden className="text-brand-strong" />
                <blockquote className="mt-4 text-body flex-1">{str(item, 'quote')}</blockquote>
                <figcaption className="mt-6 flex items-center gap-3">
                  {photo.media_id ? <SiteImg image={{ ...photo, alt: photo.alt || name }} className="size-11 rounded-full border" /> : <Avatar name={name} size="lg" className="size-11" />}
                  <div className="min-w-0">
                    <p className="text-small font-semibold">{name}</p>
                    {who && <p className="text-caption text-muted-foreground">{who}</p>}
                  </div>
                </figcaption>
              </figure>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

function FaqSection({ section }: Props) {
  const d = section.data;
  return (
    <section className="container py-20 lg:py-24 max-w-3xl">
      <SectionIntro eyebrow={str(d, 'eyebrow')} title={str(d, 'title')} />
      <div className="divide-y rounded-lg border bg-card shadow-sm">
        {listOf(d, 'items').map((item, index) => (
          <details key={index} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm text-body font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {str(item, 'question')}
              <ChevronDown size={18} aria-hidden className="shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <p className="mt-3 text-small text-muted-foreground whitespace-pre-line">{str(item, 'answer')}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function CtaSection({ section, ctx, patternOwner }: Props) {
  const d = section.data;
  const navy = str(d, 'style') !== 'brand';
  return (
    <section className="container py-16 lg:py-20">
      <Reveal>
        <div className={cn('relative overflow-hidden rounded-lg px-6 py-12 sm:px-12 sm:py-16 text-center', navy ? 'bg-navy text-on-navy' : 'bg-brand-soft')}>
          {ownsPattern(patternOwner, section.id, 'section', 'chevron') && (
            <Pattern name="chevron" fade="radial" className={navy ? 'text-on-navy/[0.06]' : 'text-brand/[0.12]'} />
          )}
          <div className="relative max-w-2xl mx-auto">
            <h2 className="text-h2 lg:text-h1 text-balance">{str(d, 'title')}</h2>
            {str(d, 'subtitle') && <p className={cn('mt-4 text-body', navy ? 'text-on-navy-muted' : 'text-muted-foreground')}>{str(d, 'subtitle')}</p>}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <SiteButton link={linkOf(d, 'primary')} ctx={ctx} />
              <SiteButton link={linkOf(d, 'secondary')} ctx={ctx} variant="outline" />
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function ContactSection({ section, ctx }: Props) {
  const d = section.data;
  const s = ctx.settings;
  const whatsapp = whatsappHref(str(s, 'contact_whatsapp'));
  const details = [
    { icon: Phone, label: 'الهاتف', value: str(s, 'contact_phone'), href: str(s, 'contact_phone') ? `tel:${str(s, 'contact_phone').replace(/\s/g, '')}` : '' },
    { icon: MessageCircle, label: 'واتساب', value: str(s, 'contact_whatsapp'), href: whatsapp ?? '' },
    { icon: Mail, label: 'البريد', value: str(s, 'contact_email'), href: str(s, 'contact_email') ? `mailto:${str(s, 'contact_email')}` : '' },
    { icon: MapPin, label: 'العنوان', value: str(s, 'contact_address'), href: '' },
    { icon: Clock, label: 'مواعيد العمل', value: str(s, 'contact_hours'), href: '' },
  ].filter((item) => item.value);
  const showForm = bool(d, 'show_form');
  const showDetails = bool(d, 'show_details') && details.length > 0;
  return (
    <section className="container py-16 lg:py-20">
      <div className={cn('grid grid-cols-1 gap-10 items-start', showForm && 'lg:grid-cols-5')}>
        <div className={cn(showForm && 'lg:col-span-2')}>
          <SectionIntro eyebrow={str(d, 'eyebrow')} title={str(d, 'title')} subtitle={str(d, 'subtitle')} align="start" className="mb-8" />
          {showDetails && (
            <ul className="space-y-4">
              {details.map(({ icon: Icon, label, value, href }) => (
                <li key={label} className="flex items-start gap-3">
                  <span className="size-10 shrink-0 rounded-sm bg-brand-soft text-brand-strong flex items-center justify-center">
                    <Icon size={18} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-caption text-muted-foreground">{label}</p>
                    {href ? (
                      <SiteLink href={href} ctx={ctx} className="text-body font-semibold hover:underline">
                        <bdi dir={label === 'العنوان' || label === 'مواعيد العمل' ? undefined : 'ltr'}>{value}</bdi>
                      </SiteLink>
                    ) : (
                      <p className="text-body font-semibold">{value}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {showForm && (
          <div className="lg:col-span-3">
            <ContactForm title={str(d, 'form_title')} buttonLabel={str(d, 'button_label')} successMessage={str(d, 'success_message')} page={ctx.pagePath} preview={ctx.preview} />
          </div>
        )}
      </div>
    </section>
  );
}

function RichTextSection({ section }: Props) {
  const d = section.data;
  return (
    <section className="container py-12 lg:py-16 max-w-3xl">
      {str(d, 'title') && <h2 className="text-h2 mb-6">{str(d, 'title')}</h2>}
      <div className="space-y-4 text-body leading-relaxed">
        {parseMarkup(str(d, 'body')).map((block, index) =>
          block.type === 'heading' ? (
            <h3 key={index} className="text-h3 pt-4">
              {block.text}
            </h3>
          ) : block.type === 'list' ? (
            <ul key={index} className="list-disc ps-6 space-y-2 marker:text-brand-strong">
              {block.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          ) : (
            <p key={index} className="text-muted-foreground">
              {block.text}
            </p>
          )
        )}
      </div>
    </section>
  );
}

function ImageTextSection({ section, ctx, patternOwner }: Props) {
  const d = section.data;
  const image = imageOf(d, 'image');
  const imageFirst = str(d, 'image_side') === 'start';
  return (
    <section className="container py-16 lg:py-20">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
        <Reveal className={cn(imageFirst && 'lg:order-2')}>
          {str(d, 'eyebrow') && <p className="text-caption text-brand-strong mb-2">{str(d, 'eyebrow')}</p>}
          <h2 className="text-h2 lg:text-h1 text-balance">{str(d, 'title')}</h2>
          {str(d, 'body')
            .split(/\n{2,}/)
            .filter(Boolean)
            .map((paragraph, index) => (
              <p key={index} className="mt-4 text-body text-muted-foreground whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          {hasLink(linkOf(d, 'button')) && <SiteButton link={linkOf(d, 'button')} ctx={ctx} size="md" className="mt-8" />}
        </Reveal>
        <Reveal delay={0.1} className={cn(imageFirst && 'lg:order-1')}>
          {image.media_id ? (
            <SiteImg image={image} sizes="(min-width: 1024px) 45vw, 100vw" className="w-full aspect-[4/3] rounded-lg border shadow-lg" />
          ) : (
            <ImageFallback icon="globe" pattern={ownsPattern(patternOwner, section.id, 'image', 'grid')} />
          )}
        </Reveal>
      </div>
    </section>
  );
}
