'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('eCourier root error', error.digest ?? 'no-digest');
  }, [error.digest]);

  return (
    <html lang="ar" dir="rtl">
      <body style={{ margin: 0, background: '#EEF1F7', color: '#0B1B33', fontFamily: 'system-ui, sans-serif' }}>
        <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, boxSizing: 'border-box' }}>
          <div style={{ maxWidth: 440, textAlign: 'center' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/icon/ecourier-icon.svg" alt="eCourier" width="64" height="64" style={{ display: 'block', margin: '0 auto 24px' }} />
            <h1 style={{ margin: '0 0 8px', fontSize: 28 }}>تعذر تشغيل الصفحة</h1>
            <p style={{ margin: '0 0 24px', lineHeight: 1.7, color: '#5B6780' }}>جرّب إعادة المحاولة، أو ارجع إلى الصفحة الرئيسية.</p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" onClick={reset} style={{ minHeight: 44, padding: '0 20px', borderRadius: 8, border: '2px solid #B24A00', background: '#FF7A1A', color: '#1A0A00', font: 'inherit', fontWeight: 700, cursor: 'pointer' }}>
                إعادة المحاولة
              </button>
              <a href="/" style={{ minHeight: 44, padding: '0 20px', borderRadius: 8, border: '2px solid #74849F', color: '#0B1B33', display: 'inline-flex', alignItems: 'center', textDecoration: 'none', fontWeight: 700 }}>
                الرئيسية
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
