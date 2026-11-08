import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/site/public';

/** Index the website (and the companies' application pages); keep the consoles and the API out. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/dashboard', '/api/'] }],
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
