import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { AppState } from '../types';

export const DRIVE_SYNC_FILENAME = 'jurnal-guru-sync.json';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

export class DriveAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'DriveAuthError';
    this.status = status;
  }
}

let cachedApp: FirebaseApp | null = null;
/** In-memory ONLY Google OAuth access token (never stored in localStorage/sessionStorage). */
let inMemoryAccessToken: string | null = null;

function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  return cachedApp;
}

export function getDriveAuth() {
  return getAuth(getFirebaseApp());
}

export function getDriveAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function clearDriveAccessToken(): void {
  inMemoryAccessToken = null;
}

export function getCurrentDriveUser(): User | null {
  try {
    return getDriveAuth().currentUser;
  } catch {
    return null;
  }
}

export function subscribeDriveAuth(callback: (user: User | null) => void): () => void {
  try {
    const auth = getDriveAuth();
    return onAuthStateChanged(auth, user => {
      if (!user) {
        inMemoryAccessToken = null;
      }
      callback(user);
    });
  } catch {
    callback(null);
    return () => {};
  }
}

export async function signInGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const auth = getDriveAuth();
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_SCOPE);
  provider.setCustomParameters({
    prompt: 'select_account'
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new DriveAuthError('Token akses Google Drive tidak diterima. Silakan coba masuk kembali.', 401);
  }
  inMemoryAccessToken = token;
  return { user: result.user, accessToken: token };
}

export async function signOutGoogleDrive(): Promise<void> {
  inMemoryAccessToken = null;
  try {
    await signOut(getDriveAuth());
  } catch {
    // Ignore sign out failures
  }
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    inMemoryAccessToken = null;
    throw new DriveAuthError('Sesi Google Drive telah berakhir. Silakan hubungkan ulang akun Google Anda.', 401);
  }
  return res;
}

export async function findSyncFile(accessToken: string, preferredFileId?: string): Promise<DriveFileMeta | null> {
  if (preferredFileId) {
    try {
      const direct = await driveFetch(
        `${DRIVE_API_BASE}/files/${encodeURIComponent(preferredFileId)}?fields=id,name,modifiedTime,size,trashed`,
        accessToken
      );
      if (direct.ok) {
        const data = (await direct.json()) as DriveFileMeta & { trashed?: boolean };
        if (data?.id && !data.trashed) {
          return {
            id: data.id,
            name: data.name,
            modifiedTime: data.modifiedTime,
            size: data.size
          };
        }
      }
    } catch (err) {
      if (err instanceof DriveAuthError) throw err;
    }
  }

  const q = encodeURIComponent(`name = '${DRIVE_SYNC_FILENAME}' and trashed = false`);
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files?q=${q}&pageSize=5&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime,size)`,
    accessToken
  );
  if (!res.ok) {
    throw new Error(`Gagal memeriksa file Google Drive (${res.status}).`);
  }
  const json = (await res.json()) as { files?: DriveFileMeta[] };
  return json.files?.[0] || null;
}

export async function downloadStateFromDrive(accessToken: string, fileId: string): Promise<unknown> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  if (!res.ok) {
    throw new Error(`Gagal mengunduh data dari Google Drive (${res.status}).`);
  }
  return res.json();
}

export async function uploadStateToDrive(
  accessToken: string,
  state: AppState,
  existingFileId?: string
): Promise<DriveFileMeta> {
  const payload = JSON.stringify({
    app: 'Jurnal Guru',
    version: state.schemaVersion,
    exportedAt: new Date().toISOString(),
    data: state
  });

  if (existingFileId) {
    const res = await driveFetch(
      `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id,name,modifiedTime,size`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      }
    );
    if (res.ok) {
      return (await res.json()) as DriveFileMeta;
    }
    if (res.status !== 404) {
      throw new Error(`Gagal memperbarui file Google Drive (${res.status}).`);
    }
  }

  const boundary = `jurnal_guru_${Date.now()}`;
  const metadata = JSON.stringify({
    name: DRIVE_SYNC_FILENAME,
    mimeType: 'application/json'
  });
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    payload,
    `--${boundary}--`
  ].join('\r\n');

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,modifiedTime,size`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body
    }
  );
  if (!res.ok) {
    throw new Error(`Gagal menyimpan file ke Google Drive (${res.status}).`);
  }
  return (await res.json()) as DriveFileMeta;
}
