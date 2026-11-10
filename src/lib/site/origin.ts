import 'server-only';
import { resolvePublicSiteOrigin } from './origin-value';

export function publicSiteOrigin(): string {
  return resolvePublicSiteOrigin(process.env.NEXT_PUBLIC_SITE_URL, {
    dataSource: process.env.NEXT_PUBLIC_DATA_SOURCE,
    vercel: process.env.VERCEL,
  });
}
