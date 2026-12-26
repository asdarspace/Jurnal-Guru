import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Mendeteksi browser Google Chrome (Android / Desktop / iOS Chrome), serta
 * membedakannya dari browser lain dan in-app browser (WhatsApp, Instagram, dsb.).
 */
function detectGoogleChrome(): { isChrome: boolean; isInApp: boolean; isIOS: boolean } {
  if (typeof navigator === 'undefined') {
    return { isChrome: true, isInApp: false, isIOS: false };
  }
  const ua = navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isInApp =
    /fban|fbav|instagram|line\/|micromessenger|tiktok|bytedance|whatsapp|telegram|snapchat|; wv\)/.test(ua);

  const isOtherBrowser =
    /edg\/|edga\/|edgios\/|opr\/|opera|samsungbrowser|ucbrowser|firefox|fxios|duckduckgo|yabrowser|puffin|whale|vivaldi|silk\//.test(
      ua
    );
  const isBrave = Boolean((navigator as unknown as { brave?: unknown }).brave);
  const hasChromeToken = /chrome\/|crios\//.test(ua);

  return {
    isChrome: hasChromeToken && !isOtherBrowser && !isInApp && !isBrave,
    isInApp,
    isIOS
  };
}

/**
 * Melacak status instalasi PWA, mode standalone, dan kebijakan instalasi khusus Google Chrome.
 */
export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [browserInfo, setBrowserInfo] = useState(() => detectGoogleChrome());

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);
    setBrowserInfo(detectGoogleChrome());

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      // Hanya simpan prompt instalasi apabila dibuka di Google Chrome
      if (detectGoogleChrome().isChrome) {
        setDeferredPrompt(e as BeforeInstallPromptEvent);
      }
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt || !browserInfo.isChrome) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt) && browserInfo.isChrome,
    isInstalled,
    isChrome: browserInfo.isChrome,
    isInApp: browserInfo.isInApp,
    isIOS: browserInfo.isIOS,
    install
  };
}
