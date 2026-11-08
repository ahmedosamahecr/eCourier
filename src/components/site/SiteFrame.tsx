import type { ReactNode } from 'react';
import { Facebook, Instagram, Linkedin, Music2, Twitter, Youtube, type LucideIcon } from 'lucide-react';
import type { SiteRenderContext } from '@/lib/site/render';
import type { SiteContent } from '@/lib/site/types';
import { bool, hasLink, imageOf, linkOf, listOf, str } from '@/lib/site/read';
import { navPages, pagePath } from '@/lib/site/operations';
import { Wordmark } from '@/components/brand/Wordmark';
import { SiteHeader } from './SiteHeader';
import { SiteImg, SiteLink } from './primitives';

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
        <div className="bg-navy text-white text-small">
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
  const logo = imageOf(s, 'logo');
  const social = SOCIAL.filter((item) => str(s, item.key));
  const columns = listOf(s, 'footer_columns');
  return (
    <footer className="bg-card border-t">
      <div className="container py-12 flex flex-col lg:flex-row lg:justify-between gap-10">
        <div className="lg:max-w-sm">
          <SiteLink href="/" ctx={ctx} className="inline-flex rounded-sm">
            {logo.media_id ? <SiteImg image={{ ...logo, alt: logo.alt || str(s, 'brand_name') }} fit="contain" className="h-9 w-auto max-w-[160px]" /> : <Wordmark />}
          </SiteLink>
          {str(s, 'tagline') && <p className="mt-3 text-small font-semibold">{str(s, 'tagline')}</p>}
          {str(s, 'footer_about') && <p className="mt-2 text-small text-muted-foreground">{str(s, 'footer_about')}</p>}
          {social.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2" aria-label="حساباتنا">
              {social.map(({ key, label, icon: Icon }) => (
                <li key={key}>
                  <SiteLink href={str(s, key)} ctx={ctx} className="inline-flex size-10 items-center justify-center rounded-sm border text-muted-foreground hover:text-foreground hover:bg-accent">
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
                <ul className="space-y-2.5 text-small text-muted-foreground">
                  {listOf(column, 'links').map((item, i) => {
                    const link = linkOf(item, 'link');
                    return hasLink(link) ? (
                      <li key={i}>
                        <SiteLink href={link.href} ctx={ctx} className="hover:text-foreground">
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
      <div className="border-t">
        <div className="container py-5 text-caption text-muted-foreground text-center sm:text-start">
          <span dir="ltr" className="tabular-nums">
            © {new Date().getFullYear()} {str(s, 'brand_name')}
          </span>
          {str(s, 'footer_copyright') && <span>. {str(s, 'footer_copyright')}</span>}
        </div>
      </div>
    </footer>
  );
}
