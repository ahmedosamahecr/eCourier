import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'eCourier — Hire. Deliver. Grow.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const FONT_SHA256 = '3add53e641fbc81da64da4bb254285e2831b52b029527bc0714e2b9610832ee6';
const LOGO_SHA256 = '2a60325bd6ccf46c42b2e21e0d80c22bcb0f89592a515983845b61a161c0bb06';

const fontPromise = readBundled(new URL('./opengraph-assets/Lexend-Variable.ttf', import.meta.url), FONT_SHA256);
const logoPromise = readBundled(new URL('./opengraph-assets/ecourier-logo-horizontal-reversed.svg', import.meta.url), LOGO_SHA256);

async function readBundled(url: URL, expectedHash: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Bundled social-card asset is unavailable');
  const data = await response.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== expectedHash) throw new Error('Bundled social-card asset hash does not match');
  return data;
}

function base64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8_192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8_192));
  }
  return btoa(binary);
}

export default async function OpenGraphImage() {
  const [font, logo] = await Promise.all([fontPromise, logoPromise]);
  const logoSource = `data:image/svg+xml;base64,${base64(logo)}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          background: '#14284B',
          color: '#FFFFFF',
          fontFamily: 'Lexend',
        }}
      >
        <svg
          width="1200"
          height="630"
          viewBox="0 0 1200 630"
          style={{ position: 'absolute', inset: 0, opacity: 0.1 }}
        >
          <defs>
            <pattern id="route" width="96" height="96" patternUnits="userSpaceOnUse">
              <path d="M0 72C24 72 24 24 48 24S72 72 96 72" fill="none" stroke="white" strokeWidth="2" />
              <circle cx="48" cy="24" r="3" fill="white" />
            </pattern>
          </defs>
          <rect width="1200" height="630" fill="url(#route)" />
        </svg>
        <div
          dir="ltr"
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            margin: 72,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoSource} alt="" width="508" height="110" style={{ display: 'block' }} />
          <div style={{ display: 'flex', marginTop: 40, fontSize: 48, lineHeight: 1.2, fontWeight: 700 }}>
            Hire. Deliver. Grow.
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: 'Lexend', data: font, style: 'normal', weight: 700 }],
    }
  );
}
