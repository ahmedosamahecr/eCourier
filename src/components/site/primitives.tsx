import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  BadgeCheck,
  Bell,
  Calculator,
  CalendarDays,
  ChartColumn,
  Clock,
  Contact,
  FileCheck,
  Globe,
  Headset,
  KanbanSquare,
  Layers,
  MapPin,
  MessageCircle,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Star,
  Truck,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { isExternalHref } from '@/lib/site/links';
import { resolveSiteHref, type SiteRenderContext } from '@/lib/site/render';
import { mediaSrc } from '@/lib/site/read';
import type { SiteImage, SiteLink as SiteLinkValue } from '@/lib/site/types';
import { Button, type ButtonProps } from '@/components/ui/Button';
import { Reveal } from '@/components/ui/Primitives';

const ICONS: Record<string, LucideIcon> = {
  kanban: KanbanSquare,
  users: Users,
  'id-card': Contact,
  'file-check': FileCheck,
  calculator: Calculator,
  wallet: Wallet,
  smartphone: Smartphone,
  shield: ShieldCheck,
  bell: Bell,
  chart: ChartColumn,
  clock: Clock,
  'map-pin': MapPin,
  message: MessageCircle,
  zap: Zap,
  layers: Layers,
  truck: Truck,
  'badge-check': BadgeCheck,
  calendar: CalendarDays,
  search: Search,
  settings: Settings,
  star: Star,
  globe: Globe,
  headset: Headset,
  receipt: Receipt,
};

export function SiteIcon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  const Icon = ICONS[name] ?? Star;
  return <Icon size={size} className={className} aria-hidden />;
}

/** A link from content: the app's own pages through next/link, other sites in a new tab. */
export function SiteLink({ href, ctx, className, children }: { href: string; ctx: SiteRenderContext; className?: string; children: ReactNode }) {
  if (isExternalHref(href)) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {children}
      </a>
    );
  }
  if (!href.startsWith('/')) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={resolveSiteHref(href, ctx)} className={className}>
      {children}
    </Link>
  );
}

export function SiteButton({ link, ctx, variant = 'primary', size = 'lg', className, children }: { link: SiteLinkValue; ctx: SiteRenderContext; variant?: ButtonProps['variant']; size?: ButtonProps['size']; className?: string; children?: ReactNode }) {
  if (!link.label || !link.href) return null;
  return (
    <Button asChild size={size} variant={variant} className={className}>
      <SiteLink href={link.href} ctx={ctx}>
        {link.label}
        {children}
      </SiteLink>
    </Button>
  );
}

/** An uploaded image; null when there is none, so the caller can show its own fallback. */
export function SiteImg({ image, className, sizes, fit = 'cover' }: { image: SiteImage; className?: string; sizes?: string; fit?: 'cover' | 'contain' }) {
  const src = mediaSrc(image);
  if (!src) return null;
  return (
    // Uploaded files are served by our own route; next/image would add nothing here.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={image.alt} sizes={sizes} loading="lazy" decoding="async" className={cn(fit === 'cover' ? 'object-cover' : 'object-contain', className)} />
  );
}

/** Eyebrow, title and subtitle at the top of a section. */
export function SectionIntro({ eyebrow, title, subtitle, align = 'center', tone = 'light', className }: { eyebrow?: string; title?: string; subtitle?: string; align?: 'center' | 'start'; tone?: 'light' | 'dark'; className?: string }) {
  if (!eyebrow && !title && !subtitle) return null;
  return (
    <Reveal className={cn('mb-12', align === 'center' ? 'text-center mx-auto max-w-2xl' : 'max-w-2xl', className)}>
      {eyebrow && <p className={cn('text-caption mb-2', tone === 'dark' ? 'text-brand' : 'text-brand-strong')}>{eyebrow}</p>}
      {title && <h2 className="text-h2 lg:text-h1 text-balance">{title}</h2>}
      {subtitle && <p className={cn('mt-4 text-body', tone === 'dark' ? 'text-on-navy-muted' : 'text-muted-foreground')}>{subtitle}</p>}
    </Reveal>
  );
}
