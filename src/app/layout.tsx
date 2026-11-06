import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic, Inter } from 'next/font/google';
import { ToastProvider } from '@/components/ui/Toast';
import { BRAND_NAME } from '@/lib/constants';
import './globals.css';

// Inter carries Latin text and numbers; Arabic falls through to IBM Plex Sans Arabic.
// No metric-adjusted fallbacks: those are local Arial faces without a unicode-range, so Arabic
// glyphs would render in Arial instead of reaching the Arabic font.
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  adjustFontFallback: false,
});

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plex-arabic',
  display: 'swap',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: {
    default: `${BRAND_NAME} | منصة توظيف وتفعيل مناديب التوصيل`,
    template: `%s | ${BRAND_NAME}`,
  },
  applicationName: BRAND_NAME,
  description:
    'منصة لشركات التوصيل: صفحة تقديم باسم شركتك، حاسبة دخل، رفع المستندات من الموبايل، ولوحة متابعة للمتقدمين من أول طلب حتى التفعيل.',
};

export const viewport: Viewport = {
  themeColor: '#F8FAFC',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${inter.variable} ${plexArabic.variable}`}>
      <body className="font-sans bg-background text-foreground min-h-screen antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
