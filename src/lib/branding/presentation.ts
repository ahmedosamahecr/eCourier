export type LogoVariant = 'horizontal' | 'stacked' | 'icon' | 'wordmark';
export type LogoTone = 'color' | 'reversed' | 'black' | 'white';
export type LogoSize = 'sm' | 'md' | 'lg' | 'xl';

const LOGO_FILES: Record<LogoVariant, Record<LogoTone, string>> = {
  icon: {
    color: '/brand/icon/ecourier-icon.svg',
    reversed: '/brand/icon/ecourier-icon-reversed.svg',
    black: '/brand/icon/ecourier-icon-black.svg',
    white: '/brand/icon/ecourier-icon-white.svg',
  },
  horizontal: {
    color: '/brand/logo/ecourier-logo-horizontal.svg',
    reversed: '/brand/logo/ecourier-logo-horizontal-reversed.svg',
    black: '/brand/logo/ecourier-logo-horizontal-black.svg',
    white: '/brand/logo/ecourier-logo-horizontal-white.svg',
  },
  stacked: {
    color: '/brand/logo/ecourier-logo-stacked.svg',
    reversed: '/brand/logo/ecourier-logo-stacked-reversed.svg',
    black: '/brand/logo/ecourier-logo-stacked-black.svg',
    white: '/brand/logo/ecourier-logo-stacked-white.svg',
  },
  wordmark: {
    color: '/brand/logo/ecourier-wordmark.svg',
    reversed: '/brand/logo/ecourier-wordmark-white.svg',
    black: '/brand/logo/ecourier-wordmark-black.svg',
    white: '/brand/logo/ecourier-wordmark-white.svg',
  },
};

export interface LogoDimensions {
  width: number;
  height: number;
}

export const LOGO_DIMENSIONS: Record<LogoVariant, LogoDimensions> = {
  icon: { width: 64, height: 64 },
  horizontal: { width: 508.1, height: 110 },
  stacked: { width: 368.1, height: 260 },
  wordmark: { width: 376.1, height: 82 },
};

export const LOGO_WIDTHS: Record<LogoVariant, Record<LogoSize, number>> = {
  icon: { sm: 16, md: 24, lg: 32, xl: 48 },
  horizontal: { sm: 96, md: 128, lg: 168, xl: 220 },
  stacked: { sm: 96, md: 128, lg: 168, xl: 220 },
  wordmark: { sm: 96, md: 128, lg: 168, xl: 220 },
};

/** Clear space is the supplied artwork's orange-dot height, rounded up at each content width. */
export const LOGO_CLEAR_SPACE: Record<LogoVariant, Record<LogoSize, number>> = {
  horizontal: { sm: 4, md: 5, lg: 7, xl: 9 },
  stacked: { sm: 7, md: 9, lg: 12, xl: 16 },
  icon: { sm: 3, md: 5, lg: 6, xl: 9 },
  wordmark: { sm: 5, md: 7, lg: 9, xl: 12 },
};

export function logoAsset(variant: LogoVariant, tone: LogoTone): string {
  return LOGO_FILES[variant][tone];
}

const ALLOWED_CLASS = /^(?:(?:sm|lg|xl):)?(?:hidden|block|inline-block|inline-flex|static|relative|absolute|shrink-0|self-start|self-center|self-end|justify-self-start|justify-self-center|justify-self-end|order-first|order-last|z-(?:0|10|20|30|40|50))$/;

export function validateLogoClassName(className: string | undefined): string | undefined {
  if (!className) return undefined;
  const tokens = className.trim().split(/\s+/);
  if (!tokens.every((token) => ALLOWED_CLASS.test(token))) {
    throw new TypeError('Logo className contains an unsupported layout token');
  }
  return tokens.join(' ');
}

export function normalizeLogoLabel(label: string | undefined): string {
  if (label === undefined) return 'eCourier';
  const normalized = label.trim();
  if (!normalized || normalized.length > 80) throw new TypeError('Logo label is invalid');
  return normalized;
}

export function withECourierTitle(title: string): string {
  let base = title.trim();
  while (base.endsWith(' | eCourier')) base = base.slice(0, -' | eCourier'.length).trimEnd();
  return base ? `${base} | eCourier` : 'eCourier';
}
