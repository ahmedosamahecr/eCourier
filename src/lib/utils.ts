import type { CSSProperties } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import { normalizeEgyptianMobile } from './egypt/mobile';

// Teach tailwind-merge the design-system type scale: without it, `text-caption` and a color like
// `text-muted-foreground` look like the same group and one silently drops the other.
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

// ---------------- Numbers ----------------
// Western digits with comma grouping: the convention used by Egyptian
// operational dashboards and what the UI's tabular-nums expects.
const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value));
}

export function formatCurrency(value: number): string {
  return `${formatNumber(value)} ج.م`;
}

// ---------------- Dates ----------------
/** Arabic counted noun: 1 → the noun, 2 → the dual, 3–10 → the plural, 11+ → the singular after the number. */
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

/** Days until a date (negative when in the past). */
export function daysUntil(dateString: string | null | undefined): number | null {
  if (!dateString) return null;
  const diff = new Date(dateString).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

// ---------------- People ----------------
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '؟';
  if (parts.length === 1) return parts[0].charAt(0);
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`;
}

/** Initials tints from the eCourier palette (soft fill + strong text, 4.5:1 or better). */
const avatarPalette = [
  { bg: '#E0F2FE', fg: '#0369A1' },
  { bg: '#CCFBF1', fg: '#0F766E' },
  { bg: '#FFECE6', fg: '#C23B0A' },
  { bg: '#FEF3C7', fg: '#B45309' },
  { bg: '#DCFCE7', fg: '#15803D' },
  { bg: '#E2E8F0', fg: '#334155' },
];

export function avatarColor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return avatarPalette[Math.abs(hash) % avatarPalette.length];
}

// ---------------- Color helpers (vendor theme colors) ----------------
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
/** Deep Navy #0B132B as HSL channels. */
const NAVY_CHANNELS = '225 59% 11%';

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  // Fall back to Electric Orange for anything unparseable.
  if (Number.isNaN(num)) return { r: 255, g: 90, b: 31 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

/** Picks navy or white text for a given background, using YIQ brightness. */
export function contrastText(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? '#0B132B' : '#FFFFFF';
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

/**
 * Vendor colors like #FF9900 are fine as fills but unreadable as small text: darkens the color in
 * small steps until it reaches `minRatio` against `background`.
 */
function readableRgb(hex: string, background: string, minRatio: number): Rgb {
  const bg = hexToRgb(background);
  let color = hexToRgb(hex);
  for (let i = 0; i < 24 && contrastRatio(color, bg) < minRatio; i++) {
    color = { r: Math.round(color.r * 0.92), g: Math.round(color.g * 0.92), b: Math.round(color.b * 0.92) };
  }
  return color;
}

/** Darkens a hex color by a factor (0–1), e.g. for hover states on vendor colors. */
export function shade(hex: string, factor = 0.12): string {
  const { r, g, b } = hexToRgb(hex);
  const d = (c: number) => Math.max(0, Math.round(c * (1 - factor)));
  return `rgb(${d(r)}, ${d(g)}, ${d(b)})`;
}

/** "H S% L%" channels, the format the design tokens use: hsl(var(--x) / alpha). */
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

/**
 * Re-themes the action color inside a vendor's public pages: buttons, focus rings, selected states
 * and accents use the vendor's color, while the rest of the eCourier system stays the same.
 * Put it on the page's root element: <main style={vendorThemeStyle(vendor.theme_color)}>.
 */
export function vendorThemeStyle(hex: string): CSSProperties {
  const base = hexToRgb(hex);
  const d = (c: number) => Math.max(0, Math.round(c * 0.9));
  return {
    '--primary': toHslChannels(base),
    '--primary-hover': toHslChannels({ r: d(base.r), g: d(base.g), b: d(base.b) }),
    '--primary-foreground': contrastText(hex) === '#FFFFFF' ? '0 0% 100%' : NAVY_CHANNELS,
    '--primary-soft': toHslChannels(mixRgb(base, WHITE, 0.88)),
    // 5:1 on white keeps the text readable on the soft tint as well.
    '--primary-strong': toHslChannels(readableRgb(hex, '#FFFFFF', 5)),
    '--ring': toHslChannels(base),
  } as CSSProperties;
}

// ---------------- Validation ----------------
/** Same rule as the server: 01[0125] + 8 digits, with +20/0020 prefixes, spaces or Arabic-Indic digits allowed. */
export const isEgyptianPhone = (value: string) => normalizeEgyptianMobile(value) !== null;

/**
 * Wraps Latin text or digits in U+2066..U+2069 (LRI/PDI) so it keeps its own order inside an
 * Arabic (right-to-left) sentence: without it "4–10 أكتوبر" can render as "10–4 أكتوبر". For JSX
 * children prefer <bdi>; this is for text that goes into a string prop or a template.
 */
export function isolateLtr(text: string): string {
  return `\u2066${text}\u2069`;
}
