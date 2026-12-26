import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  Cloud,
  HeartHandshake,
  Home,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  Smartphone,
  Sun,
  User
} from 'lucide-react';
import { EmailLoginGate } from './components/EmailLoginGate';
import { Logo } from './components/Logo';
import { BRAND_CONFIG } from './config/brand';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { MediaViewer } from './components/MediaViewer';
import { Modal } from './components/Modal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ToastStack } from './components/Toast';
import { buildNotifications } from './domain/calculations';
import { useDriveAutoSync } from './hooks/useDriveAutoSync';
import { loadAppState, resetAppDatabase, saveAppState } from './storage/db';
import { getDefaultState } from './storage/seed';
import { AppState, MediaPreview, ToastMessage, ViewId } from './types';
import { uid } from './utils/core';
import { OfficialDocumentData } from './utils/officialExport';
import { createDefaultAppAccess, upsertKnownAccount } from './domain/supporter';
import { BerandaView } from './views/BerandaView';

// Pemuatan bertahap agar bundle awal ringan & cepat dibuka di perangkat seluler
const ShareModal = lazy(() => import('./components/ShareModal').then(m => ({ default: m.ShareModal })));
const AlatView = lazy(() => import('./views/AlatView').then(m => ({ default: m.AlatView })));
const DonasiView = lazy(() => import('./views/DonasiView').then(m => ({ default: m.DonasiView })));
const JadwalView = lazy(() => import('./views/JadwalView').then(m => ({ default: m.JadwalView })));
const JurnalView = lazy(() => import('./views/JurnalView').then(m => ({ default: m.JurnalView })));
const KasusView = lazy(() => import('./views/KasusView').then(m => ({ default: m.KasusView })));
const ModulView = lazy(() => import('./views/ModulView').then(m => ({ default: m.ModulView })));
const NilaiView = lazy(() => import('./views/NilaiView').then(m => ({ default: m.NilaiView })));
const NotifikasiView = lazy(() => import('./views/NotifikasiView').then(m => ({ default: m.NotifikasiView })));
const PoinView = lazy(() => import('./views/PoinView').then(m => ({ default: m.PoinView })));
const PresensiView = lazy(() => import('./views/PresensiView').then(m => ({ default: m.PresensiView })));
const ProfilView = lazy(() => import('./views/ProfilView').then(m => ({ default: m.ProfilView })));
const SoalView = lazy(() => import('./views/SoalView').then(m => ({ default: m.SoalView })));

const VIEW_TITLES: Record<ViewId, string> = {
  beranda: BRAND_CONFIG.appName,
  presensi: 'Presensi & Data Murid',
  nilai: 'Buku Nilai & Leger',
  jurnal: 'Jurnal Mengajar',
  modul: 'Materi, RPM & CP/TP/ATP',
  jadwal: 'Jadwal, Agenda & Piket',
  poin: 'Poin Perilaku',
  kasus: 'Kasus & BK',
  soal: 'Tugas & Bank Soal',
  alat: 'Alat & Simulasi Mengajar',
  wali: 'Jadwal, Agenda & Piket',
  cptpatp: 'Materi, RPM & CP/TP/ATP',
  notifikasi: 'Notifikasi',
  profil: 'Profil & Lembaga',
  donasi: 'Donasi Sukarela'
};

export default function App() {
  const [state, setState] = useState<AppState>(() => getDefaultState());
  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState<ViewId>('beranda');
  const [media, setMedia] = useState<MediaPreview | null>(null);
  const [shareDoc, setShareDoc] = useState<OfficialDocumentData | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [kasusUnlocked, setKasusUnlocked] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const lockTimerRef = useRef<number | null>(null);

  // Load persisted IndexedDB state on mount
  useEffect(() => {
    let active = true;
    loadAppState().then(loaded => {
      if (active) {
        setState(loaded);
        setHydrated(true);
      }
    });
    return () => { active = false; };
  }, []);

  // Persist to IndexedDB on change (debounced gently)
  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      void saveAppState(state);
    }, 150);
    return () => window.clearTimeout(t);
  }, [state, hydrated]);

  // Apply dark mode, large text, and user-chosen accent theme on <html> (free for all users)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
    document.documentElement.classList.toggle('large-text', state.settings.largeText);
    const activeAccent = state.appAccess?.accentTheme || 'emerald';
    document.documentElement.setAttribute('data-accent', activeAccent);
  }, [state.theme, state.settings.largeText, state.appAccess?.accentTheme]);

  // Auto-lock Kasus & BK after 2 minutes in background
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && kasusUnlocked) {
        lockTimerRef.current = window.setTimeout(() => setKasusUnlocked(false), 120000);
      } else if (!document.hidden && lockTimerRef.current) {
        window.clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [kasusUnlocked]);

  const toast = useCallback(
    (
      text: string,
      type: 'ok' | 'err' | 'info' | 'warn' = 'ok',
      undo?: { label?: string; fn: () => void }
    ) => {
      const id = uid('t');
      setToasts(prev => [...prev.slice(-2), { id, text, type, undoLabel: undo?.label, onUndo: undo?.fn }]);
      window.setTimeout(() => {
        setToasts(prev => prev.filter(x => x.id !== id));
      }, 3200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(x => x.id !== id));
  }, []);

  const updateState = useCallback((updater: (prev: AppState) => AppState) => {
    setState(prev => updater(prev));
  }, []);

  const driveSync = useDriveAutoSync({ state, hydrated, updateState, toast });
  const hasRegisteredEmail = Boolean(state.appAccess?.linkedEmail && state.appAccess.linkedEmail.includes('@'));
  const notifCount = buildNotifications(state, kasusUnlocked).length;
  const viewProps = { state, updateState, navigate: setView, toast, openMedia: setMedia, openShare: setShareDoc, kasusUnlocked, setKasusUnlocked, driveSync };

  const handleGoogleFirstLogin = useCallback(async () => {
    const res = await driveSync.connectGoogleDrive({ acceptDisclaimer: true });
    if (res?.email) {
      updateState(prev => {
        const cur = prev.appAccess || createDefaultAppAccess();
        const knownAccounts = upsertKnownAccount(cur.knownAccounts, res.email, prev.profile.nama);
        return {
          ...prev,
          appAccess: {
            ...cur,
            mode: 'semi-online',
            linkedEmail: res.email,
            disclaimerAcceptedAt: cur.disclaimerAcceptedAt || new Date().toISOString(),
            knownAccounts,
          },
        };
      });
    }
    return res;
  }, [driveSync, updateState]);

  const handleHeaderLogoutKeepData = useCallback(async () => {
    setConfirmLogoutOpen(false);
    if (driveSync.hasToken) {
      await driveSync.disconnectGoogleDrive();
    }
    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      return {
        ...prev,
        appAccess: {
          ...cur,
          linkedEmail: '',
        },
      };
    });
    toast('Berhasil keluar dari akun. Data lokal tetap aman di perangkat.', 'info');
  }, [driveSync, toast, updateState]);

  const handleHeaderLogoutClear = useCallback(async () => {
    setConfirmLogoutOpen(false);
    if (driveSync.hasToken) {
      await driveSync.disconnectGoogleDrive();
    }
    const fresh = await resetAppDatabase();
    updateState(() => fresh);
    toast('Akun keluar & data lokal perangkat telah dibersihkan.', 'info');
  }, [driveSync, toast, updateState]);

  const renderView = () => {
    switch (view) {
      case 'presensi': return <PresensiView {...viewProps} />;
      case 'nilai': return <NilaiView {...viewProps} />;
      case 'jurnal': return <JurnalView {...viewProps} />;
      case 'modul': return <ModulView {...viewProps} defaultSection="modul" />;
      case 'cptpatp': return <ModulView {...viewProps} defaultSection="cptpatp" />;
      case 'jadwal': return <JadwalView {...viewProps} defaultMode="list" />;
      case 'wali': return <JadwalView {...viewProps} defaultMode="piket" />;
      case 'poin': return <PoinView {...viewProps} />;
      case 'kasus': return <KasusView {...viewProps} />;
      case 'soal': return <SoalView {...viewProps} />;
      case 'alat': return <AlatView {...viewProps} />;
      case 'notifikasi': return <NotifikasiView {...viewProps} />;
      case 'profil': return <ProfilView {...viewProps} />;
      case 'donasi': return <DonasiView {...viewProps} />;
      default: return <BerandaView {...viewProps} />;
    }
  };

  const isPhoneFrame = state.settings.desktopFrame === 'phone';

  if (!hydrated) {
    return (
      <div className="min-h-[100dvh] aurora-canvas flex items-center justify-center p-6 text-sm text-slate-600 dark:text-slate-300">
        Memuat {BRAND_CONFIG.appName}...
      </div>
    );
  }

  if (!hasRegisteredEmail) {
    return (
      <>
        <EmailLoginGate
          onGoogleLogin={handleGoogleFirstLogin}
          toast={toast}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className={isPhoneFrame ? 'min-h-[100dvh] bg-slate-200 dark:bg-slate-950 py-1' : 'min-h-[100dvh] aurora-canvas'}>
      <div className={`${isPhoneFrame ? 'phone-frame aurora-canvas flex flex-col' : 'min-h-[100dvh] flex flex-col'}`}>
        {/* Top App Bar */}
        <header className="app-header sticky top-0 z-30 min-h-14 safe-px sm:px-5 bg-white/80 dark:bg-[#0F1922]/80 backdrop-blur-lg border-b border-slate-200/75 dark:border-slate-700/50 flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            {view !== 'beranda' ? (
              <button
                type="button"
                onClick={() => setView('beranda')}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100/80 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 shrink-0"
                aria-label="Kembali ke Beranda"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <Logo size={36} customDataUrl={state.profile.logoDataUrl} rounded="xl" />
            )}
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-[13px] sm:text-base leading-tight truncate text-slate-900 dark:text-slate-100">
                {VIEW_TITLES[view]}
              </div>
              {view === 'beranda' && (
                <div className="text-[10px] sm:text-[11px] accent-text font-semibold truncate">
                  {BRAND_CONFIG.tagline}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              data-testid="header-donasi-btn"
              onClick={() => setView('donasi')}
              title="Donasi Sukarela"
              aria-label="Donasi Sukarela"
              className={`min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                view === 'donasi'
                  ? 'border-[#C9A227] bg-amber-50 dark:bg-amber-950/50 text-[#C9A227]'
                  : 'border-[#C9A227]/45 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 text-[#C9A227]'
              }`}
            >
              <HeartHandshake className="w-4 h-4 text-[#C9A227] dark:text-amber-400 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() =>
                updateState(p => ({
                  ...p,
                  settings: { ...p.settings, desktopFrame: p.settings.desktopFrame === 'phone' ? 'full' : 'phone' }
                }))
              }
              className="hidden md:flex min-w-[38px] min-h-[38px] rounded-xl items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Ubah mode layar Penuh / Bingkai HP"
              aria-label="Mode Bingkai HP"
            >
              <Smartphone className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="header-sync-btn"
              onClick={() => void driveSync.syncNow({ interactive: true })}
              className="relative min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#0D6A56] dark:text-teal-300"
              title={
                driveSync.status === 'syncing'
                  ? 'Menyinkronkan ke Google Drive...'
                  : driveSync.status === 'offline'
                    ? 'Offline — sambungkan internet lalu ketuk untuk sinkron manual'
                    : driveSync.status === 'needs-auth'
                      ? 'Hubungkan Google Drive untuk sinkronisasi manual'
                      : driveSync.status === 'conflict'
                        ? 'Ada pembaruan di Google Drive'
                        : driveSync.status === 'error'
                          ? 'Sinkronisasi gagal — ketuk untuk mencoba lagi'
                          : 'Sinkronisasi manual ke Google Drive'
              }
              aria-label="Sinkronisasi manual Google Drive"
            >
              <RefreshCw className={`w-4 h-4 ${driveSync.status === 'syncing' ? 'animate-spin' : ''}`} />
              {(driveSync.status === 'pending' ||
                driveSync.status === 'offline' ||
                driveSync.status === 'needs-auth' ||
                driveSync.status === 'conflict' ||
                driveSync.status === 'error') && (
                <span
                  className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-white dark:ring-[#0F1922] ${
                    driveSync.status === 'error' || driveSync.status === 'conflict'
                      ? 'bg-rose-500'
                      : 'bg-amber-500'
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
            <button
              type="button"
              data-testid="header-auth-btn"
              onClick={() => {
                if (driveSync.hasToken) {
                  setConfirmLogoutOpen(true);
                } else {
                  driveSync.setConnectModalOpen(true);
                }
              }}
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title={driveSync.hasToken ? 'Keluar Akun (Logout)' : 'Masuk dengan Google (Login)'}
              aria-label={driveSync.hasToken ? 'Keluar Akun (Logout)' : 'Masuk dengan Google (Login)'}
            >
              {driveSync.hasToken ? (
                <LogOut className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              ) : (
                <LogIn className="w-4 h-4 text-[#0D6A56] dark:text-teal-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => updateState(p => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }))}
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Ganti tema Terang / Gelap"
              aria-label="Ganti tema"
            >
              {state.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className={`app-main flex-1 w-full ${isPhoneFrame ? 'app-main--phone max-w-full px-3 pt-3' : 'max-w-7xl mx-auto safe-px sm:px-5 lg:px-6 pt-3.5 sm:pt-5'}`}>
          <Suspense
            fallback={
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Memuat halaman...
              </div>
            }
          >
            {renderView()}
          </Suspense>
        </main>

        {/* Bottom 4-Tab Navigation Bar */}
        <nav
          className={`app-bottom-nav safe-pb-nav ${isPhoneFrame ? 'sticky bottom-0' : 'fixed bottom-0 left-0 right-0'} z-40 min-h-16 bg-white/88 dark:bg-[#0F1922]/88 backdrop-blur-lg border-t border-slate-200/75 dark:border-slate-700/50 no-print`}
          aria-label="Navigasi utama"
        >
          <div className="app-bottom-nav-inner max-w-7xl mx-auto h-16 grid grid-cols-4 items-center">
            {[
              { id: 'beranda' as ViewId, label: 'Beranda', icon: Home },
              { id: 'jadwal' as ViewId, label: 'Jadwal', icon: CalendarClock },
              { id: 'notifikasi' as ViewId, label: 'Notifikasi', icon: Bell, badge: notifCount },
              { id: 'profil' as ViewId, label: 'Profil', icon: User }
            ].map(tab => {
              const Icon = tab.icon;
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`nav-${tab.id}`}
                  onClick={() => setView(tab.id)}
                  className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                    active ? 'accent-text' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {Boolean(tab.badge && tab.badge > 0) && (
                      <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute top-0 w-10 h-0.5 rounded-full" style={{ backgroundColor: 'var(--accent-primary)' }} />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Fullscreen Media Viewer */}
      <MediaViewer media={media} onClose={() => setMedia(null)} />

      {/* Universal Official Share Modal (Lazy loaded on demand) */}
      {shareDoc && (
        <Suspense fallback={null}>
          <ShareModal
            doc={shareDoc}
            onClose={() => setShareDoc(null)}
            toast={toast}
            appAccess={state.appAccess}
          />
        </Suspense>
      )}

      {/* Google Drive Connect Modal (Semi-Online) */}
      <Modal
        open={driveSync.connectModalOpen}
        title="Hubungkan Google Drive"
        subtitle="Sinkronisasi manual lintas perangkat ke Google Drive pribadi Anda"
        onClose={() => driveSync.setConnectModalOpen(false)}
      >
        <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/60">
            <Cloud className="w-5 h-5 text-[#0D6A56] dark:text-teal-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">Penyimpanan Pribadi &amp; Sinkron Manual</div>
              <p>
                Data tersimpan otomatis di perangkat Anda. Ketuk ikon <strong>Sinkron</strong> di atas kapan saja saat online untuk menyinkronkan ke file{' '}
                <strong>eduspace-id-sync.json</strong> di Google Drive pribadi Anda.
              </p>
            </div>
          </div>
          {driveSync.errorMessage && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
              {driveSync.errorMessage}
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => driveSync.setConnectModalOpen(false)}
              className="px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200"
            >
              Nanti Saja
            </button>
            <GoogleSignInButton
              onClick={() => void driveSync.connectGoogleDrive()}
              label="Masuk dengan Google Drive"
            />
          </div>
        </div>
      </Modal>

      {/* Google Drive Conflict Confirmation Modal */}
      <Modal
        open={Boolean(driveSync.conflict)}
        title="Data Lebih Baru Ditemukan di Google Drive"
        subtitle="Pilih versi data yang ingin dipertahankan"
        onClose={() => void driveSync.resolveConflict('cancel')}
      >
        <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            File sinkronisasi di Google Drive diperbarui pada{' '}
            <strong>
              {driveSync.conflict?.remoteMeta.modifiedTime
                ? new Date(driveSync.conflict.remoteMeta.modifiedTime).toLocaleString('id-ID')
                : '-'}
            </strong>
            . Untuk mencegah data tertimpa tanpa sengaja, silakan pilih tindakan berikut:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="drive-conflict-pull"
              onClick={() => void driveSync.resolveConflict('pull')}
              className="px-4 py-3 rounded-xl bg-[#0D6A56] text-white font-bold hover:bg-[#0A5545] transition-colors text-left"
            >
              <div>Pakai Data Google Drive</div>
              <div className="text-[11px] font-normal text-teal-100 mt-0.5">
                Perbarui data perangkat ini dari cloud
              </div>
            </button>
            <button
              type="button"
              data-testid="drive-conflict-push"
              onClick={() => void driveSync.resolveConflict('push')}
              className="px-4 py-3 rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 font-bold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors text-left"
            >
              <div>Timpa dengan Data Perangkat</div>
              <div className="text-[11px] font-normal text-amber-800 dark:text-amber-200 mt-0.5">
                Unggah data lokal saat ini ke cloud
              </div>
            </button>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void driveSync.resolveConflict('cancel')}
              className="px-3.5 py-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
            >
              Batal
            </button>
          </div>
        </div>
      </Modal>

      {/* Header Logout Confirmation Modal */}
      <Modal
        open={confirmLogoutOpen}
        title="Keluar dari Akun"
        subtitle={driveSync.userEmail || state.appAccess?.linkedEmail || ''}
        onClose={() => setConfirmLogoutOpen(false)}
      >
        <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            Pilih apakah Anda ingin menyimpan data lokal di perangkat ini atau sekaligus membersihkan data lokal (disarankan pada perangkat bersama).
          </p>
          <div className="flex flex-col sm:flex-row justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleHeaderLogoutKeepData()}
              className="px-4 py-2.5 rounded-xl accent-btn font-bold"
            >
              Keluar (Simpan Data Lokal)
            </button>
            <button
              type="button"
              onClick={() => void handleHeaderLogoutClear()}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              Keluar &amp; Hapus Data Lokal
            </button>
          </div>
        </div>
      </Modal>

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />

      {/* Toast Stack */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
