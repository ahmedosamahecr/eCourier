'use client';

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'ecourier.portal.install-dismissed';

function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
}

/**
 * Registers the service worker and invites the courier to install the portal on the home screen:
 * Chrome/Edge via `beforeinstallprompt`, Safari on iOS via a short "Share → Add to Home Screen" hint.
 * Hidden once installed or dismissed (per device).
 */
export function InstallBanner({ slug }: { slug: string }) {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<'hidden' | 'prompt' | 'ios'>('hidden');

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      // Scoped to the vendor pages only; the dashboard never goes through the worker.
      navigator.serviceWorker.register('/sw.js', { scope: '/v/' }).catch(() => {
        // Offline shell is a nicety; the portal works without it.
      });
    }
    if (isStandalone()) return;
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (dismissed) return;
    if (isIos()) {
      setMode('ios');
      return;
    }
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
      setMode('prompt');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', () => setMode('hidden'));
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, [slug]);

  function dismiss() {
    setMode('hidden');
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Nothing to do: the banner comes back next visit.
    }
  }

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') setMode('hidden');
    setPromptEvent(null);
  }

  if (mode === 'hidden') return null;
  return (
    <div className="mb-6 rounded-md border bg-card p-4 flex items-start gap-3 shadow-xs" role="region" aria-label="تثبيت التطبيق">
      <span className="size-10 rounded-sm bg-primary-soft text-primary-strong flex items-center justify-center shrink-0">
        <Download size={20} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-small font-bold">ثبّت البورتال على موبايلك</p>
        {mode === 'ios' ? (
          <p className="text-caption font-normal text-muted-foreground mt-0.5">
            في سفاري: اضغط <Share size={12} className="inline -translate-y-px" aria-label="مشاركة" /> ثم «إضافة إلى الشاشة الرئيسية».
          </p>
        ) : (
          <p className="text-caption font-normal text-muted-foreground mt-0.5">يفتح كتطبيق من الشاشة الرئيسية بدون متصفح.</p>
        )}
        {mode === 'prompt' && (
          <Button size="sm" className="mt-3" onClick={install}>
            تثبيت التطبيق
          </Button>
        )}
      </div>
      <button type="button" onClick={dismiss} aria-label="إغلاق" className="size-9 -me-2 -mt-1 rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground flex items-center justify-center shrink-0 transition-colors duration-150">
        <X size={16} />
      </button>
    </div>
  );
}
