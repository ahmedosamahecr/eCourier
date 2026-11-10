import type { Config } from 'tailwindcss';

/** eCourier route-e design foundation. Runtime theme channels live in src/app/globals.css. */
const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;

const tone = (name: string) => ({
  DEFAULT: token(name),
  soft: token(`${name}-soft`),
  strong: token(`${name}-strong`),
  bright: token(`${name}-bright`),
});

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    // The product supports only these established breakpoints: 640 / 1024 / 1280.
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

      background: token('background'),
      foreground: token('foreground'),
      subtle: token('subtle'),
      card: { DEFAULT: token('card'), foreground: token('card-foreground') },
      popover: { DEFAULT: token('popover'), foreground: token('popover-foreground') },
      muted: { DEFAULT: token('muted'), foreground: token('muted-foreground') },
      accent: { DEFAULT: token('accent'), foreground: token('accent-foreground') },
      border: {
        DEFAULT: token('border'),
        strong: token('border-strong'),
      },
      control: token('control-border'),
      input: token('input'),
      ring: token('ring'),

      navy: { DEFAULT: token('navy'), hover: token('navy-hover') },
      brand: { ...tone('brand'), hover: token('brand-hover'), foreground: token('brand-foreground') },
      teal: tone('teal'),
      'on-navy': {
        DEFAULT: token('on-navy'),
        muted: token('on-navy-muted'),
        subtle: token('on-navy-subtle'),
      },

      primary: {
        DEFAULT: token('primary'),
        hover: token('primary-hover'),
        foreground: token('primary-foreground'),
        soft: token('primary-soft'),
        strong: token('primary-strong'),
        border: token('primary-border'),
      },

      success: tone('success'),
      warning: tone('warning'),
      danger: { ...tone('danger'), foreground: token('danger-foreground') },
      info: tone('info'),
      urgent: tone('brand'),
    },
    fontFamily: {
      sans: ['var(--font-ui)', 'system-ui', 'sans-serif'],
      mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
    },
    fontSize: {
      caption: ['0.75rem', { lineHeight: '1.5', fontWeight: '600' }],
      small: ['0.875rem', { lineHeight: '1.65' }],
      body: ['1rem', { lineHeight: '1.7' }],
      h3: ['1.125rem', { lineHeight: '1.55', fontWeight: '700' }],
      numeric: ['1.375rem', { lineHeight: '1.35', fontWeight: '700' }],
      h2: ['1.5rem', { lineHeight: '1.45', fontWeight: '700' }],
      h1: ['2rem', { lineHeight: '1.4', fontWeight: '700' }],
      display: ['2.75rem', { lineHeight: '1.3', fontWeight: '800' }],
    },
    borderRadius: {
      none: '0',
      xs: '4px',
      DEFAULT: '4px',
      sm: '8px',
      md: '12px',
      lg: '20px',
      full: '9999px',
    },
    boxShadow: {
      none: 'none',
      xs: 'var(--shadow-xs)',
      DEFAULT: 'var(--shadow-sm)',
      sm: 'var(--shadow-sm)',
      md: 'var(--shadow-md)',
      lg: 'var(--shadow-lg)',
      ring: '0 0 0 3px hsl(var(--ring) / 0.3)',
    },
    extend: {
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
