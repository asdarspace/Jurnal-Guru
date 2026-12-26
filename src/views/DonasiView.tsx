import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  QrCode,
  Wallet
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { DONATION_CONFIG } from '../config/donation';
import { buildDonationWhatsAppUrl, formatRupiah } from '../domain/supporter';
import { ViewProps } from './viewTypes';

async function copySafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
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

export function DonasiView({ toast }: ViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedAmount, setSelectedAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');

  const qrisUnavailable = Boolean(DONATION_CONFIG.qrisInProgress && !DONATION_CONFIG.qrisImageUrl);

  const handleCopy = async (key: string, value: string, label: string) => {
    const ok = await copySafe(value);
    if (ok) {
      setCopiedKey(key);
      toast(`${label} disalin`);
      window.setTimeout(() => setCopiedKey(k => (k === key ? null : k)), 1800);
    } else {
      toast('Gagal menyalin otomatis. Silakan salin manual.', 'warn');
    }
  };

  const handleOpenWhatsApp = () => {
    const waUrl = buildDonationWhatsAppUrl({
      adminWa: DONATION_CONFIG.adminWhatsApp,
      amount: selectedAmount || undefined,
      note,
      appName: BRAND_CONFIG.appName,
    });
    const anchor = document.createElement('a');
    anchor.href = waUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5" data-testid="donasi-view">
      {/* Pesan Donasi Singkat, Jelas, Padat, Ramah */}
      <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-center sm:text-left">
        <div className="inline-flex items-center gap-2 text-xs font-semibold accent-text">
          <Heart className="w-4 h-4 shrink-0" />
          <span>{BRAND_CONFIG.appName} · Murni Donasi Sukarela</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Dukung Pengembangan {BRAND_CONFIG.appName}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {DONATION_CONFIG.shortMessage}
        </p>
      </section>

      {/* Rekening Bank, E-Wallet & Status QRIS */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Wallet className="w-4 h-4 accent-text" /> Rekening Bank &amp; E-Wallet
        </h2>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {DONATION_CONFIG.accounts.map(acc => {
            const rawDigits = acc.accountNumber.replace(/\s+/g, '');
            const isCopied = copiedKey === acc.id;
            return (
              <div key={acc.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {acc.label} · {acc.kind === 'bank' ? 'Transfer Bank' : 'E-Wallet'}
                  </div>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-wide">
                    {acc.accountNumber}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    a.n. {acc.accountHolder}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`copy-acc-${acc.id}`}
                  onClick={() => void handleCopy(acc.id, rawDigits, `Nomor ${acc.label}`)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  {isCopied ? <Check className="w-3.5 h-3.5 accent-text" /> : <Copy className="w-3.5 h-3.5" />}
                  {isCopied ? 'Disalin' : 'Salin'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          {qrisUnavailable ? (
            <div
              data-testid="qris-in-progress-notice"
              className="flex items-center gap-3 p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-xs text-slate-700 dark:text-slate-200"
            >
              <QrCode className="w-5 h-5 text-[#C9A227] dark:text-amber-400 shrink-0" />
              <span>
                QRIS sedang dalam proses pembuatan. Sementara waktu dapat melalui BRI, ShopeePay, atau GoPay di atas.
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-2">
              <img
                src={DONATION_CONFIG.qrisImageUrl}
                alt={`QRIS Donasi ${BRAND_CONFIG.appName}`}
                referrerPolicy="no-referrer"
                className="w-56 h-56 object-contain rounded-xl border border-slate-200 bg-white"
              />
            </div>
          )}
        </div>
      </section>

      {/* Pesan / Sapaan Opsional via WhatsApp (Tanpa Aktivasi & Tanpa Email) */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Kirim Pesan atau Saran (Opsional)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ingin menyapa atau mengirim saran untuk {BRAND_CONFIG.appName}? Tidak diperlukan konfirmasi maupun aktivasi apa pun.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {DONATION_CONFIG.suggestedAmounts.map(amount => {
            const active = selectedAmount === amount;
            return (
              <button
                key={amount}
                type="button"
                onClick={() => setSelectedAmount(prev => (prev === amount ? null : amount))}
                className={`px-3 py-2.5 min-h-[42px] rounded-xl border font-mono-num text-xs font-bold transition-colors ${
                  active
                    ? 'border-[#0D6A56] accent-soft-bg text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                {formatRupiah(amount)}
              </button>
            );
          })}
        </div>

        <textarea
          rows={2}
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Tulis pesan atau saran singkat (opsional)..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white resize-y"
        />

        <div className="flex justify-end">
          <button
            type="button"
            data-testid="donasi-wa-submit"
            onClick={handleOpenWhatsApp}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl accent-btn text-sm font-bold transition-colors"
          >
            <ExternalLink className="w-4 h-4" /> Hubungi via WhatsApp
          </button>
        </div>
      </section>
    </div>
  );
}
