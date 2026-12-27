import { useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { GoogleSignInButton } from './GoogleSignInButton';
import { Logo } from './Logo';

interface EmailLoginGateProps {
  onGoogleLogin: () => Promise<{ email: string } | null>;
  toast: (text: string, type?: 'ok' | 'err' | 'info' | 'warn') => void;
}

export function EmailLoginGate({
  onGoogleLogin,
  toast,
}: EmailLoginGateProps) {
  const isOnline = useOnlineStatus();
  const [googleBusy, setGoogleBusy] = useState(false);

  const handleGoogleClick = async () => {
    if (!isOnline) {
      toast('Perangkat sedang offline. Silakan hubungkan internet untuk masuk dengan Google.', 'info');
      return;
    }
    setGoogleBusy(true);
    try {
      await onGoogleLogin();
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      data-testid="email-login-gate"
      className="min-h-[100dvh] aurora-canvas flex items-center justify-center p-4 sm:p-6"
    >
      <div className="w-full max-w-md rounded-3xl bg-white/95 dark:bg-[#0F1922]/95 border border-slate-200/80 dark:border-slate-700/70 shadow-xl p-7 sm:p-10 space-y-6 text-center">
        <div className="flex justify-center">
          <Logo size={96} rounded="2xl" />
        </div>

        <div className="space-y-2.5">
          <h1 className="text-xl sm:text-[22px] font-extrabold tracking-tight leading-snug text-slate-900 dark:text-white">
            Selamat Datang Bapak/Ibu Guru Hebat!
          </h1>
          <p className="text-xs sm:text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-300 max-w-xs mx-auto">
            Kelola kelas, jadwal, dan catatan siswa lebih rapi tanpa ribet.
          </p>
        </div>

        <GoogleSignInButton
          onClick={() => void handleGoogleClick()}
          disabled={googleBusy}
          label={
            googleBusy
              ? 'Menghubungkan Google...'
              : 'Masuk dengan Google (Sinkron Google Drive)'
          }
          className="w-full"
        />
      </div>
    </div>
  );
}
