import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'eCourier',
    short_name: 'eCourier',
    description: 'منصة توظيف وتفعيل مناديب التوصيل',
    lang: 'ar',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#EEF1F7',
    theme_color: '#14284B',
    icons: [
      { src: '/icons/ecourier-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/ecourier-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/ecourier-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
