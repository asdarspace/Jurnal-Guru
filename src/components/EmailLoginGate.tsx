import { useState } from 'react';
import { BRAND_CONFIG } from '../config/brand';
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
      <div className="w-full max-w-md rounded-3xl bg-white/95 dark:bg-[#0F1922]/95 border border-slate-200/80 dark:border-slate-700/70 shadow-xl p-8 sm:p-10 space-y-7 text-center">
        <div className="flex justify-center">
          <Logo size={108} rounded="2xl" />
        </div>

        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Selamat Datang di {BRAND_CONFIG.appName}
        </h1>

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
