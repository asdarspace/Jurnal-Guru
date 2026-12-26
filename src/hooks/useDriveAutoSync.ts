import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearDriveAccessToken,
  downloadStateFromDrive,
  DriveAuthError,
  DriveFileMeta,
  findSyncFile,
  getDriveAccessToken,
  signInGoogleDrive,
  signOutGoogleDrive,
  subscribeDriveAuth,
  uploadStateToDrive
} from '../services/googleDriveSync';
import { normalizeState } from '../storage/db';
import { createDefaultAppAccess, isSemiOnlineActive } from '../domain/supporter';
import { AppState } from '../types';

export type DriveSyncStatus =
  | 'idle'
  | 'offline'
  | 'needs-auth'
  | 'syncing'
  | 'synced'
  | 'pending'
  | 'conflict'
  | 'error';

export interface DriveConflictInfo {
  remoteMeta: DriveFileMeta;
  remoteState: AppState;
  localModifiedAt?: string;
}

export interface DriveSyncController {
  status: DriveSyncStatus;
  isOnline: boolean;
  isAuthenticated: boolean;
  hasToken: boolean;
  userEmail: string;
  lastSyncedAt?: string;
  errorMessage: string | null;
  hasPendingChanges: boolean;
  conflict: DriveConflictInfo | null;
  connectModalOpen: boolean;
  setConnectModalOpen: (open: boolean) => void;
  connectGoogleDrive: (opts?: { acceptDisclaimer?: boolean }) => Promise<{ email: string } | null>;
  disconnectGoogleDrive: () => Promise<void>;
  syncNow: (opts?: { interactive?: boolean }) => Promise<void>;
  resolveConflict: (choice: 'pull' | 'push' | 'cancel') => Promise<void>;
}

interface UseDriveAutoSyncOptions {
  state: AppState;
  hydrated: boolean;
  updateState: (updater: (prev: AppState) => AppState) => void;
  toast: (text: string, type?: 'ok' | 'err' | 'info' | 'warn') => void;
}

// Sinkronisasi Google Drive hanya dijalankan secara manual atas klik pengguna.

function extractStatePayload(raw: unknown): AppState {
  if (raw && typeof raw === 'object' && 'data' in raw && (raw as { data?: unknown }).data) {
    return normalizeState((raw as { data: unknown }).data);
  }
  return normalizeState(raw);
}

/**
 * Mengelola penyimpanan offline-first (IndexedDB) + sinkronisasi otomatis ke Google Drive pribadi
 * khusus pengguna Mode Semi-Online:
 * - Perubahan saat offline otomatis ditandai tertunda (dirty).
 * - Saat internet aktif kembali, sinkronisasi berjalan otomatis jika sesi Google Drive aktif.
 * - Pengguna juga dapat menekan ikon Sinkron secara manual kapan saja.
 * - Jika file Drive lebih baru dari sinkronisasi lokal terakhir, konfirmasi konflik ditampilkan.
 */
export function useDriveAutoSync({
  state,
  hydrated,
  updateState,
  toast
}: UseDriveAutoSyncOptions): DriveSyncController {
  const semiOnline = isSemiOnlineActive(state.appAccess);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [userEmail, setUserEmail] = useState(() => state.appAccess?.driveAccountEmail || '');
  const [hasToken, setHasToken] = useState(() => Boolean(getDriveAccessToken()));
  const [status, setStatus] = useState<DriveSyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<DriveConflictInfo | null>(null);
  const [connectModalOpen, setConnectModalOpen] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const hydratedOnceRef = useRef(false);
  const syncingRef = useRef(false);
  const skipNextDirtyRef = useRef(true);
  const dirtyRef = useRef(Boolean(state.appAccess?.localDirtyAt));

  // Sync Firebase auth subscription (keeps user email in view; token stays strictly in memory)
  useEffect(() => {
    const unsub = subscribeDriveAuth(user => {
      if (user?.email) {
        setUserEmail(user.email);
      } else {
        setHasToken(false);
      }
    });
    return unsub;
  }, []);

  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setErrorMessage(null);
    };
    const handleOffline = () => {
      setIsOnline(false);
      if (semiOnline) {
        setStatus('offline');
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [semiOnline]);

  // Helper: execute upload + metadata update
  const performUpload = useCallback(
    async (accessToken: string, existingFileId?: string, silent = false) => {
      const current = stateRef.current;
      const cleanState: AppState = {
        ...current,
        appAccess: current.appAccess
          ? { ...current.appAccess, localDirtyAt: undefined }
          : createDefaultAppAccess()
      };
      const meta = await uploadStateToDrive(accessToken, cleanState, existingFileId);
      dirtyRef.current = false;
      skipNextDirtyRef.current = true;
      updateState(prev => {
        const cur = prev.appAccess || createDefaultAppAccess();
        return {
          ...prev,
          appAccess: {
            ...cur,
            driveFileId: meta.id,
            lastDriveSyncAt: meta.modifiedTime || new Date().toISOString(),
            localDirtyAt: undefined
          }
        };
      });
      setStatus('synced');
      setErrorMessage(null);
      if (!silent) {
        toast('Data berhasil disinkronkan ke Google Drive.');
      }
    },
    [toast, updateState]
  );

  // Core sync procedure
  const syncNow = useCallback(
    async (opts?: { interactive?: boolean }) => {
      const interactive = Boolean(opts?.interactive);
      if (!isSemiOnlineActive(stateRef.current.appAccess)) return;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatus('offline');
        if (interactive) {
          toast('Perangkat sedang offline. Data tetap aman di perangkat dan akan disinkronkan otomatis saat online.', 'info');
        }
        return;
      }

      if (syncingRef.current) return;

      let token = getDriveAccessToken();
      if (!token) {
        setHasToken(false);
        setStatus('needs-auth');
        if (interactive) {
          setConnectModalOpen(true);
        }
        return;
      }

      syncingRef.current = true;
      setStatus('syncing');
      setErrorMessage(null);

      try {
        const current = stateRef.current;
        const localLastSyncMs = current.appAccess?.lastDriveSyncAt
          ? Date.parse(current.appAccess.lastDriveSyncAt)
          : 0;

        const remoteMeta = await findSyncFile(token, current.appAccess?.driveFileId);

        if (!remoteMeta) {
          await performUpload(token, undefined, !interactive);
          return;
        }

        const remoteModifiedMs = remoteMeta.modifiedTime ? Date.parse(remoteMeta.modifiedTime) : 0;
        const remoteIsNewer = remoteModifiedMs > 0 && (!localLastSyncMs || remoteModifiedMs > localLastSyncMs + 2500);

        if (remoteIsNewer) {
          // Download remote state to inspect & ask user confirmation before overwriting local/remote data
          const rawRemote = await downloadStateFromDrive(token, remoteMeta.id);
          const remoteState = extractStatePayload(rawRemote);
          if (!dirtyRef.current && localLastSyncMs === 0) {
            // First connect with remote file available — still confirm explicitly before overwriting local data
            setConflict({
              remoteMeta,
              remoteState,
              localModifiedAt: current.appAccess?.localDirtyAt
            });
            setStatus('conflict');
            return;
          }
          if (dirtyRef.current || remoteModifiedMs > localLastSyncMs + 2500) {
            setConflict({
              remoteMeta,
              remoteState,
              localModifiedAt: current.appAccess?.localDirtyAt
            });
            setStatus('conflict');
            if (interactive) {
              toast('Ditemukan data lebih baru di Google Drive. Pilih tindakan sinkronisasi.', 'info');
            }
            return;
          }
        }

        // Upload latest local changes
        await performUpload(token, remoteMeta.id, !interactive);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearDriveAccessToken();
          setHasToken(false);
          setStatus('needs-auth');
          setErrorMessage(err.message);
          if (interactive) {
            setConnectModalOpen(true);
            toast(err.message, 'warn');
          }
        } else {
          const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan ke Google Drive.';
          setStatus('error');
          setErrorMessage(msg);
          if (interactive) {
            toast(msg, 'err');
          }
        }
      } finally {
        syncingRef.current = false;
      }
    },
    [performUpload, toast]
  );

  // Connect Google Drive (explicit user click -> OAuth popup)
  const connectGoogleDrive = useCallback(async (opts?: { acceptDisclaimer?: boolean }): Promise<{ email: string } | null> => {
    try {
      const { user, accessToken } = await signInGoogleDrive();
      const email = (user.email || '').trim().toLowerCase();
      setUserEmail(email);
      setHasToken(true);
      setErrorMessage(null);
      setConnectModalOpen(false);
      const nowIso = new Date().toISOString();
      updateState(prev => {
        const cur = prev.appAccess || createDefaultAppAccess();
        return {
          ...prev,
          appAccess: {
            ...cur,
            mode: 'semi-online',
            linkedEmail: cur.linkedEmail || email,
            registeredAt: cur.registeredAt || nowIso,
            disclaimerAcceptedAt: opts?.acceptDisclaimer ? nowIso : cur.disclaimerAcceptedAt,
            driveAccountEmail: email
          }
        };
      });
      toast(`Terhubung ke Google Drive (${email || 'Akun Google'}).`);

      // Run initial sync check right after explicit sign-in
      syncingRef.current = true;
      setStatus('syncing');
      try {
        const remoteMeta = await findSyncFile(accessToken, stateRef.current.appAccess?.driveFileId);
        if (!remoteMeta) {
          await performUpload(accessToken, undefined, false);
        } else {
          const localLastSyncMs = stateRef.current.appAccess?.lastDriveSyncAt
            ? Date.parse(stateRef.current.appAccess.lastDriveSyncAt)
            : 0;
          const remoteMs = remoteMeta.modifiedTime ? Date.parse(remoteMeta.modifiedTime) : 0;
          if (remoteMs > localLastSyncMs + 2500) {
            const rawRemote = await downloadStateFromDrive(accessToken, remoteMeta.id);
            const remoteState = extractStatePayload(rawRemote);
            setConflict({
              remoteMeta,
              remoteState,
              localModifiedAt: stateRef.current.appAccess?.localDirtyAt
            });
            setStatus('conflict');
          } else {
            await performUpload(accessToken, remoteMeta.id, false);
          }
        }
      } finally {
        syncingRef.current = false;
      }
      return { email };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungkan akun Google Drive.';
      setErrorMessage(msg);
      toast(msg, 'err');
      return null;
    }
  }, [performUpload, toast, updateState]);

  const disconnectGoogleDrive = useCallback(async () => {
    await signOutGoogleDrive();
    setHasToken(false);
    setUserEmail('');
    setStatus('needs-auth');
    setConflict(null);
    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      return {
        ...prev,
        appAccess: {
          ...cur,
          driveAccountEmail: undefined
        }
      };
    });
    toast('Koneksi Google Drive diputus. Data lokal tetap aman di perangkat.', 'info');
  }, [toast, updateState]);

  const resolveConflict = useCallback(
    async (choice: 'pull' | 'push' | 'cancel') => {
      const info = conflict;
      setConflict(null);
      if (!info || choice === 'cancel') {
        setStatus(dirtyRef.current ? 'pending' : 'idle');
        return;
      }
      if (choice === 'pull') {
        dirtyRef.current = false;
        skipNextDirtyRef.current = true;
        updateState(prev => ({
          ...info.remoteState,
          appAccess: {
            ...(info.remoteState.appAccess || createDefaultAppAccess()),
            mode: 'semi-online',
            linkedEmail: info.remoteState.appAccess?.linkedEmail || prev.appAccess?.linkedEmail || userEmail,
            disclaimerAcceptedAt:
              info.remoteState.appAccess?.disclaimerAcceptedAt || prev.appAccess?.disclaimerAcceptedAt || new Date().toISOString(),
            driveFileId: info.remoteMeta.id,
            lastDriveSyncAt: info.remoteMeta.modifiedTime || new Date().toISOString(),
            driveAccountEmail: userEmail || info.remoteState.appAccess?.driveAccountEmail,
            localDirtyAt: undefined
          }
        }));
        setStatus('synced');
        toast('Data terbaru dari Google Drive berhasil dipulihkan ke perangkat ini.');
        return;
      }

      // choice === 'push' (explicitly confirmed overwrite of cloud file)
      const token = getDriveAccessToken();
      if (!token) {
        setHasToken(false);
        setStatus('needs-auth');
        setConnectModalOpen(true);
        return;
      }
      syncingRef.current = true;
      setStatus('syncing');
      try {
        await performUpload(token, info.remoteMeta.id, false);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearDriveAccessToken();
          setHasToken(false);
          setStatus('needs-auth');
          setConnectModalOpen(true);
        } else {
          setStatus('error');
          toast(err instanceof Error ? err.message : 'Gagal memperbarui Google Drive.', 'err');
        }
      } finally {
        syncingRef.current = false;
      }
    },
    [conflict, performUpload, toast, updateState, userEmail]
  );

  // Track local edits & schedule automatic debounced sync when Semi-Online
  useEffect(() => {
    if (!hydrated || !semiOnline || !state.appAccess?.linkedEmail) return;

    // On first hydrated pass, restore persisted dirty state instead of marking freshly loaded data dirty
    if (!hydratedOnceRef.current) {
      hydratedOnceRef.current = true;
      dirtyRef.current = Boolean(state.appAccess?.localDirtyAt);
      skipNextDirtyRef.current = false;
      if (dirtyRef.current) {
        if (!isOnline) {
          setStatus('offline');
        } else if (!getDriveAccessToken()) {
          setStatus('needs-auth');
        } else {
          setStatus('pending');
        }
      }
      return;
    }

    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      return;
    }

    dirtyRef.current = true;

    // Persist localDirtyAt so pending offline edits survive app reload / tab close
    if (!state.appAccess?.localDirtyAt) {
      skipNextDirtyRef.current = true;
      updateState(prev => ({
        ...prev,
        appAccess: {
          ...(prev.appAccess || createDefaultAppAccess()),
          localDirtyAt: new Date().toISOString()
        }
      }));
    }

    if (!isOnline) {
      setStatus('offline');
      return;
    }

    if (!getDriveAccessToken()) {
      setStatus('needs-auth');
      return;
    }

    // Mode sinkronisasi manual: tandai ada perubahan lokal yang menunggu pengguna menekan tombol Sinkron
    setStatus('pending');
  }, [state, hydrated, semiOnline, isOnline, updateState]);

  // Initial sync status indicator
  useEffect(() => {
    if (!hydrated || !semiOnline) return;
    if (!isOnline) {
      setStatus('offline');
    } else if (!hasToken) {
      setStatus('needs-auth');
    } else if (status === 'offline' || status === 'needs-auth') {
      setStatus(dirtyRef.current ? 'pending' : 'synced');
    }
  }, [hydrated, semiOnline, isOnline, hasToken, status]);

  return {
    status,
    isOnline,
    isAuthenticated: Boolean(userEmail || hasToken),
    hasToken,
    userEmail,
    lastSyncedAt: state.appAccess?.lastDriveSyncAt,
    errorMessage,
    hasPendingChanges: dirtyRef.current,
    conflict,
    connectModalOpen,
    setConnectModalOpen,
    connectGoogleDrive,
    disconnectGoogleDrive,
    syncNow,
    resolveConflict
  };
}
