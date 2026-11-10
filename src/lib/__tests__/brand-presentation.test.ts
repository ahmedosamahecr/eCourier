import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LOGO_CLEAR_SPACE,
  LOGO_DIMENSIONS,
  LOGO_WIDTHS,
  logoAsset,
  normalizeLogoLabel,
  validateLogoClassName,
  withECourierTitle,
  type LogoSize,
  type LogoTone,
  type LogoVariant,
} from '../branding/presentation.ts';
import { THEME_PRESETS } from '../constants.ts';
import {
  AVATAR_TONES,
  avatarColor,
  contrastRatio,
  hexToRgb,
  vendorThemeProps,
  type Rgb,
} from '../utils.ts';

const VARIANTS: LogoVariant[] = ['horizontal', 'stacked', 'icon', 'wordmark'];
const TONES: LogoTone[] = ['color', 'reversed', 'black', 'white'];
const SIZES: LogoSize[] = ['sm', 'md', 'lg', 'xl'];

const EXPECTED_LOGOS: Record<LogoVariant, Record<LogoTone, string>> = {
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
  icon: {
    color: '/brand/icon/ecourier-icon.svg',
    reversed: '/brand/icon/ecourier-icon-reversed.svg',
    black: '/brand/icon/ecourier-icon-black.svg',
    white: '/brand/icon/ecourier-icon-white.svg',
  },
  wordmark: {
    color: '/brand/logo/ecourier-wordmark.svg',
    reversed: '/brand/logo/ecourier-wordmark-white.svg',
    black: '/brand/logo/ecourier-wordmark-black.svg',
    white: '/brand/logo/ecourier-wordmark-white.svg',
  },
};

function hslChannelsToRgb(channels: string): Rgb {
  const match = channels.match(/^(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/);
  assert.ok(match, `Unexpected HSL channels: ${channels}`);
  const h = Number(match[1]);
  const s = Number(match[2]) / 100;
  const l = Number(match[3]) / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const part = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const offset = l - chroma / 2;
  let tuple: [number, number, number];
  if (h < 60) tuple = [chroma, part, 0];
  else if (h < 120) tuple = [part, chroma, 0];
  else if (h < 180) tuple = [0, chroma, part];
  else if (h < 240) tuple = [0, part, chroma];
  else if (h < 300) tuple = [part, 0, chroma];
  else tuple = [chroma, 0, part];
  return {
    r: Math.round((tuple[0] + offset) * 255),
    g: Math.round((tuple[1] + offset) * 255),
    b: Math.round((tuple[2] + offset) * 255),
  };
}

function assertContrast(name: string, foreground: string | Rgb, backgrounds: readonly string[], minimum: number) {
  const fg = typeof foreground === 'string' ? hexToRgb(foreground) : foreground;
  for (const background of backgrounds) {
    const ratio = contrastRatio(fg, hexToRgb(background));
    assert.ok(ratio >= minimum, `${name} is ${ratio.toFixed(2)}:1 on ${background}, below ${minimum}:1`);
  }
}

function composite(foreground: string, background: string, alpha: number): Rgb {
  const fg = hexToRgb(foreground);
  const bg = hexToRgb(background);
  return {
    r: Math.round(fg.r * alpha + bg.r * (1 - alpha)),
    g: Math.round(fg.g * alpha + bg.g * (1 - alpha)),
    b: Math.round(fg.b * alpha + bg.b * (1 - alpha)),
  };
}

describe('canonical logo presentation', () => {
  it('maps every variant and tone to an approved static asset', () => {
    for (const variant of VARIANTS) {
      for (const tone of TONES) assert.equal(logoAsset(variant, tone), EXPECTED_LOGOS[variant][tone]);
    }
  });

  it('keeps artwork content widths, intrinsic ratios, and reviewed clear space', () => {
    assert.deepEqual(LOGO_DIMENSIONS, {
      icon: { width: 64, height: 64 },
      horizontal: { width: 508.1, height: 110 },
      stacked: { width: 368.1, height: 260 },
      wordmark: { width: 376.1, height: 82 },
    });
    assert.deepEqual(LOGO_CLEAR_SPACE, {
      horizontal: { sm: 4, md: 5, lg: 7, xl: 9 },
      stacked: { sm: 7, md: 9, lg: 12, xl: 16 },
      icon: { sm: 3, md: 5, lg: 6, xl: 9 },
      wordmark: { sm: 5, md: 7, lg: 9, xl: 12 },
    });
    for (const size of SIZES) {
      assert.ok(LOGO_WIDTHS.horizontal[size] >= 96);
      assert.ok(LOGO_WIDTHS.icon[size] >= 16);
    }
  });

  it('normalizes accessible labels, titles, and layout-only classes', () => {
    assert.equal(normalizeLogoLabel(undefined), 'eCourier');
    assert.equal(normalizeLogoLabel('  منصة eCourier  '), 'منصة eCourier');
    assert.throws(() => normalizeLogoLabel(''), TypeError);
    assert.throws(() => normalizeLogoLabel('x'.repeat(81)), TypeError);
    assert.equal(validateLogoClassName('relative sm:hidden xl:block'), 'relative sm:hidden xl:block');
    for (const invalid of ['w-20', 'p-2', 'overflow-hidden', 'rtl:rotate-180', '[filter:none]']) {
      assert.throws(() => validateLogoClassName(invalid), TypeError);
    }
    assert.equal(withECourierTitle('المميزات'), 'المميزات | eCourier');
    assert.equal(withECourierTitle('المميزات | eCourier | eCourier'), 'المميزات | eCourier');
  });
});

describe('adaptive accessibility roles', () => {
  const lightSurfaces = ['#FFFFFF', '#EEF1F7', '#F8F9FC', '#F0F2F8'] as const;
  const darkSurfaces = ['#0A1426', '#111F38', '#182848'] as const;

  it('keeps every enabled control boundary and focus indicator at 3:1 on adjacent surfaces', () => {
    assertContrast('light control border #74849F', '#74849F', lightSurfaces, 3);
    assertContrast('light focus #B24A00', '#B24A00', lightSurfaces, 3);
    assertContrast('dark control border #5875A5', '#5875A5', darkSurfaces, 3);
    assertContrast('dark focus #7FA6FF', '#7FA6FF', darkSurfaces, 3);
  });

  it('keeps corrected brand and warning foreground pairs at WCAG AA contrast', () => {
    assertContrast('light brand-strong hero text', '#B24A00', ['#FFFFFF'], 4.5);
    assertContrast('dark brand-strong hero text', '#FFA25C', ['#111F38'], 4.5);
    assertContrast('brand foreground on orange', '#1A0A00', ['#FF7A1A'], 4.5);
    assertContrast('warning-bright on navy', '#F2C14B', ['#14284B'], 4.5);

    const warningBadgeBackground = composite('#F2C14B', '#14284B', 0.1);
    const warningBadgeRatio = contrastRatio(hexToRgb('#F2C14B'), warningBadgeBackground);
    assert.ok(
      warningBadgeRatio >= 4.5,
      `warning-bright on its 10% navy badge is ${warningBadgeRatio.toFixed(2)}:1, below 4.5:1`
    );
  });

  it('gives every tenant action a 3:1 boundary and focus indicator on every allowed surface', () => {
    const colors = [...THEME_PRESETS, '#000000', '#FFFFFF', '#334155', '#A855F7'];
    for (const color of colors) {
      const props = vendorThemeProps(color);
      assert.equal(props['data-tenant-theme'], '');
      const style = props.style as unknown as Record<string, string>;
      const lightBorder = hslChannelsToRgb(style['--tenant-primary-light-border']);
      const lightRing = hslChannelsToRgb(style['--tenant-primary-light-ring']);
      const darkBorder = hslChannelsToRgb(style['--tenant-primary-dark-border']);
      const darkRing = hslChannelsToRgb(style['--tenant-primary-dark-ring']);
      assertContrast(`${color} light control boundary`, lightBorder, lightSurfaces, 3);
      assertContrast(`${color} light focus`, lightRing, lightSurfaces, 3);
      assertContrast(`${color} dark control boundary`, darkBorder, darkSurfaces, 3);
      assertContrast(`${color} dark focus`, darkRing, darkSurfaces, 3);
    }
  });

  it('maps stable avatar indexes to adaptive semantic tones with AA text contrast', () => {
    assert.deepEqual(AVATAR_TONES, ['info', 'teal', 'brand', 'warning', 'success', 'neutral']);
    assert.deepEqual(['f', 'a', 'b', 'c', 'd', 'e'].map(avatarColor), AVATAR_TONES);

    const pairs = [
      ['info', '#1C4FA8', '#E3ECFD', '#7FA6FF', '#14274F'],
      ['teal', '#086A5F', '#DDF6F2', '#5AD4C6', '#0F3430'],
      ['brand', '#B24A00', '#FFEDDD', '#FFA25C', '#3A2412'],
      ['warning', '#7A4F00', '#FFF2CC', '#F2C14B', '#3A2D0A'],
      ['success', '#0A6842', '#DFF5EA', '#3DD68F', '#0F3425'],
      ['neutral', '#0B1B33', '#F0F2F8', '#EAF0FA', '#182848'],
    ] as const;
    for (const [tone, lightText, lightFill, darkText, darkFill] of pairs) {
      assertContrast(`${tone} avatar light text`, lightText, [lightFill], 4.5);
      assertContrast(`${tone} avatar dark text`, darkText, [darkFill], 4.5);
    }
  });
});
