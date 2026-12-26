import { useState } from 'react';
import { Check, CheckCircle2, Copy, Download, ExternalLink, Smartphone } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { usePWAInstall } from '../hooks/usePWAInstall';
import chromeInstallGuideImg from '../assets/images/chrome_install_guide_1798219742321.jpg';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback textarea di bawah
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Tombol instalasi PWA yang diarahkan khusus melalui Google Chrome agar
 * pembaruan otomatis dan penyimpanan offline lokal berjalan stabil.
 */
export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isChrome, isInApp, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (variant === 'header') {
    if (isInstalled) return null;

    if (isChrome && isInstallable) {
      return (
        <button
          type="button"
          data-testid="pwa-install-header"
          onClick={() => void install()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0D6A56] text-white text-[11px] font-bold hover:bg-[#0A5545] transition-colors shrink-0 whitespace-nowrap"
          title={`Pasang ${BRAND_CONFIG.appName} melalui Google Chrome`}
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Pasang</span>
        </button>
      );
    }

    if (!isChrome) {
      return (
        <>
          <button
            type="button"
            data-testid="pwa-install-chrome-only"
            onClick={() => setShowGuide(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#0D6A56]/40 text-[#0D6A56] dark:text-teal-300 text-[11px] font-bold hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors shrink-0 whitespace-nowrap"
            title="Instalasi khusus melalui Google Chrome"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Buka di Chrome</span>
          </button>
          <ChromeInstallGuideModal
            open={showGuide}
            isChrome={isChrome}
            isInApp={isInApp}
            isIOS={isIOS}
            onClose={() => setShowGuide(false)}
          />
        </>
      );
    }

    return null;
  }

  return (
    <section
      data-testid="pwa-install-card"
      className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Smartphone className="w-4 h-4 text-[#0D6A56] shrink-0" />
          <span>Instalasi Khusus Google Chrome (PWA)</span>
        </div>
        {isInstalled && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0D6A56] dark:text-teal-300 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" /> Terpasang
          </span>
        )}
      </div>

      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
        {isInstalled
          ? `${BRAND_CONFIG.appName} sudah terpasang dan berjalan dalam mode layar penuh offline. Pembaruan fitur diterima otomatis tanpa kehilangan data di perangkat ini.`
          : `Untuk memastikan penyimpanan offline dan pembaruan otomatis berjalan stabil, pemasangan ${BRAND_CONFIG.appName} dilakukan khusus melalui Google Chrome (Android maupun Desktop).`}
      </p>

      {!isInstalled && (
        <div className="flex flex-wrap items-center gap-2">
          {isChrome && isInstallable ? (
            <button
              type="button"
              data-testid="pwa-install-card-btn"
              onClick={() => void install()}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#0D6A56] text-white text-xs font-bold hover:bg-[#0A5545] transition-colors"
            >
              <Download className="w-4 h-4" /> Pasang di Google Chrome
            </button>
          ) : (
            <button
              type="button"
              data-testid="pwa-guide-btn"
              onClick={() => setShowGuide(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#0D6A56] text-white text-xs font-bold hover:bg-[#0A5545] transition-colors"
            >
              {isChrome ? <Download className="w-4 h-4" /> : <ExternalLink className="w-4 h-4" />}
              {isChrome ? 'Cara Pasang di Google Chrome' : 'Buka & Pasang via Google Chrome'}
            </button>
          )}
        </div>
      )}

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Siap dikembangkan ke aplikasi Android (Play Store / TWA) maupun web penuh tanpa mengubah data pengguna.
      </p>

      <ChromeInstallGuideModal
        open={showGuide}
        isChrome={isChrome}
        isInApp={isInApp}
        isIOS={isIOS}
        onClose={() => setShowGuide(false)}
      />
    </section>
  );
}

function ChromeInstallGuideModal({
  open,
  isChrome,
  isInApp,
  isIOS,
  onClose
}: {
  open: boolean;
  isChrome: boolean;
  isInApp: boolean;
  isIOS: boolean;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(window.location.href);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Modal
      open={open}
      title={isChrome ? 'Pasang Aplikasi di Google Chrome' : 'Instalasi Khusus Google Chrome'}
      subtitle="Hanya mendukung pemasangan resmi melalui Google Chrome"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2 w-full">
          {!isChrome && (
            <button
              type="button"
              data-testid="pwa-copy-url-btn"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-[#0D6A56]/40 text-[#0D6A56] dark:text-teal-300 text-xs font-bold hover:bg-teal-50 dark:hover:bg-teal-950/40"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Tautan Tersalin' : 'Salin Tautan'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-xl bg-[#0D6A56] text-white text-xs font-semibold hover:bg-[#0A5545]"
          >
            Mengerti
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
        {!isChrome && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200">
            {isInApp
              ? 'Anda sedang membuka tautan dari browser dalam aplikasi (mis. WhatsApp). Ketuk tombol salin tautan di bawah lalu buka melalui aplikasi Google Chrome.'
              : isIOS
                ? `Pemasangan resmi ${BRAND_CONFIG.appName} diarahkan melalui Google Chrome. Salin tautan ini lalu buka di aplikasi Google Chrome.`
                : 'Browser Anda saat ini bukan Google Chrome. Salin tautan ini dan buka di Google Chrome untuk memasang aplikasi.'}
          </div>
        )}

        <figure className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
          <img
            src={chromeInstallGuideImg}
            alt="Ilustrasi 3 langkah memasang EduSpace ID di Google Chrome"
            className="w-full h-auto object-cover"
          />
          <figcaption className="px-3 py-2 text-[11px] text-center text-slate-600 dark:text-slate-300 border-t border-slate-200/80 dark:border-slate-700/80">
            1. Ketuk titik tiga (⋮) · 2. Pilih Pasang aplikasi · 3. Ikon muncul di layar utama
          </figcaption>
        </figure>

        <ol className="space-y-2 list-decimal list-inside">
          {!isChrome && (
            <li>
              Tekan <strong>Salin Tautan</strong>, lalu buka aplikasi <strong>Google Chrome</strong> dan tempelkan alamatnya.
            </li>
          )}
          <li>
            Pastikan terhubung internet saat pertama kali membuka di <strong>Google Chrome</strong>.
          </li>
          <li>
            Ketuk ikon menu <strong>titik tiga (⋮)</strong> di pojok kanan atas Chrome (atau ikon pasang di bilah alamat pada komputer).
          </li>
          <li>
            Pilih <strong>Pasang aplikasi / Tambahkan ke layar utama</strong> lalu konfirmasi <strong>Pasang</strong>.
          </li>
          <li>
            Ikon <strong>{BRAND_CONFIG.appName}</strong> akan muncul di perangkat Anda dan siap dipakai offline penuh serta menerima update otomatis.
          </li>
        </ol>
      </div>
    </Modal>
  );
}
