import type { CSSProperties } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import { normalizeEgyptianMobile } from './egypt/mobile.ts';

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['caption', 'small', 'body', 'h3', 'numeric', 'h2', 'h1', 'display'] }],
      shadow: [{ shadow: ['ring'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value));
}

export function formatCurrency(value: number): string {
  return `${formatNumber(value)} ج.م`;
}

function counted(n: number, one: string, two: string, few: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n <= 10 ? few : one}`;
}

export function timeAgo(dateString: string): string {
  const diffMs = Date.now() - new Date(dateString).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'الآن';
  if (minutes < 60) return `منذ ${counted(minutes, 'دقيقة', 'دقيقتين', 'دقائق')}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `منذ ${counted(hours, 'ساعة', 'ساعتين', 'ساعات')}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'منذ يوم';
  if (days === 2) return 'منذ يومين';
  if (days <= 10) return `منذ ${days} أيام`;
  if (days < 30) return `منذ ${days} يومًا`;
  return formatDate(dateString);
}

export function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function daysUntil(dateString: string | null | undefined): number | null {
  if (!dateString) return null;
  const diff = new Date(dateString).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '؟';
  if (parts.length === 1) return parts[0].charAt(0);
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`;
}

/** Stable semantic avatar tones. Their classes adapt through the central light/dark tokens. */
export type AvatarTone = 'info' | 'teal' | 'brand' | 'warning' | 'success' | 'neutral';
export const AVATAR_TONES: readonly AvatarTone[] = ['info', 'teal', 'brand', 'warning', 'success', 'neutral'];

export function avatarColor(seed: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const INK: Rgb = { r: 11, g: 27, b: 51 };
const BUTTON_INK: Rgb = { r: 6, g: 16, b: 31 };
const CLOUD: Rgb = { r: 238, g: 241, b: 247 };
const DARK_BACKGROUND: Rgb = { r: 10, g: 20, b: 38 };
const DARK_SURFACE: Rgb = { r: 17, g: 31, b: 56 };
const DARK_SURFACE_2: Rgb = { r: 24, g: 40, b: 72 };
const DARK_TEXT: Rgb = { r: 234, g: 240, b: 250 };

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 255, g: 122, b: 26 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function toLinear(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Picks the higher-contrast accessible foreground for a colored control or avatar. */
export function contrastText(hex: string): string {
  const background = hexToRgb(hex);
  return contrastRatio(WHITE, background) >= contrastRatio(BUTTON_INK, background) ? '#FFFFFF' : '#06101F';
}

export function shade(hex: string, factor = 0.12): string {
  const { r, g, b } = hexToRgb(hex);
  const d = (c: number) => Math.max(0, Math.round(c * (1 - factor)));
  return `rgb(${d(r)}, ${d(g)}, ${d(b)})`;
}

export function toHslChannels({ r, g, b }: Rgb): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
  return `${Math.round(h)} ${pct(s)} ${pct(l)}`;
}

function mixRgb(a: Rgb, b: Rgb, weightOfB: number): Rgb {
  const m = (x: number, y: number) => Math.round(x + (y - x) * weightOfB);
  return { r: m(a.r, b.r), g: m(a.g, b.g), b: m(a.b, b.b) };
}

function adjustedForContrast(base: Rgb, target: Rgb, backgrounds: readonly Rgb[], minRatio: number): Rgb {
  for (let step = 0; step <= 24; step += 1) {
    const candidate = mixRgb(base, target, step / 24);
    if (backgrounds.every((background) => contrastRatio(candidate, background) >= minRatio)) return candidate;
  }
  return target;
}

function bestForeground(background: Rgb): Rgb {
  return contrastRatio(WHITE, background) >= contrastRatio(BUTTON_INK, background) ? WHITE : BUTTON_INK;
}

export type VendorThemeProps = {
  style: CSSProperties;
  'data-tenant-theme': '';
};

/** Returns the theme variables together with the required activation attribute. */
export function vendorThemeProps(hex: string): VendorThemeProps {
  const base = hexToRgb(hex);
  const lightHover = { r: Math.round(base.r * 0.9), g: Math.round(base.g * 0.9), b: Math.round(base.b * 0.9) };
  const lightSoft = mixRgb(base, WHITE, 0.88);
  const lightStrong = adjustedForContrast(base, INK, [WHITE, CLOUD, lightSoft], 4.5);
  const lightBoundary = adjustedForContrast(base, INK, [WHITE, CLOUD], 3);

  const darkBase = adjustedForContrast(base, DARK_TEXT, [DARK_BACKGROUND, DARK_SURFACE, DARK_SURFACE_2], 3);
  const darkHover = mixRgb(darkBase, DARK_TEXT, 0.08);
  const darkSoft = mixRgb(DARK_SURFACE, darkBase, 0.14);
  const darkStrong = adjustedForContrast(darkBase, DARK_TEXT, [DARK_SURFACE, DARK_SURFACE_2, darkSoft], 4.5);
  const darkBoundary = adjustedForContrast(darkBase, DARK_TEXT, [DARK_BACKGROUND, DARK_SURFACE, DARK_SURFACE_2], 3);

  return {
    'data-tenant-theme': '',
    style: {
      '--tenant-primary-light': toHslChannels(base),
      '--tenant-primary-light-hover': toHslChannels(lightHover),
      '--tenant-primary-light-foreground': toHslChannels(bestForeground(base)),
      '--tenant-primary-light-soft': toHslChannels(lightSoft),
      '--tenant-primary-light-strong': toHslChannels(lightStrong),
      '--tenant-primary-light-border': toHslChannels(lightBoundary),
      '--tenant-primary-light-ring': toHslChannels(lightBoundary),
      '--tenant-primary-dark': toHslChannels(darkBase),
      '--tenant-primary-dark-hover': toHslChannels(darkHover),
      '--tenant-primary-dark-foreground': toHslChannels(bestForeground(darkBase)),
      '--tenant-primary-dark-soft': toHslChannels(darkSoft),
      '--tenant-primary-dark-strong': toHslChannels(darkStrong),
      '--tenant-primary-dark-border': toHslChannels(darkBoundary),
      '--tenant-primary-dark-ring': toHslChannels(darkBoundary),
    } as CSSProperties,
  };
}

export const isEgyptianPhone = (value: string) => normalizeEgyptianMobile(value) !== null;

/**
 * Wraps Latin text or digits in U+2066..U+2069 (LRI/PDI) so it keeps its own order inside an
 * Arabic (right-to-left) sentence: without it "4–10 أكتوبر" can render as "10–4 أكتوبر". For JSX
 * children prefer <bdi>; this is for text that goes into a string prop or a template.
 */
export function isolateLtr(text: string): string {
  return `\u2066${text}\u2069`;
}
