import type { Config } from 'tailwindcss';
import colors from 'tailwindcss/colors';

/**
 * eCourier design system
 * ------------------------------------------------------------
 * Brand: eCourier Brand Guidelines v2.5. Tokens and components: Sekka Design System v1.0.
 *
 * Color ratio 60-25-10-5: neutral slate for backgrounds and structure, Deep Navy (#0B132B) for the
 * brand foundation and text, Electric Orange (#FF5A1F) for primary actions and highlights, Active
 * Teal for verification and live states. Semantic states: success (accepted), warning (in review),
 * danger (rejected), info (new request).
 *
 * The palette is closed on purpose: only these tokens exist, so off-brand colors fail loudly.
 * Themable colors are HSL channels in globals.css; vendor pages swap the action color (`primary`)
 * through CSS variables (see vendorThemeStyle in src/lib/utils.ts).
 */
const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;

const tone = (name: string) => ({
  DEFAULT: token(name),
  soft: token(`${name}-soft`),
  strong: token(`${name}-strong`),
});

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    // Sekka breakpoints: 640 / 1024 / 1280.
    screens: {
      sm: '640px',
      lg: '1024px',
      xl: '1280px',
    },
    container: {
      center: true,
      padding: { DEFAULT: '1.25rem', sm: '1.5rem', lg: '2rem' },
      screens: { xl: '1280px' },
    },
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#FFFFFF',
      black: '#000000',
      slate: colors.slate,

      // Surfaces and structure (neutral slate)
      background: token('background'),
      foreground: token('foreground'),
      subtle: token('subtle'),
      card: { DEFAULT: token('card'), foreground: token('card-foreground') },
      popover: { DEFAULT: token('popover'), foreground: token('popover-foreground') },
      muted: { DEFAULT: token('muted'), foreground: token('muted-foreground') },
      accent: { DEFAULT: token('accent'), foreground: token('accent-foreground') },
      border: { DEFAULT: token('border'), strong: token('border-strong') },
      input: token('input'),
      ring: token('ring'),

      // Brand
      navy: { DEFAULT: token('navy'), hover: token('navy-hover') },
      brand: { ...tone('brand'), hover: token('brand-hover') },
      teal: { ...tone('teal'), bright: token('teal-bright') },

      // Action color: Electric Orange on eCourier pages, the vendor's color on vendor pages.
      primary: {
        DEFAULT: token('primary'),
        hover: token('primary-hover'),
        foreground: token('primary-foreground'),
        soft: token('primary-soft'),
        strong: token('primary-strong'),
      },

      // Semantic states
      success: tone('success'),
      warning: tone('warning'),
      danger: tone('danger'),
      info: tone('info'),
      /** Needs action now (missing documents). Same hue as the brand highlight. */
      urgent: tone('brand'),
    },
    fontFamily: {
      // Inter for Latin and numbers, IBM Plex Sans Arabic for Arabic (Inter has no Arabic glyphs).
      sans: ['var(--font-inter)', 'var(--font-plex-arabic)', 'system-ui', 'sans-serif'],
      mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
    },
    // Sekka type scale. Line heights are a little taller than the Latin spec because Arabic
    // glyphs have taller ascenders and deeper descenders. No letter-spacing: it breaks Arabic joins.
    fontSize: {
      caption: ['0.75rem', { lineHeight: '1.35', fontWeight: '600' }],
      small: ['0.875rem', { lineHeight: '1.55' }],
      body: ['1rem', { lineHeight: '1.6' }],
      h3: ['1.125rem', { lineHeight: '1.45', fontWeight: '600' }],
      numeric: ['1.375rem', { lineHeight: '1.25', fontWeight: '700' }],
      h2: ['1.5rem', { lineHeight: '1.35', fontWeight: '600' }],
      h1: ['2rem', { lineHeight: '1.3', fontWeight: '700' }],
      display: ['2.75rem', { lineHeight: '1.2', fontWeight: '800' }],
    },
    // Sekka radius: sm 8 · md 12 · lg 20 · pill.
    borderRadius: {
      none: '0',
      xs: '4px',
      DEFAULT: '4px',
      sm: '8px',
      md: '12px',
      lg: '20px',
      full: '9999px',
    },
    // Sekka elevation, tinted with Deep Navy.
    boxShadow: {
      none: 'none',
      xs: '0 1px 2px 0 rgb(11 19 43 / 0.05)',
      DEFAULT: '0 1px 2px 0 rgb(11 19 43 / 0.06), 0 1px 3px 0 rgb(11 19 43 / 0.04)',
      sm: '0 1px 2px 0 rgb(11 19 43 / 0.06), 0 1px 3px 0 rgb(11 19 43 / 0.04)',
      md: '0 8px 20px -6px rgb(11 19 43 / 0.12), 0 2px 6px -2px rgb(11 19 43 / 0.06)',
      lg: '0 24px 48px -16px rgb(11 19 43 / 0.24), 0 8px 16px -8px rgb(11 19 43 / 0.08)',
      ring: '0 0 0 3px hsl(var(--ring) / 0.3)',
    },
    extend: {
      // Sekka motion: 150ms for interactions, 200ms for cards, ease-out.
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
        'in-out': 'cubic-bezier(0.76, 0, 0.24, 1)',
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.8s linear infinite',
        float: 'float 5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
