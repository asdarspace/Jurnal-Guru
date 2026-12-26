import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Heart,
  KeyRound,
  Lock,
  Maximize2,
  Palette,
  QrCode,
  ShieldCheck,
  Wallet
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { DONATION_CONFIG } from '../config/donation';
import {
  ACCENT_THEMES,
  buildDonationWhatsAppUrl,
  createDefaultAppAccess,
  EXPORT_HEADER_STYLES,
  formatRupiah,
  generateActivationRequestCode,
  isSemiOnlineActive,
  isSupporterUnlocked,
  isValidEmailBasic,
  verifyActivationKey
} from '../domain/supporter';
import { AccentThemeId, DonationRecord, ExportHeaderStyle } from '../types';
import { uid } from '../utils/core';
import { Modal } from '../components/Modal';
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

export function DonasiView({ state, updateState, toast, driveSync }: ViewProps) {
  const access = state.appAccess || createDefaultAppAccess();
  const semiOnline = isSemiOnlineActive(access);
  const supporter = isSupporterUnlocked(access);

  const qrisUnavailable = Boolean(DONATION_CONFIG.qrisInProgress && !DONATION_CONFIG.qrisImageUrl);
  const [emailInput, setEmailInput] = useState(access.linkedEmail || driveSync?.userEmail || '');
  const [selectedTierAmount, setSelectedTierAmount] = useState<number>(DONATION_CONFIG.tiers[1].amount);
  const [customAmount, setCustomAmount] = useState('');
  const [method, setMethod] = useState(qrisUnavailable ? DONATION_CONFIG.accounts[0].label : 'QRIS');
  const [note, setNote] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);
  const [activationOpen, setActivationOpen] = useState(access.donationStatus === 'pending' && !semiOnline);
  const [activationCodeInput, setActivationCodeInput] = useState('');

  const effectiveAmount = useMemo(() => {
    const cleaned = customAmount.replace(/\D/g, '');
    if (cleaned) return Number(cleaned);
    return selectedTierAmount;
  }, [customAmount, selectedTierAmount]);

  const activeRequestCode = useMemo(() => {
    if (emailInput.trim() && isValidEmailBasic(emailInput)) {
      return generateActivationRequestCode(emailInput);
    }
    return access.activationRequestCode;
  }, [emailInput, access.activationRequestCode]);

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

  const handleDownloadQris = async () => {
    if (!DONATION_CONFIG.qrisImageUrl) {
      toast('QRIS resmi sedang dalam proses pembuatan. Silakan gunakan rekening Bank BRI, ShopeePay, atau GoPay.', 'info');
      return;
    }
    const a = document.createElement('a');
    a.href = DONATION_CONFIG.qrisImageUrl;
    a.download = 'qris-eduspace-id.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('Gambar QRIS diunduh');
  };

  const handleActivateSemiOnline = () => {
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!isValidEmailBasic(cleanEmail)) {
      toast('Masukkan email akun Google yang Anda daftarkan terlebih dahulu.', 'warn');
      return;
    }
    if (!activationCodeInput.trim()) {
      toast('Masukkan kode aktivasi dari admin WhatsApp.', 'warn');
      return;
    }
    if (!verifyActivationKey(cleanEmail, activationCodeInput)) {
      toast('Kode aktivasi tidak sesuai dengan email tersebut. Periksa kembali pesan konfirmasi dari admin.', 'err');
      return;
    }
    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      const nextHistory = cur.donationHistory.map(rec =>
        rec.email.toLowerCase() === cleanEmail && rec.status === 'pending'
          ? { ...rec, status: 'verified' as const }
          : rec
      );
      return {
        ...prev,
        appAccess: {
          ...cur,
          mode: 'semi-online',
          linkedEmail: cleanEmail,
          activationRequestCode: generateActivationRequestCode(cleanEmail),
          donationStatus: 'verified',
          donationHistory: nextHistory
        }
      };
    });
    setActivationCodeInput('');
    setActivationOpen(false);
    toast('Mode Semi-Online aktif! Sinkronisasi Google Drive dan penghapusan catatan kaki otomatis telah dibuka.');
  };

  const handleConfirmWhatsApp = () => {
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!isValidEmailBasic(cleanEmail)) {
      toast('Masukkan email akun Google yang valid untuk mengikat permintaan aktivasi.', 'warn');
      return;
    }
    if (!Number.isFinite(effectiveAmount) || effectiveAmount < DONATION_CONFIG.minCustomAmount) {
      toast(`Nominal minimal ${formatRupiah(DONATION_CONFIG.minCustomAmount)}.`, 'warn');
      return;
    }
    const requestCode = generateActivationRequestCode(cleanEmail);
    const record: DonationRecord = {
      id: uid('don'),
      amount: Math.round(effectiveAmount),
      method,
      email: cleanEmail,
      requestCode,
      createdAt: new Date().toISOString(),
      status: 'pending',
      note: note.trim() || undefined,
    };

    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      return {
        ...prev,
        appAccess: {
          ...cur,
          linkedEmail: cleanEmail,
          activationRequestCode: requestCode,
          donationStatus: cur.donationStatus === 'verified' ? 'verified' : 'pending',
          donationHistory: [record, ...cur.donationHistory].slice(0, 30),
        },
      };
    });

    const waUrl = buildDonationWhatsAppUrl({
      adminWa: DONATION_CONFIG.adminWhatsApp,
      email: cleanEmail,
      requestCode,
      amount: effectiveAmount,
      method,
      teacherName: state.profile.nama,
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

    toast('Permintaan dicatat & pesan konfirmasi WhatsApp dibuka.');
  };

  const handleSelectAccent = (themeId: AccentThemeId) => {
    if (!supporter) {
      toast('Tema aksen tambahan terbuka setelah status Pendukung / Semi-Online aktif.', 'info');
      return;
    }
    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      return { ...prev, appAccess: { ...cur, accentTheme: themeId } };
    });
    const label = ACCENT_THEMES.find(t => t.id === themeId)?.label || themeId;
    toast(`Tema aksen diubah ke ${label}`);
  };

  const handleSelectHeaderStyle = (styleId: ExportHeaderStyle) => {
    if (!supporter) {
      toast('Gaya kop ekspor tambahan terbuka setelah status Pendukung / Semi-Online aktif.', 'info');
      return;
    }
    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      return { ...prev, appAccess: { ...cur, exportHeaderStyle: styleId } };
    });
    const label = EXPORT_HEADER_STYLES.find(s => s.id === styleId)?.label || styleId;
    toast(`Gaya kop dokumen: ${label}`);
  };

  const handleToggleHideFooter = (checked: boolean) => {
    if (semiOnline) return;
    if (!supporter) {
      toast('Opsi hapus catatan kaki terbuka bagi Pendukung dan otomatis aktif di Mode Semi-Online.', 'info');
      return;
    }
    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      return { ...prev, appAccess: { ...cur, hideBrandFooter: checked } };
    });
    toast(checked ? 'Catatan kaki nama aplikasi disembunyikan pada ekspor' : 'Catatan kaki nama aplikasi ditampilkan');
  };

  const statusText = semiOnline
    ? 'Mode Semi-Online Aktif'
    : access.donationStatus === 'verified'
      ? 'Pendukung Terverifikasi'
      : access.donationStatus === 'pending'
        ? 'Menunggu Konfirmasi Admin'
        : 'Mode Full Offline (Gratis)';

  return (
    <div className="space-y-5" data-testid="donasi-view">
      {/* Header Status Ringkas */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{BRAND_CONFIG.appName}</span>
              <span aria-hidden="true">·</span>
              <span>{statusText}</span>
              {supporter && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold accent-text">
                    <Award className="w-3.5 h-3.5" /> Pendukung
                  </span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              Pusat Saran &amp; Donasi
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Seluruh fitur inti mengajar tetap gratis 100% secara offline di satu perangkat. Sampaikan saran pengembangan atau kirim donasi sukarela untuk mendukung pembaruan berkelanjutan dan akses multi-perangkat via Google Drive pribadi Anda.
            </p>
          </div>
          <div className="shrink-0 space-y-1.5 md:text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">ID Permintaan Aktivasi</div>
            <div className="flex items-center md:justify-end gap-2">
              <span
                data-testid="donasi-request-code"
                className="font-mono-num text-base font-bold tracking-wide text-slate-900 dark:text-white"
              >
                {activeRequestCode}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy('req', activeRequestCode, 'ID Permintaan')}
                className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                aria-label="Salin ID Permintaan"
                title="Salin ID Permintaan"
              >
                {copiedKey === 'req' ? <Check className="w-4 h-4 accent-text" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            {access.linkedEmail && (
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                {access.linkedEmail}
              </div>
            )}
          </div>
        </div>

        {/* Ringkasan Perbandingan Mode (Hairline dividers, no nested cards) */}
        <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900 dark:text-white">Full Offline · Gratis Selamanya</div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Semua fitur presensi, nilai, jurnal, modul, jadwal, bank soal, dan alat simulasi aktif penuh di 1 perangkat dengan penyimpanan lokal dan backup JSON manual.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold accent-text">Semi-Online Multi-Perangkat · Pasca Konfirmasi Donasi</div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Sinkronisasi lintas perangkat lewat Google Drive pribadi Anda (0 biaya server), bonus tema &amp; gaya kop ekspor, serta catatan kaki nama aplikasi dihapus otomatis pada file hasil unduhan.
            </p>
          </div>
        </div>
      </section>

      {/* Main 2-Column Split: Pembayaran Manual & Konfirmasi WA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: QRIS & Rekening Bank / E-Wallet */}
        <section className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <QrCode className="w-4 h-4 accent-text" /> Pembayaran QRIS
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {DONATION_CONFIG.qrisMerchantName} · {DONATION_CONFIG.qrisNmid}
            </p>
          </div>

          {qrisUnavailable ? (
            <div
              data-testid="qris-in-progress-notice"
              className="p-4 rounded-xl border border-amber-200/90 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-center space-y-1.5"
            >
              <QrCode className="w-8 h-8 mx-auto text-[#C9A227] dark:text-amber-400" />
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                QRIS sedang dalam proses pembuatan
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-xs mx-auto">
                Sementara waktu, Anda dapat mengirim donasi melalui Transfer Bank BRI, ShopeePay, atau GoPay di bawah ini.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-2">
              <img
                src={DONATION_CONFIG.qrisImageUrl}
                alt="QRIS Donasi EduSpace ID"
                referrerPolicy="no-referrer"
                className="w-56 h-56 object-contain rounded-xl border border-slate-200 bg-white"
              />

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="qris-zoom-btn"
                  onClick={() => setQrisZoomOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> Perbesar
                </button>
                <button
                  type="button"
                  data-testid="qris-download-btn"
                  onClick={() => void handleDownloadQris()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh QRIS
                </button>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 accent-text" /> Rekening Bank &amp; E-Wallet
            </h3>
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
                      <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white tracking-wide">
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
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5 accent-text" /> : <Copy className="w-3.5 h-3.5" />}
                      {isCopied ? 'Disalin' : 'Salin'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Form Konfirmasi WhatsApp & Aktivasi Semi-Online */}
        <section className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Heart className="w-4 h-4 accent-text" /> Kirim Saran &amp; Konfirmasi via WhatsApp
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tuliskan saran fitur, pesan, atau konfirmasi donasi Anda di bawah ini untuk membuka pesan WhatsApp siap kirim ke admin.
            </p>
          </div>

          <div className="space-y-4 text-sm">
            <div>
              <label htmlFor="donasi-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Email Akun Google (untuk sinkronisasi Google Drive nanti)
              </label>
              <input
                id="donasi-email"
                data-testid="donasi-email-input"
                type="email"
                value={emailInput}
                onChange={e => setEmailInput(e.target.value)}
                placeholder="nama@gmail.com"
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D6A56]/50"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                ID Permintaan otomatis terikat dengan email ini: <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">{activeRequestCode}</span>
              </p>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                Pilih Nominal Donasi Sukarela
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DONATION_CONFIG.tiers.map(tier => {
                  const active = !customAmount && selectedTierAmount === tier.amount;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      data-testid={`donasi-tier-${tier.amount}`}
                      onClick={() => {
                        setSelectedTierAmount(tier.amount);
                        setCustomAmount('');
                      }}
                      className={`p-3 min-h-[60px] rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-[#0D6A56] accent-soft-bg text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="font-mono-num text-sm font-bold">{formatRupiah(tier.amount)}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{tier.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="donasi-custom" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Nominal Lainnya (opsional)
                </label>
                <input
                  id="donasi-custom"
                  data-testid="donasi-custom-amount"
                  type="text"
                  inputMode="numeric"
                  value={customAmount}
                  onChange={e => setCustomAmount(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="Contoh: 35000"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="donasi-method" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Metode Pembayaran
                </label>
                <select
                  id="donasi-method"
                  data-testid="donasi-method-select"
                  value={method}
                  onChange={e => setMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="QRIS" disabled={qrisUnavailable}>
                    {qrisUnavailable ? 'QRIS (Dalam Proses)' : 'QRIS'}
                  </option>
                  {DONATION_CONFIG.accounts.map(acc => (
                    <option key={acc.id} value={acc.label}>
                      {acc.label} ({acc.kind === 'bank' ? 'Bank' : 'E-Wallet'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="donasi-note" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Saran Fitur / Masukan / Doa
              </label>
              <textarea
                id="donasi-note"
                rows={2}
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Tulis saran pengembangan atau catatan Anda..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white resize-y"
              />
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Nominal dikonfirmasi:{' '}
                <span className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                  {formatRupiah(effectiveAmount)}
                </span>
              </div>
              <button
                type="button"
                data-testid="donasi-wa-submit"
                onClick={handleConfirmWhatsApp}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl accent-btn text-sm font-bold transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-4 h-4" /> Kirim via WhatsApp
              </button>
            </div>

            {access.linkedEmail && driveSync?.userEmail && access.linkedEmail.toLowerCase() !== driveSync.userEmail.toLowerCase() && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                Perhatian: Email terdaftar (<strong>{access.linkedEmail}</strong>) berbeda dengan akun Google Drive yang sedang masuk (<strong>{driveSync.userEmail}</strong>). Pastikan memakai akun yang sama agar sinkronisasi lintas perangkat rapi.
              </div>
            )}

            {access.donationStatus === 'pending' && !semiOnline && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                Status saat ini: <strong>Menunggu Konfirmasi Admin</strong>. Setelah donasi terkonfirmasi via WhatsApp, masukkan kode aktivasi yang dikirim admin di bawah ini untuk mengaktifkan Mode Semi-Online (Google Drive multi-perangkat) untuk email <strong>{access.linkedEmail || emailInput}</strong>.
              </div>
            )}

            {!semiOnline && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <button
                  type="button"
                  data-testid="toggle-activation-box"
                  onClick={() => setActivationOpen(v => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold accent-text hover:underline"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {activationOpen ? 'Tutup kolom kode aktivasi' : 'Sudah punya kode aktivasi dari admin? Aktifkan di sini'}
                </button>
                {activationOpen && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Masukkan kode aktivasi (format <strong>ACT-XXXX-XXXX</strong>) sesuai email akun Google di atas untuk membuka sinkronisasi Google Drive multi-perangkat.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        data-testid="activation-code-input"
                        value={activationCodeInput}
                        onChange={e => setActivationCodeInput(e.target.value.toUpperCase())}
                        placeholder="ACT-XXXX-XXXX"
                        className="flex-1 px-3 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono-num text-xs uppercase tracking-wider text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        data-testid="activation-code-submit"
                        onClick={handleActivateSemiOnline}
                        className="px-4 py-2.5 min-h-[42px] rounded-xl accent-btn text-xs font-bold whitespace-nowrap"
                      >
                        Aktifkan Semi-Online
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bonus Pendukung: Tema Aksen, Gaya Kop & Catatan Kaki Ekspor */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Palette className="w-4 h-4 accent-text" /> Apresiasi &amp; Bonus Pendukung
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {supporter
                ? 'Terima kasih atas dukungan Anda. Seluruh bonus tampilan dan kop dokumen sudah aktif.'
                : 'Pratinjau pilihan tema aksen, gaya kop dokumen ekspor, dan penghapusan catatan kaki merek yang terbuka bagi Pendukung & pengguna Semi-Online.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
            {supporter ? <CheckCircle2 className="w-4 h-4 accent-text" /> : <Lock className="w-4 h-4 text-slate-400" />}
            {supporter ? 'Aktif' : 'Khusus Pendukung / Semi-Online'}
          </span>
        </div>

        {/* 4 Accent Themes */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            4 Tema Aksen Aplikasi &amp; Dokumen Ekspor
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {ACCENT_THEMES.map(theme => {
              const selected = (supporter ? access.accentTheme : 'emerald') === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  data-testid={`accent-theme-${theme.id}`}
                  onClick={() => handleSelectAccent(theme.id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors min-h-[76px] ${
                    selected
                      ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/80'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-md border border-black/10" style={{ backgroundColor: theme.primaryHex }} />
                      <span className="w-3.5 h-5 rounded-md border border-black/10" style={{ backgroundColor: theme.accentHex }} />
                    </div>
                    {selected && <Check className="w-4 h-4 accent-text shrink-0" />}
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{theme.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{theme.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 Export Letterhead Styles */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            3 Gaya Kop Surat Dokumen Resmi (PNG, PDF, Word)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {EXPORT_HEADER_STYLES.map(style => {
              const selected = (supporter ? access.exportHeaderStyle : 'classic') === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  data-testid={`header-style-${style.id}`}
                  onClick={() => handleSelectHeaderStyle(style.id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors space-y-2.5 ${
                    selected
                      ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/80'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {/* Visual mini diagram of letterhead style */}
                  <div
                    className={`p-2.5 rounded-lg bg-white dark:bg-slate-950 ${
                      style.id === 'academic'
                        ? 'border border-slate-200 dark:border-slate-700 bg-teal-50/50 dark:bg-teal-950/30'
                        : 'border border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded bg-slate-200 dark:bg-slate-700 shrink-0" />
                      <div className="flex-1 space-y-1">
                        <div className="h-1.5 w-2/5 mx-auto rounded bg-slate-300 dark:bg-slate-600" />
                        <div className="h-2 w-4/5 mx-auto rounded bg-slate-800 dark:bg-slate-200" />
                      </div>
                    </div>
                    <div
                      className={`mt-2 ${
                        style.id === 'classic'
                          ? 'h-1 border-t-2 border-b border-[#0D6A56]'
                          : style.id === 'minimal'
                            ? 'h-px bg-[#0D6A56]'
                            : 'h-0.5 bg-[#C9A227]'
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{style.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{style.desc}</div>
                    </div>
                    {selected && <Check className="w-4 h-4 accent-text shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hide Brand Footer Control */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Catatan Kaki Nama Aplikasi pada File Unduhan
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xl">
              {semiOnline
                ? 'Mode Semi-Online aktif: catatan kaki nama aplikasi dihapus otomatis pada seluruh file PNG, PDF, PPTX, dan ringkasan WhatsApp.'
                : `Menghapus teks "${BRAND_CONFIG.appName}" di bagian bawah file hasil unduhan. Otomatis aktif bagi pengguna Semi-Online.`}
            </p>
          </div>
          <label className={`inline-flex items-center gap-2 text-xs font-semibold shrink-0 ${semiOnline || supporter ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}>
            <input
              type="checkbox"
              data-testid="toggle-hide-footer"
              checked={semiOnline ? true : Boolean(access.hideBrandFooter && supporter)}
              disabled={semiOnline}
              onChange={e => handleToggleHideFooter(e.target.checked)}
            />
            {semiOnline ? 'Otomatis Dihapus' : 'Hapus Catatan Kaki'}
          </label>
        </div>
      </section>

      {/* Riwayat Permintaan Donasi & Transparansi */}
      <section className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 accent-text" /> Riwayat Permintaan &amp; Transparansi
        </h2>

        {access.donationHistory.length === 0 ? (
          <div className="py-5 text-center text-xs text-slate-500 dark:text-slate-400 border-y border-slate-100 dark:border-slate-800">
            Belum ada riwayat konfirmasi donasi di perangkat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-semibold">Tanggal</th>
                  <th className="py-2 pr-3 font-semibold">ID Permintaan</th>
                  <th className="py-2 pr-3 font-semibold">Email</th>
                  <th className="py-2 pr-3 font-semibold">Metode</th>
                  <th className="py-2 pr-3 font-semibold text-right">Nominal</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {access.donationHistory.map(rec => (
                  <tr key={rec.id} className="text-slate-800 dark:text-slate-200">
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono-num">
                      {new Date(rec.createdAt).toLocaleDateString('id-ID')}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono-num font-semibold">
                      {rec.requestCode}
                    </td>
                    <td className="py-2.5 pr-3 max-w-[200px] truncate">{rec.email}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{rec.method}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-right font-mono-num font-semibold">
                      {formatRupiah(rec.amount)}
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      {rec.status === 'verified'
                        ? 'Terverifikasi'
                        : rec.status === 'pending'
                          ? 'Menunggu Konfirmasi'
                          : 'Draf'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {DONATION_CONFIG.transparencyNote}
        </p>
      </section>

      {/* Fullscreen QRIS Zoom Modal */}
      <Modal
        open={qrisZoomOpen}
        title="QRIS Donasi"
        subtitle={`${DONATION_CONFIG.qrisMerchantName} · ${DONATION_CONFIG.qrisNmid}`}
        onClose={() => setQrisZoomOpen(false)}
        footer={
          <button
            type="button"
            onClick={() => void handleDownloadQris()}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl accent-btn text-xs font-bold"
          >
            <Download className="w-4 h-4" /> Unduh QRIS
          </button>
        }
      >
        <div className="flex flex-col items-center gap-3 py-3">
          {DONATION_CONFIG.qrisImageUrl && (
            <img
              src={DONATION_CONFIG.qrisImageUrl}
              alt="QRIS Donasi EduSpace ID diperbesar"
              referrerPolicy="no-referrer"
              className="w-72 h-72 sm:w-80 sm:h-80 object-contain rounded-xl border border-slate-200 bg-white"
            />
          )}
          <p className="text-xs text-center text-slate-500 dark:text-slate-400">
            Pindai menggunakan aplikasi bank atau e-wallet Anda, lalu lanjutkan konfirmasi via WhatsApp.
          </p>
        </div>
      </Modal>
    </div>
  );
}
