'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SiteRenderContext } from '@/lib/site/render';
import type { SiteImage, SiteLink as SiteLinkValue } from '@/lib/site/types';
import { Wordmark } from '@/components/brand/Wordmark';
import { SiteButton, SiteImg, SiteLink } from './primitives';

export interface HeaderNavItem {
  label: string;
  href: string;
}

/** Sticky header: logo, the pages chosen for the menu, and the two header buttons; a panel on phones. */
export function SiteHeader({ brandName, logo, nav, primary, secondary, ctx }: { brandName: string; logo: SiteImage; nav: HeaderNavItem[]; primary: SiteLinkValue; secondary: SiteLinkValue; ctx: SiteRenderContext }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);

  const brand = (
    <SiteLink href="/" ctx={ctx} className="inline-flex items-center gap-2 rounded-sm">
      {logo.media_id ? <SiteImg image={{ ...logo, alt: logo.alt || brandName }} fit="contain" className="h-9 w-auto max-w-[160px]" /> : <Wordmark />}
    </SiteLink>
  );

  return (
    <header className="sticky top-0 z-40 bg-card/90 backdrop-blur-md border-b">
      <div className="container h-16 flex items-center justify-between gap-6">
        {brand}
        <nav aria-label="القائمة الرئيسية" className="hidden lg:flex items-center gap-7 text-small font-medium text-muted-foreground">
          {nav.map((item) => (
            <SiteLink key={item.href} href={item.href} ctx={ctx} className="hover:text-foreground transition-colors duration-150">
              {item.label}
            </SiteLink>
          ))}
        </nav>
        <div className="hidden lg:flex items-center gap-2">
          <SiteButton link={secondary} ctx={ctx} variant="ghost" size="sm" />
          <SiteButton link={primary} ctx={ctx} variant="primary" size="sm" />
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="site-mobile-menu"
          aria-label={open ? 'إغلاق القائمة' : 'فتح القائمة'}
          className="lg:hidden inline-flex size-10 items-center justify-center rounded-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </button>
      </div>
      <div id="site-mobile-menu" className={cn('lg:hidden border-t bg-card', open ? 'block' : 'hidden')}>
        <nav aria-label="القائمة" className="container py-3 flex flex-col">
          {nav.map((item) => (
            <SiteLink key={item.href} href={item.href} ctx={ctx} className="py-3 text-body font-medium border-b last:border-0">
              {item.label}
            </SiteLink>
          ))}
          <div className="flex flex-col gap-2 py-4">
            <SiteButton link={primary} ctx={ctx} variant="primary" size="md" className="w-full" />
            <SiteButton link={secondary} ctx={ctx} variant="outline" size="md" className="w-full" />
          </div>
        </nav>
      </div>
    </header>
  );
}
