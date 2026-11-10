import type { Metadata, Viewport } from 'next';
import { Alexandria, Lexend } from 'next/font/google';
import { ToastProvider } from '@/components/ui/Toast';
import { BRAND_NAME } from '@/lib/constants';
import { publicSiteOrigin } from '@/lib/site/origin';
import './globals.css';

const lexend = Lexend({
  subsets: ['latin'],
  variable: '--font-en',
  display: 'swap',
  adjustFontFallback: false,
});

const alexandria = Alexandria({
  subsets: ['arabic', 'latin'],
  variable: '--font-ar',
  display: 'swap',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(publicSiteOrigin()),
  title: {
    default: `منصة توظيف وتفعيل مناديب التوصيل | ${BRAND_NAME}`,
    template: `%s | ${BRAND_NAME}`,
  },
  applicationName: BRAND_NAME,
  description:
    'منصة لشركات التوصيل: صفحة تقديم باسم شركتك، حاسبة دخل، رفع المستندات من الموبايل، ولوحة متابعة للمتقدمين من أول طلب حتى التفعيل.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/favicon.ico', sizes: '32x32' }, { url: '/icon.png', type: 'image/png' }],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: `منصة توظيف وتفعيل مناديب التوصيل | ${BRAND_NAME}`,
    description: 'منصة عربية لتوظيف وتشغيل مناديب التوصيل.',
    siteName: BRAND_NAME,
    locale: 'ar_EG',
    type: 'website',
    images: ['/opengraph-image'],
  },
  twitter: {
    card: 'summary_large_image',
    title: `منصة توظيف وتفعيل مناديب التوصيل | ${BRAND_NAME}`,
    description: 'منصة عربية لتوظيف وتشغيل مناديب التوصيل.',
    images: ['/opengraph-image'],
  },
};

export const viewport: Viewport = {
  themeColor: '#14284B',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${lexend.variable} ${alexandria.variable}`}>
      <body className="font-sans bg-background text-foreground min-h-screen antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
