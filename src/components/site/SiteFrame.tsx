import type { ReactNode } from 'react';
import { Facebook, Instagram, Linkedin, Music2, Twitter, Youtube, type LucideIcon } from 'lucide-react';
import type { SiteRenderContext } from '@/lib/site/render';
import type { SiteContent } from '@/lib/site/types';
import { bool, hasLink, imageOf, linkOf, listOf, str } from '@/lib/site/read';
import { BRAND_NAME } from '@/lib/constants';
import { navPages, pagePath } from '@/lib/site/operations';
import { Logo } from '@/components/brand/Logo';
import { SiteHeader } from './SiteHeader';
import { SiteLink } from './primitives';

const SOCIAL: { key: string; label: string; icon: LucideIcon }[] = [
  { key: 'social_facebook', label: 'فيسبوك', icon: Facebook },
  { key: 'social_instagram', label: 'إنستجرام', icon: Instagram },
  { key: 'social_linkedin', label: 'لينكدإن', icon: Linkedin },
  { key: 'social_x', label: 'X', icon: Twitter },
  { key: 'social_youtube', label: 'يوتيوب', icon: Youtube },
  { key: 'social_tiktok', label: 'تيك توك', icon: Music2 },
];

/** Announcement bar, header, the page, and the footer, all from the global settings. */
export function SiteFrame({ content, ctx, children }: { content: SiteContent; ctx: SiteRenderContext; children: ReactNode }) {
  const s = content.settings;
  const nav = navPages(content).map((page) => ({ label: page.nav_label || page.title, href: pagePath(page) }));
  const announcement = linkOf(s, 'announcement_link');
  return (
    <div className="min-h-screen flex flex-col">
      {bool(s, 'announcement_visible') && str(s, 'announcement_text') && (
        <div className="bg-navy text-on-navy text-small">
          <div className="container py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
            <span>{str(s, 'announcement_text')}</span>
            {hasLink(announcement) && (
              <SiteLink href={announcement.href} ctx={ctx} className="font-semibold text-brand underline-offset-4 hover:underline">
                {announcement.label} ←
              </SiteLink>
            )}
          </div>
        </div>
      )}
      <SiteHeader brandName={str(s, 'brand_name')} logo={imageOf(s, 'logo')} nav={nav} primary={linkOf(s, 'header_primary')} secondary={linkOf(s, 'header_secondary')} ctx={ctx} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter content={content} ctx={ctx} />
    </div>
  );
}

function SiteFooter({ content, ctx }: { content: SiteContent; ctx: SiteRenderContext }) {
  const s = content.settings;
  const social = SOCIAL.filter((item) => str(s, item.key));
  const columns = listOf(s, 'footer_columns');
  return (
    <footer className="bg-navy text-on-navy border-t border-on-navy/15">
      <div className="container py-12 flex flex-col lg:flex-row lg:justify-between gap-10">
        <div className="lg:max-w-sm">
          <SiteLink href="/" ctx={ctx} className="inline-flex rounded-sm">
            <Logo variant="horizontal" tone="reversed" size="md" />
          </SiteLink>
          {str(s, 'tagline') && <p className="mt-3 text-small font-semibold">{str(s, 'tagline')}</p>}
          {str(s, 'footer_about') && <p className="mt-2 text-small text-on-navy-muted">{str(s, 'footer_about')}</p>}
          {social.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2" aria-label="حساباتنا">
              {social.map(({ key, label, icon: Icon }) => (
                <li key={key}>
                  <SiteLink href={str(s, key)} ctx={ctx} className="inline-flex size-10 items-center justify-center rounded-sm border border-on-navy-subtle text-on-navy-muted hover:text-on-navy hover:bg-on-navy/10">
                    <Icon size={18} aria-hidden />
                    <span className="sr-only">{label}</span>
                  </SiteLink>
                </li>
              ))}
            </ul>
          )}
        </div>
        {columns.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 lg:gap-14">
            {columns.map((column, index) => (
              <div key={index}>
                <p className="text-small font-bold mb-4">{str(column, 'title')}</p>
                <ul className="space-y-2.5 text-small text-on-navy-muted">
                  {listOf(column, 'links').map((item, i) => {
                    const link = linkOf(item, 'link');
                    return hasLink(link) ? (
                      <li key={i}>
                        <SiteLink href={link.href} ctx={ctx} className="hover:text-on-navy">
                          {link.label}
                        </SiteLink>
                      </li>
                    ) : null;
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="border-t border-on-navy/15">
        <div className="container py-5 text-caption text-on-navy-muted text-center sm:text-start">
          <span dir="ltr" className="tabular-nums">
            © {new Date().getFullYear()} {BRAND_NAME}
          </span>
          {str(s, 'footer_copyright') && <span>. {str(s, 'footer_copyright')}</span>}
        </div>
      </div>
    </footer>
  );
}
